import GLib from 'gi://GLib';
import type Shell from 'gi://Shell';
import St from 'gi://St';
import { getAppFavorites } from 'resource:///org/gnome/shell/ui/appFavorites.js';
import { DashItemContainer } from 'resource:///org/gnome/shell/ui/dash.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { PopupMenuManager } from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { type AppGroup, GroupView } from './group-view.js';

const DOCK_UUID = 'ubuntu-dock@ubuntu.com';
const DOCK_VERSION = 105;

interface DockDash extends St.Widget {
    readonly _box: St.BoxLayout;
    readonly _position: St.Side;
    readonly iconSize: number;
}

interface DockManager {
    readonly mainDock: { readonly dash: DockDash } | null;
    connect(signal: 'docks-ready', callback: () => void): number;
    disconnect(id: number): void;
}

interface DockModule {
    readonly dockManager?: DockManager;
}

interface AppItem extends DashItemContainer {
    child: St.Widget & { app: Shell.App };
}

interface ActiveGroup {
    anchor: AppItem;
    member: AppItem;
    anchorWasVisible: boolean;
    memberWasVisible: boolean;
    view: GroupView;
}

class GroupSlot {
    readonly #dash: DockDash;
    readonly #group: AppGroup;
    readonly #favorites = getAppFavorites();
    readonly #menuManager: PopupMenuManager;
    readonly #disconnect: (() => void)[] = [];
    #active: ActiveGroup | null = null;
    #syncSource = 0;
    #dragging = false;
    #destroyed = false;

    constructor(dash: DockDash, group: AppGroup) {
        this.#dash = dash;
        this.#group = group;
        this.#menuManager = new PopupMenuManager(dash);

        const sync = () => this.#queueSync();
        const box = dash._box;
        const childAdded = box.connect('child-added', sync);
        const childRemoved = box.connect('child-removed', sync);
        const favoriteChanged = this.#favorites.connect('changed', sync);
        const sizeChanged = dash.connect('icon-size-changed', () => this.#active?.view.setIconSize(dash.iconSize));
        const destroyed = dash.connect('destroy', () => this.destroy(false));
        const dragBegin = Main.overview.connect('item-drag-begin', () => {
            this.#dragging = true;
            this.#removeGroup();
        });
        const endDrag = () => {
            this.#dragging = false;
            this.#queueSync();
        };
        const dragEnd = Main.overview.connect('item-drag-end', endDrag);
        const dragCancelled = Main.overview.connect('item-drag-cancelled', endDrag);
        this.#disconnect.push(
            () => box.disconnect(childAdded),
            () => box.disconnect(childRemoved),
            () => this.#favorites.disconnect(favoriteChanged),
            () => dash.disconnect(sizeChanged),
            () => dash.disconnect(destroyed),
            () => Main.overview.disconnect(dragBegin),
            () => Main.overview.disconnect(dragEnd),
            () => Main.overview.disconnect(dragCancelled),
        );
        this.#queueSync();
    }

    #queueSync(): void {
        if (this.#destroyed || this.#syncSource)
            return;

        // Wait until the dock has finished replacing or reordering its actors.
        this.#syncSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this.#syncSource = 0;
            this.#sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    #sync(): void {
        const { appIds, name } = this.#group;
        if (this.#dragging || !appIds.every(id => this.#favorites.isFavorite(id))) {
            this.#removeGroup();
            return;
        }

        const slots = this.#dash._box.get_children().filter((actor): actor is AppItem => {
            if (!(actor instanceof DashItemContainer) || actor.animatingOut)
                return false;
            const appId = (actor.child as AppItem['child'] | null)?.app?.get_id();
            return appId !== undefined && appIds.includes(appId);
        });
        const [anchor, member] = slots;
        if (slots.length !== 2 || anchor.child.app === member.child.app) {
            this.#removeGroup();
            return;
        }
        if (this.#active?.anchor === anchor && this.#active.member === member)
            return;

        this.#removeGroup();
        const apps = appIds.map(id => anchor.child.app.get_id() === id ? anchor.child.app : member.child.app);
        const view = new GroupView(anchor, name, apps, this.#dash._position, this.#menuManager, open => {
            this.#dash.emit(open ? 'menu-opened' : 'menu-closed');
        });
        this.#active = {
            anchor, member, view,
            anchorWasVisible: anchor.child.visible,
            memberWasVisible: member.visible,
        };
        view.setIconSize(this.#dash.iconSize);
        // Keep the stock slots in the child list so the dock still reconciles app order.
        anchor.child.hide();
        member.visible = false;
    }

    #removeGroup(restore = true): void {
        const active = this.#active;
        this.#active = null;
        if (!active)
            return;

        active.view.destroy();
        if (restore) {
            const items = this.#dash._box.get_children();
            if (items.includes(active.anchor))
                active.anchor.child.visible = active.anchorWasVisible;
            if (items.includes(active.member))
                active.member.visible = active.memberWasVisible;
        }
    }

    destroy(restore = true): void {
        if (this.#destroyed)
            return;
        this.#destroyed = true;
        if (this.#syncSource)
            GLib.source_remove(this.#syncSource);
        for (const disconnect of this.#disconnect.splice(0))
            disconnect();
        this.#removeGroup(restore);
    }
}

export class UbuntuDock {
    readonly #group: AppGroup;
    readonly #stateChanged: number;
    #module: DockModule | null = null;
    #manager: DockManager | null = null;
    #docksReady = 0;
    #slot: GroupSlot | null = null;
    #destroyed = false;

    constructor(group: AppGroup, onError: (error: unknown) => void) {
        this.#group = group;
        this.#stateChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === DOCK_UUID)
                this.#syncManager();
        });
        void this.#load(onError);
    }

    async #load(onError: (error: unknown) => void): Promise<void> {
        const extension = Main.extensionManager.lookup(DOCK_UUID);
        if (extension?.metadata.version !== DOCK_VERSION)
            return;

        try {
            const dock = await import(`${extension.dir.get_uri()}/extension.js`) as DockModule;
            if (this.#destroyed)
                return;
            this.#module = dock;
            this.#syncManager();
        } catch (error) {
            if (!this.#destroyed)
                onError(error);
        }
    }

    #syncManager(): void {
        const manager = this.#module?.dockManager ?? null;
        if (manager === this.#manager)
            return;
        if (this.#manager)
            this.#manager.disconnect(this.#docksReady);
        this.#manager = manager;
        this.#docksReady = manager?.connect('docks-ready', () => this.#bindPrimaryDock()) ?? 0;
        this.#bindPrimaryDock();
    }

    #bindPrimaryDock(): void {
        this.#slot?.destroy();
        const dash = this.#manager?.mainDock?.dash;
        this.#slot = dash?._box instanceof St.BoxLayout ? new GroupSlot(dash, this.#group) : null;
    }

    destroy(): void {
        this.#destroyed = true;
        Main.extensionManager.disconnect(this.#stateChanged);
        this.#module = null;
        this.#syncManager();
    }
}
