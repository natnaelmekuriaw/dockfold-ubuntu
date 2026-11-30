import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import type Shell from 'gi://Shell';
import type St from 'gi://St';
import { getAppFavorites } from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { isGroupDropCenter } from './drop-zone.js';
import type { GroupSettings } from './group-settings.js';
import { nativeGapCoordinate, visibleGapIndex, type VisibleFavorite } from './reorder-position.js';

const TARGET_STYLE = 'dockfold-drop-target';

interface DockIcon extends St.Widget {
    readonly app: Shell.App;
}

export interface GroupDropTarget {
    readonly id: string;
    readonly actor: St.Widget;
}

type GroupDrop =
    | { kind: 'create'; target: DockIcon; dragged: DockIcon }
    | { kind: 'append'; target: GroupDropTarget; appId: string }
    | { kind: 'blocked' };

type DropHandler<T> = (source: unknown, actor: Clutter.Actor, x: number, y: number, time: number) => T;

export interface DockDropHost {
    readonly _box: St.BoxLayout;
    readonly _isHorizontal: boolean;
    readonly _dragPlaceholder: (Clutter.Actor & { readonly child: Clutter.Actor }) | null;
    readonly _separator: Clutter.Actor | null;
    text_direction: Clutter.TextDirection;
    getAppIcons(): DockIcon[];
    handleDragOver: DropHandler<DND.DragMotionResult>;
    acceptDrop: DropHandler<boolean>;
}

function installMethod<K extends 'handleDragOver' | 'acceptDrop'>(
    dock: DockDropHost, key: K, handler: DockDropHost[K],
): () => void {
    const descriptor = Object.getOwnPropertyDescriptor(dock, key);
    dock[key] = handler;
    return () => {
        if (dock[key] !== handler)
            return;
        if (descriptor)
            Object.defineProperty(dock, key, descriptor);
        else
            delete (dock as Partial<DockDropHost>)[key];
    };
}

function untilDestroyed(actor: Clutter.Actor, undo: () => void): () => void {
    let destroyed = false;
    const signal = actor.connect('destroy', () => { destroyed = true; });
    return () => {
        if (destroyed)
            return;
        actor.disconnect(signal);
        undo();
    };
}

export class DockGroupDrop {
    readonly #favorites = getAppFavorites();
    readonly #restore: (() => void)[];
    readonly #monitor: DND.DragMonitor;
    #active = false;
    #highlighted: St.Widget | null = null;
    #undoHighlight: (() => void) | null = null;
    #hiddenPlaceholder: Clutter.Actor | null = null;
    #undoPlaceholder: (() => void) | null = null;

