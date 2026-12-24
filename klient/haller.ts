/**
 * Kortet på halsiderne og "nær mig". Listen på siden er færdig uden denne fil.
 *
 * På et lands og en bys side læses hallerne i listen, så kortet og listen altid er enige. Verdenskortet viser landene.
 * Positionen bruges kun til at regne afstande her i browseren. Den gemmes ikke, sendes ikke og gives ikke til kortet, for
 * kortet henter billeder af det, det viser.
 */
import { boxDistance, distanceKm, type Box, type Point } from './afstand.ts';
import { createMap, loadMap, type GymMap, type MapFiles, type Place } from './kort.ts';
import { FILTERED } from './liste.ts';
import { track } from './statistik.ts';
import { fill } from './tekst.ts';
import { initChoice } from './valg.ts';

type Kind = 'boulder' | 'rope' | 'both' | 'unknown';
interface Country { cc: string; n: number; lat: number; lng: number; bbox: Box; name: string; url: string; geo: string }
interface Page {
    map: MapFiles;
    mapUnavailable: string;
    mapGroup: string;
    labels?: Record<Kind, string>;
    words?: Record<string, string>;
    nearKm?: number;
    countries?: Country[];
}
/** De filtre, en hal hører under. De samme som `Kind.filters` i `halsider.blood`. */
const FILTERS: Record<Kind, readonly string[]> = { boulder: ['boulder'], rope: ['rope'], both: ['boulder', 'rope', 'both'], unknown: ['unknown'] };
interface Feature { geometry: { coordinates: [number, number] }; properties: { name: string; city: string | null; type: Kind; website: string } }

const lang = document.documentElement.lang;

function make(tag: string, className: string, ...content: (Node | string)[]): HTMLElement {
    const node = document.createElement(tag);
    if (className) node.className = className;
    for (const c of content) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}
function link(href: string, text: string, rel = 'noopener'): HTMLAnchorElement {
    const a = make('a', '', text) as HTMLAnchorElement;
    a.href = href;
    a.rel = rel;
    return a;
}

/** Hallerne i listen. Stedet på kortet står i linket til rutevejledningen. */
function listed(): Place[] {
    return [...document.querySelectorAll<HTMLElement>('[data-find] > li')].flatMap((li) => {
        const name = li.querySelector('h3')?.textContent ?? '';
        const kind = /kind-(\w+)/.exec(li.querySelector('.kind')?.className ?? '')?.[1] ?? 'unknown';
        const to = new URL(li.querySelector<HTMLAnchorElement>('.links a')?.href ?? '', location.href).searchParams.get('to');
        const [lat, lng] = (to ?? '').split(',').map(Number);
        return lat === undefined || lng === undefined ? [] : [{ li, name, kind, lat, lng }];
    });
}

/** Et punkt på listen over de nærmeste haller, bygget som punkterne på de andre halsider. */
function nearest(f: Feature, km: number, page: Page): Place {
    const { name, city, type, website } = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    const words = page.words ?? {};
    const away = fill(words['km'], { km: new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(km) });
    const report = link(`https://www.openstreetmap.org/note/new?lat=${lat}&lon=${lng}#map=19/${lat}/${lng}`, words['reportError'] ?? '', 'noopener nofollow');
    report.setAttribute('aria-label', fill(words['reportErrorLabel'], { name }));
    const li = make('li', '',
        make('h3', '', link(website, name)),
        make('p', '', [city, away].filter(Boolean).join(', ')),
        make('p', `kind kind-${type}`, page.labels?.[type] ?? ''),
        make('p', 'links', link(`https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`, words['directions'] ?? ''), ' ', report));
    return { li, name, kind: type, lat, lng };
}

