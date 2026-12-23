// The daily round, its streak, the filters, "meaning first" and swipes (daily-round.js), with a fake clock and storage.
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const practice = require('../daily-round.js');
const learn = require('../learn.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const IDS = Array.from({ length: practice.ROUND_SIZE }, (_, i) => 't' + i);
const originalTz = process.env.TZ;
afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
});

function fakeStorage(initial) {
    const map = new Map(initial ? [[practice.KEY, initial]] : []);
    return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
}

// Local wall-clock time in the current TZ.
function setup(start, storage = fakeStorage()) {
    let now = new Date(start);
    const daily = practice.createDaily(storage, () => now);
    const play = (knew = IDS.length) => {
        const r = daily.start(() => IDS.slice());
        let last;
        r.ids.slice(r.answers.length).forEach((id, i) => { last = daily.answer(id, i < knew); });
        return last;
    };
    return { daily, storage, play, at: (time) => { now = new Date(time); } };
}

test('a first visit has no round and no streak; a finished round gives a streak of one', () => {
    const { daily, play } = setup('2026-12-22T10:00:00');
    assert.deepEqual(daily.status(), { state: 'new', total: 10, answered: 0, knew: 0, streak: 0, best: 0, doneToday: false });
    assert.deepEqual(play(7), { state: 'done', knew: 7, total: 10 });
    assert.deepEqual(daily.status(), { state: 'done', total: 10, answered: 10, knew: 7, streak: 1, best: 1, doneToday: true });
});

test('the day changes at local midnight: a round at 23:59 and one at 00:01 are two days', () => {
    for (const tz of ['UTC', 'Europe/Copenhagen', 'America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata']) {
        process.env.TZ = tz;
        const { daily, play, at } = setup('2026-12-22T00:01:00');
        play();
        at('2026-12-22T23:59:00');
        assert.equal(daily.status().state, 'done', `${tz}: samme dag`);
        at('2026-12-23T00:01:00');
        assert.equal(daily.status().state, 'new', `${tz}: ny dag, ny runde`);
        assert.equal(daily.status().streak, 1, `${tz}: gårsdagens streak lever endnu`);
        play();
        assert.equal(daily.status().streak, 2, tz);
    }
});

test('a missed day ends the streak, and the longest streak is kept', () => {
    const { daily, play, at } = setup('2026-12-20T10:00:00');
    play();
    at('2026-12-21T10:00:00');
    play();
    at('2026-12-22T10:00:00');
    play();
    assert.equal(daily.status().streak, 3);
    at('2026-12-23T23:59:00');
    assert.equal(daily.status().streak, 3, 'dagen er ikke slut, så streaken lever');
    at('2026-12-24T00:01:00');
    assert.equal(daily.status().streak, 0, 'den 23. blev sprunget over');
    assert.equal(daily.status().best, 3);
    play();
    assert.equal(daily.status().streak, 1);
    assert.equal(daily.status().best, 3);
});

test('daylight saving time neither skips nor repeats a day', () => {
    process.env.TZ = 'Europe/Copenhagen';
    for (const [first, second, third] of [['2026-03-28', '2026-03-29', '2026-03-30'], ['2026-10-24', '2026-10-25', '2026-10-26']]) {
        const { daily, play, at } = setup(`${first}T23:30:00`);
        play();
        at(`${second}T00:30:00`);
        play();
        at(`${second}T23:30:00`);
        assert.equal(daily.status().state, 'done', second);
        at(`${third}T00:30:00`);
        play();
        assert.equal(daily.status().streak, 3, third);
    }
});

test('travelling between time zones never breaks or inflates the streak', () => {
    process.env.TZ = 'Asia/Tokyo';
    const { daily, play, at } = setup('2026-12-21T09:00:00+09:00');
    play();
    at('2026-12-22T09:00:00+09:00');
    play();
    assert.equal(daily.status().streak, 2);
    process.env.TZ = 'America/Los_Angeles'; // still 21 December here
    at('2026-12-22T12:00:00+09:00');
    assert.equal(daily.status().state, 'done', 'runden for den 22. er allerede taget');
    assert.equal(daily.status().streak, 2);
    play();
    assert.equal(daily.status().streak, 2, 'tæller ikke to gange');
    at('2026-12-23T12:00:00-08:00');
    assert.equal(daily.status().state, 'new');
    play();
    assert.equal(daily.status().streak, 3);
});

