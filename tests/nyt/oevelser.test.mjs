// The exercises' rules in klient/: the old site's own tests, saved progress carried between the two sites, and the rules
// the old site had no tests for. The pages themselves are run in real browsers by tests/browser/oevelser.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import * as learn from '../../klient/gentagelse.ts';
import { afterAnswer, dailyTermIndex, filterTerms, known, maskTerm, swipeDirection } from '../../klient/oevelse.ts';
import { askAbout, pickQuiz, QUESTIONS, scoreBand } from '../../klient/quizregler.ts';
import * as round from '../../klient/runde.ts';
import { OLD_SITE } from '../../scripts/lib/facit.mjs';

const require = createRequire(import.meta.url);
const NEW = {
    learn: { ...learn, KEY: learn.PROGRESS_KEY },
    practice: { ...round, KEY: round.DAILY_KEY, filterCards: filterTerms, maskTerm, swipeDirection },
};
const OLD = { learn: require(path.join(OLD_SITE, 'learn.js')), practice: require(path.join(OLD_SITE, 'daily-round.js')) };

require('../faelles/gentagelse.js')(NEW.learn);
require('../faelles/runde.js')(NEW);
require('../faelles/dagens-ord.js')(dailyTermIndex);

test('without any words the term of the day still gives an answer', () => {
    assert.equal(dailyTermIndex('2026-12-23', 0), 0);
});

const memory = (entries = []) => {
    const map = new Map(entries);
    return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};
const IDS = Array.from({ length: 12 }, (_, i) => `ord-${i}`);
const DAY = 86400000;

test('the storage keys are the old ones', () => {
    assert.equal(NEW.learn.KEY, OLD.learn.KEY);
    assert.equal(NEW.practice.KEY, OLD.practice.KEY);
});

test('both sites write and read exactly the same progress, whichever one is used on which day', () => {
    // The same 40 days of answers in three browsers: only the old site, only the new one, and the two taking turns.
    const play = (siteOn) => {
        const storage = memory();
        let now = Date.UTC(2026, 11, 1, 12);
        for (let day = 0; day < 40; day++, now += DAY) {
            const site = siteOn(day);
            const store = site.learn.createStore(storage, () => new Date(now));
            const daily = site.practice.createDaily(storage, () => new Date(now));
            if (day % 9 !== 8) {
                const { ids } = daily.start(() => IDS.slice(day % 3, (day % 3) + 10));
                // On some days the round is left half finished.
                ids.slice(0, day % 7 === 6 ? 4 : 10).forEach((id, i) => {
                    const knew = (day * 5 + i) % 4 !== 0;
                    store.answer(id, knew);
                    daily.answer(id, knew);
                });
            }
        }
        const store = siteOn(40).learn.createStore(storage, () => new Date(now));
        return { saved: Object.fromEntries(storage.map), progress: store.progress(IDS), due: store.queue(IDS).due };
    };
    const old = play(() => OLD);
    assert.ok(old.progress.learned > 0 && old.progress.learned < IDS.length, JSON.stringify(old.progress));
    assert.ok(JSON.parse(old.saved[OLD.practice.KEY]).best > 3);
    assert.deepEqual(play(() => NEW), old);
    assert.deepEqual(play((day) => (day % 2 ? NEW : OLD)), old);
    assert.deepEqual(play((day) => (day < 20 ? OLD : NEW)), old);
    assert.deepEqual(play((day) => (day < 20 ? NEW : OLD)), old);
});

test('damaged progress never stops the page, and one unreadable card does not cost the others', () => {
    for (const saved of ['', '{', 'null', '[]', '{"cards":null}', '{"cards":[]}', '7', '"x"']) {
        const store = learn.createStore(memory([[NEW.learn.KEY, saved]]));
        assert.deepEqual(store.progress(['crimp']), { total: 1, seen: 0, learned: 0, pct: 0 }, saved);
        assert.equal(store.answer('crimp', true), 2, saved);
    }
    const cards = { crimp: { box: 4, due: 1, seen: 3 }, jug: null, sloper: { box: 'x' }, pinch: 5, fremtid: { box: 2, due: 1, nyt: true } };
    const storage = memory([[NEW.learn.KEY, JSON.stringify({ v: 1, cards, ekstra: 'bliver' })]]);
    const store = learn.createStore(storage);
    assert.deepEqual(store.progress(Object.keys(cards)), { total: 5, seen: 2, learned: 1, pct: 20 });
    assert.equal(store.answer('jug', true), 2);
    const after = JSON.parse(storage.map.get(NEW.learn.KEY));
    assert.deepEqual([after.ekstra, after.cards.crimp, after.cards.fremtid], ['bliver', cards.crimp, cards.fremtid]);
});

