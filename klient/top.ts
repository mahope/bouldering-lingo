/** Toppen af siden: tema, menu og sprogvælger. */
import { store, THEME_KEY } from './lager.ts';

export function initTheme(): void {
    const button = document.querySelector<HTMLButtonElement>('.theme');
    if (!button) return;
    const root = document.documentElement;
    const system = matchMedia('(prefers-color-scheme: dark)');
    const dark = (): boolean => (root.dataset['theme'] ?? (system.matches ? 'dark' : 'light')) === 'dark';
    const sync = (): void => button.setAttribute('aria-pressed', String(dark()));
    sync();
    button.addEventListener('click', () => {
        const next = dark() ? 'light' : 'dark';
        root.dataset['theme'] = next;
        store(THEME_KEY, next);
        sync();
    });
    system.addEventListener('change', sync);
}

/** Lukker ved Escape og ved tryk udenfor. Escape giver fokus tilbage til knappen, der åbnede. */
function closable(area: Element, button: HTMLElement, isOpen: () => boolean, close: () => void): void {
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !isOpen()) return;
        close();
        button.focus();
    });
    document.addEventListener('click', (e) => {
        if (isOpen() && e.target instanceof Node && !area.contains(e.target)) close();
    });
    // Går man videre med Tab, må menuen ikke blive stående oven på det, der har fokus.
    area.addEventListener('focusout', (e) => {
        const to = (e as FocusEvent).relatedTarget;
        if (isOpen() && to instanceof Node && !area.contains(to)) close();
    });
}

export function initMenu(): void {
    const menu = document.querySelector('.menu');
    const button = menu?.querySelector<HTMLButtonElement>('.menu-button');
    if (menu && button) {
        const isOpen = (): boolean => button.getAttribute('aria-expanded') === 'true';
        const set = (open: boolean): void => button.setAttribute('aria-expanded', String(open));
        button.addEventListener('click', () => set(!isOpen()));
        closable(menu, button, isOpen, () => set(false));
    }
    const languages = document.querySelector<HTMLDetailsElement>('.languages');
    const summary = languages?.querySelector('summary');
    if (languages && summary) closable(languages, summary, () => languages.open, () => { languages.open = false; });
}
