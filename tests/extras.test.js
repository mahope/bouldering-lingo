// Term of the day and the grade converter.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function load(file) {
    const window = {};
    vm.runInNewContext(read(file), { window, document: { getElementById: () => null, querySelectorAll: () => [] } });
    return window.BL;
}

test('the term of the day is the same all day, changes daily and shows every term before repeating', () => {
    const { dailyTermIndex } = load('daily-term.js');
    for (const count of [163, 37, 74, 1]) {
        const seen = new Set();
        const start = Date.parse('2026-12-21T00:00:00Z');
        for (let d = 0; d < count; d++) {
            const date = new Date(start + d * 864e5).toISOString().slice(0, 10);
            const i = dailyTermIndex(date, count);
            assert.ok(i >= 0 && i < count && Number.isInteger(i), `${date}: ${i}`);
            assert.equal(dailyTermIndex(date, count), i, 'skal være deterministisk');
            seen.add(i);
        }
        assert.equal(seen.size, count, `${count} termer: ikke alle vist på ${count} dage`);
    }
    assert.notEqual(dailyTermIndex('2026-12-21', 163), dailyTermIndex('2026-12-22', 163));
});

test('the grade converter maps within boulder and route scales and spans several rows when a grade does', async () => {
    const BL = load('grades-page.js');
    const convertGrade = (...args) => JSON.parse(JSON.stringify(BL.convertGrade(...args)));
    const g = await import('../scripts/lib/grades.mjs');
    const boulder = { scales: g.BOULDER_SCALES, rows: g.BOULDER };
    const route = { scales: g.ROUTE_SCALES, rows: g.ROUTE };
    assert.deepEqual(convertGrade(boulder, 0, '7A').equivalents, { v: 'V6' });
    assert.deepEqual(convertGrade(boulder, 1, 'V3').equivalents, { font: '6A–6A+' });
    assert.deepEqual(convertGrade(route, 0, '6a').equivalents, { uiaa: 'VI+', yds: '5.10b', british: '5b' });
    assert.deepEqual(convertGrade(route, 2, '5.12a').equivalents, { french: '7a+', uiaa: 'IX-', british: '6b' });
    assert.deepEqual(convertGrade(route, 0, '9c').equivalents, { uiaa: 'XII+', yds: '5.15d' }, 'ingen britisk grad på 9c');
    assert.deepEqual(convertGrade(route, 0, 'x').rows, []);
});

test('grade tables run from easy to hard and every row is complete', async () => {
    const g = await import('../scripts/lib/grades.mjs');
    for (const r of g.BOULDER) assert.equal(r.length, g.BOULDER_SCALES.length);
    for (const r of g.ROUTE) assert.equal(r.length, g.ROUTE_SCALES.length);
    const yds = g.ROUTE.map((r) => r[2]);
    const ydsKey = (v) => { const m = v.match(/^5\.(\d+)([a-d]?)$/); return Number(m[1]) * 10 + (m[2] ? m[2].charCodeAt(0) - 96 : 0); };
    for (let i = 1; i < yds.length; i++) assert.ok(ydsKey(yds[i]) > ydsKey(yds[i - 1]), `YDS ikke stigende ved ${yds[i]}`);
    const vNum = (v) => (v === 'VB' ? -2 : v === 'V0-' ? -1 : Number(v.slice(1)));
    for (let i = 1; i < g.BOULDER.length; i++) assert.ok(vNum(g.BOULDER[i][1]) >= vNum(g.BOULDER[i - 1][1]), `V-skala falder ved ${g.BOULDER[i][0]}`);
});

test('every language\'s grades page has the converter, both tables and the caveat; every home page has the term of the day', async () => {
    const { PAGES } = await import('../scripts/lib/site.mjs');
    const { UI } = await import('../scripts/lib/i18n.mjs');
    const file = (url) => url.replace(/^\//, '').replace(/(^|\/)$/, '$1index.html');
    for (const lang of Object.keys(PAGES.grades)) {
        const html = read(file(PAGES.grades[lang]));
        assert.match(html, /id="gradePick"/, lang);
        assert.match(html, /id="grades-boulder"/, lang);
        assert.match(html, /id="grades-route"/, lang);
        assert.ok(html.includes(UI[lang].extras.caveat.replace(/’/g, '’')), `${lang}: forbehold mangler`);
        assert.match(html, /grades-page\.js\?v=/, lang);
        const home = read(file(PAGES.home[lang]));
        assert.match(home, /id="dailyTerm"/, `${lang}: dagens term mangler`);
        assert.match(home, /daily-term\.js\?v=/, lang);
    }
});
