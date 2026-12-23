// The gym pages: every gym with its link for errors, credit, the search on the world page, and which pages search engines may
// show (indhold/haller/indeks.json): the country's own languages and English.
// The same tests run against both sites: tests/gyms-world.test.js (the old one) and tests/nyt/resultat.test.mjs (the new one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * What differs between the two sites:
 * dir     the built pages
 * gyms    (html, features) => Map of the gym's id to its HTML, for every gym on the page
 * count   the number of gyms on a page
 * search  Map of a country's address to the text the search on the world page looks in
 */
module.exports = function gymPageTests(site) {
const read = (file) => fs.readFileSync(path.join(site.dir, file), 'utf8');
const pageData = (html) => JSON.parse(html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1]);

let config, PAGES, GYM_DIR;
test.before(async () => {
    config = await import('../../scripts/config.mjs');
    ({ PAGES, GYM_DIR } = await import('../../scripts/lib/site.mjs'));
});

test('every published gym has a name and a website, and every country has a GeoJSON file under ODbL', () => {
    const files = fs.readdirSync(path.join(site.dir, 'data', 'gyms')).filter((f) => /^[A-Z]{2}\.geojson$/.test(f));
    assert.ok(files.length >= 10, `kun ${files.length} lande`);
    const worldFile = JSON.parse(read('data/gyms/world.geojson'));
    let sum = 0;
    for (const f of files) {
        const geo = JSON.parse(read('data/gyms/' + f));
        assert.equal(geo.license, 'ODbL-1.0', f);
        assert.match(geo.attribution, /OpenStreetMap contributors/);
        for (const feat of geo.features) {
            assert.ok(feat.properties.name, `${f}: hal uden navn`);
            assert.match(feat.properties.website, /^https?:\/\//, `${f}: ${feat.properties.name} uden website`);
            assert.equal(feat.properties.country, f.slice(0, 2));
            assert.ok(['boulder', 'rope', 'both', 'unknown'].includes(feat.properties.type));
        }
        sum += geo.features.length;
    }
    assert.equal(worldFile.features.length, sum, 'world.geojson skal være summen af landene');
    const ids = worldFile.features.map((f) => f.id);
    assert.equal(new Set(ids).size, ids.length, 'dubletter i world.geojson');
});

test('every country with gyms has a page in every language, and every gym its own "report an error" link on it', () => {
    for (const lang of config.LANGS) {
        const worldHtml = read(PAGES.gyms[lang].slice(1));
        const countries = pageData(worldHtml).countries;
        assert.equal(countries.length, fs.readdirSync(path.join(site.dir, 'data', 'gyms')).filter((f) => /^[A-Z]{2}\.geojson$/.test(f)).length);
        const pages = [];
        for (const c of countries) {
            assert.ok(worldHtml.includes(`href="${c.url}"`), `${lang}: ${c.cc} har intet link på verdenssiden`);
            const features = JSON.parse(read(`data/gyms/${c.cc}.geojson`)).features;
            const html = read(c.url.slice(1));
            // Which other pages are noindex depends on the language: below.
            if (features.length < 3) assert.match(html, /<meta name="robots" content="noindex">/, `${c.url}: noindex ved 1-2 haller`);
            pages.push([c.url, html, features]);
            const cityDir = path.join(site.dir, c.url.slice(1).replace(/\.html$/, ''));
            const cities = {};
            for (const f of features) if (f.properties.city) (cities[f.properties.city] ||= []).push(f);
            const cityPages = fs.existsSync(cityDir) ? fs.readdirSync(cityDir) : [];
            const covered = new Set();
            for (const file of cityPages) {
                const cityHtml = read(`${c.url.slice(1).replace(/\.html$/, '')}/${file}`);
                const ids = new Set(site.gyms(cityHtml, features).keys());
                ids.forEach((id) => covered.add(id));
                pages.push([`${c.url} ${file}`, cityHtml, features.filter((f) => ids.has(f.id))]);
            }
            for (const [city, list] of Object.entries(cities)) {
                if (list.length >= 3) assert.ok(list.every((f) => covered.has(f.id)), `${lang} ${c.cc}: ${city} har ${list.length} haller, men ingen byside`);
            }
        }
        assert.ok(pages.length > countries.length, `${lang}: ingen bysider`);
        for (const [url, html, features] of pages) {
            const cards = site.gyms(html, features);
            assert.deepEqual([...cards.keys()].sort(), features.map((f) => f.id).sort(), `${url}: forkerte haller`);
            for (const f of features) {
                const [lng, lat] = f.geometry.coordinates;
                assert.ok(cards.get(f.id).includes(`href="https://www.openstreetmap.org/note/new?lat=${lat}&amp;lon=${lng}#map=19/${lat}/${lng}"`), `${url}: ${f.properties.name} mangler "Ret en fejl"`);
            }
        }
    }
});

test('gym pages credit OpenStreetMap and Wikidata and link the open data page in every language', () => {
    for (const lang of config.LANGS) {
        const urls = [PAGES.gyms[lang], ...pageData(read(PAGES.gyms[lang].slice(1))).countries.map((c) => c.url)];
        for (const url of urls) {
            const html = read(url.slice(1));
            assert.match(html, /href="https:\/\/www\.openstreetmap\.org\/copyright"/, `${url}: OSM-kreditering mangler`);
            assert.match(html, /opendatacommons\.org\/licenses\/odbl/, `${url}: ODbL-link mangler`);
            assert.match(html, /www\.wikidata\.org/, `${url}: Wikidata-kreditering mangler`);
            assert.ok(html.includes(`href="${PAGES.data[lang]}"`), `${url}: link til datasiden mangler`);
            // WCAG 2.5.3 (label in name): a link's aria-label must start with its visible text.
            for (const [, label, text] of html.matchAll(/<a [^>]*aria-label="([^"]*)"[^>]*>([^<]*)<\/a>/g)) {
                assert.ok(label.toLowerCase().startsWith(text.trim().toLowerCase()), `${url}: aria-label "${label}" begynder ikke med "${text}"`);
            }
        }
        const data = read(PAGES.data[lang].replace(/^\//, '') + 'index.html');
        assert.match(data, /"@type":"Dataset"/);
        assert.match(data, /href="\/data\/gyms\/world\.geojson"/);
    }
});

test('the world page search knows every city of a country, also towns with a single gym', () => {
    const world = read('gyms.html');
    const items = site.search(world);
    const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    for (const c of pageData(world).countries) {
        const search = unesc(items.get(c.url));
        const cities = new Set(JSON.parse(read(`data/gyms/${c.cc}.geojson`)).features.map((f) => f.properties.city).filter(Boolean));
        assert.deepEqual([...cities].filter((city) => !search.includes(city.toLowerCase())), [], `${c.cc}: byer, søgningen ikke kender`);
    }
    for (const name of ['москва', 'moskva']) assert.ok(unesc(items.get('/gyms/russia.html')).includes(name), `${name}: byen skal kunne findes i begge skriftsystemer`);
});

test('country pages read naturally: articles where the language needs them and no leftover placeholders', () => {
    const h1 = (file) => (read(file).match(/<h1>([^<]*)<\/h1>/) || [])[1];
    assert.equal(h1('gyms/united-states.html'), 'Climbing gyms in the United States');
    assert.equal(h1('gyms/germany.html'), 'Climbing gyms in Germany');
    assert.equal(h1('it/palestre/stati-uniti.html'), 'Palestre di arrampicata negli Stati Uniti');
    assert.equal(h1('nl/klimhallen/verenigde-staten.html'), 'Klimhallen in de Verenigde Staten');
    for (const lang of config.LANGS) {
        const dir = GYM_DIR[lang].slice(1);
        for (const f of fs.readdirSync(path.join(site.dir, dir)).filter((x) => x.endsWith('.html'))) {
            assert.ok(!/\{\w+\}/.test(read(dir + f).replace(/<script[\s\S]*?<\/script>|\sdata-(?:one|many)="[^"]*"/g, '')), `${dir}${f}: uerstattet {pladsholder}`);
        }
    }
});

// ---------- which pages search engines may show ----------

const RULES = require('../../indhold/haller/indeks.json');
const WORLD_PAGES = {
    en: 'gyms.html', da: 'da/haller.html', de: 'de/kletterhallen.html', fr: 'fr/salles-escalade.html',
    es: 'es/rocodromos.html', it: 'it/palestre.html', nl: 'nl/klimhallen.html', sv: 'sv/klatterhallar.html'
};
const LANGS = Object.keys(WORLD_PAGES);
const robots = (html) => (html.match(/<meta name="robots" content="([^"]*)">/) || [])[1] ?? null;
const locs = (lang) => [...read(`sitemaps/${lang}-gyms.xml`).matchAll(/<loc>https?:\/\/[^/]+([^<]+)<\/loc>/g)].map((m) => m[1]);
const linksIn = (html) => new Set([...html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)].map((m) => m[1]));

// Every country and city page: { lang, cc, url, city (file name) or null, gyms, html }.
const pages = LANGS.flatMap((lang) => pageData(read(WORLD_PAGES[lang])).countries.flatMap((c) => {
    const page = (url, city) => {
        const html = read(url.slice(1));
        return { lang, cc: c.cc, url, city, gyms: site.count(html), html };
    };
    const dir = c.url.replace(/\.html$/, '');
    const cities = fs.existsSync(path.join(site.dir, dir)) ? fs.readdirSync(path.join(site.dir, dir)).sort() : [];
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
};
