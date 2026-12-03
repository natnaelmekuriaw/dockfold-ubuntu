import type Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export interface AppGroup {
    id: string;
    name: string;
    appIds: readonly string[];
}

type StoredGroup = [id: string, name: string, appIds: string[]];
const GROUPS_KEY = 'groups';
const GROUPS_TYPE = 'a(ssas)';

function uniqueAppIds(appIds: readonly string[]): string[] {
    return [...new Set(appIds.filter(id => id.trim()))];
}

export class GroupSettings {
    constructor(private readonly settings: Gio.Settings) {}

    read(): AppGroup[] {
        return this.#validate(this.#readStored());
    }

    #validate(stored: readonly StoredGroup[]): AppGroup[] {
        const groups: AppGroup[] = [];
        const groupIds = new Set<string>();
        const assignedApps = new Set<string>();

        for (const [id, storedName, storedApps] of stored) {
            const name = storedName.trim();
            const appIds = uniqueAppIds(storedApps);
            if (!id.trim() || !name || appIds.length < 2 || groupIds.has(id) ||
                appIds.some(appId => assignedApps.has(appId)))
                continue;

            groups.push({ id, name, appIds });
            groupIds.add(id);
            for (const appId of appIds)
                assignedApps.add(appId);
        }

        return groups;
    }

    canAdd(appIds: readonly string[]): boolean {
        const members = uniqueAppIds(appIds);
        return this.settings.is_writable(GROUPS_KEY) && members.length >= 2 &&
            !this.read().some(group => group.appIds.some(id => members.includes(id)));
    }

    add(name: string, appIds: readonly string[]): boolean {
        const label = name.trim();
        const members = uniqueAppIds(appIds);
        if (!label || !this.canAdd(members))
            return false;

        const groups = this.#readStored();
        groups.push([GLib.uuid_string_random(), label, members]);
        return this.#write(groups);
    }

    remove(id: string): boolean {
        const groups = this.#readStored();
        const remaining = groups.filter(group => group[0] !== id);
        return remaining.length !== groups.length && this.#write(remaining);
    }

    rename(id: string, name: string): boolean {
        const label = name.trim();
        if (!label || !this.settings.is_writable(GROUPS_KEY))
            return false;

        const groups = this.#readStored();
        const matches = groups.flatMap(([groupId], index) => groupId === id ? [index] : []);
        if (matches.length !== 1 || !this.#validate(groups).some(group => group.id === id))
            return false;

        const index = matches[0];
        const [groupId, , appIds] = groups[index];
        groups[index] = [groupId, label, appIds];
        return this.#write(groups);
    }

    removeMember(groupId: string, appId: string): boolean {
        if (!appId.trim() || !this.settings.is_writable(GROUPS_KEY))
            return false;

        const groups = this.#readStored();
        const matches = groups.flatMap(([id], index) => id === groupId ? [index] : []);
        if (matches.length !== 1 || !this.#validate(groups).some(group => group.id === groupId))
            return false;

        const index = matches[0];
        const [id, name, appIds] = groups[index];
        if (!appIds.includes(appId))
            return false;

        const remaining = appIds.filter(id => id !== appId);
        if (remaining.length < 2)
            groups.splice(index, 1);
        else
            groups[index] = [id, name, remaining];
        return this.#write(groups);
    }

    moveMember(groupId: string, appId: string, direction: -1 | 1): boolean {
        if (!this.settings.is_writable(GROUPS_KEY))
            return false;

        const groups = this.#readStored();
        const matches = groups.flatMap(([id], index) => id === groupId ? [index] : []);
        if (matches.length !== 1 || !this.#validate(groups).some(group => group.id === groupId))
            return false;

        const index = matches[0];
        const [id, name, appIds] = groups[index];
        const appIndex = appIds.indexOf(appId);
        const nextIndex = appIndex + direction;
        if (appIndex === -1 || nextIndex < 0 || nextIndex >= appIds.length)
            return false;

        [appIds[appIndex], appIds[nextIndex]] = [appIds[nextIndex], appIds[appIndex]];
        groups[index] = [id, name, appIds];
        return this.#write(groups);
    }

    canAppend(groupId: string, appId: string): boolean {
        return this.#appendIndex(this.#readStored(), groupId, appId) !== -1;
    }

    append(groupId: string, appId: string): boolean {
        const stored = this.#readStored();
        const index = this.#appendIndex(stored, groupId, appId);
        if (index === -1)
            return false;

        const [id, name, members] = stored[index];
        stored[index] = [id, name, [...members, appId]];
        return this.#write(stored);
    }

    #appendIndex(stored: readonly StoredGroup[], groupId: string, appId: string): number {
        if (!appId.trim() || !this.settings.is_writable(GROUPS_KEY))
            return -1;

        const groups = this.#validate(stored);
        if (!groups.some(group => group.id === groupId) ||
            stored.some(group => group[2].includes(appId)))
            return -1;

        // The selected row must identify exactly one saved group.
        const index = stored.findIndex(group => group[0] === groupId);
        return stored.findIndex((group, position) => position > index && group[0] === groupId) === -1 ? index : -1;
    }

    connectChanged(callback: () => void): number {
        return this.settings.connect(`changed::${GROUPS_KEY}`, callback);
    }

    disconnect(signalId: number): void {
        this.settings.disconnect(signalId);
    }

    #readStored(): StoredGroup[] {
        return this.settings.get_value(GROUPS_KEY).deep_unpack<StoredGroup[]>();
    }

    #write(groups: StoredGroup[]): boolean {
        return this.settings.set_value(GROUPS_KEY, new GLib.Variant(GROUPS_TYPE, groups));
    }
}
