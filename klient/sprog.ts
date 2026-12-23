/** Husker det sprog, man selv vælger, og foreslår én gang et sprog, der passer bedre til browseren. */
import { LANG_KEY, read, store } from './lager.ts';

interface Strings { suggest: string; switchTo: string; dismiss: string }

/** Norske læsere får dansk: det er det nærmeste af sidens sprog. */
const ALIASES: Record<string, string> = { nb: 'da', nn: 'da', no: 'da' };

/** Det første sprog i `preferences`, som siden findes på. `null`, hvis man allerede læser et sprog, man foretrækker. */
export function pickLanguage(preferences: readonly string[], current: string, available: readonly string[]): string | null {
    for (const p of preferences) {
        const base = p.toLowerCase().split('-')[0] ?? '';
        const code = ALIASES[base] ?? base;
        if (code === current) return null;
        if (available.includes(code)) return code;
    }
    return null;
}

export function initLanguage(): void {
    const current = document.documentElement.lang;
    for (const a of document.querySelectorAll<HTMLAnchorElement>('a[hreflang]')) a.addEventListener('click', () => store(LANG_KEY, a.hreflang));
    if (read(LANG_KEY)) return;
    const data = document.getElementById('lang-data')?.textContent;
    const top = document.querySelector('.top');
    if (!data || !top) return;
    const strings = JSON.parse(data) as Record<string, Strings>;
    const links = new Map<string, string>();
    // Fra menuen og ikke fra <head>: en halside, som Google ikke må vise, har ingen hreflang dér, men findes på alle sprog.
    for (const a of document.querySelectorAll<HTMLAnchorElement>('.languages a[hreflang]')) links.set(a.hreflang, a.pathname);
    const target = pickLanguage(navigator.languages, current, [...links.keys()]);
    const text = target && strings[target];
    const href = target && links.get(target);
    if (!target || !text || !href) {
        store(LANG_KEY, current);
        return;
    }
    const box = document.createElement('div');
    box.className = 'suggest';
    box.lang = target;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', text.suggest);
    const p = document.createElement('p');
    p.textContent = text.suggest;
    const go = document.createElement('a');
    go.className = 'button go';
    go.href = href;
    go.hreflang = target;
    go.textContent = text.switchTo;
    go.addEventListener('click', () => store(LANG_KEY, target));
    const no = document.createElement('button');
    no.className = 'button';
    no.type = 'button';
    no.textContent = text.dismiss;
    no.addEventListener('click', () => {
        store(LANG_KEY, current);
        box.remove();
        // Knappen med fokus er væk, så fokus flyttes til toppen i stedet for at forsvinde.
        document.querySelector<HTMLElement>('.logo')?.focus();
    });
    box.append(p, go, no);
    top.after(box);
}
