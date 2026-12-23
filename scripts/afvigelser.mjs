// The differences between the old and the new site that are wanted, each with a reason. scripts/sammenlign.mjs fails on every
// other difference, and also on a rule that no longer matches anything, so the list cannot get longer than it has to be.
//
// A rule matches as narrowly as it can: against the texts in indhold/, not against "anything on this page".
import vm from 'node:vm';
import { readContent } from './lib/indhold.mjs';
import { slugify, TERM_DIR } from './lib/site.mjs';

const front = readContent('forside.json');
const holds = readContent('greb.json');
const terms = readContent('ord', 'ord.json').terms;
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

/** What a coming step builds: `{ step, pages, files }`. */
const later = [];

const added = [
    { files: /^((?:stil|oev)\.css|side\.js|oev\.js|quiz\.js|haller\.js|grader\.js|ape-index\.js|billeder\/[\w-]+\.webp|skrift\/lexend\.woff2)$/, reason: 'Det nye designs egne filer.' },
    { files: /^vendor\/leaflet/, reason: 'Kortbiblioteket med licenser. Det ligger også på det gamle site, men bliver ikke skrevet af scripts/build.mjs.' },
    { files: /^images\/[\w-]+\.(png|webp|svg)$/, reason: 'Ikoner og delingsbilleder i det nye design på de gamle adresser. Det gamle byg skriver dem ikke, så de står ikke på dets liste.' },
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
        reason: 'Nu står der "Type ikke oplyst". Antallet er det samme som af det, der er væk.',
        match: (v, { lang, before, after }) => {
            const { unknownType, typeNotStated } = of(lang).ui.world;
            const count = (page, text) => page.text.filter((t) => t === text).length;
            return v === typeNotStated && count(after, v) === count(before, unknownType) - count(after, unknownType);
        },
    },
    {
        column: 'order', way: 'moved', pages: ['gymCountry'],
        reason: 'Det samme ord på tysk: enkelte haller hedder selv "Kletterhalle". Resten står i samme rækkefølge.',
        match: (_, c) => sameExcept(c, (v) => v === of(c.lang).ui.world.unknownType),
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
        reason: 'Linjen om, at filen er skrevet af scripts/build.mjs, er væk. Resten af sitemaps, robots.txt og security.txt er ens.',
        same: (before, after) => before.replace(/^(<!-- Generated by .* -->|# Generated by .*)\n/m, '') === after,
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
        reason: 'Hoveder, adresser og alle 301 er ens. GeoJSON bliver pakket, og skriften caches som billederne.',
        same: (before, after) => {
            const lines = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
            // The order of the lines inside a block means nothing to nginx, but the order of the blocks does.
            const blocks = (text) => lines(text).join('\n').split(/(?=^(?:server|location) )/m).map((b) => b.split('\n').sort().join('\n')).join('\n---\n');
            return blocks(before.replace('application/manifest+json image/svg+xml;', 'application/manifest+json application/geo+json image/svg+xml;').replace('svg|ico)$', 'svg|ico|woff2)$')) === blocks(after);
        },
    },
];

export default { deviations, added, later, files };
