// Leitner spaced repetition in learn.js, with a fake clock and fake localStorage.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const learn = require('../learn.js');

function fakeStorage(initial) {
    const map = new Map(initial ? [[learn.KEY, initial]] : []);
    return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
}

function setup() {
    let now = new Date('2026-12-20T10:00:00Z');
    const storage = fakeStorage();
    const store = learn.createStore(storage, () => now);
    return { store, storage, advance: (days) => { now = new Date(now.getTime() + days * 86400000); } };
}

test('a new card answered "knew it" goes to box 2 and is due tomorrow', () => {
    const { store, advance } = setup();
    assert.equal(store.answer('crimp', true), 2);
    assert.equal(store.isDue('crimp'), false);
    advance(1);
    assert.equal(store.isDue('crimp'), true);
});

test('"not yet" sends a card back to box 1, due again today', () => {
    const { store, advance } = setup();
    store.answer('crimp', true);
    advance(1);
    store.answer('crimp', true);
    assert.equal(store.get('crimp').box, 3);
    advance(3);
    assert.equal(store.answer('crimp', false), 1);
    assert.equal(store.isDue('crimp'), true);
});

test('knowing a card early does not move it up, so "learned" needs several days', () => {
    const { store, advance } = setup();
    store.answer('crimp', true); // box 2
    store.answer('crimp', true); // same day, not due: stays in box 2
    store.answer('crimp', true);
    assert.equal(store.get('crimp').box, 2);
    assert.equal(store.progress(['crimp']).learned, 0);
    advance(1);
    store.answer('crimp', true); // box 3
    advance(3);
    store.answer('crimp', true); // box 4 = learned
    assert.deepEqual(store.progress(['crimp', 'sloper']), { total: 2, seen: 1, learned: 1, pct: 50 });
});

test('intervals grow with the box and stop at box 5', () => {
    const { store, advance } = setup();
    const days = [];
    for (let i = 0; i < 6; i++) {
        const box = store.answer('jug', true);
        const interval = learn.INTERVALS[box];
        days.push([box, interval]);
        advance(interval);
    }
    assert.deepEqual(days, [[2, 1], [3, 3], [4, 7], [5, 14], [5, 14], [5, 14]]);
});

test('the queue puts due cards first (lowest box first), then new cards, and leaves out cards not due', () => {
    const { store, advance } = setup();
    store.answer('a', true);  // box 2, due in 1 day
    store.answer('b', false); // box 1, due today
    store.answer('c', true);
    advance(1);
    store.answer('c', true);  // box 3, due in 3 days
    const q = store.queue(['a', 'b', 'c', 'd', 'e'], { shuffleNew: false });
    assert.deepEqual(q.due, ['b', 'a']);
    assert.deepEqual(q.fresh, ['d', 'e']);
    assert.deepEqual(q.items, ['b', 'a', 'd', 'e']);
    assert.deepEqual(store.queue(['d', 'e', 'f'], { shuffleNew: false, maxNew: 2 }).items, ['d', 'e']);
});

test('progress survives a reload, reset clears it, and broken storage starts fresh', () => {
    const { store, storage } = setup();
    store.answer('crimp', true);
    const reloaded = learn.createStore(storage);
    assert.equal(reloaded.get('crimp').box, 2);
    reloaded.reset();
    assert.equal(learn.createStore(storage).get('crimp'), null);

    const broken = learn.createStore(fakeStorage('{not json'));
    assert.equal(broken.get('crimp'), null);
    assert.equal(broken.answer('crimp', true), 2);
});

test('a storage that throws (private mode) does not break learning', () => {
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const store = learn.createStore(throwing);
    assert.equal(store.answer('crimp', true), 2);
    assert.equal(store.get('crimp').box, 2);
});
