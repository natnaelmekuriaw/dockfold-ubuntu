import GLib from 'gi://GLib';
import type Shell from 'gi://Shell';
import St from 'gi://St';
import { getAppFavorites } from 'resource:///org/gnome/shell/ui/appFavorites.js';
import { DashItemContainer } from 'resource:///org/gnome/shell/ui/dash.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { PopupMenuManager } from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { DockGroupDrop, type DockDropHost, type GroupDropTarget } from './dock-drop.js';
import type { AppGroup, GroupSettings } from './group-settings.js';
import { GroupView } from './group-view.js';

const DOCK_UUID = 'ubuntu-dock@ubuntu.com';
const DOCK_VERSION = 105;

interface DockDash extends St.Widget, DockDropHost {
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

interface GroupPlacement {
    group: AppGroup;
    anchor: AppItem;
    items: AppItem[];
}

interface ActiveGroup extends GroupPlacement {
    originalVisibility: boolean[];
    view: GroupView;
}

class GroupSlot {
    readonly #dash: DockDash;
    readonly #settings: GroupSettings;
    readonly #favorites = getAppFavorites();
    readonly #menuManager: PopupMenuManager;
    readonly #groupDrop: DockGroupDrop;
    readonly #disconnect: (() => void)[] = [];
    readonly #active = new Map<string, ActiveGroup>();
    #openMenus = 0;
    #syncSource = 0;
    #dragging = false;
    #destroyed = false;

