// Country page URLs come from the committed table indhold/lande.json.
const test = require('node:test');
const assert = require('node:assert/strict');

const table = Object.fromEntries(Object.entries(require('../indhold/lande.json').countries).map(([cc, c]) => [cc, c.slug]));
let countries, LANGS;

test.before(async () => {
    countries = await import('../scripts/lib/countries.mjs');
    ({ LANGS } = await import('../scripts/config.mjs'));
});

test('the table has one unique, URL-safe slug per country and language', () => {
    assert.deepEqual(Object.keys(table).sort(), countries.ALL_COUNTRIES);
    for (const lang of LANGS) {
        const seen = new Map();
        for (const [cc, slugs] of Object.entries(table)) {
            assert.match(slugs[lang] || '', /^[a-z0-9]+(-[a-z0-9]+)*$/, `${cc} ${lang}`);
            assert.ok(!seen.has(slugs[lang]), `${lang}: ${cc} og ${seen.get(slugs[lang])} har samme slug (${slugs[lang]})`);
            seen.set(slugs[lang], cc);
        }
    }
});
