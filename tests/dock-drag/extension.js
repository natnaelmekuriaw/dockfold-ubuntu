import Clutter from 'gi://Clutter';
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
const EXISTING = ['fixture-tools', 'Tools', [FAVORITES[1], FAVORITES[3]]];
const APPENDED = [...EXISTING[2], FAVORITES[4]];
const REORDERED = [FAVORITES[1], FAVORITES[0], ...FAVORITES.slice(2)];
const TRAILING_REORDERED = [...REORDERED.filter(id => id !== FAVORITES[0]), FAVORITES[0]];

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
    return condition;
}

function equal(actual, expected, message) {
    assert(JSON.stringify(actual) === JSON.stringify(expected),
        `${message}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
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

function point(actor, horizontal, fraction = 0.5) {
    const [x, y] = actor.get_transformed_position();
    const [width, height] = actor.get_transformed_size();
    return horizontal ? [x + width * fraction, y + height / 2] : [x + width / 2, y + height * fraction];
}

function virtualDevice(type) {
    return global.stage.get_context().get_backend().get_default_seat().create_virtual_device(type);
}

class Pointer {
    #device = virtualDevice(Clutter.InputDeviceType.POINTER_DEVICE);

    move(x, y) {
        this.#device.notify_absolute_motion(GLib.get_monotonic_time(), x, y);
    }

    button(state) {
        this.#device.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_PRIMARY, state);
    }

    async begin(source, horizontal) {
        let started = false;
        let pressed = false;
        const signal = Main.overview.connect('item-drag-begin', (_overview, item) => {
            started = item === source;
        });
        try {
            const [x, y] = await until(() => {
                if (!source.mapped || !source.has_allocation())
                    return null;
                const [x, y] = point(source, horizontal);
                const picked = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
                return picked && source.contains(picked) ? [x, y] : null;
            }, 'the pointer source could not be picked');
            this.move(x, y);
            await delay(80);
            this.button(Clutter.ButtonState.PRESSED);
            pressed = true;
            await delay(60);
            this.move(x + (horizontal ? 32 : 0), y + (horizontal ? 0 : 32));
            await until(() => started, 'the pointer did not begin a native dock drag');
        } catch (error) {
            if (pressed)
                this.release();
            throw error;
        } finally {
            Main.overview.disconnect(signal);
        }
    }

    release() {
        this.button(Clutter.ButtonState.RELEASED);
    }
}

function cancelDrag() {
    const keyboard = virtualDevice(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter.KEY_Escape, Clutter.KeyState.PRESSED);
    keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter.KEY_Escape, Clutter.KeyState.RELEASED);
}

function groupButton(dash) {
    return dash._box.get_children().flatMap(slot => slot.get_children())
        .find(actor => actor.name === 'dockfold-group' && actor.accessible_name === EXISTING[1]);
}

async function verifyGroupContents(dash, icon) {
    const group = await until(() => {
        const actor = groupButton(dash);
        return actor?.mapped && actor.has_allocation() && actor;
    }, 'saved group did not appear');
    const tiles = group.child.child.child.get_children();
    equal(tiles.length, 3, 'preview size');
    assert(APPENDED.every(id => !icon(id).mapped), 'group members still have separate visible icons');
    group.emit('clicked', 1);
    const popup = assert(Main.uiGroup.get_children().map(actor => actor._delegate)
        .find(menu => menu?.actor?.name === 'dockfold-group-menu' && menu.isOpen), 'group popup did not open');
    equal(popup.box.get_children().slice(1, 4).map(row => row.label.text),
        APPENDED.map(id => icon(id).app.get_name()), 'popup membership order');
    popup.close();
}

async function checkExistingGroup(dash, icon, groups, desktop, horizontal) {
    const pointer = new Pointer();
    const tile = await until(() => {
        const actor = groupButton(dash);
        return actor?.mapped && actor.has_allocation() && actor;
    }, 'starting group tile did not appear');
    const hasCue = () => tile.has_style_class_name('dockfold-drop-target');
    const stored = () => groups.get_value('groups').deep_unpack();
    const favoriteOrder = () => desktop.get_strv('favorite-apps');

    await pointer.begin(icon(FAVORITES[4]), horizontal);
    try {
        assert(tile.mapped && !icon(FAVORITES[3]).mapped, 'group expanded during the drag');
        pointer.move(...point(tile, horizontal));
        await until(hasCue, 'existing group did not highlight on hover');
        cancelDrag();
        await until(() => !hasCue(), 'cancellation left the group highlighted');
    } finally {
        pointer.release();
    }
    equal(stored(), [EXISTING], 'cancelled append saved changes');
    equal(favoriteOrder(), FAVORITES, 'cancelled append moved favorites');
    await delay(300);

    await pointer.begin(icon(FAVORITES[4]), horizontal);
    try {
        pointer.move(...point(tile, horizontal));
        await until(hasCue, 'existing group did not accept a pinned app');
    } finally {
        pointer.release();
    }
    await until(() => stored()[0]?.[2].length === 3, 'dropping on a group did not save the app');
    equal(stored(), [[EXISTING[0], EXISTING[1], APPENDED]], 'append changed the group identity or order');
    equal(favoriteOrder(), FAVORITES, 'append reordered pinned apps');
    await verifyGroupContents(dash, icon);
    console.log('Drag test: a pinned app joined the existing group and appeared in its preview and popup');

    const group = groupButton(dash);
    await pointer.begin(icon(FAVORITES[0]), horizontal);
    try {
        pointer.move(...point(icon(FAVORITES[2]), horizontal, 0.1));
        const placeholder = await until(() => dash._dragPlaceholder?.mapped && dash._dragPlaceholder,
            'the gap next to the collapsed group did not show a native placeholder');
        await delay(230);
        pointer.move(...point(placeholder, horizontal));
        await delay(100);
        assert(group.mapped && !group.has_style_class_name('dockfold-drop-target'), 'a gap drop targeted the group');
    } finally {
        pointer.release();
    }
    await until(() => favoriteOrder()[0] !== FAVORITES[0], 'the gap drop did not reorder favorites');
    equal(favoriteOrder(), REORDERED, 'favorite order after gap drop next to the group');
    equal(stored(), [[EXISTING[0], EXISTING[1], APPENDED]], 'gap reorder changed group membership');
    console.log('Drag test: the native gap drop reordered favorites beside a collapsed group');

    await delay(250);
    await pointer.begin(icon(FAVORITES[0]), horizontal);
    try {
        pointer.move(...point(icon(FAVORITES[2]), horizontal, 0.9));
        const placeholder = await until(() => dash._dragPlaceholder?.mapped && dash._dragPlaceholder,
            'the trailing gap after hidden member slots did not show a native placeholder');
        await delay(230);
        pointer.move(...point(placeholder, horizontal));
        await delay(100);
    } finally {
        pointer.release();
    }
    await until(() => favoriteOrder().at(-1) === FAVORITES[0], 'trailing gap did not move the app to the end');
    equal(favoriteOrder(), TRAILING_REORDERED, 'favorite order after skipping hidden member slots');
    equal(stored(), [[EXISTING[0], EXISTING[1], APPENDED]], 'trailing gap changed group membership');
    console.log('Drag test: the trailing gap preserved the order of hidden group members');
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
        const phase = GLib.getenv('DOCKFOLD_TEST_PHASE');
        assert(['create', 'append', 'restart'].includes(phase), 'invalid drag test phase');
        const testDir = GLib.getenv('DOCKFOLD_TEST_DIR');
        assert(testDir?.startsWith('/tmp/dockfold-drag.') &&
            GLib.getenv('XDG_CONFIG_HOME') === `${testDir}/config` &&
            GLib.getenv('DCONF_PROFILE') === `${testDir}/dconf-profile`, 'expected isolated settings paths');
        assert(GLib.getenv('GSETTINGS_BACKEND') === (phase === 'create' ? 'memory' : 'dconf'),
            'unexpected test settings backend');
        const manager = Main.extensionManager;
        const extension = assert(manager.lookup(DOCKFOLD), 'missing packaged extension');
        const source = Gio.SettingsSchemaSource.new_from_directory(extension.dir.get_child('schemas').get_path(),
            Gio.SettingsSchemaSource.get_default(), false);
        const groups = new Gio.Settings({ settings_schema: source.lookup(SCHEMA, false) });
        const desktop = new Gio.Settings({ schema_id: 'org.gnome.shell' });
        const dockSettings = new Gio.Settings({ schema_id: 'org.gnome.shell.extensions.dash-to-dock' });
        const horizontal = GLib.getenv('DOCKFOLD_TEST_SIDE') === 'bottom';
        dockSettings.set_enum('dock-position', horizontal ? St.Side.BOTTOM : St.Side.LEFT);
        dockSettings.set_boolean('dock-fixed', true);
        dockSettings.set_boolean('show-trash', false);
        dockSettings.set_boolean('show-mounts', false);
        if (phase !== 'restart') {
            desktop.set_strv('favorite-apps', FAVORITES);
            groups.set_value('groups', new GLib.Variant('a(ssas)', phase === 'append' ? [EXISTING] : []));
        }
        manager.enableExtension(DOCK);
        const dash = await until(() => dockManager?.mainDock?.dash, 'Ubuntu Dock did not load');
        assert(dash._isHorizontal === horizontal, 'the dock did not use the requested orientation');
        const icon = id => dash.getAppIcons().find(icon => icon.app.get_id() === id);
        await until(() => FAVORITES.every(id => icon(id)?.mapped && icon(id)?.has_allocation()),
            'stock icons were not allocated');
        const nativeMotion = dash.handleDragOver;
        const nativeDrop = dash.acceptDrop;
        manager.enableExtension(DOCKFOLD);
        await until(() => dash.acceptDrop !== nativeDrop, 'DockFold did not attach to the dock');

        if (phase !== 'create') {
            if (phase === 'append') {
                await checkExistingGroup(dash, icon, groups, desktop, horizontal);
            } else {
                equal(groups.get_value('groups').deep_unpack(), [[EXISTING[0], EXISTING[1], APPENDED]],
                    'the added member did not survive a restart');
                equal(desktop.get_strv('favorite-apps'), TRAILING_REORDERED, 'favorite order did not survive a restart');
                await verifyGroupContents(dash, icon);
                console.log('Drag test: group membership and favorite order survived a fresh GNOME Shell');
            }
            manager.disableExtension(DOCKFOLD);
            assert(dash.handleDragOver === nativeMotion && dash.acceptDrop === nativeDrop,
                'native handlers were not restored');
            manager.disableExtension(DOCK);
            Gio.Settings.sync();
            return;
        }

        const pointer = new Pointer();
        const fromId = FAVORITES[0];
        const targetId = FAVORITES[2];
        const stored = () => groups.get_value('groups').deep_unpack();
        const highlighted = () => dash.getAppIcons().some(icon => icon.has_style_class_name('dockfold-drop-target'));
        await pointer.begin(icon(fromId), horizontal);
        try {
            pointer.move(...point(icon(targetId), horizontal));
            await until(() => icon(targetId).has_style_class_name('dockfold-drop-target'),
                'dragging onto the icon center did not show a group target');
        } finally {
            pointer.release();
        }
        await until(() => stored().length === 1, 'the center drop did not save one group');
        equal(stored()[0][2], [targetId, fromId], 'saved group membership');
        equal(desktop.get_strv('favorite-apps'), FAVORITES, 'favorites after center drop');
        await until(() => !highlighted() && dash._box.get_children().some(item =>
            item.get_children().some(actor => actor.name === 'dockfold-group')), 'group slot did not appear');
        console.log('Drag test: center drop saved a group without changing favorites');

        groups.set_value('groups', new GLib.Variant('a(ssas)', []));
        await until(() => FAVORITES.every(id => icon(id)?.mapped), 'stock icons did not return');
        await pointer.begin(icon(fromId), horizontal);
        try {
            pointer.move(...point(icon(targetId), horizontal));
            await until(highlighted, 'the cancel test did not enter a group target');
            cancelDrag();
            await until(() => !highlighted(), 'cancelling a drag left a group highlight');
        } finally {
            pointer.release();
        }
        equal(stored(), [], 'cancelled drag created a group');
        equal(desktop.get_strv('favorite-apps'), FAVORITES, 'cancelled drag moved favorites');
        console.log('Drag test: Escape cancelled a center drag without saving or reordering');
        await delay(300);

        await pointer.begin(icon(fromId), horizontal);
        try {
            pointer.move(...point(icon(FAVORITES[3]), horizontal, 0.1));
            const placeholder = await until(() => dash._dragPlaceholder?.mapped && dash._dragPlaceholder,
                'the icon edge did not produce the native reorder placeholder');
            await delay(230);
            const nativeOpacity = placeholder.child.opacity;
            pointer.move(...point(icon(targetId), horizontal));
            await until(highlighted, 'a drag did not switch from reorder to grouping');
            assert(dash._dragPlaceholder === placeholder && placeholder.child.opacity === 0,
                'switching to grouping did not hide the native cue without moving its slot');
            pointer.move(...point(placeholder, horizontal));
            await until(() => !highlighted(), 'the group cue did not clear on return to the gap');
            assert(dash._dragPlaceholder?.child.opacity === nativeOpacity,
                'the native reorder cue did not return');
        } finally {
            pointer.release();
        }
        await until(() => desktop.get_strv('favorite-apps')[0] !== fromId, 'the native gap drop did not reorder');
        equal(desktop.get_strv('favorite-apps'), [...FAVORITES.slice(1, 3), fromId, ...FAVORITES.slice(3)],
            'native favorite order after gap drop');
        equal(stored(), [], 'gap drop created a group');
        console.log('Drag test: gap drop reordered favorites without creating a group');

        manager.disableExtension(DOCKFOLD);
        assert(dash.handleDragOver === nativeMotion && dash.acceptDrop === nativeDrop, 'native handlers were not restored');
        manager.disableExtension(DOCK);
    }
}
