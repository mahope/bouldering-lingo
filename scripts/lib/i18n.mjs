// UI strings for every language, from indhold/tekster/<lang>.json. tests/data.test.js checks that every language has
// exactly the same keys as English.
// {placeholders} are replaced with t(lang, key, vars). Strings under `client` are embedded in pages
// as JSON so the browser scripts can use them. `self` describes the language in itself (used by the
// language suggestion banner, which is shown in the suggested language).
import { LANGS } from '../config.mjs';
import { readContent } from './indhold.mjs';

export const UI = Object.fromEntries(LANGS.map((lang) => [lang, readContent('tekster', `${lang}.json`)]));

export function t(lang, key, vars = {}) {
    const value = key.split('.').reduce((obj, k) => (obj == null ? obj : obj[k]), UI[lang]);
    if (typeof value !== 'string') throw new Error(`Missing UI string ${lang}.${key}`);
    return value.replace(/\{(\w+)\}/g, (m, name) => {
        if (!(name in vars)) throw new Error(`Missing variable {${name}} for ${lang}.${key}`);
        return String(vars[name]);
    });
}
