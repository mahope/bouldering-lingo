// Which country and city gym pages search engines may index (indhold/haller/indeks.json): the country's own languages and
// English. Reads only the generated HTML, sitemaps and GeoJSON, so it also runs against another generator.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const RULES = JSON.parse(read('indhold/haller/indeks.json'));
const WORLD_PAGES = {
    en: 'gyms.html', da: 'da/haller.html', de: 'de/kletterhallen.html', fr: 'fr/salles-escalade.html',
    es: 'es/rocodromos.html', it: 'it/palestre.html', nl: 'nl/klimhallen.html', sv: 'sv/klatterhallar.html'
};
const LANGS = Object.keys(WORLD_PAGES);
const pageData = (html) => JSON.parse(html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1]);
const robots = (html) => (html.match(/<meta name="robots" content="([^"]*)">/) || [])[1] ?? null;
const locs = (lang) => [...read(`sitemaps/${lang}-gyms.xml`).matchAll(/<loc>https?:\/\/[^/]+([^<]+)<\/loc>/g)].map((m) => m[1]);
const linksIn = (html) => new Set([...html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)].map((m) => m[1]));

// Every country and city page: { lang, cc, url, city (file name) or null, gyms, html }.
const pages = LANGS.flatMap((lang) => pageData(read(WORLD_PAGES[lang])).countries.flatMap((c) => {
    const page = (url, city) => {
        const html = read(url.slice(1));
        return { lang, cc: c.cc, url, city, gyms: (html.match(/<li class="gym-card"/g) || []).length, html };
    };
    const dir = c.url.replace(/\.html$/, '');
    const cities = fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).sort() : [];
    return [page(c.url, null), ...cities.map((f) => page(`${dir}/${f}`, f.replace(/\.html$/, '')))];
}));
const indexedLangs = (cc, city) => pages.filter((p) => p.cc === cc && p.city === city && robots(p.html) === null).map((p) => p.lang).sort();

test('a gym page is indexed in English and in the languages of its country, as indhold/haller/indeks.json says', () => {
    assert.deepEqual(Object.keys(RULES.countries).sort(), LANGS.filter((l) => l !== 'en').sort());
    const size = new Map(pages.filter((p) => !p.city).map((p) => [p.cc, p.gyms]));
    for (const p of pages) {
        const thin = size.get(p.cc) < 3;
        const wanted = !thin && (p.lang === 'en' ? !p.city || p.gyms >= RULES.englishCityMinGyms : RULES.countries[p.lang].includes(p.cc));
        // Exactly "noindex": links on the page are still followed.
        assert.equal(robots(p.html), wanted ? null : 'noindex', p.url);
    }
});

test('the table gives the expected languages for Denmark, Switzerland, Belgium and the USA', () => {
    assert.equal(RULES.englishCityMinGyms, 5);
    assert.deepEqual(indexedLangs('DK', null), ['da', 'en']);
    assert.deepEqual(indexedLangs('CH', null), ['de', 'en', 'fr', 'it']);
    assert.deepEqual(indexedLangs('BE', null), ['en', 'fr', 'nl']);
    assert.deepEqual(indexedLangs('US', null), ['en']);
    assert.deepEqual(indexedLangs('DK', 'koebenhavn'), ['da', 'en']);
});

test('a city with three or four gyms is only indexed in the languages of its country', () => {
    const small = pages.filter((p) => p.lang === 'en' && p.city && p.gyms < 5);
    assert.ok(small.length > 0);
    for (const p of small) {
        assert.ok(p.gyms >= 3, p.url);
        const local = Object.keys(RULES.countries).filter((l) => RULES.countries[l].includes(p.cc)).sort();
        assert.deepEqual(indexedLangs(p.cc, p.city), local, p.url);
    }
    assert.deepEqual(indexedLangs('DK', 'odense'), ['da']);
});

test('the gym sitemaps hold exactly the indexed gym pages, and the world overview is indexed in every language', () => {
    for (const lang of LANGS) {
        const wanted = pages.filter((p) => p.lang === lang && robots(p.html) === null).map((p) => p.url);
        assert.deepEqual(locs(lang).sort(), wanted.sort(), lang);
        assert.equal(robots(read(WORLD_PAGES[lang])), null, `${WORLD_PAGES[lang]} skal være indekseret`);
    }
});

test('a gym page with noindex still has its gyms, and is linked from its overview and the language picker', () => {
    const hidden = pages.filter((p) => robots(p.html) !== null);
    assert.ok(hidden.length > 1000, `kun ${hidden.length} sider med noindex`);
    const byKey = new Map(pages.map((p) => [`${p.lang} ${p.cc} ${p.city}`, p]));
    const links = new Map(pages.map((p) => [p, linksIn(p.html)]));
    const world = Object.fromEntries(LANGS.map((l) => [l, linksIn(read(WORLD_PAGES[l]))]));
    for (const p of hidden) {
        assert.ok(p.gyms > 0, `${p.url} er tom`);
        assert.ok(world[p.lang].has(p.url), `${p.url} er ikke linket fra oversigten`);
        if (p.city) assert.ok(links.get(byKey.get(`${p.lang} ${p.cc} null`)).has(p.url), `${p.url} er ikke linket fra landesiden`);
        for (const other of LANGS) {
            assert.ok(links.get(byKey.get(`${other} ${p.cc} ${p.city}`)).has(p.url), `${p.url} mangler i sprogvælgeren på ${other}`);
        }
    }
});
