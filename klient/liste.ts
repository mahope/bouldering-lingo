/** Søgning og filter på lister, som allerede står færdige på siden: ordlisten, landene og hallerne. */
import { track, type Events } from './statistik.ts';
import { initChoice } from './valg.ts';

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
    // Bygges først, når nogen søger eller filtrerer: et stort land har over 400 haller, og de fleste vil bare læse.
    const read = () => [...document.querySelectorAll<HTMLElement>('[data-find] > li')].map((li) => ({
        li,
        categories: (li.dataset['category'] ?? '').split(' '),
        // Kategorien står på hvert punkt som tekst, men den har sin egen knap og skal ikke give fund i søgningen. Det samme
        // gælder links til andre sider.
        text: normalize(`${li.dataset['names'] ?? ''} ${[...li.children].filter((c) => !c.matches('.kind, .links')).map((c) => c.textContent).join(' ')}`),
    }));
    let items: ReturnType<typeof read> | null = null;
    let sections: HTMLElement[] = [];
    let timer = 0;

    const render = (): number => {
        const q = normalize(input?.value.trim() ?? '');
        let shown = 0;
        if (!items) {
            items = read();
            sections = [...document.querySelectorAll<HTMLElement>('section:has(> [data-find])')];
        }
        const { category } = choice;
        const matches = items.filter((it) => {
            it.li.hidden = true;
            return it.text.includes(q);
        });
        for (const it of matches) {
            if (category !== 'all' && !it.categories.includes(category)) continue;
            it.li.hidden = false;
            shown++;
        }
        // Tallet på en knap er det, den giver sammen med søgningen.
        choice.count(matches.map((it) => it.categories));
        for (const s of sections) {
            const n = s.querySelectorAll('[data-find] > li:not([hidden])').length;
            s.hidden = n === 0;
            // Byens antal står i overskriften. Verdensdelene har h3, og deres tal er haller og ikke punkter på listen.
            const count = s.querySelector('h2 > span');
            if (count) count.textContent = `(${n.toLocaleString(lang)})`;
        }
        none.hidden = shown > 0;
        const count = shown === 1 ? finder.dataset['one'] : finder.dataset['many'];
        // Uden et antal på siden får en skærmlæser kun at vide, når der ikke er noget.
        found.textContent = count ? count.replace('{n}', shown.toLocaleString(lang)) : shown > 0 ? '' : none.textContent;
        document.dispatchEvent(new Event(FILTERED));
        return shown;
    };
    const choice = initChoice(finder, () => {
        render();
        track('Filter', { category: choice.category, lang, page });
    });
    none.querySelector('button')?.addEventListener('click', () => {
        if (input) input.value = '';
        choice.choose('all');
        render();
        // Knappen er væk nu, så fokus flyttes til søgningen eller filtrene i stedet for at forsvinde.
        (input ?? finder.querySelector('button'))?.focus();
    });
    input?.addEventListener('input', () => {
        const shown = render();
        clearTimeout(timer);
        // Kun om søgningen gav noget. Det, der bliver skrevet, sendes aldrig.
        if (input.value.trim().length >= 2) timer = window.setTimeout(() => track('Search', { page, lang, results: shown > 0 ? 'some' : 'none' }), 1200);
    });
    const wanted = new URLSearchParams(location.search).get('category');
    // Går man tilbage til siden, har browseren måske gemt det, der stod i feltet.
    if ((wanted && choice.choose(wanted)) || input?.value) render();
}
