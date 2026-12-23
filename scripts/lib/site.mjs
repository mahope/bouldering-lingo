// Data loading, URLs and small helpers shared by the build script and the tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SITE_URL, LANGS, LANG_META } from '../config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);

// Terms: data.js holds ids, categories, relations and the English + Danish text. Every other language lives in
// content/terms/<lang>.json ({ categories: { id: { name, description } }, terms: { id: { term, definition, example } } })
// and is merged in here, so every card ends up with card[lang] for all LANGS. Missing translations are left out
// (tests/data.test.js fails on them); scripts/check-translation.mjs checks one language in detail.
export function loadData() {
    const file = path.join(ROOT, 'data.js');
    delete require.cache[file];
    const data = structuredClone(require(file));
    for (const lang of LANGS) {
        if (lang === 'en' || lang === 'da') continue;
        const trFile = path.join(ROOT, 'content', 'terms', `${lang}.json`);
        if (!fs.existsSync(trFile)) continue;
        const tr = JSON.parse(fs.readFileSync(trFile, 'utf8'));
        for (const [id, cat] of Object.entries(data.categories)) if (tr.categories?.[id]) cat[lang] = tr.categories[id];
        for (const card of data.cards) if (tr.terms?.[card.id]) card[lang] = tr.terms[card.id];
    }
    return data;
}

export function loadGyms() {
    const file = path.join(ROOT, 'gyms.js');
    delete require.cache[file];
    return require(file);
}

// Page ids and their path per language. English at the root, every other language under /<lang>/.
// en and da keep the URLs they have had since the site went bilingual.
const PAGE_SLUGS = {
    //            quiz        terms            categories          beginners                                 gyms                 grades                   what                          guide                 about         ape-index
    en: ['quiz.html', 'terms.html', 'categories.html', 'climbing-terms-for-beginners.html', 'gyms.html', 'grades.html', 'what-is-bouldering.html', 'beginners-guide.html', 'about.html', 'ape-index-calculator.html'],
    da: ['quiz.html', 'termer.html', 'kategorier.html', 'klatretermer-for-begyndere.html', 'haller.html', 'gradering.html', 'hvad-er-bouldering.html', 'begynderguide.html', 'om.html', 'ape-index-beregner.html'],
    de: ['quiz.html', 'begriffe.html', 'kategorien.html', 'kletterbegriffe-fuer-anfaenger.html', 'kletterhallen.html', 'schwierigkeitsgrade.html', 'was-ist-bouldern.html', 'anfaenger-guide.html', 'ueber.html', 'ape-index-rechner.html'],
    fr: ['quiz.html', 'termes.html', 'categories.html', 'termes-escalade-debutants.html', 'salles-escalade.html', 'cotations.html', 'qu-est-ce-que-le-bloc.html', 'guide-debutant.html', 'a-propos.html', 'calculateur-ape-index.html'],
    es: ['quiz.html', 'terminos.html', 'categorias.html', 'terminos-escalada-principiantes.html', 'rocodromos.html', 'grados.html', 'que-es-el-boulder.html', 'guia-principiantes.html', 'acerca-de.html', 'calculadora-ape-index.html'],
    it: ['quiz.html', 'termini.html', 'categorie.html', 'termini-arrampicata-principianti.html', 'palestre.html', 'gradi.html', 'cos-e-il-bouldering.html', 'guida-principianti.html', 'chi-siamo.html', 'calcolatore-ape-index.html'],
    nl: ['quiz.html', 'termen.html', 'categorieen.html', 'klimtermen-voor-beginners.html', 'klimhallen.html', 'graderingen.html', 'wat-is-boulderen.html', 'beginnersgids.html', 'over.html', 'ape-index-berekenen.html'],
    sv: ['quiz.html', 'termer.html', 'kategorier.html', 'klattertermer-for-nyborjare.html', 'klatterhallar.html', 'gradering.html', 'vad-ar-bouldering.html', 'nyborjarguide.html', 'om.html', 'ape-index-kalkylator.html']
};
const PAGE_IDS = ['quiz', 'terms', 'categories', 'beginners', 'gyms', 'grades', 'what', 'guide', 'about', 'ape-index'];

export const PAGES = { home: {}, ...Object.fromEntries(PAGE_IDS.map((id) => [id, {}])), notFound: {} };
for (const lang of LANGS) {
    const prefix = LANG_META[lang].prefix;
    PAGES.home[lang] = prefix + '/';
    PAGE_IDS.forEach((id, i) => { PAGES[id][lang] = `${prefix}/${PAGE_SLUGS[lang][i]}`; });
    PAGES.notFound[lang] = prefix + '/404.html';
}

