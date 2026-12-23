// The term of the day. Run against daily-term.js by tests/extras.test.js and klient/oevelse.ts by tests/nyt/oevelser.test.mjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');

module.exports = function dailyTermTests(dailyTermIndex) {
test('the term of the day is the same all day, changes daily and shows every term before repeating', () => {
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
};
