// Worldwide gyms: OSM normalisation, merging and what is shown. The pages are tested in tests/nyt/.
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

/** Every gym on the site. */
const all = () => world.buildWorld(site.loadGyms().gyms, world.readOsmCache(root), world.readWikidata(root), world.readNotDuplicates());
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

const mk = (i, cc, city, extra = {}) => ({ id: `osm-n${i}`, osm: `node/${i}`, name: `Hall ${i}`, country: cc, city, lat: 50 + i / 100, lng: 10 + i / 10, type: 'boulder', indoor: true, website: `https://g${i}.example`, source: 'osm', license: 'ODbL-1.0', flags: [], ...extra });

test('every country with a gym is there, thin below three gyms; cities need three gyms for their own page', () => {
    const caches = [
        { country: 'DE', fetched: '2026-12-20T10:00:00Z', gyms: [mk(1, 'DE', 'Berlin'), mk(2, 'DE', 'Berlin'), mk(3, 'DE', 'Berlin'), mk(4, 'DE', 'Köln')] },
        { country: 'AT', fetched: '2026-12-21T10:00:00Z', gyms: [mk(20, 'AT', 'Wien'), mk(21, 'AT', 'Wien')] }
    ];
    const w = world.buildWorld([], caches);
    const de = w.byCode.get('DE');
    assert.equal(de.thin, false);
    assert.deepEqual(de.bigCities.map((c) => c.name), ['Berlin']);
    assert.equal(de.lastmod, '2026-12-20');
    assert.equal(w.byCode.get('AT').thin, true);
    assert.equal(w.updated, '2026-12-21');
    const geo = world.geoJson(de.gyms);
    assert.equal(geo.type, 'FeatureCollection');
    assert.equal(geo.license, 'ODbL-1.0');
    assert.deepEqual(geo.features[0].geometry.coordinates, [de.gyms[0].lng, de.gyms[0].lat]);
});

test('cities in every script get a stable ASCII slug and are never dropped', async () => {
    const { citySlug } = await import('../scripts/lib/city-slug.mjs');
    // Public URLs: a change here moves pages.
    const slugs = { Köln: 'koln', 'São Paulo': 'sao-paulo', Москва: 'moskva', 'Санкт-Петербург': 'sankt-peterburg', София: 'sofiya', Мінск: 'minsk', Αθήνα: 'athina', თბილისი: 'tbilisi', '元朗 Yuen Long': 'yuen-long', 東京: 'city-' };
    for (const [name, slug] of Object.entries(slugs)) {
        const actual = citySlug(name);
        assert.match(actual, /^[a-z0-9]+(-[a-z0-9]+)*$/, name);
        if (name === '東京') assert.match(actual, /^city-[0-9a-f]{8}$/);
        else assert.equal(actual, slug, name);
    }
    assert.notEqual(citySlug('東京'), citySlug('大阪'));
    assert.equal(citySlug(null), '');
    const w = world.buildWorld([], [{ country: 'JP', gyms: ['東京', '東京', '東京', '大阪'].map((c, i) => mk(i, 'JP', c)) }]);
    assert.deepEqual(w.byCode.get('JP').cities.map((c) => [c.name, c.gyms.length]).sort(), [['大阪', 1], ['東京', 3]]);
    assert.equal(w.byCode.get('JP').bigCities.length, 1);
});

test('two gyms 500 m apart are only the same gym when both have a usable, matching name', () => {
    const at = (name, lat = 35.68) => ({ name, lat, lng: 139.76 });
    const same = (a, b) => osm.sameGym(at(a), at(b, 35.685));
    assert.ok(!same('Alpine', '東京'));
    assert.ok(!same('東京', 'Alpine'));
    assert.ok(!same('大阪', '東京'));
    assert.ok(!same('Alpine', 'Climbing Gym'), 'et navn af lutter fyldord siger intet');
    assert.ok(!same('Climbing Gym', 'Alpine'));
    assert.ok(!same('Alpine', null));
    assert.ok(same('東京', '東京 Climbing Gym'));
    assert.ok(same('Скалодром Токио', 'СКАЛОДРОМ ТОКИО'));
    assert.ok(same('Boulderhalle Alpine', 'Alpine e.V.'));
});

