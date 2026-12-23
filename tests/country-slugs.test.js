// Country page URLs come from the committed table indhold/lande.json, whatever country names Node has.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const table = Object.fromEntries(Object.entries(require('../indhold/lande.json').countries).map(([cc, c]) => [cc, c.slug]));
let site, countries, LANGS;

test.before(async () => {
    site = await import('../scripts/lib/site.mjs');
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

test('a Node version with other country names changes nothing', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'country-slugs-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const preload = path.join(dir, 'other-icu.mjs');
    fs.writeFileSync(preload, "const of = Intl.DisplayNames.prototype.of;\nIntl.DisplayNames.prototype.of = function (code) { return 'Ny ' + of.call(this, code); };\n");
    const node = (...args) => execFileSync(process.execPath, ['--import', pathToFileURL(preload).href, ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(node('-p', "new Intl.DisplayNames(['en'], { type: 'region' }).of('DE')").trim(), 'Ny Germany', 'landenavnene er ikke skiftet ud, så testen viser intet');
    assert.match(node('scripts/build.mjs', '--check'), /^OK: /);
});
