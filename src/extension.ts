import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { GroupSettings } from './group-settings.js';
import { UbuntuDock } from './ubuntu-dock.js';

export default class DockFoldExtension extends Extension {
    #dock: UbuntuDock | null = null;

    enable(): void {
        this.#dock = new UbuntuDock(new GroupSettings(this.getSettings()), error => {
            this.getLogger().error('Could not connect to Ubuntu Dock', error);
        });
    }

    disable(): void {
        this.#dock?.destroy();
        this.#dock = null;
    }
}
