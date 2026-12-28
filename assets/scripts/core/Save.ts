export type Quality = 'low' | 'medium' | 'high';
export interface Preferences {
    sound: boolean;
    music: boolean;
    volume: number;
    quality: Quality;
}
export interface SaveData {
    daily?: { day: number; best: number };
    version: 1;
    unlocked: number;
    completed: number[];
    gallery: number[];
    preferences: Preferences;
}
export interface StoragePort {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
const KEY = 'colorsand-save';
const DEFAULT: Preferences = { sound: true, music: true, volume: .65, quality: 'high' };

export class Save {
    readonly data: SaveData;

    constructor(private readonly storage: StoragePort, private readonly max: number) {
        this.data = { version: 1, unlocked: 0, gallery: [], completed: [], preferences: { ...DEFAULT } };
        try {
            const raw = storage.getItem(KEY);
            if (!raw) {
                this.data.unlocked = this.clamp(Number(storage.getItem('colorsand-unlocked-v1')));
                for (let i = 0; i < max; i++) if (storage.getItem('colorsand-art-v1-' + i) === '1') this.win(i, false);
                return;
            }
            const old = JSON.parse(raw) as Partial<SaveData> | null;
            if (old?.version !== 1) return;
            this.data.unlocked = this.clamp(old.unlocked);
            this.data.completed = this.levels(old.completed);
            for (const i of this.data.completed) this.data.unlocked = Math.max(this.data.unlocked,this.clamp(i+1));
            this.data.gallery = this.levels(old.gallery);
            if (old.daily && Number.isSafeInteger(old.daily.day) && Number.isSafeInteger(old.daily.best) && old.daily.best >= 0) {
                this.data.daily = old.daily;
            }
            this.data.preferences = normalizePreferences(old.preferences);
        } catch {
            // The workshop remains playable when local storage is disabled or damaged.
        }
    }

    win(level: number, persist = true): void {
        if (level < 0 || level >= this.max || !Number.isInteger(level)) return;
        this.data.unlocked = Math.max(this.data.unlocked, this.clamp(level + 1));
        this.data.completed = this.levels([...this.data.completed, level]);
        this.data.gallery = this.levels([...this.data.gallery, level]);
        if (persist) this.persist();
    }

    recordDaily(day: number, score: number): void {
        const record = this.data.daily;
        if (record && (record.day > day || (record.day === day && record.best >= score))) return;
        this.data.daily = { day, best: score };
        this.persist();
    }

    update(options: Partial<Preferences>): void {
        this.data.preferences = normalizePreferences({ ...this.data.preferences, ...options });
        this.persist();
    }

    private clamp(n: unknown): number {
        return typeof n === 'number' && Number.isInteger(n) ? Math.max(0, Math.min(this.max - 1, n)) : 0;
    }

    private levels(ids: unknown): number[] {
        if (!Array.isArray(ids)) return [];
        return [...new Set(ids.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < this.max))].sort((a, b) => a - b);
    }

    private persist(): void {
        try { this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* Keep the session state in memory. */ }
    }
}

function normalizePreferences(value?: Partial<Preferences>): Preferences {
    return {
        sound: typeof value?.sound === 'boolean' ? value.sound : DEFAULT.sound,
        music: typeof value?.music === 'boolean' ? value.music : DEFAULT.music,
        volume: typeof value?.volume === 'number' && Number.isFinite(value.volume) ? Math.max(0, Math.min(1, value.volume)) : DEFAULT.volume,
        quality: value?.quality === 'low' || value?.quality === 'medium' || value?.quality === 'high' ? value.quality : DEFAULT.quality,
    };
}