test('Wikidata fills gaps with its source noted, and never overrides or duplicates', () => {
    const row = (id, label, lat, lng, extra = {}) => ({
        item: { value: `http://www.wikidata.org/entity/${id}` }, itemLabel: { value: label }, coord: { value: `Point(${lng} ${lat})` },
        cc: { value: 'BE' }, placeLabel: { value: 'Ghent' }, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { value: v }]))
    });
    const wd = osm.normalizeWikidata([
        row('Q1', 'Bleau', 51.0501, 3.7, { website: 'https://bleau.example' }),
        row('Q2', 'Blok Noord', 51.2, 3.7, { website: 'https://andet.example' }),
        row('Q3', 'Et andet navn', 51.3001, 3.7, { website: 'https://dublet.example' }),
        row('Q4', 'Ny Hal', 51.09, 3.7, { website: 'https://ny.example' }),
        row('Q5', 'Lukket Hal', 51.5, 3.7, { website: 'https://lukket.example', closed: '2020-01-01T00:00:00Z' }),
        row('Q6', 'Q6', 51.6, 3.7, { website: 'https://uden-navn.example' })
    ], '2026-12-21');
    const gym = (id, name, lat, extra = {}) => mk(id, 'BE', 'Gent', { name, lat, lng: 3.7, ...extra });
    const gyms = osm.supplementWithWikidata([
        gym(1, 'Klimzaal Bleau', 51.05, { website: null, flags: ['no-website'] }),
        gym(2, 'Blok Noord', 51.2),
        gym(3, 'Hal Tre', 51.3)
    ], wd).filter(osm.isShown);
    const by = Object.fromEntries(gyms.map((g) => [g.id, g]));
    assert.deepEqual(Object.keys(by).sort(), ['osm-n1', 'osm-n2', 'osm-n3', 'wd-q4']);
    assert.equal(by['osm-n1'].website, 'https://bleau.example/');
    assert.equal(by['osm-n1'].websiteSource, 'wikidata');
    assert.equal(by['osm-n1'].wikidata, 'Q1');
    assert.equal(by['osm-n2'].website, 'https://g2.example', 'OSM-hjemmesiden vinder');
    assert.equal(by['osm-n2'].websiteSource, undefined);
    assert.equal(by['wd-q4'].source, 'wikidata');
    assert.equal(by['wd-q4'].license, 'CC0-1.0');
    assert.equal(by['wd-q4'].city, 'Gent', 'byen staves som i OSM');
    const [feature] = world.geoJson([by['osm-n1']]).features;
    assert.equal(feature.properties.websiteSource, 'wikidata');
    assert.equal(feature.properties.wikidata, 'Q1');
});

test('a gym Wikidata places up to 2 km off is the same gym only when both name and website match', () => {
    const wd = (name, website, lat) => ({ id: 'wd-q1', wikidata: 'Q1', name, country: 'US', city: 'Framingham', lat, lng: -71.39, type: 'unknown', indoor: true, website, source: 'wikidata', flags: [] });
    const gym = mk(1, 'US', 'Framingham', { name: 'Central Rock Gym Framingham', lat: 42.318582, lng: -71.397414, website: 'https://www.centralrockgym.com/framingham' });
    const ids = (w) => osm.supplementWithWikidata([{ ...gym }], [w]).map((g) => [g.id, g.wikidata]);
    const name = 'Central Rock Gym Framingham';
    const site = 'https://centralrockgym.com/framingham/';
    assert.deepEqual(ids(wd(name, site, 42.31)), [['osm-n1', 'Q1']], '1,13 km væk: Wikidatas koordinat er afrundet');
    const both = [['osm-n1', undefined], ['wd-q1', 'Q1']];
    assert.deepEqual(ids(wd(name, 'https://centralrockgym.com/boston/', 42.31)), both, 'samme navn, anden hjemmeside');
    assert.deepEqual(ids(wd('Bouldering Annex', site, 42.31)), both, 'samme hjemmeside, andet navn: to filialer');
    assert.deepEqual(ids(wd(name, null, 42.31)), both, 'uden hjemmeside');
    assert.deepEqual(ids(wd(name, site, 42.2995)), both, 'over 2 km væk');
});

test('a gym from Wikidata keeps its stated city, also when the nearest gym is in the neighbouring city', () => {
    const wd = (id, country, city, lat, lng) => ({ id: `wd-q${id}`, wikidata: `Q${id}`, name: `Hal ${id}`, country, city, lat, lng, type: 'unknown', indoor: true, website: 'https://x.example/', source: 'wikidata', flags: [] });
    const cities = (gyms, wikidata) => Object.fromEntries(osm.supplementWithWikidata(gyms, wikidata).filter((g) => g.wikidata).map((g) => [g.wikidata, g.city]));
    const gent = mk(1, 'BE', 'Gent', { name: 'Klimzaal', lat: 51, lng: 3.7 });
    assert.deepEqual(cities([gent], [
        wd(1, 'BE', 'Andere', 51.04, 3.7), wd(2, 'BE', 'Merelbeke', 50.98, 3.72), // two different neighbours
        wd(3, 'BE', 'Ghent', 51.02, 3.72), // a documented variant
        wd(4, 'BE', null, 51.01, 3.69), // no city stated: the nearest gym's
        wd(5, 'BE', null, 50.5, 4.7), wd(6, 'BE', 'Bruges', 51.33, 3.2)
    ]), { Q1: 'Andere', Q2: 'Merelbeke', Q3: 'Gent', Q4: 'Gent', Q5: null, Q6: 'Brugge' });
});

