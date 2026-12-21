// Data loading, URLs and small helpers shared by the build script and the tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SITE_URL, LANGS, LANG_META } from '../config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);

export function loadData() {
    const file = path.join(ROOT, 'data.js');
    delete require.cache[file];
    return require(file);
}

export function loadGyms() {
    const file = path.join(ROOT, 'gyms.js');
    delete require.cache[file];
    return require(file);
}

// Page ids and their path per language. English at the root, Danish under /da/.
export const PAGES = {
    home: { en: '/', da: '/da/' },
    quiz: { en: '/quiz.html', da: '/da/quiz.html' },
    terms: { en: '/terms.html', da: '/da/termer.html' },
    categories: { en: '/categories.html', da: '/da/kategorier.html' },
    beginners: { en: '/climbing-terms-for-beginners.html', da: '/da/klatretermer-for-begyndere.html' },
    gyms: { en: '/gyms.html', da: '/da/haller.html' },
    grades: { en: '/grades.html', da: '/da/gradering.html' },
    what: { en: '/what-is-bouldering.html', da: '/da/hvad-er-bouldering.html' },
    guide: { en: '/beginners-guide.html', da: '/da/begynderguide.html' },
    about: { en: '/about.html', da: '/da/om.html' },
    notFound: { en: '/404.html', da: '/da/404.html' }
};

// Directory for term pages per language.
export const TERM_DIR = { en: '/terms/', da: '/da/termer/' };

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
export function asset(urlPath) {
    if (!assetHashCache.has(urlPath)) {
        const file = path.join(ROOT, urlPath.replace(/^\//, ''));
        assetHashCache.set(urlPath, hashContent(fs.readFileSync(file)));
    }
    return `${urlPath}?v=${assetHashCache.get(urlPath)}`;
}

export function otherLang(lang) {
    return LANGS.find((l) => l !== lang);
}

export function localeCompare(lang) {
    const collator = new Intl.Collator(lang === 'da' ? 'da' : 'en', { sensitivity: 'base' });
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
