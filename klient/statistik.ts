/**
 * Besøgsstatistik med Umami på egen server, uden cookies. En hændelse må kun sende værdier fra en fast liste: aldrig det,
 * nogen skriver, og aldrig hvilket ord det gælder.
 */
type Value = string | number;
interface Payload { url: string; referrer?: string; name?: string; [key: string]: unknown }
declare global {
    interface Window {
        umami?: { track(name: string, props: Record<string, Value>): void };
        umamiBeforeSend?: (type: string, payload: Payload) => Payload | false;
    }
}

type Practice = { category: string; level: 'all' | '1' | '2' | '3'; direction: 'term' | 'meaning'; lang: string; mode: 'review' | 'practice' | 'daily' };
export interface Events {
    Filter: { category: string; lang: string; page: 'terms' | 'gyms' };
    Search: { page: 'terms' | 'gyms'; lang: string; results: 'some' | 'none' };
    /** Kun hvordan det gik. Positionen er aldrig med. */
    NearMe: { result: 'found' | 'none' | 'failed' | 'denied'; lang: string };
    /** Hvilken tabel, aldrig hvilken grad. */
    Grade: { category: 'boulder' | 'route'; lang: string };
    /** Aldrig tallene eller resultatet. */
    ApeIndex: { action: 'calculate' | 'share'; unit: 'cm' | 'in'; lang: string };
    /** Sætningen på et ords side, men aldrig hvilket ord. */
    Share: { action: 'share' | 'copy'; lang: string };
    /** Et svar på et kort: ordets nye kasse, men aldrig hvilket ord. */
    Flashcard: { action: 'knew' | 'again'; box: '1' | '2' | '3' | '4' | '5' } & Practice;
    'Flashcards Done': Practice;
    /** Resultatet i fire trin, aldrig det præcise tal. */
    Quiz: { action: 'start' | 'complete'; category: string; lang: string; score_band?: '0-49' | '50-79' | '80-99' | '100' };
    Category: { category: string; lang: string; page: 'flashcards' };
    'Progress Reset': { lang: string };
    'Outbound Link: Click': { url: string };
}

/**
 * Renser adressen, før Umami sender den: kun `utm_*` og `ref` bliver, og henvisningen bliver til en sti. Umami melder også en
 * sidevisning ved hver `replaceState`, så den samme adresse tælles kun én gang i træk.
 */
export function cleaner(origin: string): (type: string, payload: Payload) => Payload | false {
    let last: string | null = null;
    return (_type, payload) => {
        try {
            const url = new URL(payload.url, origin);
            const keep = new URLSearchParams();
            url.searchParams.forEach((v, k) => { if (/^utm_/i.test(k) || k.toLowerCase() === 'ref') keep.set(k, v); });
            const query = keep.toString();
            payload.url = url.pathname + (query ? `?${query}` : '');
        } catch { return false; }
        if (payload.referrer) {
            try {
                const from = new URL(payload.referrer, origin);
                payload.referrer = from.origin === origin ? from.pathname : from.origin + from.pathname;
            } catch { delete payload.referrer; }
        }
        if (!payload.name) {
            if (payload.url === last) return false;
            last = payload.url;
        }
        return payload;
    };
}

/** Umami har ingen kø, så et kald, der kommer for tidligt, prøves igen i op til 15 sekunder. Statistik må aldrig vælte siden. */
export function track<N extends keyof Events>(name: N, props: Events[N]): void {
    const start = Date.now();
    const attempt = (): void => {
        try {
            if (window.umami) window.umami.track(name, props);
            else if (Date.now() - start < 15000) setTimeout(attempt, 250);
        } catch { /* se ovenfor */ }
    };
    attempt();
}

/** Adressen på et link ud af siden, uden `?` og `#`: der kan stå koordinater. `null`, hvis linket bliver på siden. */
export function outbound(href: string, here: string): string | null {
    try {
        const url = new URL(href, here);
        return /^https?:$/.test(url.protocol) && url.host !== new URL(here).host ? url.origin + url.pathname : null;
    } catch { return null; }
}

export function initStatistics(): void {
    window.umamiBeforeSend = cleaner(location.origin);
    const click = (e: MouseEvent): void => {
        // `auxclick` kommer også ved højreklik, som ikke åbner noget.
        if (e.type === 'auxclick' && e.button !== 1) return;
        const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
        const url = link && outbound(link.href, location.href);
        if (url) track('Outbound Link: Click', { url });
    };
    document.addEventListener('click', click, true);
    document.addEventListener('auxclick', click, true);
}
