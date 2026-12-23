// ===== Practice logic for the flashcards: the daily round with its streak, filters, "meaning first" and swipes =====
// Pure functions and a small store in localStorage. No DOM, so everything here is tested in Node (tests/daily-round.test.js).
(function (root) {
    'use strict';

    var learn = typeof module !== 'undefined' && module.exports ? require('./learn.js') : root.BLLearn;
    var KEY = 'bouldering-lingo-daily-v1';
    var ROUND_SIZE = 10;

    // Stored: { v: 1, streak, best, lastDay, round: { day, ids, answers } }. Days are local calendar days
    // (learn.dayNumber), so a round belongs to the date the visitor sees on the clock, also across daylight saving time.
    function empty() {
        return { v: 1, streak: 0, best: 0, lastDay: null, round: null };
    }

    function isCount(n) {
        return typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n;
    }

    function isValid(s) {
        if (!s || typeof s !== 'object' || !isCount(s.streak) || !isCount(s.best)) return false;
        if (s.lastDay !== null && !isCount(s.lastDay)) return false;
        var r = s.round;
        return r === null || (!!r && isCount(r.day) && Array.isArray(r.ids) && r.ids.length > 0 && Array.isArray(r.answers) && r.answers.length <= r.ids.length);
    }

    function createDaily(storage, now) {
        var memory = null;
        var unsaved = false; // the last write failed, so storage holds an older state than memory
        var outdated = null; // what storage held at that moment; anything else there is newer, from another tab
        var clock = now || function () { return new Date(); };

        function read() {
            try {
                return (storage && storage.getItem(KEY)) || null;
            } catch (e) {
                return null;
            }
        }

        // Read every time, so two open tabs do not overwrite each other's round. Memory is the fallback when storage is full or blocked.
        function load() {
            var stored = read();
            if (unsaved && stored === outdated) return memory;
            var state = null;
            try {
                state = JSON.parse(stored);
            } catch (e) {
                state = null;
            }
            return isValid(state) ? state : memory || empty();
        }

        function save(state) {
            memory = state;
            try {
                if (storage) storage.setItem(KEY, JSON.stringify(state));
                unsaved = false;
            } catch (e) {
                // Storage full or blocked: keep the round in memory for this visit.
                unsaved = true;
                outdated = read();
            }
        }

        function today() {
            return learn.dayNumber(clock());
        }

        // Travelling west can put today one day before a round that is already done. That round still counts as
        // today's. Anything further ahead comes from a wrong clock and is ignored, so it cannot lock the round.
        function isCurrent(day) {
            var diff = day - today();
            return diff === 0 || diff === 1;
        }

        // The streak is alive if the last finished round was today or yesterday. One missed day ends it.
        function liveStreak(state) {
            if (state.lastDay === null) return 0;
            return isCurrent(state.lastDay) || state.lastDay === today() - 1 ? state.streak : 0;
        }

        function status() {
            var state = load();
            var round = state.round && isCurrent(state.round.day) ? state.round : null;
            var answered = round ? round.answers.length : 0;
            return {
                state: !round ? 'new' : answered < round.ids.length ? 'started' : 'done',
                total: round ? round.ids.length : ROUND_SIZE,
                answered: answered,
                knew: round ? round.answers.filter(Boolean).length : 0,
                streak: liveStreak(state),
                best: state.best,
                doneToday: state.lastDay !== null && isCurrent(state.lastDay)
            };
        }

        // Starts today's round, or returns the one already started. pick() gives the ids for a new round.
        // isKnown(id) guards against a stored round with terms that no longer exist.
        function start(pick, isKnown) {
            var state = load();
            var round = state.round;
            if (!round || !isCurrent(round.day) || (isKnown && !round.ids.every(isKnown))) {
                round = { day: today(), ids: pick(ROUND_SIZE), answers: [] };
                state.round = round;
                save(state);
            }
            return round;
        }

        // Records the answer to the next card. A round finished after midnight counts for the day it was started.
        // state: next | done | stale (the round changed in another tab; nothing is recorded).
        function answer(id, knew) {
            var state = load();
            var round = state.round;
            if (!round || round.answers.length >= round.ids.length || round.ids[round.answers.length] !== id) return { state: 'stale' };
            round.answers.push(knew ? 1 : 0);
            var finished = round.answers.length === round.ids.length;
            if (finished) finish(state, round.day);
            save(state);
            return { state: finished ? 'done' : 'next', knew: round.answers.filter(Boolean).length, total: round.ids.length };
        }

        function finish(state, day) {
            var last = state.lastDay;
            var wrongClock = last !== null && last - day > 1;
            if (last !== null && last >= day && !wrongClock) return; // already counted
            state.streak = last !== null && last === day - 1 ? state.streak + 1 : 1;
            state.best = Math.max(state.best, state.streak);
            state.lastDay = day;
        }

        function reset() {
            save(empty());
        }

        return { status: status, start: start, answer: answer, reset: reset, today: today };
    }

    // The cards of a daily round: due first, then new terms (easy before hard), then anything else. Mixed at the end.
    function pickRound(cards, store, size) {
        var level = {};
        cards.forEach(function (c) { level[c.id] = c.level; });
        var ids = cards.map(function (c) { return c.id; });
        var q = store.queue(ids);
        var fresh = q.fresh.sort(function (a, b) { return level[a] - level[b]; }); // stable: shuffled within a level
        var chosen = q.due.concat(fresh);
        var rest = learn.shuffle(ids.filter(function (id) { return chosen.indexOf(id) === -1; }));
        return learn.shuffle(chosen.concat(rest).slice(0, size));
    }

    // category and level are 'all' or a value from data.js.
    function filterCards(cards, category, level) {
        return cards.filter(function (c) {
            return (category === 'all' || c.category === category) && (level === 'all' || c.level === Number(level));
        });
    }

    // "Meaning first" must not give the answer away: the term, also with a short ending, is replaced by […].
    function maskTerm(definition, term) {
        var words = term.replace(/[!?.]+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return definition.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + words + '\\p{L}{0,3}(?![\\p{L}\\p{N}])', 'giu'), '$1[…]');
    }

    // A swipe is mostly horizontal and long enough not to be a tap or a scroll.
    function swipeDirection(dx, dy) {
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
        return dx > 0 ? 'right' : 'left';
    }

    var api = {
        createDaily: createDaily, pickRound: pickRound, filterCards: filterCards, maskTerm: maskTerm,
        swipeDirection: swipeDirection, KEY: KEY, ROUND_SIZE: ROUND_SIZE
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        var storage = null;
        try { storage = root.localStorage; } catch (e) { storage = null; }
        root.BLPractice = api;
        root.BLPractice.daily = createDaily(storage);
    }
})(typeof window !== 'undefined' ? window : globalThis);
