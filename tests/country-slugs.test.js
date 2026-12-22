// Country page URLs come from the committed table content/country-slugs.json, whatever country names Node has.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const table = JSON.parse(fs.readFileSync(path.join(root, 'content', 'country-slugs.json'), 'utf8'));
let site, countries, LANGS;

test.before(async () => {
    site = await import('../scripts/lib/site.mjs');
    countries = await import('../scripts/lib/countries.mjs');
    ({ LANGS } = await import('../scripts/config.mjs'));
});

// Every country and city page below the gym directory of a language, relative to that directory.
function gymPages(base, lang) {
    const dir = path.join(base, site.GYM_DIR[lang].slice(1));
    return fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => f.split(path.sep).join('/')).sort();
}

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

test('every generated country URL is the one in the table, and there are no other country or city pages', () => {
    const published = fs.readdirSync(path.join(root, 'data', 'gyms')).filter((f) => /^[A-Z]{2}\.geojson$/.test(f)).map((f) => f.slice(0, 2));
    for (const lang of LANGS) {
        const html = fs.readFileSync(path.join(root, site.PAGES.gyms[lang].slice(1)), 'utf8');
        const data = JSON.parse(html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1]);
        const expected = Object.fromEntries(published.map((cc) => [cc, `${site.GYM_DIR[lang]}${table[cc][lang]}.html`]));
        assert.deepEqual(Object.fromEntries(data.countries.map((c) => [c.cc, c.url])), expected, lang);
        const slugs = new Set(published.map((cc) => table[cc][lang]));
        const found = new Set(gymPages(root, lang).map((f) => f.replace(/\.html$/, '').split('/')[0]));
        assert.deepEqual([...found].sort(), [...slugs].sort(), lang);
    }
});

test('a Node version with other country names moves no page', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'country-slugs-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const preload = path.join(dir, 'other-icu.mjs');
    fs.writeFileSync(preload, "const of = Intl.DisplayNames.prototype.of;\nIntl.DisplayNames.prototype.of = function (code) { return 'Ny ' + of.call(this, code); };\n");
    const out = path.join(dir, 'site');
    execFileSync(process.execPath, ['--import', pathToFileURL(preload).href, 'scripts/build.mjs', '--out', out], { cwd: root });
    assert.match(fs.readFileSync(path.join(out, 'gyms.html'), 'utf8'), />Ny Germany</, 'landenavnene er ikke skiftet ud, så testen viser intet');
    for (const lang of LANGS) assert.deepEqual(gymPages(out, lang), gymPages(root, lang), lang);
});
