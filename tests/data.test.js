// Term data, UI strings and gym data: every language must always be complete.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const gymsData = require('../indhold/haller/manuelle.json');
const { countries } = require('../indhold/lande.json');
const CARD_FIELDS = ['term', 'definition', 'example'];
// The site's languages. Kept literal here on purpose: dropping a language from config.mjs must be a visible change.
const LANGS = ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'];

// indhold/ord/ord.json merged with indhold/ord/<lang>.json, as scripts/lib/site.mjs reads them.
let data;
let slugify;
test.before(async () => {
    const site = await import('../scripts/lib/site.mjs');
    const config = await import('../scripts/config.mjs');
    assert.deepEqual(config.LANGS, LANGS, 'config.mjs LANGS');
    data = site.loadData();
    slugify = site.slugify;
});

const isText = (v) => typeof v === 'string' && v.trim().length > 0;

test('every term has every field in every language', () => {
    for (const card of data.cards) {
        for (const lang of LANGS) {
            assert.ok(card[lang] && typeof card[lang] === 'object', `${card.id}: mangler sproget ${lang}`);
            for (const field of CARD_FIELDS) {
                assert.ok(isText(card[lang][field]), `${card.id}: ${lang}.${field} mangler eller er tom`);
            }
            assert.deepEqual(Object.keys(card[lang]).filter((k) => k !== 'mark').sort(), [...CARD_FIELDS].sort(), `${card.id}: ${lang} har ukendte felter`);
        }
        const extra = Object.keys(card).filter((k) => !['id', 'category', 'level', 'beginner', 'related', ...LANGS].includes(k));
        assert.deepEqual(extra, [], `${card.id}: ukendte felter ${extra}`);
    }
});

test('there are at least 150 terms with unique ids and valid categories', () => {
    assert.ok(data.cards.length >= 150, `kun ${data.cards.length} termer`);
    const ids = new Set();
    for (const card of data.cards) {
        assert.match(card.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `ugyldigt id ${card.id}`);
        assert.ok(!ids.has(card.id), `dublet-id ${card.id}`);
        ids.add(card.id);
        assert.ok(data.categories[card.category], `${card.id}: ukendt kategori ${card.category}`);
    }
});

test('term URLs (slugs) are unique within each language', () => {
    for (const lang of LANGS) {
        const seen = new Map();
        for (const card of data.cards) {
            const slug = slugify(card[lang].term, lang);
            assert.ok(slug, `${card.id}: tom slug på ${lang}`);
            assert.ok(!seen.has(slug), `${lang}: ${card.id} og ${seen.get(slug)} får samme URL (${slug})`);
            seen.set(slug, card.id);
        }
    }
});

test('related terms point to existing, other terms', () => {
    const ids = new Set(data.cards.map((c) => c.id));
    for (const card of data.cards) {
        for (const rel of card.related || []) {
            assert.ok(ids.has(rel), `${card.id}: relateret term ${rel} findes ikke`);
            assert.notEqual(rel, card.id, `${card.id}: peger på sig selv`);
        }
    }
});

test('categories have a name and description in every language, and every category has terms', () => {
    for (const [id, cat] of Object.entries(data.categories)) {
        for (const lang of LANGS) {
            assert.ok(isText(cat[lang] && cat[lang].name), `${id}: ${lang}.name mangler`);
            assert.ok(isText(cat[lang] && cat[lang].description), `${id}: ${lang}.description mangler`);
        }
        assert.ok(data.cards.some((c) => c.category === id), `${id}: ingen termer`);
    }
});

test('every term has a difficulty from 1 to 3, and beginner terms are easy', () => {
    for (const card of data.cards) {
        assert.ok([1, 2, 3].includes(card.level), `${card.id}: level er ${card.level}`);
        if (card.beginner) assert.equal(card.level, 1, `${card.id}: begynderterm skal være let`);
    }
});

test('the beginner list has around 20 terms', () => {
    const n = data.cards.filter((c) => c.beginner).length;
    assert.ok(n >= 15 && n <= 30, `${n} begyndertermer`);
});