    constructor(dash: DockDash, settings: GroupSettings) {
        this.#dash = dash;
        this.#settings = settings;
        this.#menuManager = new PopupMenuManager(dash);
        this.#groupDrop = new DockGroupDrop(dash, settings, () => this.#dropTargets());

        const sync = () => this.#queueSync();
        const box = dash._box;
        const childAdded = box.connect('child-added', sync);
        const childRemoved = box.connect('child-removed', sync);
        const favoriteChanged = this.#favorites.connect('changed', sync);
        const groupsChanged = settings.connectChanged(sync);
        const sizeChanged = dash.connect('icon-size-changed', () => {
            for (const { view } of this.#active.values())
                view.setIconSize(dash.iconSize);
        });
        const destroyed = dash.connect('destroy', () => this.destroy(false));
        const dragBegin = Main.overview.connect('item-drag-begin', (_overview, source) => {
            this.#dragging = true;
            if (this.#groupDrop.isPinnedDockSource(source)) {
                for (const { view } of this.#active.values())
                    view.closeMenu();
            } else {
                this.#removeAllGroups();
            }
            this.#groupDrop.start();
        });
        const endDrag = () => {
            this.#groupDrop.end();
            this.#dragging = false;
            this.#queueSync();
        };
        const dragEnd = Main.overview.connect('item-drag-end', endDrag);
        const dragCancelled = Main.overview.connect('item-drag-cancelled', endDrag);
        this.#disconnect.push(
            () => box.disconnect(childAdded),
            () => box.disconnect(childRemoved),
            () => this.#favorites.disconnect(favoriteChanged),
            () => settings.disconnect(groupsChanged),
            () => dash.disconnect(sizeChanged),
            () => dash.disconnect(destroyed),
            () => Main.overview.disconnect(dragBegin),
            () => Main.overview.disconnect(dragEnd),
            () => Main.overview.disconnect(dragCancelled),
        );
        this.#queueSync();
    }

    #dropTargets(): GroupDropTarget[] {
        const targets: GroupDropTarget[] = [];
        for (const { group, view } of this.#active.values()) {
            const actor = view.dropActor;
            if (actor?.mapped)
                targets.push({ id: group.id, actor });
        }
        return targets;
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
        if (this.#dragging)
            return;

        const placements = this.#getPlacements();
        for (const [id, active] of this.#active) {
            const next = placements.get(id);
            if (next && active.group.name === next.group.name && active.anchor === next.anchor &&
                active.items.length === next.items.length && active.items.every((item, index) => item === next.items[index])) {
                placements.delete(id);
            } else {
                this.#removeGroup(active);
            }
        }
        for (const placement of placements.values())
            this.#showGroup(placement);
    }

    #getPlacements(): Map<string, GroupPlacement> {
        const byAppId = new Map<string, { item: AppItem; index: number } | null>();
        for (const [index, actor] of this.#dash._box.get_children().entries()) {
            if (!(actor instanceof DashItemContainer) || actor.animatingOut)
                continue;
            const item = actor as AppItem;
            const appId = item.child?.app?.get_id();
            if (appId)
                byAppId.set(appId, byAppId.has(appId) ? null : { item, index });
        }

        const placements = new Map<string, GroupPlacement>();
        for (const group of this.#settings.read()) {
            if (!group.appIds.every(id => this.#favorites.isFavorite(id)))
                continue;
            const slots = group.appIds.map(id => byAppId.get(id));
            if (!slots.every(slot => slot != null))
                continue;

            const anchor = slots.reduce((first, slot) => slot.index < first.index ? slot : first).item;
            placements.set(group.id, { group, anchor, items: slots.map(slot => slot.item) });
        }
        return placements;
    }

    #showGroup(placement: GroupPlacement): void {
        const { group, anchor, items } = placement;
        const originalVisibility = items.map(item => item === anchor ? item.child.visible : item.visible);
        const view = new GroupView(
            anchor, group.name, items.map(item => item.child.app), this.#dash._position, this.#menuManager,
            open => this.#onMenuStateChanged(open), () => {
                if (!this.#settings.remove(group.id))
                    Main.notify('DockFold', 'Could not remove the saved group.');
            },
            name => this.#settings.rename(group.id, name),
            (appId, direction) => this.#settings.moveMember(group.id, appId, direction),
            appId => this.#settings.removeMember(group.id, appId),
        );
        this.#active.set(group.id, { ...placement, originalVisibility, view });
        view.setIconSize(this.#dash.iconSize);
        // Keep the stock slots in the child list so the dock still reconciles app order.
        anchor.child.hide();
        for (const item of items) {
            if (item !== anchor)
                item.visible = false;
        }
    }

    #onMenuStateChanged(open: boolean): void {
        const hadOpenMenu = this.#openMenus > 0;
        this.#openMenus += open ? 1 : -1;
        if (hadOpenMenu !== (this.#openMenus > 0))
            this.#dash.emit(open ? 'menu-opened' : 'menu-closed');
    }

    #removeGroup(active: ActiveGroup, restore = true): void {
        this.#active.delete(active.group.id);
        active.view.destroy();
        if (!restore)
            return;

        const stockItems = new Set(this.#dash._box.get_children());
        for (const [index, item] of active.items.entries()) {
            if (!stockItems.has(item))
                continue;
            if (item === active.anchor)
                item.child.visible = active.originalVisibility[index];
            else
                item.visible = active.originalVisibility[index];
        }
    }

    #removeAllGroups(restore = true): void {
        for (const active of this.#active.values())
            this.#removeGroup(active, restore);
    }

    destroy(restore = true): void {
        if (this.#destroyed)
            return;
        this.#destroyed = true;
        this.#groupDrop.destroy();
        if (this.#syncSource)
            GLib.source_remove(this.#syncSource);
        for (const disconnect of this.#disconnect.splice(0))
            disconnect();
        this.#removeAllGroups(restore);
    }
}

export class UbuntuDock {
    readonly #settings: GroupSettings;
    readonly #stateChanged: number;
    #module: DockModule | null = null;
    #manager: DockManager | null = null;
    #docksReady = 0;
    #slot: GroupSlot | null = null;
    #destroyed = false;

    constructor(settings: GroupSettings, onError: (error: unknown) => void) {
        this.#settings = settings;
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
        this.#slot = dash?._box instanceof St.BoxLayout ? new GroupSlot(dash, this.#settings) : null;
    }

    destroy(): void {
        this.#destroyed = true;
        Main.extensionManager.disconnect(this.#stateChanged);
        this.#module = null;
        this.#syncManager();
    }
}
