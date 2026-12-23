// UI strings for every language, one file per language in scripts/lib/i18n/<lang>.mjs.
// tests/data.test.js checks that every language has exactly the same keys as English.
// {placeholders} are replaced with t(lang, key, vars). Strings under `client` are embedded in pages
// as JSON so the browser scripts can use them. `self` describes the language in itself (used by the
// language suggestion banner, which is shown in the suggested language).
import en from './i18n/en.mjs';
import da from './i18n/da.mjs';
import de from './i18n/de.mjs';
import fr from './i18n/fr.mjs';
import es from './i18n/es.mjs';
import it from './i18n/it.mjs';
import nl from './i18n/nl.mjs';
import sv from './i18n/sv.mjs';
import world from './i18n/world.mjs';
import extras from './i18n/extras.mjs';
import practice from './i18n/practice.mjs';
import fs from 'node:fs';

// Strings for the ape index calculator are plain JSON outside the code, like the terms.
const apeIndex = JSON.parse(fs.readFileSync(new URL('../../content/ape-index.json', import.meta.url), 'utf8'));

export const UI = { en, da, de, fr, es, it, nl, sv };
for (const [lang, strings] of Object.entries(world)) UI[lang].world = strings;
for (const [lang, strings] of Object.entries(extras)) UI[lang].extras = strings;
for (const [lang, strings] of Object.entries(practice)) UI[lang].practice = strings;
for (const [lang, strings] of Object.entries(apeIndex)) UI[lang].apeIndex = strings;

export function t(lang, key, vars = {}) {
    const value = key.split('.').reduce((obj, k) => (obj == null ? obj : obj[k]), UI[lang]);
    if (typeof value !== 'string') throw new Error(`Missing UI string ${lang}.${key}`);
    return value.replace(/\{(\w+)\}/g, (m, name) => {
        if (!(name in vars)) throw new Error(`Missing variable {${name}} for ${lang}.${key}`);
        return String(vars[name]);
    });
}
