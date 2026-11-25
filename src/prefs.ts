import Adw from 'gi://Adw';
import GioUnix from 'gi://GioUnix';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { GroupSettings } from './group-settings.js';

export default class DockFoldPreferences extends ExtensionPreferences {
    override async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
        const settings = new GroupSettings(this.getSettings());
        const page = new Adw.PreferencesPage({ title: 'Groups', icon_name: 'folder-symbolic' });
        const saved = new Adw.PreferencesGroup({ title: 'Saved groups' });
        const rows: Adw.ActionRow[] = [];
        page.add(saved);
        window.add(page);

        function refresh(): void {
            for (const row of rows.splice(0))
                saved.remove(row);

            const groups = settings.read();
            saved.description = groups.length ? null : 'No saved groups.';
            for (const group of groups) {
                const apps = group.appIds.map(id => GioUnix.DesktopAppInfo.new(id)?.get_name() ?? id);
                const row = new Adw.ActionRow({ title: group.name, subtitle: apps.join(', '), use_markup: false });
                saved.add(row);
                rows.push(row);
            }
        }

        const changed = settings.connectChanged(refresh);
        window.connect('close-request', () => {
            settings.disconnect(changed);
            return false;
        });
        refresh();
    }
}