    constructor(
        private readonly dock: DockDropHost,
        private readonly settings: GroupSettings,
        private readonly groupTargets: () => readonly GroupDropTarget[] = () => [],
    ) {
        const nativeMotion = dock.handleDragOver.bind(dock);
        const nativeDrop = dock.acceptDrop.bind(dock);
        this.#restore = [
            installMethod(dock, 'handleDragOver', (...args) => {
                const [source, , x, y] = args;
                const drop = this.#getDrop(source, x, y);
                if (drop?.kind === 'blocked') {
                    this.#setFeedback(null, true);
                    return DND.DragMotionResult.NO_DROP;
                }
                this.#setFeedback(drop?.kind === 'append' ? drop.target.actor : drop?.target ?? null);
                if (drop)
                    return DND.DragMotionResult.COPY_DROP;

                const axis = this.#reorderCoordinate(x, y);
                if (axis !== null)
                    args[this.dock._isHorizontal ? 2 : 3] = axis;
                return nativeMotion(...args);
            }),
            installMethod(dock, 'acceptDrop', (...args) => {
                const [source, , x, y] = args;
                const drop = this.#getDrop(source, x, y);
                this.#setFeedback(null);
                if (!drop)
                    return nativeDrop(...args);
                if (drop.kind === 'blocked')
                    return false;
                if (drop.kind === 'append') {
                    if (!this.settings.append(drop.target.id, drop.appId))
                        Main.notify('DockFold', 'Could not add the app to the group.');
                    return true;
                }
                const { target, dragged } = drop;
                const name = `${target.app.get_name()} + ${dragged.app.get_name()}`;
                if (!this.settings.add(name, [target.app.get_id(), dragged.app.get_id()]))
                    Main.notify('DockFold', 'Could not save the new group.');
                return true;
            }),
        ];
        this.#monitor = { dragMotion: event => {
            if (!event.targetActor || !dock._box.contains(event.targetActor))
                this.#setFeedback(null);
            return DND.DragMotionResult.CONTINUE;
        } };
    }

    start(): void {
        if (this.#active)
            return;
        this.#active = true;
        DND.addDragMonitor(this.#monitor);
    }

    end(): void {
        if (!this.#active)
            return;
        this.#active = false;
        DND.removeDragMonitor(this.#monitor);
        this.#setFeedback(null);
    }

    destroy(): void {
        this.end();
        for (const restore of this.#restore)
            restore();
    }

    isPinnedDockSource(source: unknown): boolean {
        const icon = this.dock.getAppIcons().find(item => item === source);
        return Boolean(icon?.app && this.#favorites.isFavorite(icon.app.get_id()));
    }

    #getDrop(source: unknown, x: number, y: number): GroupDrop | null {
        if (!this.#active || !this.dock._box.mapped || ![x, y].every(Number.isFinite))
            return null;

        const icons = this.dock.getAppIcons();
        const dragged = icons.find(icon => icon === source);
        if (!dragged?.app || !this.#favorites.isFavorite(dragged.app.get_id()))
            return null;

        const stage = this.dock._box.apply_transform_to_point(new Graphene.Point3D({ x, y, z: 0 }));
        const isCenter = (actor: St.Widget) => {
            if (!actor.mapped)
                return false;
            const [inside, localX, localY] = actor.transform_stage_point(stage.x, stage.y);
            return inside && isGroupDropCenter(localX, localY, actor.width, actor.height, this.dock._isHorizontal);
        };
        const group = this.groupTargets().find(({ actor }) => isCenter(actor));
        if (group) {
            const appId = dragged.app.get_id();
            return this.settings.canAppend(group.id, appId)
                ? { kind: 'append', target: group, appId }
                : { kind: 'blocked' };
        }

        const target = icons.find(icon => icon !== dragged && icon.app && isCenter(icon));
        if (!target || !this.#favorites.isFavorite(target.app.get_id()) ||
            !this.settings.canAdd([target.app.get_id(), dragged.app.get_id()]))
            return null;

        return { kind: 'create', target, dragged };
    }

    #reorderCoordinate(x: number, y: number): number | null {
        if (!this.#active || this.groupTargets().length === 0)
            return null;

        const { _box: box, _isHorizontal: horizontal, _dragPlaceholder: placeholder } = this.dock;
        const rtl = this.dock.text_direction === Clutter.TextDirection.RTL;
        const position = horizontal ? x : y;
        if (!Number.isFinite(position))
            return null;

        const icons = this.dock.getAppIcons();
        const favorites = this.#favorites.getFavorites();
        if (!favorites.every((app, index) => icons[index]?.app?.get_id() === app.get_id()))
            return null;

        const visible: VisibleFavorite[] = [];
        for (let index = 0; index < favorites.length; index++) {
            const slot = icons[index].get_parent();
            if (!slot?.mapped || !slot.has_allocation())
                continue;
            const bounds = slot.get_allocation_box();
            const center = horizontal ? (bounds.x1 + bounds.x2) / 2 : (bounds.y1 + bounds.y2) / 2;
            if (!Number.isFinite(center))
                return null;
            visible.push({ index, center });
        }
        if (visible.length === 0 || visible.length === favorites.length)
            return null;

        const children = box.get_children();
        let index = visibleGapIndex(position, visible, favorites.length, horizontal && rtl);
        if (placeholder?.mapped && placeholder.has_allocation()) {
            const bounds = placeholder.get_allocation_box();
            const start = horizontal ? bounds.x1 : bounds.y1;
            const end = horizontal ? bounds.x2 : bounds.y2;
            if (position >= start && position < end)
                index = children.indexOf(placeholder);
        }

        // Ubuntu Dock supplies the vertical extent in place of width to the stock handler.
        const separator = this.dock._separator;
        const count = children.length - Number(placeholder !== null) - Number(separator !== null);
        const extent = horizontal ? box.width : children.reduce((sum, actor) => sum + actor.height, 0);
        const placeholderExtent = placeholder ? horizontal ? placeholder.width : placeholder.height : 0;
        return nativeGapCoordinate(index, count, extent - placeholderExtent - (separator?.width ?? 0), rtl);
    }

    #setFeedback(target: St.Widget | null, suppressPlaceholder = target !== null): void {
        if (target !== this.#highlighted) {
            this.#undoHighlight?.();
            this.#undoHighlight = null;
            this.#highlighted = target;
            if (target) {
                target.add_style_class_name(TARGET_STYLE);
                this.#undoHighlight = untilDestroyed(target, () => target.remove_style_class_name(TARGET_STYLE));
            }
        }

        // Keep the placeholder's allocation stable while switching to the group cue.
        const placeholder = suppressPlaceholder ? this.dock._dragPlaceholder?.child ?? null : null;
        if (placeholder !== this.#hiddenPlaceholder) {
            this.#undoPlaceholder?.();
            this.#undoPlaceholder = null;
            this.#hiddenPlaceholder = placeholder;
            if (placeholder) {
                const previous = placeholder.opacity;
                placeholder.opacity = 0;
                this.#undoPlaceholder = untilDestroyed(placeholder, () => { placeholder.opacity = previous; });
            }
        }
    }
}
