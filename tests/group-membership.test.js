import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { GroupSettings } from '../dist/group-settings.js';

const settings = new Gio.Settings({ schema_id: 'org.gnome.shell.extensions.dockfold' });
const groups = new GroupSettings(settings);
const tools = ['tools', 'Tools', ['terminal.desktop', 'editor.desktop']];
const social = ['social', 'Social', ['mail.desktop', 'chat.desktop']];
const reader = 'reader.desktop';

function equal(actual, expected, message) {
    if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw new Error(`${message}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

function setup(rows = [tools, social]) {
    settings.set_value('groups', new GLib.Variant('a(ssas)', rows));
}

function stored() {
    return settings.get_value('groups').deep_unpack();
}

function verifyAppend() {
    setup();
    equal(groups.canAppend('tools', reader), true, 'available app should be eligible');
    equal(groups.append('tools', reader), true, 'valid append should succeed');
    equal(stored(), [[tools[0], tools[1], [...tools[2], reader]], social], 'append should retain group identity and order');
}

function verifyRejection() {
    setup();
    for (const [id, app] of [['missing', reader], ['tools', ' '], ['tools', tools[2][0]], ['tools', social[2][1]]]) {
        equal(groups.canAppend(id, app), false, 'unavailable app or group should be ineligible');
        equal(groups.append(id, app), false, 'unavailable app or group should be rejected');
    }
    equal(stored(), [tools, social], 'rejected append should leave all groups unchanged');
}

function verifyInvalidRows() {
    const incomplete = ['orphan', 'Orphan', [reader]];
    const ambiguous = [tools[0], 'Other Tools', ['camera.desktop', 'photos.desktop']];
    setup([tools, incomplete, ambiguous]);
    equal(groups.append('orphan', 'map.desktop'), false, 'an invalid group should not be repaired by a drag');
    equal(groups.append('tools', 'map.desktop'), false, 'an ambiguous group ID should not be updated');
    equal(stored(), [tools, incomplete, ambiguous], 'rejection should preserve unreadable records');
    setup([tools, incomplete]);
    equal(groups.append('tools', reader), false, 'raw membership should not be duplicated');
    equal(groups.append('tools', 'map.desktop'), true, 'unrelated invalid data should not block an append');
    equal(stored()[1], incomplete, 'append should preserve unrelated raw data');
}

if (GLib.getenv('GSETTINGS_BACKEND') !== 'memory')
    throw new Error('The membership test requires isolated in-memory settings');
verifyAppend();
verifyRejection();
verifyInvalidRows();
print('Saved group membership checks passed');
