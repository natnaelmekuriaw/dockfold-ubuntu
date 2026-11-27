import type Clutter from 'gi://Clutter';
import type Shell from 'gi://Shell';
import type St from 'gi://St';
import type * as DND from 'resource:///org/gnome/shell/ui/dnd.js';

interface DockIcon extends St.Widget {
    readonly app: Shell.App;
}

type DropHandler<T> = (source: unknown, actor: Clutter.Actor, x: number, y: number, time: number) => T;

export interface DockDropHost {
    readonly _box: St.BoxLayout;
    readonly _isHorizontal: boolean;
    readonly _dragPlaceholder: { readonly child: Clutter.Actor } | null;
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

export class DockGroupDrop {
    readonly #restore: (() => void)[];

    constructor(dock: DockDropHost) {
        const nativeMotion = dock.handleDragOver.bind(dock);
        const nativeDrop = dock.acceptDrop.bind(dock);
        this.#restore = [
            installMethod(dock, 'handleDragOver', (...args) => nativeMotion(...args)),
            installMethod(dock, 'acceptDrop', (...args) => nativeDrop(...args)),
        ];
    }

    destroy(): void {
        for (const restore of this.#restore)
            restore();
    }
}
