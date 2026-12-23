/** Læser og gemmer i browseren. I privat tilstand kan lageret være lukket, og så virker siden bare uden at huske noget. */
export const THEME_KEY = 'bouldering-lingo-theme';
export const LANG_KEY = 'bouldering-lingo-lang';
export const PROGRESS_KEY = 'bouldering-lingo-progress-v1';

export function read(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}
export function store(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* fuldt eller lukket lager */ }
}
