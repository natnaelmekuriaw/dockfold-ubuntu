import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

export default class DockFoldExtension extends Extension {
    enable(): void {
        // Dock integration will be initialized here once the adapter is ready.
    }

    disable(): void {
        // This foundation acquires no resources that need cleanup.
    }
}
