// The browser code's pure functions, straight from klient/ (Node reads the types away).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { boxDistance, distanceKm } from '../../klient/afstand.ts';
import { normalize } from '../../klient/liste.ts';
import { progress } from '../../klient/ord.ts';
import { convertGrade } from '../../klient/omregner.ts';
import { pickLanguage } from '../../klient/sprog.ts';
import { cleaner, outbound } from '../../klient/statistik.ts';

const SITE = 'https://boulderlingo.com';

test('the grade converter answers with one grade or the span of grades on every other scale', () => {
    const grades = createRequire(import.meta.url)('../../indhold/grader.json');
    const answer = (kind, column, value) => Object.fromEntries(convertGrade(grades[kind], column, value).equivalents.map((e) => [e.scale, e.grade]));
    assert.deepEqual(answer('boulder', 0, '7A'), { v: 'V6' });
    assert.deepEqual(answer('boulder', 1, 'V3'), { font: '6A–6A+' });
    assert.deepEqual(answer('route', 0, '6a'), { uiaa: 'VI+', yds: '5.10b', british: '5b' });
    assert.deepEqual(answer('route', 2, '5.12a'), { french: '7a+', uiaa: 'IX-', british: '6b' });
    assert.deepEqual(answer('route', 0, '9c'), { uiaa: 'XII+', yds: '5.15d' }, 'the British scale stops before 9c');
    assert.deepEqual(answer('route', 3, '4a'), { french: '4a–4b', uiaa: 'IV+–V-', yds: '5.5–5.6' });
    assert.deepEqual(convertGrade(grades.boulder, 1, 'V3').rows, [5, 6]);
    assert.deepEqual(convertGrade(grades.route, 0, 'x'), { rows: [], equivalents: [] });
});

test('statistics keep only utm_* and ref from an address, and only the path of a referrer', () => {
    const clean = cleaner(SITE);
    assert.deepEqual(clean('event', { name: 'x', url: '/da/termer.html?category=grip&utm_source=a&ref=b&q=hemmeligt#h=180' }), { name: 'x', url: '/da/termer.html?utm_source=a&ref=b' });
    assert.equal(clean('event', { name: 'x', url: '/', referrer: '/da/?q=1' }).referrer, '/da/');
    assert.equal(clean('event', { name: 'x', url: '/', referrer: 'https://example.com/a?b=c#d' }).referrer, 'https://example.com/a');
    assert.equal('referrer' in clean('event', { name: 'x', url: '/', referrer: 'http://[' }), false);
    assert.equal(clean('event', { url: 'http://[' }), false);
});

test('the same page view is counted once in a row, and events always count', () => {
    const clean = cleaner(SITE);
    assert.ok(clean('event', { url: '/a?x=1' }));
    assert.equal(clean('event', { url: '/a?x=2' }), false);
    assert.ok(clean('event', { url: '/a', name: 'Filter' }));
    assert.ok(clean('event', { url: '/b' }));
    assert.ok(clean('event', { url: '/a' }));
});

test('an outbound link is reported without its query and hash', () => {
    assert.equal(outbound('https://www.openstreetmap.org/?mlat=55.6#map=1', `${SITE}/da/`), 'https://www.openstreetmap.org/');
    for (const href of ['/da/quiz.html', `${SITE}/x`, 'mailto:a@b.dk', 'http://[']) assert.equal(outbound(href, `${SITE}/da/`), null, href);
});

test('a better language is suggested only when the reader does not already have one of their own', () => {
    const all = ['en', 'da', 'de'];
    assert.equal(pickLanguage(['da-DK', 'en'], 'en', all), 'da');
    assert.equal(pickLanguage(['nb-NO'], 'en', all), 'da');
    assert.equal(pickLanguage(['en-GB', 'da'], 'en', all), null);
    assert.equal(pickLanguage(['pl', 'de'], 'en', all), 'de');
    assert.equal(pickLanguage(['pl'], 'en', all), null);
    assert.equal(pickLanguage([], 'en', all), null);
});

test('the search ignores case and accents', () => {
    assert.equal(normalize('Arête ÉGYPTIEN'), 'arete egyptien');
});

test('saved progress from the old site is read as it is', () => {
    // learn.js wrote it: box 4 and up is learned.
    const { createStore, LEARNED_BOX, KEY } = createRequire(import.meta.url)('../../learn.js');
    const memory = new Map();
    const store = createStore({ getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) }, () => new Date(day * 86400000));
    let day = 20000;
    // One card on each side of the limit: 'crimp' ends in box 4 and 'jug' in box 3.
    for (const [id, times] of [['crimp', 3], ['jug', 2]]) for (let i = 0; i < times; i++) { store.answer(id, true); day += 20; }
    assert.deepEqual(['crimp', 'jug'].map((id) => JSON.parse(memory.get(KEY)).cards[id].box), [4, 3]);
    store.answer('sloper', false);
    const ids = ['crimp', 'jug', 'sloper', 'pinch'];
    const { seen, learned, total } = store.progress(ids);
    assert.equal(learned, 1);
    assert.equal(LEARNED_BOX, 4);
    assert.deepEqual(progress(memory.get(KEY), ids), { seen, learned, total });
    for (const saved of [null, '', '{', 'null', '[]', '{"cards":null}', '7']) assert.deepEqual(progress(saved, ids), { seen: 0, learned: 0, total: 4 }, String(saved));
});

test('the distance to a country is never longer than the distance to a place in it', () => {
    const box = [8, 54.5, 15.2, 57.8];
    assert.equal(boxDistance({ lat: 55.7, lng: 12.5 }, box), 0);
    assert.ok(Math.abs(distanceKm({ lat: 55.676, lng: 12.568 }, { lat: 56.162, lng: 10.203 }) - 157) < 1, 'København til Aarhus');
    for (const p of [{ lat: 65, lng: 25 }, { lat: 40, lng: 11 }, { lat: 56, lng: -20 }, { lat: 80, lng: 170 }, { lat: -30, lng: 10 }]) {
        let nearest = Infinity;
        for (let lat = box[1]; lat <= box[3]; lat += 0.1) for (let lng = box[0]; lng <= box[2]; lng += 0.1) nearest = Math.min(nearest, distanceKm(p, { lat, lng }));
        const d = boxDistance(p, box);
        assert.ok(d <= nearest + 0.01 && nearest - d < 15, `${JSON.stringify(p)}: ${d} ${nearest}`);
    }
});
