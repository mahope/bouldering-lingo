// ===== Spaced repetition (Leitner boxes) stored in localStorage =====
// Box 1-5. A new card starts in box 1. "Knew it" on a due card moves it up one box; "Not yet" sends it
// back to box 1. Each box has an interval in days before the card is due again. Answering a card that
// is not due yet never moves it up, so "learned" (box 4+) always means known on several different days.
// Shared by the flashcards, the quiz and the categories page. Works in Node too (for tests).
(function (root) {
    'use strict';

    var KEY = 'bouldering-lingo-progress-v1';
    var INTERVALS = [0, 0, 1, 3, 7, 14]; // index = box
    var MAX_BOX = 5;
    var LEARNED_BOX = 4;

    function dayNumber(date) {
        var d = date || new Date();
        return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
    }

    function createStore(storage, now) {
        var memory = null;
        var clock = now || function () { return new Date(); };

        function load() {
            if (memory) return memory;
            var state = null;
            try {
                state = JSON.parse((storage && storage.getItem(KEY)) || 'null');
            } catch (e) {
                state = null;
            }
            if (!state || typeof state !== 'object' || !state.cards) state = { v: 1, cards: {} };
            memory = state;
            return memory;
        }

        function save() {
            try {
                if (storage) storage.setItem(KEY, JSON.stringify(memory));
            } catch (e) {
                // Storage full or blocked: keep working in memory for this visit.
            }
        }

        function get(id) {
            return load().cards[id] || null;
        }

        function today() {
            return dayNumber(clock());
        }

        function isDue(id) {
            var c = get(id);
            return !!c && c.due <= today();
        }

        // Returns the new box.
        function answer(id, knew) {
            var state = load();
            var c = state.cards[id] || { box: 1, due: today() };
            var due = c.due <= today();
            if (knew) {
                if (due || !state.cards[id]) c.box = Math.min(MAX_BOX, c.box + 1);
            } else {
                c.box = 1;
            }
            c.due = today() + INTERVALS[c.box];
            c.seen = (c.seen || 0) + 1;
            state.cards[id] = c;
            save();
            return c.box;
        }

        // Cards to study: due cards first (lowest box first), then new cards. Not-due cards are left out.
        function queue(ids, options) {
            var opts = options || {};
            var t = today();
            var due = [];
            var fresh = [];
            ids.forEach(function (id) {
                var c = get(id);
                if (!c) fresh.push(id);
                else if (c.due <= t) due.push(id);
            });
            due.sort(function (a, b) { return get(a).box - get(b).box || get(a).due - get(b).due; });
            if (opts.shuffleNew !== false) shuffle(fresh);
            return { due: due, fresh: fresh, items: due.concat(fresh.slice(0, opts.maxNew == null ? fresh.length : opts.maxNew)) };
        }

        function progress(ids) {
            var learned = 0;
            var seen = 0;
            ids.forEach(function (id) {
                var c = get(id);
                if (c) {
                    seen++;
                    if (c.box >= LEARNED_BOX) learned++;
                }
            });
            return { total: ids.length, seen: seen, learned: learned, pct: ids.length ? Math.round((learned / ids.length) * 100) : 0 };
        }

        function reset() {
            memory = { v: 1, cards: {} };
            save();
        }

        return { answer: answer, queue: queue, progress: progress, reset: reset, get: get, isDue: isDue, today: today };
    }

    function shuffle(list) {
        for (var i = list.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = list[i];
            list[i] = list[j];
            list[j] = tmp;
        }
        return list;
    }

    var api = { createStore: createStore, shuffle: shuffle, dayNumber: dayNumber, INTERVALS: INTERVALS, LEARNED_BOX: LEARNED_BOX, KEY: KEY };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        var storage = null;
        try { storage = root.localStorage; } catch (e) { storage = null; }
        root.BLLearn = api;
        root.BLLearn.store = createStore(storage);
    }
})(typeof window !== 'undefined' ? window : globalThis);