test('a state is told from a city of the same name by its Wikidata id, with and without a gym nearby', () => {
    const uri = (id) => ({ value: `http://www.wikidata.org/entity/${id}` });
    const row = (id, lat, lng, places) => places.map(([place, label]) => ({
        item: uri(id), itemLabel: { value: `Hal ${id}` }, coord: { value: `Point(${lng} ${lat})` }, cc: { value: 'US' },
        website: { value: 'https://x.example' }, place: uri(place), placeLabel: { value: label }
    }));
    const city = (gyms, rows) => osm.supplementWithWikidata(gyms, osm.normalizeWikidata(rows, '2026-12-22')).find((g) => g.wikidata).city;
    const town = ['Q594697', 'Washington']; // Washington, Pennsylvania
    const state = ['Q1223', 'Washington'];
    const neighbour = mk(1, 'US', 'East Washington', { name: 'Klimzaal', lat: 40.175, lng: -80.23 });
    assert.equal(city([neighbour], row('Q1', 40.17, -80.246, [town])), 'Washington', 'byen, med en nabohal i en anden by');
    assert.equal(city([], row('Q1', 40.17, -80.246, [town])), 'Washington', 'byen, uden nabohal');
    const spokane = mk(2, 'US', 'Spokane', { name: 'Klimzaal', lat: 47.66, lng: -117.42 });
    assert.equal(city([spokane], row('Q1', 47.65, -117.4, [state])), 'Spokane', 'delstaten, med nabohal');
    assert.equal(city([], row('Q1', 47.65, -117.4, [state])), null, 'delstaten, uden nabohal');
    // An item can state both, and Wikidata does not promise an order.
    assert.equal(city([], row('Q1', 40.17, -80.246, [state, town])), 'Washington');
    assert.equal(city([], row('Q1', 40.17, -80.246, [town, state])), 'Washington');
    assert.equal(city([], row('Q1', 42.28, -71.42, [['Q771', 'Massachusetts'], ['Q3', 'Framingham']])), 'Framingham');
});

test('every place in the Wikidata cache has its id, and no gym on the site has a state as its city', async () => {
    const { REGION_IDS } = await import('../scripts/lib/city-names.mjs');
    const { gyms } = JSON.parse(read('data/haller/wikidata.json'));
    for (const g of gyms) assert.equal(/^Q\d+$/.test(g.cityId || ''), Boolean(g.city), `${g.id}: ${g.city} uden Wikidata-id`);
    const published = new Map(all().gyms.map((g) => [g.wikidata, g]));
    for (const g of gyms) {
        if (REGION_IDS.has(g.cityId) && published.has(g.wikidata)) assert.notEqual(published.get(g.wikidata).city, g.city, g.name);
    }
});

test('every city variant points to a spelling OpenStreetMap uses in that country', async () => {
    const { CITY_VARIANTS } = await import('../scripts/lib/city-names.mjs');
    for (const [cc, names] of Object.entries(CITY_VARIANTS)) {
        const cities = new Set(JSON.parse(read(`data/haller/osm/${cc}.json`)).gyms.map((g) => g.city));
        for (const name of Object.values(names)) assert.ok(cities.has(name), `${cc}: ${name}`);
    }
});

test('the country list is all of ISO 3166-1 plus Kosovo, apart from the documented exceptions', async () => {
    const { ALL_COUNTRIES, NOT_FETCHED } = await import('../scripts/lib/countries.mjs');
    // Independent list: iso3166.tab from the IANA time zone database (249 codes).
    const ISO = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW';
    assert.deepEqual([...ALL_COUNTRIES, ...NOT_FETCHED].sort(), [...ISO.split(' '), 'XK'].sort());
    for (const cc of ALL_COUNTRIES) assert.ok(fs.existsSync(path.join(root, 'data', 'haller', 'osm', `${cc}.json`)), `${cc} er ikke hentet`);
});

test('two gyms listed as different places are both kept, although name and distance look like one gym', async () => {
    const { mergeGyms } = await import('../scripts/lib/osm-gyms.mjs');
    const manual = [{ id: 'dk-boulders-vanloese', name: 'Boulders Vanløse', lat: 55.6873, lng: 12.493002, source: 'manual' }];
    const osm = [[{ id: 'osm-n1', osm: 'node/1', name: 'Beta Boulders Vanløse', lat: 55.683479, lng: 12.491041, source: 'osm', flags: [] }]];
    assert.equal(mergeGyms(manual, osm).length, 1);
    assert.equal(mergeGyms(manual, osm, [{ manual: 'dk-boulders-vanloese', other: 'osm-n1' }]).length, 2);
    const shown = all().byCode.get('DK').gyms.map((g) => g.name);
    assert.ok(shown.includes('Boulders Vanløse') && shown.includes('Beta Boulders Vanløse'));
});
