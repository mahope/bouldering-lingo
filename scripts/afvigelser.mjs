// The differences between the old and the new site that are wanted, each with a reason. scripts/sammenlign.mjs fails on every
// other difference, and also on a rule that no longer matches anything, so the list cannot get longer than it has to be.
//
// A rule matches as narrowly as it can: against the texts both sites were built from, not against "anything on this page".
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { OLD_ROOT } from './lib/facit.mjs';
import { slugify } from './lib/site.mjs';

const readContent = (...parts) => JSON.parse(readFileSync(path.join(OLD_ROOT, 'indhold', ...parts), 'utf8'));
const { termDir: TERM_DIR } = readContent('sider.json');
const { url: SITE_URL } = readContent('site.json');

const front = readContent('forside.json');
const holds = readContent('greb.json');
const terms = readContent('ord', 'ord.json').terms;
const printPages = Object.values(readContent('sider.json').pages.print);
const quotes = Object.fromEntries(readContent('sprog.json').languages.map((l) => [l.code, l.quote]));
const grades = readContent('grader.json').boulder.rows.map((r) => r.slice(0, 2)).filter((r) => front.grades.includes(r[0])).flat();
const cache = new Map();
/** All texts of one language. */
function of(lang) {
    if (!cache.has(lang)) cache.set(lang, { ui: readContent('tekster', `${lang}.json`), words: readContent('ord', `${lang}.json`) });
    return cache.get(lang);
}
const word = (lang, id) => of(lang).words.terms[id];
const termUrl = (lang, id) => `${TERM_DIR[lang]}${slugify(word(lang, id).term, lang)}.html`;
const categories = (lang) => Object.values(of(lang).words.categories).map((c) => c.name);
const strings = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);
const normal = (text) => text.replace(/\s+/g, ' ').trim();

