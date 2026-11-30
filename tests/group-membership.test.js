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

if (GLib.getenv('GSETTINGS_BACKEND') !== 'memory')
    throw new Error('The membership test requires isolated in-memory settings');
verifyAppend();
verifyRejection();
print('Saved group membership checks passed');