/** Knappen "nær mig". `show` får de haller, kortet skal vise, eller `null`, når der ingen er. */
function initNear(page: Page, show: (places: Place[] | null) => void): void {
    const button = document.getElementById('nearMe');
    const status = document.getElementById('nearStatus');
    const results = document.getElementById('nearResults');
    const list = document.getElementById('nearList');
    const count = document.getElementById('nearCount');
    const none = document.getElementById('nearNone');
    if (!button || !status || !results || !list || !count || !none) return;
    if (!('geolocation' in navigator)) { button.hidden = true; return; }
    const { words = {}, countries = [], nearKm = 0 } = page;
    let latest = 0;
    /** Alle haller inden for `nearKm`, den nærmeste først. Kun afstanden er gemt her, ikke positionen. */
    let near: { f: Feature; km: number }[] = [];
    const number = (n: number): string => new Intl.NumberFormat(lang).format(n);

    /** Viser de nærmeste af den valgte type. */
    const list10 = (): void => {
        const { category } = choice;
        const found = near.filter(({ f }) => category === 'all' || FILTERS[f.properties.type].includes(category));
        const places = found.slice(0, 10).map(({ f, km }) => nearest(f, km, page));
        list.textContent = '';
        for (const p of places) if (p.li) list.appendChild(p.li);
        choice.count(near.map(({ f }) => FILTERS[f.properties.type]));
        none.hidden = places.length > 0;
        count.textContent = found.length > places.length
            ? fill(words['nearCount'], { shown: number(places.length), n: number(found.length), km: String(nearKm) })
            : fill(found.length === 1 ? words['countLabelOne'] : words['countLabel'], { n: number(found.length) });
        show(places);
    };
    const choice = initChoice(results, () => {
        list10();
        track('Filter', { category: choice.category, lang, page: 'gyms' });
    });
    none.querySelector('button')?.addEventListener('click', () => {
        choice.choose('all');
        list10();
        results.querySelector('button')?.focus();
    });

    const say = (result: 'none' | 'failed' | 'denied', text: string | undefined): void => {
        status.textContent = fill(text, { km: String(nearKm) });
        track('NearMe', { result, lang });
    };
    const find = async (here: Point): Promise<typeof near> => {
        const files = countries.filter((c) => boxDistance(here, c.bbox) <= nearKm).map(async (c) => {
            const r = await fetch(c.geo);
            if (!r.ok) throw new Error(`${c.geo}: ${r.status}`);
            return (await r.json() as { features: Feature[] }).features;
        });
        const all = (await Promise.all(files)).flat();
        return all.map((f) => ({ f, km: distanceKm(here, { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }) }))
            .filter((x) => x.km <= nearKm).sort((a, b) => a.km - b.km);
    };
    button.addEventListener('click', () => {
        // Kun det seneste tryk må skrive på siden.
        const mine = ++latest;
        const current = (): boolean => mine === latest;
        list.textContent = '';
        results.hidden = true;
        choice.choose('all');
        show(null);
        status.textContent = words['nearMeLoading'] ?? '';
        const done = (found: typeof near): void => {
            if (!current()) return;
            if (!found.length) return say('none', words['nearMeNone']);
            near = found;
            status.textContent = '';
            results.hidden = false;
            list10();
            track('NearMe', { result: 'found', lang });
        };
        navigator.geolocation.getCurrentPosition((p) => {
            find({ lat: p.coords.latitude, lng: p.coords.longitude }).then(done).catch(() => { if (current()) say('failed', words['nearMeFailed']); });
        }, () => { if (current()) say('denied', words['nearMeDenied']); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
}

/** Lader browseren nå det, der venter, før resten. */
const rest = (): Promise<void> => new Promise((done) => { setTimeout(done); });

function init(): void {
    const data = document.getElementById('page-data')?.textContent;
    const holder = document.getElementById('gymMap');
    if (!data || !holder) return;
    const page = JSON.parse(data) as Page;
    const { countries } = page;
    let map: GymMap | null = null;
    let near: Place[] | null = null;
    let places: Place[] | null = null;

    const draw = (): void => {
        if (near) map?.show(near, true);
        else if (countries) map?.show(countries.map((c) => ({ name: c.name, kind: 'country', lat: c.lat, lng: c.lng, count: c.n, url: c.url })), false);
        else map?.show((places ??= listed()).filter((p) => !p.li?.hidden), false);
    };
    if (countries) initNear(page, (found) => { near = found; draw(); });
    else document.addEventListener(FILTERED, draw);

    const start = (): void => {
        // Hallerne læses, mens kortet hentes, og mærkerne sættes på for sig. I ét stræk stod en telefon stille på et stort lands side.
        const all = countries ? null : (places ??= listed());
        loadMap(page.map).then(async (L) => {
            await rest();
            map = createMap(L, holder, all, (n) => fill(n === 1 ? page.words?.["countLabelOne"] : page.words?.["countLabel"], { n: new Intl.NumberFormat(lang).format(n) }), page.mapGroup);
            await rest();
            draw();
        }).catch(() => {
            const p = make('p', 'map-text', page.mapUnavailable);
            holder.textContent = '';
            holder.appendChild(p);
        });
    };
    // Kortet fylder mere end resten af siden tilsammen, så det hentes først, når det er ved at komme frem på skærmen.
    if (!('IntersectionObserver' in window)) return start();
    const seen = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        start();
    }, { rootMargin: '200px' });
    seen.observe(holder);
}
init();
