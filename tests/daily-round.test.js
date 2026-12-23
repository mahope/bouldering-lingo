// The shared tests of the daily round, run against daily-round.js and learn.js, and the texts of the old flashcards.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('./faelles/runde.js')({ practice: require('../daily-round.js'), learn: require('../learn.js') });

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('every text the flashcards use exists in every language, is translated and reaches the page', async () => {
    const { UI } = await import('../scripts/lib/i18n.mjs');
    const { PAGES, LANGS } = await import('../scripts/lib/site.mjs');
    const used = [...new Set([...read('app.js').matchAll(/\bs\.(\w+)/g)].map((m) => m[1]))];
    assert.ok(used.length > 25, `kun ${used.length} tekster fundet i app.js`);
    const same = [];
    for (const lang of LANGS) {
        const html = read(PAGES.home[lang].slice(1) + 'index.html');
        const strings = JSON.parse(html.match(/<script[^>]*id="page-data"[^>]*>([\s\S]*?)<\/script>/)[1]).strings;
        for (const key of used) assert.ok(typeof strings[key] === 'string' && strings[key].trim(), `${lang}: teksten ${key} mangler på siden`);
        for (const key of Object.keys(UI.en.practice)) {
            assert.ok(UI[lang].practice[key], `${lang}.practice.${key} mangler`);
            if (lang !== 'en' && UI[lang].practice[key] === UI.en.practice[key]) same.push(`${lang}.${key}`);
        }
    }
    assert.deepEqual(same, ['fr.modeLabel'], 'uoversatte tekster (kun fransk "Mode" er ens)');
});