test('a round finished after midnight counts for the day it was started, and today is still open', () => {
    const { daily, at } = setup('2026-12-22T23:58:00');
    daily.start(() => IDS.slice());
    IDS.slice(0, 9).forEach((id) => daily.answer(id, true));
    at('2026-12-23T00:02:00');
    assert.equal(daily.answer(IDS[9], true).state, 'done');
    assert.equal(daily.status().state, 'new');
    assert.equal(daily.status().streak, 1);
});

test('a round can be resumed the same day and is replaced the next', () => {
    const storage = fakeStorage();
    const first = setup('2026-12-22T10:00:00', storage);
    first.daily.start(() => IDS.slice());
    first.daily.answer('t0', true);
    first.daily.answer('t1', false);
    const reloaded = setup('2026-12-22T18:00:00', storage);
    assert.deepEqual([reloaded.daily.status().state, reloaded.daily.status().answered, reloaded.daily.status().knew], ['started', 2, 1]);
    assert.deepEqual(reloaded.daily.start(() => ['x']).ids, IDS, 'samme kort efter genindlæsning');
    assert.deepEqual(reloaded.daily.start(() => ['ny'], (id) => id !== 't3').ids, ['ny'], 'en fjernet term giver en ny runde');
    reloaded.at('2026-12-23T08:00:00');
    assert.equal(reloaded.daily.status().state, 'new');
    assert.deepEqual(reloaded.daily.start(() => ['x']).ids, ['x']);
});

test('a second round on the same day leaves the streak as it was', () => {
    const { daily, play, at } = setup('2026-12-21T10:00:00');
    play();
    at('2026-12-22T10:00:00');
    play();
    const again = daily.start(() => IDS.slice(), () => false); // the stored round has terms that no longer exist
    again.ids.forEach((id) => daily.answer(id, true));
    assert.equal(daily.status().state, 'done');
    assert.equal(daily.status().streak, 2);
});

test('an answer from a second tab that is behind is not recorded', () => {
    const storage = fakeStorage();
    const a = setup('2026-12-22T10:00:00', storage).daily;
    const b = setup('2026-12-22T10:00:00', storage).daily;
    a.start(() => IDS.slice());
    b.start(() => ['noget-andet']);
    assert.equal(a.answer('t0', true).state, 'next');
    assert.equal(b.answer('t0', true).state, 'stale');
    assert.equal(b.status().answered, 1);
});

test('reset clears round and streak; broken, invalid or blocked storage starts fresh', () => {
    const { daily, storage, play } = setup('2026-12-22T10:00:00');
    play();
    daily.reset();
    assert.deepEqual([daily.status().state, daily.status().streak, daily.status().best], ['new', 0, 0]);
    assert.equal(practice.createDaily(storage).status().best, 0);
    for (const bad of ['{not json', '[]', '{"streak":"9","best":1,"lastDay":null,"round":null}', '{"streak":1,"best":1,"lastDay":1,"round":{"day":1}}']) {
        const s = setup('2026-12-22T10:00:00', fakeStorage(bad));
        assert.equal(s.daily.status().streak, 0, bad);
        assert.equal(s.play().state, 'done', bad);
    }
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const s = setup('2026-12-22T10:00:00', blocked);
    s.play();
    assert.equal(s.daily.status().streak, 1, 'virker i hukommelsen under besøget');
});

test('a full storage keeps an older saved state readable, but the round goes on in memory', () => {
    const storage = fakeStorage();
    const { daily, play, at } = setup('2026-12-21T10:00:00', storage);
    play();
    const write = storage.setItem;
    storage.setItem = () => { throw new Error('QuotaExceededError'); };
    at('2026-12-22T10:00:00');
    assert.equal(play(6).state, 'done', 'runden kan spilles til ende');
    assert.deepEqual([daily.status().state, daily.status().knew, daily.status().streak], ['done', 6, 2]);
    daily.reset();
    assert.deepEqual([daily.status().state, daily.status().streak], ['new', 0], 'nulstilling virker under besøget');

    // Once writing works again, storage is the source: a change from another tab is seen.
    storage.setItem = write;
    play();
    assert.equal(practice.createDaily(storage, () => new Date('2026-12-22T10:00:00')).status().streak, 1);
    storage.map.delete(practice.KEY);
    practice.createDaily(storage, () => new Date('2026-12-22T10:00:00')).start(() => IDS.slice());
    assert.equal(daily.status().state, 'started');
});