test('a name every object has is not a card', () => {
    const store = learn.createStore(memory());
    for (const id of ['constructor', 'toString', '__proto__']) assert.equal(store.get(id), null, id);
});

test('two open tabs do not overwrite each other\'s answers', () => {
    const storage = memory();
    const [a, b] = [learn.createStore(storage), learn.createStore(storage)];
    a.answer('crimp', true);
    b.answer('jug', true);
    a.answer('sloper', true);
    assert.equal(learn.createStore(storage).progress(['crimp', 'jug', 'sloper']).seen, 3);
});

test('an unknown filter in the address gives all cards', () => {
    const choices = ['all', 'holds', 'gear'];
    assert.equal(known('gear', choices), 'gear');
    for (const wanted of [null, '', 'constructor', '__proto__', 'Gear', 'x']) assert.equal(known(wanted, choices), 'all', String(wanted));
});

test('a card you did not know comes back three cards later, and at most twice', () => {
    const returned = new Map();
    let session = ['a', 'b', 'c', 'd', 'e'];
    session = afterAnswer(session, returned, false);
    assert.deepEqual(session, ['b', 'c', 'd', 'a', 'e']);
    for (let i = 0; i < 3; i++) session = afterAnswer(session, returned, true);
    session = afterAnswer(session, returned, false);
    assert.deepEqual(session, ['e', 'a'], 'last when fewer than three are left');
    session = afterAnswer(session, returned, true);
    assert.deepEqual(afterAnswer(session, returned, false), [], 'not a third time');
    assert.deepEqual(afterAnswer([], returned, false), []);
});

const TERMS = Array.from({ length: 24 }, (_, i) => ({ id: `t${i}`, category: ['holds', 'gear'][i % 2], level: 1 + (i % 3) }));

test('a quiz has ten different words from the category and takes the ones that need practice', () => {
    const storage = memory();
    const store = learn.createStore(storage);
    // Everything but t0, t2, t4 and t6 has been answered today and is not due.
    for (const t of TERMS) if (!['t0', 't2', 't4', 't6'].includes(t.id)) store.answer(t.id, true);
    const picked = pickQuiz(TERMS, store, 'holds');
    assert.equal(picked.length, QUESTIONS);
    assert.equal(new Set(picked).size, QUESTIONS);
    assert.ok(picked.every((t) => t.category === 'holds'));
    assert.deepEqual(picked.slice(0, 4).map((t) => t.id).sort(), ['t0', 't2', 't4', 't6'], 'the new words first');
    assert.equal(pickQuiz(TERMS, store, 'all').length, QUESTIONS);
    assert.equal(pickQuiz(TERMS.slice(0, 6), store, 'all').length, 6, 'a small list gives a shorter quiz');
});

test('every question has four different answers with the right one among them, and the wrong ones are close', () => {
    for (const term of TERMS) {
        const { options } = askAbout(term, TERMS);
        assert.equal(new Set(options).size, 4);
        assert.ok(options.includes(term));
        assert.ok(options.every((t) => t.category === term.category));
    }
    const lonely = { id: 'x', category: 'alone', level: 1 };
    assert.equal(askAbout(lonely, [lonely, ...TERMS]).options.length, 4, 'filled up from other categories');
    const places = new Set(Array.from({ length: 200 }, () => askAbout(TERMS[0], TERMS).options.indexOf(TERMS[0])));
    assert.equal(places.size, 4, 'the right answer is not always in the same place');
});

test('the score is reported in four bands', () => {
    assert.deepEqual([0, 4, 5, 7, 8, 9, 10].map((n) => scoreBand(n, 10)), ['0-49', '0-49', '50-79', '50-79', '80-99', '80-99', '100']);
});
