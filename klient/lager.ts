/** Læser og gemmer i browseren. I privat tilstand kan lageret være lukket, og så virker siden bare uden at huske noget. */
export const THEME_KEY = 'bouldering-lingo-theme';
export const LANG_KEY = 'bouldering-lingo-lang';

export function read(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}
export function store(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* fuldt eller lukket lager */ }
}

export type Saver = Pick<Storage, 'getItem' | 'setItem'>;
/** Browserens lager. Er det lukket, kaster selve opslaget, og så er der ikke noget. */
export function browserStorage(): Saver | null {
    try { return localStorage; } catch { return null; }
}

/**
 * Én post i lageret. Den læses hver gang, så to åbne faner ikke overskriver hinandens svar. Kan der ikke gemmes, gælder
 * hukommelsen resten af besøget, eller til en anden fane får gemt noget nyere. `parse` svarer `null` på det, der ikke kan
 * bruges.
 */
export function record<T>(storage: Saver | null, key: string, parse: (raw: unknown) => T | null, empty: () => T): { load(): T; save(value: T): void } {
    let memory: T | null = null;
    let unsaved = false;
    /** Det, der stod i lageret, da der ikke kunne gemmes. */
    let outdated: string | null = null;
    const stored = (): string | null => {
        try { return storage?.getItem(key) ?? null; } catch { return null; }
    };
    return {
        load() {
            const text = stored();
            if (unsaved && memory && text === outdated) return memory;
            let value: T | null = null;
            try { value = parse(JSON.parse(text ?? 'null')); } catch { /* beskadiget */ }
            return value ?? memory ?? empty();
        },
        save(value) {
            memory = value;
            try {
                storage?.setItem(key, JSON.stringify(value));
                unsaved = !storage;
            } catch { unsaved = true; }
            if (unsaved) outdated = stored();
        },
    };
}
