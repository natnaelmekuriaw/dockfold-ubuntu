import Gio from 'gi://Gio';
import St from 'gi://St';
import { DashItemContainer } from 'resource:///org/gnome/shell/ui/dash.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { dockManager } from 'file:///usr/share/gnome-shell/extensions/ubuntu-dock@ubuntu.com/extension.js';

const DOCK_UUID = 'ubuntu-dock@ubuntu.com';
const SLOT_NAME = 'dockfold-test-slot';

function assert(condition, message) {
    if (!condition)
        throw new Error(`DockFold slot test: ${message}`);
}

function activeAppIds(dash) {
    return JSON.stringify(dash.getAppIcons().map(icon => icon.app.get_id()));
}

export default class DockFoldSlotTest extends Extension {
    #probe = null;

    enable() {
        assert(Main.extensionManager.lookup(DOCK_UUID)?.metadata.version === 105,
            'Ubuntu Dock 105 is required');
        const dash = dockManager?.mainDock?.dash;
        assert(dash?._box?.get_stage(), 'the Ubuntu Dock must be ready on the stage');

        const settings = new Gio.Settings({ schema_id: 'org.gnome.shell' });
        const favorites = JSON.stringify(settings.get_strv('favorite-apps'));
        dash._redisplay();
        const box = dash._box;
        const appIcons = dash.getAppIcons();
        assert(appIcons.length > 0, 'the dock must contain real app icons');
        const appIds = activeAppIds(dash);
        const originalSlotCount = box.get_n_children();
        const slot = new DashItemContainer();
        slot.name = SLOT_NAME;
        this.#probe = { dash, box, slot, settings, favorites, appIds, originalSlotCount, sizeSignal: 0 };

        try {
            const icon = new St.Icon({
                icon_name: 'folder-symbolic',
                icon_size: dash.iconSize,
            });
            // An app delegate would make the dock treat the probe as an app to reconcile.
            slot.setChild(new St.Bin({ style_class: 'app-well-app', child: icon }));
            slot.setLabelText('DockFold test slot');
            this.#probe.sizeSignal = dash.connect('icon-size-changed', () => {
                icon.icon_size = dash.iconSize;
            });
            let allocated = false;
            slot.connect('notify::allocation', () => {
                if (!allocated && slot.width > 0 && slot.height > 0) {
                    allocated = true;
                    console.log('DockFold slot test: slot allocated');
                }
            });
            box.add_child(slot);
            slot.show(false);

            this.#verifySlot();
            dash._redisplay();
            this.#verifySlot();
            dash.resetAppIcons();
            assert(dash.getAppIcons().every(icon => !appIcons.includes(icon)),
                'the refresh must rebuild the stock app actors');
            this.#verifySlot();
            console.log('DockFold slot test: slot survived redisplay and app-icon reset');
        } catch (error) {
            this.#removeSlot();
            throw error;
        }
    }

    disable() {
        const probe = this.#removeSlot();
        if (!probe)
            return;

        const { dash, box, settings, favorites, appIds, originalSlotCount } = probe;
        dash._redisplay();
        assert(box.get_children().every(actor => actor.name !== SLOT_NAME), 'slot remained after disable');
        assert(box.get_n_children() === originalSlotCount, 'dock slot count changed after disable');
        assert(activeAppIds(dash) === appIds, 'stock app icons changed after disable');
        assert(JSON.stringify(settings.get_strv('favorite-apps')) === favorites, 'favorites changed after disable');
        console.log('DockFold slot test: slot removed, stock icons and favorites intact');
    }

    #verifySlot() {
        const { dash, box, slot, settings, favorites, appIds, originalSlotCount } = this.#probe;
        assert(box.get_children().filter(actor => actor.name === SLOT_NAME).length === 1,
            'dock must contain exactly one test slot');
        assert(box.get_last_child() === slot && box.get_n_children() === originalSlotCount + 1,
            'test slot must be appended without replacing stock slots');
        assert(activeAppIds(dash) === appIds, 'stock app icons changed while the slot was present');
        assert(JSON.stringify(settings.get_strv('favorite-apps')) === favorites, 'favorites changed while the slot was present');
    }

    #removeSlot() {
        const probe = this.#probe;
        this.#probe = null;
        if (probe) {
            if (probe.sizeSignal)
                probe.dash.disconnect(probe.sizeSignal);
            probe.slot.destroy();
        }
        return probe;
    }
}
