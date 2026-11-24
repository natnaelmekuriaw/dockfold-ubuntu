import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { UbuntuDock } from './ubuntu-dock.js';

const DEVELOPMENT_GROUP = {
    name: 'Development',
    appIds: ['postman_postman.desktop', 'intellij-idea-community_intellij-idea-community.desktop'],
};

export default class DockFoldExtension extends Extension {
    #dock: UbuntuDock | null = null;

    enable(): void {
        this.#dock = new UbuntuDock(DEVELOPMENT_GROUP, error => {
            this.getLogger().error('Could not connect to Ubuntu Dock', error);
        });
    }

    disable(): void {
        this.#dock?.destroy();
        this.#dock = null;
    }
}
