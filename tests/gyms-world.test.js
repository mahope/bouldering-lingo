// Worldwide gyms: OSM normalisation, merging, what is shown, and the generated country/city/data pages and GeoJSON.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
let osm, world, site, config;

test.before(async () => {
    osm = await import('../scripts/lib/osm-gyms.mjs');
    world = await import('../scripts/lib/world-gyms.mjs');
    site = await import('../scripts/lib/site.mjs');
    config = await import('../scripts/config.mjs');
});

const el = (id, tags, lat = 55.6, lon = 12.5) => ({ type: 'node', id, lat, lon, tags });

test('only named indoor gyms with a website that are not closed are shown', () => {
    const today = '2026-12-21';
    const gym = osm.normalizeElement(el(1, { name: 'Boulderhalle X', sport: 'climbing', leisure: 'sports_centre', website: 'x.de', 'climbing:boulder': 'yes' }), 'DE', today);
    assert.equal(gym.indoor, true);
    assert.equal(gym.type, 'boulder');
    assert.equal(gym.website, 'https://x.de/');
    assert.ok(osm.isShown(gym));
    const crag = osm.normalizeElement(el(2, { name: 'Klettergarten', sport: 'climbing', website: 'https://crag.example' }), 'AT', today);
    assert.equal(crag.indoor, null);
    assert.ok(!osm.isShown(crag), 'ukendt inde/ude (oftest klipper) vises ikke');
    const closed = osm.normalizeElement(el(3, { name: 'Old gym', sport: 'climbing', leisure: 'sports_centre', website: 'https://old.example', 'disused:leisure': 'sports_centre' }), 'DK', today);
    assert.ok(closed.flags.includes('disused'));
    assert.ok(!osm.isShown(closed));
    const noSite = osm.normalizeElement(el(4, { name: 'No site', sport: 'climbing', indoor: 'yes' }), 'DK', today);
    assert.ok(noSite.flags.includes('no-website'));
    assert.ok(!osm.isShown(noSite));
});

test('hand-checked gyms win over an OpenStreetMap duplicate, and keep its OSM id', () => {
    const manual = world.manualToRecord({ id: 'dk-a', name: 'Boulders Aarhus', country: 'DK', city: 'Aarhus', lat: 56.15, lng: 10.2, website: 'https://boulders.dk', disciplines: ['boulder'] });
    const dup = { ...manual, id: 'osm-n9', osm: 'node/9', name: 'Boulders Aarhus', lat: 56.1502, lng: 10.2003, source: 'osm', indoor: true, flags: [] };
    const other = { ...dup, id: 'osm-n10', osm: 'node/10', name: 'Other gym', lat: 56.3, lng: 10.4 };
    const merged = osm.mergeGyms([manual], [[dup, other]]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].source, 'manual');
    assert.equal(merged[0].osm, 'node/9');
});

test('countries and cities only get a page with at least three gyms', () => {
    const mk = (i, cc, city) => ({ id: `osm-n${i}`, osm: `node/${i}`, name: `Gym ${i}`, country: cc, city, lat: 50 + i / 100, lng: 10 + i / 10, type: 'boulder', indoor: true, website: `https://g${i}.example`, source: 'osm', flags: [] });
    const caches = [
        { country: 'DE', fetched: '2026-12-20T10:00:00Z', gyms: [mk(1, 'DE', 'Berlin'), mk(2, 'DE', 'Berlin'), mk(3, 'DE', 'Berlin'), mk(4, 'DE', 'Köln')] },
        { country: 'AT', fetched: '2026-12-21T10:00:00Z', gyms: [mk(20, 'AT', 'Wien'), mk(21, 'AT', 'Wien')] }
    ];
    const w = world.buildWorld([], caches);
    const de = w.byCode.get('DE');
    assert.ok(de.hasPage);
    assert.deepEqual(de.bigCities.map((c) => c.name), ['Berlin']);
    assert.equal(de.lastmod, '2026-12-20');
    assert.ok(!w.byCode.get('AT').hasPage, '2 haller: ingen landeside');
    assert.equal(w.updated, '2026-12-21');
    const geo = world.geoJson(de.gyms);
    assert.equal(geo.type, 'FeatureCollection');
    assert.equal(geo.license, 'ODbL-1.0');
    assert.deepEqual(geo.features[0].geometry.coordinates, [de.gyms[0].lng, de.gyms[0].lat]);
});

