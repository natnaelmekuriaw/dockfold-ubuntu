import type Gio from 'gi://Gio';

export interface AppGroup {
    id: string;
    name: string;
    appIds: readonly string[];
}

type StoredGroup = [id: string, name: string, appIds: string[]];
const GROUPS_KEY = 'groups';

function uniqueAppIds(appIds: readonly string[]): string[] {
    return [...new Set(appIds.filter(id => id.trim()))];
}

export class GroupSettings {
    constructor(private readonly settings: Gio.Settings) {}

    read(): AppGroup[] {
        const groups: AppGroup[] = [];
        const groupIds = new Set<string>();
        const assignedApps = new Set<string>();

        for (const [id, storedName, storedApps] of this.#readStored()) {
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

    #readStored(): StoredGroup[] {
        return this.settings.get_value(GROUPS_KEY).deep_unpack<StoredGroup[]>();
    }
}
