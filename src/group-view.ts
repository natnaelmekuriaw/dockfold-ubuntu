import Clutter from 'gi://Clutter';
import type Shell from 'gi://Shell';
import St from 'gi://St';
import { PopupAnimation } from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export class GroupView {
    #button: St.Button | null;
    readonly #preview: St.Bin;
    readonly #apps: readonly Shell.App[];
    readonly #menu: PopupMenu.PopupMenu;

    constructor(
        anchor: Clutter.Actor, name: string, apps: readonly Shell.App[],
        side: St.Side, menuManager: PopupMenu.PopupMenuManager,
        onMenuStateChanged: (open: boolean) => void, onUngroup: () => void,
        onRename: (name: string) => boolean,
        onMoveApp: (appId: string, direction: -1 | 1) => boolean,
        onRemoveApp: (appId: string) => boolean,
    ) {
        this.#apps = apps.slice(0, 4);
        this.#preview = new St.Bin({ style_class: 'overview-icon' });
        const button = new St.Button({
            name: 'dockfold-group',
            style_class: 'overview-tile dockfold-group',
            accessible_name: name,
            child: this.#preview,
            can_focus: true,
            track_hover: true,
            x_expand: true,
            y_expand: true,
        });
        this.#button = button;

        const menu = new PopupMenu.PopupMenu(button, 0.5, side);
        this.#menu = menu;
        menu.actor.name = 'dockfold-group-menu';
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(name));
        for (const app of apps) {
            menu.addAction(app.get_name(), () => {
                app.activate();
                Main.overview.hide();
            }, app.get_icon());
        }
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem('Manage Group'));
        this.#addRenameAction(menu, name, onRename);
        this.#addReorderMenu(menu, apps, onMoveApp);
        this.#addRemoveMenu(menu, apps, onRemoveApp);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        menu.addAction('Ungroup', onUngroup);
        menu.connect('open-state-changed', (_menu, open) => {
            // Allocate while the source is still mounted, even if the dock refreshes this frame.
            if (open)
                menu.actor.get_allocation_box();
            onMenuStateChanged(open);
        });
        menu.actor.hide();
        Main.layoutManager.addTopChrome(menu.actor);
        menuManager.addMenu(menu);
        button.connect('clicked', () => menu.toggle());
        button.connect('destroy', () => {
            this.#button = null;
            menu.actor.remove_all_transitions();
            menu.close(PopupAnimation.NONE);
            menuManager.removeMenu(menu);
            Main.layoutManager.removeChrome(menu.actor);
            menu.destroy();
        });
        anchor.add_child(button);
    }

    get dropActor(): St.Button | null {
        return this.#button;
    }

    closeMenu(): void {
        if (this.#button)
            this.#menu.close(PopupAnimation.NONE);
    }

    #addRenameAction(
        menu: PopupMenu.PopupMenu,
        name: string,
        onRename: (name: string) => boolean,
    ): void {
        menu.addAction('Rename…', () => {
            menu.close();
            this.#showRenameDialog(name, onRename);
        });
    }

    #addReorderMenu(
        menu: PopupMenu.PopupMenu,
        apps: readonly Shell.App[],
        onMoveApp: (appId: string, direction: -1 | 1) => boolean,
    ): void {
        const reorder = new PopupMenu.PopupSubMenuMenuItem('Reorder Apps');
        for (const [index, app] of apps.entries()) {
            const appItem = new PopupMenu.PopupSubMenuMenuItem(app.get_name());
            const moveUp = appItem.menu.addAction('Move Up', () => {
                if (!onMoveApp(app.get_id(), -1))
                    Main.notify('DockFold', 'Could not move the app up.');
            });
            moveUp.setSensitive(index > 0);
            const moveDown = appItem.menu.addAction('Move Down', () => {
                if (!onMoveApp(app.get_id(), 1))
                    Main.notify('DockFold', 'Could not move the app down.');
            });
            moveDown.setSensitive(index < apps.length - 1);
            reorder.menu.addMenuItem(appItem);
        }
        menu.addMenuItem(reorder);
    }

    #addRemoveMenu(
        menu: PopupMenu.PopupMenu,
        apps: readonly Shell.App[],
        onRemoveApp: (appId: string) => boolean,
    ): void {
        const removeApp = new PopupMenu.PopupSubMenuMenuItem('Remove App…');
        for (const app of apps) {
            removeApp.menu.addAction(app.get_name(), () => {
                if (!onRemoveApp(app.get_id()))
                    Main.notify('DockFold', 'Could not remove the app from its group.');
            }, app.get_icon());
        }
        menu.addMenuItem(removeApp);
    }

    #showRenameDialog(name: string, onRename: (name: string) => boolean): void {
        const dialog = new ModalDialog.ModalDialog();
        const content = new Dialog.MessageDialogContent({
            title: 'Rename group',
            description: 'Choose a new name for this group.',
        });
        const entry = new St.Entry({
            text: name,
            hint_text: 'Group name',
            can_focus: true,
            style: 'min-width: 320px;',
        });
        dialog.contentLayout.add_child(content);
        dialog.contentLayout.add_child(entry);
        dialog.setButtons([
            { label: 'Cancel', action: () => dialog.close(), key: Clutter.KEY_Escape },
            {
                label: 'Save',
                action: () => {
                    if (!onRename(entry.text)) {
                        Main.notify('DockFold', 'Enter a group name before saving.');
                        return;
                    }
                    dialog.close();
                },
                key: Clutter.KEY_Return,
                default: true,
            },
        ]);
        dialog.setInitialKeyFocus(entry);
        dialog.open();
    }

    setIconSize(size: number): void {
        if (!this.#button)
            return;

        const columns = 2;
        const gap = Math.min(2, Math.floor(size / 8));
        const tileSize = Math.floor((size - gap) / columns);
        const layout = new Clutter.GridLayout({ column_spacing: gap, row_spacing: gap });
        const grid = new St.Widget({
            layout_manager: layout,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        for (const [index, app] of this.#apps.entries())
            layout.attach(app.create_icon_texture(tileSize), index % columns, Math.floor(index / columns), 1, 1);

        const preview = new St.Bin({
            child: grid,
            style: `width: ${size}px; height: ${size}px;`,
        });
        this.#preview.child?.destroy();
        this.#preview.set_child(preview);
    }

    destroy(): void {
        this.#button?.destroy();
    }
}