test('after a failed write, a newer round saved by another tab wins over memory', () => {
    const storage = fakeStorage();
    const { daily, play, at } = setup('2026-12-21T10:00:00', storage);
    play();
    const write = storage.setItem;
    storage.setItem = () => { throw new Error('QuotaExceededError'); };
    at('2026-12-22T10:00:00');
    daily.start(() => IDS.slice());
    daily.answer('t0', true);
    assert.equal(daily.status().answered, 1, 'uden ændringer i lageret gælder hukommelsen');

    storage.setItem = write;
    setup('2026-12-22T10:05:00', storage).play(4);
    assert.deepEqual([daily.status().state, daily.status().knew, daily.status().streak], ['done', 4, 2]);
    assert.equal(daily.answer('t1', true).state, 'stale', 'den gamle runde må ikke overskrive den færdige');
    assert.equal(practice.createDaily(storage, () => new Date('2026-12-22T10:10:00')).status().state, 'done');
});

test('a clock that was once far ahead cannot lock the daily round', () => {
    const { daily, play, at } = setup('2030-01-01T10:00:00');
    play();
    at('2026-12-22T10:00:00');
    assert.equal(daily.status().state, 'new');
    assert.equal(daily.status().streak, 0);
    play();
    assert.equal(daily.status().streak, 1);
});

test('a round takes due cards first, then new cards from easy to hard, and is always full', () => {
    const cards = Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, level: (i % 3) + 1 }));
    let now = new Date('2026-12-20T10:00:00');
    const map = new Map();
    const store = learn.createStore({ getItem: (k) => map.get(k) || null, setItem: (k, v) => map.set(k, v) }, () => now);
    store.answer('c2', true);
    store.answer('c5', true); // both level 3, due tomorrow
    now = new Date('2026-12-21T10:00:00');
    const round = practice.pickRound(cards, store, 10);
    assert.equal(new Set(round).size, 10);
    assert.ok(round.includes('c2') && round.includes('c5'), 'forfaldne kort skal med');
    const levels = round.filter((id) => id !== 'c2' && id !== 'c5').map((id) => cards.find((c) => c.id === id).level);
    assert.deepEqual([...new Set(levels)], [1], 'nye kort: de lette først');
    cards.forEach((c) => store.answer(c.id, true));
    assert.equal(practice.pickRound(cards, store, 10).length, 10, 'fyldes op, når intet er forfaldent');
});

test('every category has cards at every difficulty, and the filters combine', async () => {
    const { loadData } = await import('../scripts/lib/site.mjs');
    const data = loadData();
    assert.equal(practice.filterCards(data.cards, 'all', 'all').length, data.cards.length);
    for (const category of Object.keys(data.categories)) {
        for (const level of ['1', '2', '3']) {
            const cards = practice.filterCards(data.cards, category, level);
            assert.ok(cards.length > 0, `${category} har ingen termer på niveau ${level}`);
            assert.ok(cards.every((c) => c.category === category && c.level === Number(level)));
        }
    }
});

test('"meaning first" hides the term in its own definition in every language', async () => {
    assert.equal(practice.maskTerm('Good edges are positive; an edge is small.', 'Edge'), 'Good […] are positive; an […] is small.');
    assert.equal(practice.maskTerm('Gripping the wall', 'Grip!'), 'Gripping the wall', 'kun korte endelser');
    assert.equal(practice.maskTerm('Det kræver hud.', 'Hud'), 'Det kræver […].');
    assert.equal(practice.maskTerm('En kalkbold', 'Kalk'), 'En kalkbold');
    const { loadData, LANGS } = await import('../scripts/lib/site.mjs');
    for (const card of loadData().cards) {
        for (const lang of LANGS) {
            const { term, definition } = card[lang];
            const words = practice.maskTerm(definition, term).toLowerCase().split(/[^\p{L}\p{N}-]+/u);
            if (!/[\s-]/.test(term)) assert.ok(!words.includes(term.toLowerCase()), `${lang}: ${term} står stadig i forklaringen`);
        }
    }
});

test('swipes must be long and mostly horizontal', () => {
    assert.equal(practice.swipeDirection(90, 10), 'right');
    assert.equal(practice.swipeDirection(-90, -10), 'left');
    assert.equal(practice.swipeDirection(30, 0), null, 'et tryk, der glider lidt');
    assert.equal(practice.swipeDirection(80, 70), null, 'skråt: brugeren scroller');
});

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
