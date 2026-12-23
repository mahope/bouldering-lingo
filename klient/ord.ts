/** Søgning og filter på ordlisten, som allerede står færdig på siden, og fremgangen på kategorierne. */
import { PROGRESS_KEY, read } from './lager.ts';
import { track } from './statistik.ts';

/** Små bogstaver uden accenter, så "arete" finder "Arête". */
export function normalize(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function initTerms(): void {
    const finder = document.getElementById('finder');
    const input = document.querySelector<HTMLInputElement>('#search');
    const found = document.getElementById('found');
    const none = document.getElementById('none');
    if (!finder || !input || !found || !none) return;
    const lang = document.documentElement.lang;
    const buttons = [...finder.querySelectorAll<HTMLButtonElement>('button[data-category]')];
    const items = [...document.querySelectorAll<HTMLElement>('#dictionary > li')].map((li) => ({
        li,
        category: li.dataset['category'] ?? '',
        // Kategorien er med på hvert ord som tekst, men den har sin egen knap og skal ikke give fund i søgningen.
        text: normalize(`${li.dataset['names'] ?? ''} ${[...li.children].filter((c) => !c.matches('.kind')).map((c) => c.textContent).join(' ')}`),
    }));
    let category = 'all';
    let timer = 0;

    const render = (): number => {
        const q = normalize(input.value.trim());
        let shown = 0;
        for (const it of items) {
            const match = (category === 'all' || it.category === category) && it.text.includes(q);
            it.li.hidden = !match;
            if (match) shown++;
        }
        found.textContent = shown === 1 ? finder.dataset['one'] ?? '' : (finder.dataset['many'] ?? '').replace('{n}', String(shown));
        none.hidden = shown > 0;
        return shown;
    };
    const choose = (next: string): void => {
        category = next;
        for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset['category'] === next));
        render();
    };
    for (const b of buttons) {
        b.addEventListener('click', () => {
            choose(b.dataset['category'] ?? 'all');
            track('Filter', { category, lang, page: 'terms' });
        });
    }
    input.addEventListener('input', () => {
        const shown = render();
        clearTimeout(timer);
        // Kun om søgningen gav noget. Det, der bliver skrevet, sendes aldrig.
        if (input.value.trim().length >= 2) timer = window.setTimeout(() => track('Search', { page: 'terms', lang, results: shown > 0 ? 'some' : 'none' }), 1200);
    });
    const wanted = new URLSearchParams(location.search).get('category');
    if (wanted && buttons.some((b) => b.dataset['category'] === wanted)) choose(wanted);
    // Går man tilbage til siden, har browseren måske gemt det, der stod i feltet.
    else if (input.value) render();
}

/** Fra kasse 4 har man kunnet ordet på flere forskellige dage, og så er det lært. */
const LEARNED_BOX = 4;

export interface Progress { seen: number; learned: number; total: number }

/** Læser den gemte fremgang for ordene i `ids`. Er det gemte ikke til at læse, er der ingen fremgang. */
export function progress(saved: string | null, ids: readonly string[]): Progress {
    let cards: Record<string, { box?: number } | undefined> = {};
    try { cards = (JSON.parse(saved ?? 'null') as { cards?: typeof cards } | null)?.cards ?? {}; } catch { /* ingen fremgang */ }
    const seen = ids.map((id) => cards[id]).filter((c) => c !== undefined);
    return { seen: seen.length, learned: seen.filter((c) => (c.box ?? 0) >= LEARNED_BOX).length, total: ids.length };
}

export function initCategories(): void {
    const saved = read(PROGRESS_KEY);
    if (!saved) return;
    for (const li of document.querySelectorAll<HTMLElement>('.shelves > li[data-ids]')) {
        const box = li.querySelector<HTMLElement>('.learned');
        const bar = box?.querySelector('progress');
        const text = box?.querySelector('p');
        const p = progress(saved, (li.dataset['ids'] ?? '').split(' '));
        if (!box || !bar || !text || p.seen === 0) continue;
        bar.max = p.total;
        bar.value = p.learned;
        text.textContent = (text.dataset['text'] ?? '').replace('{learned}', String(p.learned)).replace('{total}', String(p.total));
        box.hidden = false;
    }
}
