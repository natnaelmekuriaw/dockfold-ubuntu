import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import Gtk from 'gi://Gtk?version=4.0';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { type AppGroup, GroupSettings } from './group-settings.js';

function availableApps(favorites: Gio.Settings, groups: readonly AppGroup[]): [id: string, name: string][] {
    const grouped = new Set(groups.flatMap(group => group.appIds));
    const ids = new Set(favorites.get_strv('favorite-apps'));
    return [...ids].flatMap(id => {
        const app = grouped.has(id) ? null : GioUnix.DesktopAppInfo.new(id);
        return app ? [[id, app.get_name()]] : [];
    });
}

export default class DockFoldPreferences extends ExtensionPreferences {
    override async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
        const settings = new GroupSettings(this.getSettings());
        const favorites = new Gio.Settings({ schema_id: 'org.gnome.shell' });
        const appMonitor = Gio.AppInfoMonitor.get();
        const page = new Adw.PreferencesPage({ title: 'Groups', icon_name: 'folder-symbolic' });
        const saved = new Adw.PreferencesGroup({ title: 'Saved groups' });
        const create = new Gtk.Button({ label: 'Create Group', valign: Gtk.Align.CENTER });
        create.add_css_class('suggested-action');
        const creation = new Adw.PreferencesGroup({ title: 'New group', header_suffix: create });
        const name = new Adw.EntryRow({ title: 'Group name' });
        creation.add(name);
        page.add(saved);
        page.add(creation);
        window.add(page);

        const selected = new Set<string>();
        const savedRows: Adw.ActionRow[] = [];
        const appRows: Adw.SwitchRow[] = [];

        function updateCreateButton(): void {
            create.sensitive = name.text.trim().length > 0 && selected.size >= 2;
        }

        function refresh(): void {
            for (const row of savedRows.splice(0))
                saved.remove(row);
            for (const row of appRows.splice(0))
                creation.remove(row);

            const groups = settings.read();
            saved.description = groups.length ? null : 'No saved groups.';
            for (const group of groups) {
                const apps = group.appIds.map(id => GioUnix.DesktopAppInfo.new(id)?.get_name() ?? id);
                const row = new Adw.ActionRow({ title: group.name, subtitle: apps.join(', '), use_markup: false });
                const rename = new Gtk.Button({ label: 'Rename', valign: Gtk.Align.CENTER });
                rename.connect('clicked', () => {
                    const entry = new Adw.EntryRow({ title: 'Group name', text: group.name });
                    const dialog = new Adw.AlertDialog({
                        heading: 'Rename group',
                        body: 'Choose a new name for this group.',
                        extra_child: entry,
                        default_response: 'rename',
                    });
                    dialog.add_response('cancel', 'Cancel');
                    dialog.add_response('rename', 'Rename');
                    dialog.set_response_appearance('rename', Adw.ResponseAppearance.SUGGESTED);
                    void dialog.choose(window, null).then(response => {
                        if (response !== 'rename')
                            return;
                        if (!settings.rename(group.id, entry.text))
                            window.add_toast(new Adw.Toast({ title: 'Could not rename the group' }));
                    });
                });
                const removeApp = new Gtk.Button({ label: 'Remove App…', valign: Gtk.Align.CENTER });
                removeApp.connect('clicked', () => {
                    const appNames = group.appIds.map(id => GioUnix.DesktopAppInfo.new(id)?.get_name() ?? id);
                    const selection = new Gtk.DropDown({
                        model: new Gtk.StringList({ strings: appNames }),
                    });
                    const dialog = new Adw.AlertDialog({
                        heading: `Remove an app from ${group.name}`,
                        body: 'The app stays pinned and appears separately. If only one member remains, the group will dissolve.',
                        extra_child: selection,
                        default_response: 'remove',
                    });
                    dialog.add_response('cancel', 'Cancel');
                    dialog.add_response('remove', 'Remove App');
                    dialog.set_response_appearance('remove', Adw.ResponseAppearance.DESTRUCTIVE);
                    void dialog.choose(window, null).then(response => {
                        if (response !== 'remove')
                            return;
                        const appId = group.appIds[selection.selected];
                        if (!appId || !settings.removeMember(group.id, appId))
                            window.add_toast(new Adw.Toast({ title: 'Could not remove the app from its group' }));
                    });
                });
                const ungroup = new Gtk.Button({ label: 'Ungroup', valign: Gtk.Align.CENTER });
                ungroup.connect('clicked', () => {
                    if (!settings.remove(group.id))
                        window.add_toast(new Adw.Toast({ title: 'Could not remove the group' }));
                });
                row.add_suffix(rename);
                row.add_suffix(removeApp);
                row.add_suffix(ungroup);
                saved.add(row);
                savedRows.push(row);
            }

            const apps = availableApps(favorites, groups);
            const ids = new Set(apps.map(([id]) => id));
            for (const id of selected) {
                if (!ids.has(id))
                    selected.delete(id);
            }
            creation.description = apps.length < 2
                ? 'Pin at least two apps that are not already grouped.'
                : 'Select at least two pinned apps.';
            for (const [id, title] of apps) {
                const row = new Adw.SwitchRow({ title, use_markup: false, active: selected.has(id) });
                row.connect('notify::active', () => {
                    if (row.active)
                        selected.add(id);
                    else
                        selected.delete(id);
                    updateCreateButton();
                });
                creation.add(row);
                appRows.push(row);
            }
            updateCreateButton();
        }

        name.connect('changed', updateCreateButton);
        create.connect('clicked', () => {
            const appIds = availableApps(favorites, settings.read()).map(([id]) => id).filter(id => selected.has(id));
            if (!settings.add(name.text, appIds)) {
                refresh();
                window.add_toast(new Adw.Toast({ title: 'Could not save the group' }));
                return;
            }
            selected.clear();
            name.text = '';
            refresh();
        });
        const changed = settings.connectChanged(refresh);
        const favoritesChanged = favorites.connect('changed::favorite-apps', refresh);
        const appsChanged = appMonitor.connect('changed', refresh);
        window.connect('close-request', () => {
            settings.disconnect(changed);
            favorites.disconnect(favoritesChanged);
            appMonitor.disconnect(appsChanged);
            return false;
        });
        refresh();
    }
}
