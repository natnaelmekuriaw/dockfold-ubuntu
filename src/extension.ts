import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { GroupSettings } from './group-settings.js';
import { UbuntuDock } from './ubuntu-dock.js';

export default class DockFoldExtension extends Extension {
    #dock: UbuntuDock | null = null;
    #theme: St.Theme | null = null;
    #stylesheet: Gio.File | null = null;

    enable(): void {
        const stylesheet = Gio.File.new_for_path(GLib.build_filenamev([this.path, 'stylesheet.css']));
        const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
        theme.load_stylesheet(stylesheet);
        this.#theme = theme;
        this.#stylesheet = stylesheet;
        this.#dock = new UbuntuDock(new GroupSettings(this.getSettings()), error => {
            this.getLogger().error('Could not connect to Ubuntu Dock', error);
        });
    }

    disable(): void {
        this.#dock?.destroy();
        this.#dock = null;
        if (this.#theme && this.#stylesheet)
            this.#theme.unload_stylesheet(this.#stylesheet);
        this.#theme = null;
        this.#stylesheet = null;
    }
}