test('every published gym has a name and a website, and every country has a GeoJSON file under ODbL', () => {
    const files = fs.readdirSync(path.join(root, 'data', 'gyms')).filter((f) => /^[A-Z]{2}\.geojson$/.test(f));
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

test('gym pages credit OpenStreetMap, link the open data page and offer "report an error" per gym in every language', () => {
    for (const lang of config.LANGS) {
        const dir = site.GYM_DIR[lang].slice(1);
        const countryPages = fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.html'));
        assert.ok(countryPages.length >= 5, `${lang}: kun ${countryPages.length} landesider`);
        const pages = [site.PAGES.gyms[lang], ...countryPages.map((f) => '/' + dir + f)];
        for (const url of pages) {
            const html = read(url.replace(/^\//, '').replace(/\/$/, '/index.html'));
            assert.match(html, /href="https:\/\/www\.openstreetmap\.org\/copyright"/, `${url}: OSM-kreditering mangler`);
            assert.match(html, /opendatacommons\.org\/licenses\/odbl/, `${url}: ODbL-link mangler`);
            assert.ok(html.includes(`href="${site.PAGES.data[lang]}"`), `${url}: link til datasiden mangler`);
            const cards = (html.match(/class="gym-card"/g) || []).length;
            const reports = (html.match(/href="https:\/\/www\.openstreetmap\.org\/note\/new\?/g) || []).length;
            assert.equal(reports, cards, `${url}: hver hal skal have "Ret en fejl"`);
            // WCAG 2.5.3 (label in name): a link's aria-label must start with its visible text.
            for (const [, label, text] of html.matchAll(/<a [^>]*aria-label="([^"]*)"[^>]*>([^<]*)<\/a>/g)) {
                assert.ok(label.toLowerCase().startsWith(text.trim().toLowerCase()), `${url}: aria-label "${label}" begynder ikke med "${text}"`);
            }
        }
        const data = read(site.PAGES.data[lang].replace(/^\//, '') + 'index.html');
        assert.match(data, /"@type":"Dataset"/);
        assert.match(data, /href="\/data\/gyms\/world\.geojson"/);
    }
});

test('the gym map loads Leaflet and markercluster from the repo with SRI hashes that match the files', () => {
    const crypto = require('node:crypto');
    const html = read(site.PAGES.gyms.en.replace(/^\//, ''));
    const data = JSON.parse(html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1]);
    for (const key of ['css', 'js', 'clusterCss', 'clusterJs']) {
        const asset = data.map[key];
        assert.ok(asset.url.startsWith('/vendor/'), `${key}: skal ligge lokalt`);
        const file = asset.url.split('?')[0].slice(1);
        const expected = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(root, file))).digest('base64');
        assert.equal(asset.sri, expected, `${key}: SRI passer ikke til filen`);
    }
    const js = read('gyms-page.js');
    assert.match(js, /css\.integrity = asset\.sri/, "CSS uden SRI");
    assert.match(js, /js\.integrity = asset\.sri/, "script uden SRI");
});

test('"near me" keeps the position in the browser: no storage, no position in requests or analytics', () => {
    const js = read('gyms-page.js');
    assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(js), 'positionen må ikke gemmes');
    for (const m of js.matchAll(/fetch\(([^)]*)\)/g)) assert.ok(!/pos|coords|lat|lng/.test(m[1]), `fetch med position: ${m[1]}`);
    for (const m of js.matchAll(/BL\.track\('([^']+)', \{([^}]*)\}\)/g)) assert.ok(!/pos|coords|lat|lng|km/.test(m[2]), `${m[1]} sender position`);
});

test('the world page search knows every city of a country, also towns with a single gym', () => {
    const world = read('gyms.html');
    const item = world.match(/<li class="place-item" data-search="([^"]*)"><a href="\/gyms\/germany\.html"/);
    assert.ok(item, 'Germany item missing on the world page');
    const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const search = unesc(item[1]);
    const cities = new Set(JSON.parse(read('data/gyms/DE.geojson')).features.map((f) => f.properties.city).filter(Boolean));
    assert.ok(cities.size > 100);
    const missing = [...cities].filter((c) => !search.includes(c.toLowerCase()));
    assert.deepEqual(missing, [], 'cities not searchable on the world page');
});

test('country pages read naturally: articles where the language needs them and no leftover placeholders', () => {
    const h1 = (file) => (read(file).match(/<h1>([^<]*)<\/h1>/) || [])[1];
    assert.equal(h1('gyms/united-states.html'), 'Climbing gyms in the United States');
    assert.equal(h1('gyms/germany.html'), 'Climbing gyms in Germany');
    assert.equal(h1('it/palestre/stati-uniti.html'), 'Palestre di arrampicata negli Stati Uniti');
    assert.equal(h1('nl/klimhallen/verenigde-staten.html'), 'Klimhallen in de Verenigde Staten');
    for (const lang of config.LANGS) {
        const dir = site.GYM_DIR[lang].slice(1);
        for (const f of fs.readdirSync(path.join(root, dir)).filter((x) => x.endsWith('.html'))) {
            assert.ok(!/\{\w+\}/.test(read(dir + f).replace(/<script[\s\S]*?<\/script>/g, '')), `${dir}${f}: uerstattet {pladsholder}`);
        }
    }
});
