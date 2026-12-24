// Words, hand-checked gyms and addresses from indhold/ for the scripts and the tests. The site itself is built by generator/.
import crypto from 'node:crypto';
import { LANGS } from '../config.mjs';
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
        for (const card of data.cards) if (text.terms[card.id]) card[lang] = text.terms[card.id];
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

export function hashContent(content, length = 10) {
    return crypto.createHash('sha256').update(content).digest('hex').slice(0, length);
}

export { ROOT, LANGS };
