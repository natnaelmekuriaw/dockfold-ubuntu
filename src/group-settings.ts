import type Gio from 'gi://Gio';

export interface AppGroup {
    id: string;
    name: string;
    appIds: readonly string[];
}

type StoredGroup = [id: string, name: string, appIds: string[]];
const GROUPS_KEY = 'groups';

export class GroupSettings {
    constructor(private readonly settings: Gio.Settings) {}

    read(): AppGroup[] {
        return this.#readStored().map(([id, name, appIds]) => ({ id, name, appIds }));
    }

    #readStored(): StoredGroup[] {
        return this.settings.get_value(GROUPS_KEY).deep_unpack<StoredGroup[]>();
    }
}