// Directory for term pages per language.
export const TERM_DIR = {
    en: '/terms/', da: '/da/termer/', de: '/de/begriffe/', fr: '/fr/termes/', es: '/es/terminos/',
    it: '/it/termini/', nl: '/nl/termen/', sv: '/sv/termer/'
};

// Directory for gym country pages (<dir><country>.html) and city pages (<dir><country>/<city>.html) per language.
export const GYM_DIR = {
    en: '/gyms/', da: '/da/haller/', de: '/de/kletterhallen/', fr: '/fr/salles-escalade/', es: '/es/rocodromos/',
    it: '/it/palestre/', nl: '/nl/klimhallen/', sv: '/sv/klatterhallar/'
};

// Open data page (the gym dataset under ODbL) and the generated GeoJSON files.
for (const lang of LANGS) {
    PAGES.data = PAGES.data || {};
    PAGES.data[lang] = LANG_META[lang].prefix + '/data/';
}
export const GEO_DIR = '/data/gyms/';

// Old Danish URLs from before the site went bilingual. nginx redirects them (301) to the new Danish pages.
export const LEGACY_REDIRECTS = {
    '/termer.html': '/da/termer.html',
    '/kategorier.html': '/da/kategorier.html',
    '/haller.html': '/da/haller.html',
    '/gradering.html': '/da/gradering.html',
    '/om.html': '/da/om.html',
    '/hvad-er-bouldering.html': '/da/hvad-er-bouldering.html',
    '/begynderguide.html': '/da/begynderguide.html',
    '/klatretermer-for-begyndere.html': '/da/klatretermer-for-begyndere.html'
};

export function pageUrl(id, lang) {
    const p = PAGES[id];
    if (!p) throw new Error(`Unknown page id ${id}`);
    return p[lang];
}

// Language-specific transliteration before the common rules. English and Danish keep the rules they had
// from the start (æ→ae, ø→oe, å→aa), so no existing URL changes.
const TRANSLIT = {
    de: [[/ä/g, 'ae'], [/ö/g, 'oe'], [/ü/g, 'ue'], [/ß/g, 'ss']],
    sv: [[/å/g, 'a'], [/ä/g, 'a'], [/ö/g, 'o']],
    fr: [[/œ/g, 'oe']],
    nl: [[/ĳ/g, 'ij']]
};

export function slugify(text, lang = 'en') {
    let s = text.toLowerCase();
    for (const [re, to] of TRANSLIT[lang] || []) s = s.replace(re, to);
    return s
        .replace(/æ/g, 'ae')
        .replace(/ø/g, 'oe')
        .replace(/å/g, 'aa')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function termSlug(card, lang) {
    return slugify(card[lang].term, lang);
}

export function termUrl(card, lang) {
    return TERM_DIR[lang] + termSlug(card, lang) + '.html';
}

export function abs(urlPath) {
    return SITE_URL + urlPath;
}

// '/' -> 'index.html', '/da/' -> 'da/index.html', '/quiz.html' -> 'quiz.html'
export function fileForUrl(urlPath) {
    const rel = urlPath.replace(/^\//, '');
    return rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel;
}

export function esc(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function hashContent(content, length = 10) {
    return crypto.createHash('sha256').update(content).digest('hex').slice(0, length);
}

const assetHashCache = new Map();
// Cache-busting: /styles.css -> /styles.css?v=<hash of the file>. nginx caches assets for 30 days.
// Generated assets (written by the build in the same run) register their content first, so the hash is the hash
// of what is about to be written, not of a possibly stale file on disk.
export function registerGeneratedAsset(urlPath, content) {
    assetHashCache.set(urlPath, hashContent(content));
}

export function asset(urlPath) {
    if (!assetHashCache.has(urlPath)) {
        const file = path.join(ROOT, urlPath.replace(/^\//, ''));
        assetHashCache.set(urlPath, hashContent(fs.readFileSync(file)));
    }
    return `${urlPath}?v=${assetHashCache.get(urlPath)}`;
}

// Every language except the given one, in LANGS order.
export function otherLangs(lang) {
    return LANGS.filter((l) => l !== lang);
}

// { en: url, da: url, … } for a function lang -> url.
export function byLang(fn) {
    return Object.fromEntries(LANGS.map((l) => [l, fn(l)]));
}

export function quote(text, lang) {
    const [open, close] = LANG_META[lang].quote;
    return open + text + close;
}

export function localeCompare(lang) {
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
    return (a, b) => collator.compare(a, b);
}

export function sortedCards(data, lang) {
    const cmp = localeCompare(lang);
    return [...data.cards].sort((a, b) => cmp(a[lang].term, b[lang].term));
}

export function truncate(text, max = 158) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max - 1);
    return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:–-]+$/, '') + '…';
}

export { LANGS, LANG_META, SITE_URL };