test('UI strings have exactly the same keys and placeholders in every language', async () => {
    const UI = Object.fromEntries(fs.readdirSync(path.join(root, 'indhold/tekster')).map((f) => [path.basename(f, '.json'), require(`../indhold/tekster/${f}`)]));
    const keys = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, prefix + k + '.') : [prefix + k]));
    assert.deepEqual(Object.keys(UI).sort(), [...LANGS].sort());
    // {inCountry} is {country} with the language's "in" and article; German and French phrase it without "in".
    const vars = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => (m[1] === 'inCountry' ? 'country' : m[1])).sort().join(',');
    for (const lang of LANGS) {
        assert.deepEqual(keys(UI[lang]).sort(), keys(UI.en).sort(), `UI-nøgler på ${lang} afviger fra engelsk`);
        for (const key of keys(UI.en)) {
            const get = (l) => key.split('.').reduce((o, k) => o[k], UI[l]);
            assert.equal(vars(get(lang)), vars(get('en')), `${lang}.${key}: andre {pladsholdere} end på engelsk`);
        }
    }
    for (const lang of LANGS) {
        for (const key of keys(UI[lang])) {
            const value = key.split('.').reduce((o, k) => o[k], UI[lang]);
            assert.ok(isText(value), `${lang}.${key} er tom`);
        }
    }
    const same = LANGS.filter((l) => l !== 'en').flatMap((l) => Object.keys(UI.en.practice).filter((k) => UI[l].practice[k] === UI.en.practice[k]).map((k) => `${l}.${k}`));
    assert.deepEqual(same, ['fr.modeLabel'], 'uoversatte tekster i øvelserne (kun fransk "Mode" er ens)');
});

test('grade tables run from easy to hard and every row is complete', () => {
    const { boulder, route } = require('../indhold/grader.json');
    for (const t of [boulder, route]) for (const r of t.rows) assert.equal(r.length, t.scales.length);
    const yds = route.rows.map((r) => r[2]);
    const ydsKey = (v) => { const m = v.match(/^5\.(\d+)([a-d]?)$/); return Number(m[1]) * 10 + (m[2] ? m[2].charCodeAt(0) - 96 : 0); };
    for (let i = 1; i < yds.length; i++) assert.ok(ydsKey(yds[i]) > ydsKey(yds[i - 1]), `YDS ikke stigende ved ${yds[i]}`);
    const vNum = (v) => (v === 'VB' ? -2 : v === 'V0-' ? -1 : Number(v.slice(1)));
    for (let i = 1; i < boulder.rows.length; i++) assert.ok(vNum(boulder.rows[i][1]) >= vNum(boulder.rows[i - 1][1]), `V-skala falder ved ${boulder.rows[i][0]}`);
});

test('every content page exists in every language with title and description', () => {
    const dir = path.join(root, 'indhold', 'artikler');
    const ids = new Set(fs.readdirSync(dir).map((f) => f.split('.')[0]));
    for (const id of ids) {
        for (const lang of LANGS) {
            const file = path.join(dir, `${id}.${lang}.html`);
            assert.ok(fs.existsSync(file), `${id}.${lang}.html mangler`);
            const head = fs.readFileSync(file, 'utf8').split('---')[1] || '';
            assert.match(head, /\ntitle: .+/, `${id}.${lang}: title mangler`);
            assert.match(head, /\ndescription: .+/, `${id}.${lang}: description mangler`);
        }
    }
});

test('gym data follows the world-ready schema', () => {
    const ids = new Set();
    for (const g of gymsData.gyms) {
        assert.match(g.id, /^[a-z]{2}-[a-z0-9-]+$/, `ugyldigt id ${g.id}`);
        assert.ok(!ids.has(g.id), `dublet ${g.id}`);
        ids.add(g.id);
        assert.ok(g.id.startsWith(g.country.toLowerCase() + '-'), `${g.id}: id skal starte med landekoden`);
        assert.ok(countries[g.country], `${g.id}: ukendt land ${g.country}`);
        assert.ok(gymsData.regions[g.region] && gymsData.regions[g.region].country === g.country, `${g.id}: ukendt region ${g.region}`);
        assert.ok(gymsData.sources[g.source], `${g.id}: ukendt kilde ${g.source}`);
        assert.ok(gymsData.licenses[g.license], `${g.id}: ukendt licens ${g.license}`);
        assert.ok(isText(g.name) && isText(g.city), `${g.id}: navn eller by mangler`);
        assert.ok(g.lat >= -90 && g.lat <= 90 && g.lng >= -180 && g.lng <= 180, `${g.id}: ugyldige koordinater`);
        assert.match(g.website, /^https:\/\//, `${g.id}: hjemmeside skal være https`);
        assert.ok(Array.isArray(g.disciplines) && g.disciplines.length && g.disciplines.every((d) => ['boulder', 'rope'].includes(d)), `${g.id}: disciplines`);
        assert.ok(['commercial', 'club'].includes(g.operator), `${g.id}: operator`);
    }
    for (const region of Object.values(gymsData.regions)) {
        for (const lang of ['en', 'da']) assert.ok(isText(region[lang]), 'region mangler navn på ' + lang);
    }
    for (const source of Object.values(gymsData.sources)) {
        for (const lang of ['en', 'da']) assert.ok(isText(source.note[lang]), 'kilde mangler note på ' + lang);
    }
});
