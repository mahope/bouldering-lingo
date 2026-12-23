/** Søgning og filter på lister, som allerede står færdige på siden: ordlisten, landene og hallerne. */
import { track, type Events } from './statistik.ts';

/** Bliver sendt på `document`, når listen er filtreret. Kortet viser så de samme haller. */
export const FILTERED = 'bl:filtered';

/** Små bogstaver uden accenter, så "arete" finder "Arête". */
export function normalize(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function initFinder(): void {
    const finder = document.getElementById('finder');
    const found = document.getElementById('found');
    const none = document.getElementById('none');
    if (!finder || !found || !none) return;
    // En bys side har kun filtre.
    const input = finder.querySelector<HTMLInputElement>('#search');
    const page = finder.dataset['page'] as Events['Filter']['page'];
    const lang = document.documentElement.lang;
    const buttons = [...finder.querySelectorAll<HTMLButtonElement>('button[data-category]')];
    // Bygges først, når nogen søger eller filtrerer: et stort land har over 700 haller, og de fleste vil bare læse.
    const read = () => [...document.querySelectorAll<HTMLElement>('[data-find] > li')].map((li) => ({
        li,
        categories: (li.dataset['category'] ?? '').split(' '),
        // Kategorien står på hvert punkt som tekst, men den har sin egen knap og skal ikke give fund i søgningen. Det samme
        // gælder links til andre sider.
        text: normalize(`${li.dataset['names'] ?? ''} ${[...li.children].filter((c) => !c.matches('.kind, .links')).map((c) => c.textContent).join(' ')}`),
    }));
    let items: ReturnType<typeof read> | null = null;
    let sections: HTMLElement[] = [];
    let category = 'all';
    let timer = 0;

    const render = (): number => {
        const q = normalize(input?.value.trim() ?? '');
        let shown = 0;
        if (!items) {
            items = read();
            sections = [...document.querySelectorAll<HTMLElement>('section:has(> [data-find])')];
        }
        for (const it of items) {
            const match = (category === 'all' || it.categories.includes(category)) && it.text.includes(q);
            it.li.hidden = !match;
            if (match) shown++;
        }
        for (const s of sections) s.hidden = !s.querySelector('[data-find] > li:not([hidden])');
        none.hidden = shown > 0;
        const count = shown === 1 ? finder.dataset['one'] : finder.dataset['many'];
        // Uden et antal på siden får en skærmlæser kun at vide, når der ikke er noget.
        found.textContent = count ? count.replace('{n}', shown.toLocaleString(lang)) : shown > 0 ? '' : none.textContent;
        document.dispatchEvent(new Event(FILTERED));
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
            track('Filter', { category, lang, page });
        });
    }
    input?.addEventListener('input', () => {
        const shown = render();
        clearTimeout(timer);
        // Kun om søgningen gav noget. Det, der bliver skrevet, sendes aldrig.
        if (input.value.trim().length >= 2) timer = window.setTimeout(() => track('Search', { page, lang, results: shown > 0 ? 'some' : 'none' }), 1200);
    });
    const wanted = new URLSearchParams(location.search).get('category');
    if (wanted && buttons.some((b) => b.dataset['category'] === wanted)) choose(wanted);
    // Går man tilbage til siden, har browseren måske gemt det, der stod i feltet.
    else if (input?.value) render();
}
