// Data loading, URLs and small helpers shared by the build script and the tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SITE_URL, LANGS, LANG_META } from '../config.mjs';
import { ROOT, readContent } from './indhold.mjs';

// Terms: indhold/ord/ord.json holds ids, categories, difficulty and relations, indhold/ord/<lang>.json the text in one
// language. They are merged here, so every category and card ends up with [lang] for all LANGS. Missing translations are
// left out (tests/data.test.js fails on them); scripts/check-translation.mjs checks one language in detail.
export function loadData() {
    const { categories, terms } = readContent('ord', 'ord.json');
    const data = { categories: Object.fromEntries(categories.map(({ id, ...cat }) => [id, cat])), cards: terms };
    for (const lang of LANGS) {
        const text = readContent('ord', `${lang}.json`);
        for (const [id, cat] of Object.entries(data.categories)) if (text.categories[id]) cat[lang] = text.categories[id];
        for (const card of data.cards) if (text.terms[card.id]) {
            // `mark` is for the new site only. Here it would end up in terms-data/.
            const { mark: _, ...words } = text.terms[card.id];
            card[lang] = words;
        }
    }
    return data;
}

export function loadGyms() {
    return readContent('haller', 'manuelle.json');
}

// Addresses, from indhold/sider.json: { <page id>: { <lang>: url path } }, the directory of term pages, the directory of
// gym country pages (<dir><country>.html) and city pages (<dir><country>/<city>.html), and old URLs that nginx redirects
// with 301.
export const { pages: PAGES, termDir: TERM_DIR, gymDir: GYM_DIR, redirects: LEGACY_REDIRECTS } = readContent('sider.json');

// The generated GeoJSON files.
export const GEO_DIR = '/data/gyms/';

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

export { ROOT, LANGS, LANG_META, SITE_URL };
