import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { dockManager } from 'file:///usr/share/gnome-shell/extensions/ubuntu-dock@ubuntu.com/extension.js';

const DOCK = 'ubuntu-dock@ubuntu.com';
const DOCKFOLD = 'dockfold@natnaelmekuriaw.github.io';
const SCHEMA = 'org.gnome.shell.extensions.dockfold';
const FAVORITES = ['org.gnome.Nautilus.desktop', 'org.gnome.Calculator.desktop',
    'org.gnome.TextEditor.desktop', 'org.gnome.Yelp.desktop', 'org.gnome.Logs.desktop'];

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
    return condition;
}

function delay(milliseconds) {
    return new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, milliseconds, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
}

async function until(check, message) {
    for (let i = 0; i < 80; i++) {
        const result = check();
        if (result)
            return result;
        await delay(50);
    }
    throw new Error(message);
}

export default class DockDragTest extends Extension {
    enable() {
        this.run().then(
            () => console.log('Drag test: passed'),
            error => console.error('Drag test: failed', error),
        );
    }

    disable() {}

    async run() {
        assert(GLib.getenv('GSETTINGS_BACKEND') === 'memory', 'expected isolated in-memory settings');
        const manager = Main.extensionManager;
        const extension = assert(manager.lookup(DOCKFOLD), 'missing packaged extension');
        const source = Gio.SettingsSchemaSource.new_from_directory(extension.dir.get_child('schemas').get_path(),
            Gio.SettingsSchemaSource.get_default(), false);
        const groups = new Gio.Settings({ settings_schema: source.lookup(SCHEMA, false) });
        const desktop = new Gio.Settings({ schema_id: 'org.gnome.shell' });
        const dockSettings = new Gio.Settings({ schema_id: 'org.gnome.shell.extensions.dash-to-dock' });
        dockSettings.set_enum('dock-position', St.Side.LEFT);
        dockSettings.set_boolean('show-trash', false);
        dockSettings.set_boolean('show-mounts', false);
        desktop.set_strv('favorite-apps', FAVORITES);
        groups.set_value('groups', new GLib.Variant('a(ssas)', []));
        manager.enableExtension(DOCK);
        const dash = await until(() => dockManager?.mainDock?.dash, 'Ubuntu Dock did not load');
        assert(!dash._isHorizontal, 'expected a vertical dock');
        const icon = id => dash.getAppIcons().find(icon => icon.app.get_id() === id);
        await until(() => FAVORITES.every(id => icon(id)?.mapped && icon(id)?.has_allocation()),
            'stock icons were not allocated');
        const nativeMotion = dash.handleDragOver;
        const nativeDrop = dash.acceptDrop;
        manager.enableExtension(DOCKFOLD);
        await until(() => dash.acceptDrop !== nativeDrop, 'DockFold did not attach to the dock');

        manager.disableExtension(DOCKFOLD);
        assert(dash.handleDragOver === nativeMotion && dash.acceptDrop === nativeDrop, 'native handlers were not restored');
        manager.disableExtension(DOCK);
    }
}