/** Is `value` one of these texts? A `{field}` in a text can only be a number: as anything at all, '{n}' would match every text. */
function isOneOf(value, texts) {
    return texts.some((text) => {
        const parts = normal(text).split(/\{\w+\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        return new RegExp(`^${parts.join('\\d+')}$`).test(value);
    });
}
/** Do the pages have the same order, apart from the pieces that `moved` picks out? */
const sameExcept = ({ before, after }, moved) => {
    const rest = (page) => page.order.filter((v) => !moved(v));
    const [a, b] = [rest(before), rest(after)];
    const [inA, inB] = [new Set(a), new Set(b)];
    return a.filter((v) => inB.has(v)).join('\n') === b.filter((v) => inA.has(v)).join('\n');
};

const frontWords = (lang) => [...front.phrases[lang].map((p) => p.term), ...front.holds];
const frontTexts = (lang) => {
    const { ui } = of(lang);
    return [
        ...Object.values(ui.front), ...grades, ui.extras.boulderCaption, ui.extras.scales.font, ui.extras.scales.v, ui.practice.dailyStart, ui.term.quiz,
        ...front.phrases[lang].flatMap((p) => [word(lang, p.term).term, word(lang, p.term).example, word(lang, p.term).definition, ui.client.readMore.replace('{term}', () => word(lang, p.term).term)]),
        ...front.holds.flatMap((id) => [word(lang, id).term, holds.drawings.find((d) => d.id === id).caption[lang]]),
    ];
};
const oldFrontTexts = (lang) => {
    const { ui } = of(lang);
    return [
        ui.home.h1, ui.home.intro, ui.home.noscript, ...strings(ui.client), ...strings(ui.practice), ...strings(ui.extras), ...categories(lang),
        ...Object.values(ui.nav), '→', '0/{n}', '{n}',
    ];
};

/** The word a page is about. */
const idOf = ({ lang, after }) => Object.entries(of(lang).words.terms).find(([, t]) => after.headings[0] === `h1 ${normal(t.term)}`)?.[0];
const wordOf = ({ lang, after }) => Object.values(of(lang).words.terms).find((t) => after.headings[0] === `h1 ${normal(t.term)}`);
const count = (list, value) => list.filter((v) => v === value).length;
/** The row of filters on a page with gyms, as the reader gets it: each kind with its number. `null` when it is not whole. */
function filterRow(lang, list) {
    const { gyms: g, world: w } = of(lang).ui;
    for (let i = 0; i < list.length; i++) {
        const row = [];
        for (const label of [g.all, g.boulder, g.rope, g.both, w.typeNotStated]) {
            const [text, n] = list.slice(i + row.length, i + row.length + 2);
            if (text !== label || !/^\d+$/.test(n ?? '')) break;
            row.push(text, n);
        }
        if (row.length >= 8) return { at: i, row };
    }
    return null;
}

const added = [
    { files: /^((?:stil|oev)\.css|side\.js|del\.js|oev\.js|haller\.js|grader\.js|billeder\/[\w-]+\.(?:webp|avif)|skrift\/lexend\.woff2)$/, reason: 'Det nye designs egne filer.' },
    { files: new RegExp(`^(print\\.css|${printPages.map((url) => url.slice(1).replaceAll('.', '\\.')).join('|')})$`), reason: 'Ordlisten til print, én side på hvert sprog.' },
    { files: /^images\/ord\/..\/[a-z0-9-]+-[0-9a-f]{10}\.png$/, reason: 'Billedet af sætningen fra hallen, som vises, når et ord bliver delt.' },
];

const deviations = [
    {
        column: 'links', way: 'extra', pages: ['term', 'terms', 'categories', 'beginners', 'home', 'gyms', 'gymCountry', 'gymCity', 'data', 'about', 'ape-index', 'grades', 'guide', 'what', 'quiz', 'notFound'],
        reason: 'Menuens første punkt er "Øv" og går til dagens runde. Logoet går til forsiden, som ikke længere er selve øvelsen.',
        match: (v, { lang }) => v === `${lang === 'en' ? '/' : `/${lang}/`}?mode=daily#practice`,
    },
    {
        column: 'text', way: 'extra', pages: ['term'],
        reason: 'Syv greb er tegnet forfra og i tværsnit. Tegningen har en tekst, der siger, hvad den viser.',
        match: (v, { lang, after }) => {
            const drawing = holds.drawings.find((d) => after.headings[0] === `h1 ${normal(word(lang, d.id).term)}`);
            return Boolean(drawing) && [holds.views.front[lang], holds.views[drawing.section][lang], drawing.caption[lang]].includes(v);
        },
    },
    {
        column: 'text', way: 'extra', pages: ['term'],
        reason: 'Knappen, der deler sætningen fra hallen.',
        match: (v, { lang }) => v === of(lang).ui.term.share,
    },
    {
        column: 'share', way: 'missing', pages: ['term'],
        reason: 'Et ord har sit eget billede, når det bliver delt. Før var det sprogets fælles.',
        match: (v, { lang }) => v === `og:image: ${SITE_URL}/images/og-${lang}.png` || v === 'og:image:alt: Bouldering Lingo',
    },
    {
        column: 'share', way: 'extra', pages: ['term'],
        reason: 'Billedet viser sætningen fra hallen, og den står også som billedets tekst.',
        match: (v, c) => {
            const [before, after] = quotes[c.lang];
            return normal(v) === normal(`og:image:alt: ${before}${wordOf(c).example}${after}`) || new RegExp(`^og:image: ${SITE_URL}/images/ord/${c.lang}/${idOf(c)}-[0-9a-f]{10}\\.png$`).test(v);
        },
    },
    {
        column: 'links', way: 'extra', pages: ['terms'],
        reason: 'Link til ordlisten til print.',
        match: (v) => printPages.includes(v),
    },
    {
        column: 'text', way: 'extra', pages: ['terms'],
        reason: 'Link til ordlisten til print.',
        match: (v, { lang }) => v === of(lang).ui.print.link,
    },
    {
        column: 'order', way: 'moved', pages: ['term'],
        reason: 'Forklaringen kommer lige efter ordet, og sætningen fra hallen kommer efter knapperne. Resten står i samme rækkefølge.',
        match: (_, c) => {
            const { ui } = of(c.lang);
            const examples = Object.values(of(c.lang).words.terms).map((t) => normal(t.example));
            return sameExcept(c, (v) => v === ui.term.inTheGym || examples.includes(v) || categories(c.lang).includes(v));
        },
    },
    {
        column: 'text', way: 'missing', pages: ['beginners'],
        reason: 'Kategorien står som overskrift over ordene og bliver ikke gentaget på hvert ord.',
        match: (v, { lang }) => categories(lang).includes(v),
    },
    {
        column: 'order', way: 'moved', pages: ['beginners'],
        reason: 'Sætningen fra hallen står før forklaringen, som på forsiden.',
        match: (_, c) => {
            const examples = terms.filter((t) => t.beginner).map((t) => normal(word(c.lang, t.id).example));
            // Kategoriernes egen rækkefølge ses på overskrifterne, som er ens på de to sider.
            return c.before.headings.join('\n') === c.after.headings.join('\n') && sameExcept(c, (v) => examples.some((e) => v.includes(e)) || categories(c.lang).includes(v));
        },
    },
    {
        column: 'headings', way: 'missing', pages: ['home'],
        reason: 'Forsiden åbner med sætninger fra hallen i stedet for kortene. Fremgangen vises først, når den besøgende har noget gemt, og en tom overskrift er væk.',
        match: (v, { lang }) => ['h2', `h1 ${of(lang).ui.home.h1}`, `h2 ${of(lang).ui.client.progressHeading}`].includes(v.trim()),
    },
    {
        column: 'headings', way: 'extra', pages: ['home'],
        reason: 'Forsidens nye afsnit fra designet.',
        match: (v, { lang }) => { const f = of(lang).ui.front; return [`h1 ${f.h1}`, ...[f.phrases, f.roundHeading, f.holdsHeading, f.gradesHeading].map((t) => `h2 ${t}`)].map(normal).includes(v); },
    },
    {
        column: 'text', way: 'missing', pages: ['home'],
        reason: 'Den gamle forsides indledning, pladsholdere og de knapper, der nu er lister at vælge fra.',
        match: (v, { lang }) => isOneOf(v, oldFrontTexts(lang)),
    },
    {
        column: 'text', way: 'extra', pages: ['home'],
        reason: 'Forsidens nye afsnit: sætninger med forklaring, dagens runde, fire greb og omregning af grader.',
        match: (v, { lang }) => isOneOf(v, frontTexts(lang)),
    },
    {
        column: 'links', way: 'missing', pages: ['home'],
        reason: 'Linket "Læs mere" på det gamle kort, som først fik en adresse af JavaScript.',
        match: (v) => v === '#',
    },
    {
        column: 'links', way: 'extra', pages: ['home'],
        reason: 'Links til ordene i sætningerne og til de fire greb.',
        match: (v, { lang }) => frontWords(lang).some((id) => v === termUrl(lang, id)),
    },
    {
        column: 'order', way: 'moved', pages: ['home'],
        reason: 'Forsiden er ny. Kun "Start her" findes på begge, og den har samme rækkefølge.',
        match: (_, { lang, before, after }) => {
            const from = (page) => { const i = page.order.indexOf(normal(of(lang).ui.home.moreHeading)); return i < 0 ? NaN : page.order.slice(i).join('\n'); };
            return from(before) === from(after);
        },
    },
    {
        column: 'text', way: 'extra', pages: ['quiz'],
        reason: 'Teksten på knapperne står i siden. Før skrev JavaScript den.',
        match: (v, { lang }) => { const c = of(lang).ui.client; return [c.quizStart, c.quizNext, c.quizAgain].includes(v); },
    },
    {
        column: 'text', way: 'extra', pages: ['gyms', 'gymCountry', 'gymCity'],
        reason: 'På en telefon ruller én finger siden, så kortet flyttes med to. Det står under kortet.',
        match: (v, { lang }) => v === of(lang).ui.world.mapTouch,
    },
    {
        column: 'text', way: 'extra', pages: ['gyms', 'gymCountry', 'gymCity'],
        reason: 'Kortets kreditering står i siden lige under kortet. Før lagde kortet den oven på sig selv, når det var hentet.',
        match: (v) => v === '©' || v === 'OpenStreetMap',
    },
    {
        column: 'text', way: 'missing', pages: ['gymCountry', 'gymCity'],
        reason: 'Når kilden ikke siger, om det er bouldering eller reb, stod der bare "Klatrehal". Det lignede et svar.',
        match: (v, { lang }) => v === of(lang).ui.world.unknownType,
    },
    {
        column: 'text', way: 'extra', pages: ['gymCountry', 'gymCity'],
        reason: 'Filtrene har "Begge dele" og "Type ikke oplyst" og et antal på hver. En hal uden oplyst type har nu teksten "Type ikke oplyst".',
        match: (v, { lang, before, after }) => {
            const { unknownType, typeNotStated } = of(lang).ui.world;
            const row = filterRow(lang, after.text)?.row ?? [];
            const renamed = v === typeNotStated ? count(before.text, unknownType) - count(after.text, unknownType) : 0;
            return count(after.text, v) - count(before.text, v) === renamed + count(row, v) - ([row[0], row[2], row[4]].includes(v) ? 1 : 0);
        },
    },
    {
        column: 'order', way: 'moved', pages: ['gymCountry', 'gymCity'],
        reason: 'Filtrene har fået to knapper og tal, og "Klatrehal" er væk. Uden dem står alt i samme rækkefølge.',
        match: (_, c) => {
            const { unknownType, typeNotStated } = of(c.lang).ui.world;
            const found = filterRow(c.lang, c.after.order);
            if (!found) return false;
            const order = c.after.order.toSpliced(found.at, found.row.length, found.row[0], found.row[2], found.row[4]);
            return sameExcept({ before: c.before, after: { order } }, (v) => v === unknownType || v === typeNotStated);
        },
    },
    {
        column: 'text', way: 'missing', pages: ['gymCity'],
        reason: 'Pilen mellem to links i stien. Den sættes nu af stilen, så en skærmlæser ikke læser den op.',
        match: (v) => v === '›',
    },
    {
        column: 'text', way: 'missing', pages: ['gymCountry'],
        reason: 'By og adresse var skilt med en midterprik.',
        match: (v, { after }) => v.includes(' · ') && after.text.includes(v.replace(' · ', ', ')),
    },
    {
        column: 'text', way: 'extra', pages: ['gymCountry'],
        reason: 'By og adresse er skilt med et komma, som man skriver en adresse.',
        match: (v, { before }) => before.text.some((t) => t.includes(' · ') && t.replace(' · ', ', ') === v),
    },
];

const GONE = ['styles.css', 'app.js', 'daily-round.js', 'daily-term.js', 'learn.js', 'page-extras.js', 'page-scripts.js', 'terms-page.js', 'categories-page.js', 'gyms-page.js', 'grades-page.js', 'ape-index-page.js'];
/** The place in nginx.conf that sends a file on. A browser may not remember it: the file is there again if the old site comes back. */
const movedBlock = (file) => new RegExp(`    location = /${file.replace('.', '\\.')} \\{\\n(?:        add_header [^\\n]+\\n)+?        add_header Cache-Control "no-cache" always;\\n        return 301 /([\\w-]+\\.(?:js|css))\\?v=[0-9a-f]{10};\\n    \\}\\n`);

/** The list of what a service worker keeps, without the files that have their own version: those belong to the design. */
const kept = (worker) => JSON.parse(worker.match(/CORE\s*=\s*(\[[\s\S]*?\])/)[1]).filter((url) => !url.includes('?v=') && !url.startsWith('/skrift/')).sort().join('\n');
const homes = (worker) => JSON.stringify(JSON.parse(worker.match(/(?:OFFLINE|HOMES)\s*=\s*(\{[^}]*\})/)[1]));

// Files that are not pages. `same` gets the old and the new text and says whether the rest is as it was.
const files = [
    {
        files: /^terms-data\/\w+\.js$/,
        reason: 'Ordene til øvelserne. De samme ord med de samme tekster, kategorier og niveauer, nu med adressen og ordets form i sætningen.',
        same: (before, after) => {
            const read = (text, name) => vm.runInNewContext(`${text}\nJSON.stringify(${name})`);
            const { categories, cards } = JSON.parse(read(before, 'flashcardsData'));
            const lang = Object.keys(Object.values(categories)[0]).find((k) => k !== 'icon');
            const words = JSON.parse(read(after, 'terms'));
            const old = cards.map((c) => [c.id, c.category, c.level, c[lang].term, c[lang].definition, c[lang].example]);
            return JSON.stringify(old) === JSON.stringify(words.map((w) => [w.id, w.category, w.level, w.term, w.definition, w.example]))
                && words.every((w) => w.url === termUrl(lang, w.id) && w.example.includes(w.mark));
        },
    },
    {
        files: /^(sitemaps\/.*|sitemap\.xml|robots\.txt|\.well-known\/security\.txt)$/,
        reason: 'Linjen om, at filen er skrevet af det gamle byg, er væk, og ordlisten til print er kommet med. Resten af sitemaps, robots.txt og security.txt er ens.',
        same: (before, after) => before.replace(/^(<!-- Generated by .* -->|# Generated by .*)\n/m, '')
            === after.replace(/ *<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>\n/g, (entry, url) => (printPages.includes(url.slice(SITE_URL.length)) ? '' : entry)),
    },
    {
        files: /^(..\/)?manifest\.webmanifest$/,
        reason: 'Appens farver er det nye designs mørkegrønne.',
        same: (before, after) => before.replaceAll('"#0d0f0e"', '"#0a3b30"') === after,
    },
    {
        files: /^sw\.js$/,
        reason: 'Service workeren er skrevet om i TypeScript. Den gemmer de samme sider, ikoner og manifester og falder tilbage til de samme forsider.',
        same: (before, after) => kept(before) === kept(after) && homes(before) === homes(after),
    },
    {
        files: /^nginx\.conf$/,
        reason: 'Hoveder, adresser og alle 301 er ens. GeoJSON bliver pakket, skriften og AVIF caches som de andre billeder, og det gamle sites kode og stil bliver sendt videre.',
        same: (before, after) => {
            const lines = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
            // The order of the lines inside a block means nothing to nginx, but the order of the blocks does.
            const own = (text) => GONE.reduce((t, f) => t.replace(movedBlock(f), ''), text);
            const blocks = (text) => lines(text).join('\n').split(/(?=^(?:server|location) )/m).map((b) => b.split('\n').sort().join('\n')).join('\n---\n');
            return blocks(before.replace('application/manifest+json image/svg+xml;', 'application/manifest+json application/geo+json image/svg+xml;').replace('webp|svg|ico)$', 'webp|avif|svg|ico|woff2)$')) === blocks(own(after));
        },
    },
    {
        files: /^(quiz|ape-index)\.js$/,
        reason: 'Skrevet om i TypeScript på den gamle adresse. Adressen på siden har et nyt ?v=, så ingen får den gamle fra browserens lager.',
        same: () => true,
    },
    {
        files: /^images\/[\w-]+\.(png|webp|svg)$/,
        reason: 'Ikoner og delingsbilleder i det nye design på de gamle adresser.',
        same: () => true,
    },
];

// Files that are no longer there. nginx has to send each of them on to the file that does its work now.
const gone = [
    {
        reason: 'Det gamle sites kode og stil. Adressen giver 301 til filen, der har overtaget, og bliver ikke husket af browseren.',
        moved: (file, dir) => {
            if (!GONE.includes(file)) return false;
            const [, to] = readFileSync(path.join(dir, 'nginx.conf'), 'utf8').match(movedBlock(file)) ?? [];
            return Boolean(to) && existsSync(path.join(dir, to));
        },
    },
];

export default { deviations, added, files, gone };
