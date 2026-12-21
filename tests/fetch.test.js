// The polite HTTP client behind the data fetchers: waiting times, Retry-After and spreading over instances.
// Clock, sleep and fetch are fakes, so nothing is waited for and no network is used.
const test = require('node:test');
const assert = require('node:assert/strict');

let polite;
test.before(async () => {
    polite = await import('../scripts/lib/polite-fetch.mjs');
});

const START = Date.parse('2026-12-21T20:00:00Z');
const A = 'https://a.example/api';
const B = 'https://b.example/api';

// answers: { <host>: [response, …] }; when a host's list is used up it answers 200.
function setup(endpoints, answers = {}) {
    let clock = START;
    const calls = [];
    const request = polite.createClient({
        endpoints,
        now: () => clock,
        sleep: async (ms) => { clock += ms; },
        fetch: async (url) => {
            const host = new URL(url).host;
            calls.push({ host, at: (clock - START) / 1000 });
            clock += 1000; // every answer takes a second
            const { status = 200, headers = {}, body = '{"ok":true}' } = (answers[host] || []).shift() || {};
            return new Response(body, { status, headers });
        }
    });
    return { calls, run: () => request((url) => ({ url })) };
}

test('Retry-After is read as seconds and as an HTTP date', () => {
    assert.equal(polite.retryAfterMs('120', START), 120_000);
    assert.equal(polite.retryAfterMs('Mon, 21 Dec 2026 20:10:00 GMT', START), 600_000);
    assert.equal(polite.retryAfterMs('Mon, 21 Dec 2026 19:00:00 GMT', START), 0, 'en dato i fortiden er ingen ventetid');
    assert.equal(polite.retryAfterMs(null, START), null);
    assert.equal(polite.retryAfterMs('snart', START), null);
});

test('an instance that answers 503 with a date is not called again before that date', async () => {
    const answer = { status: 503, headers: { 'retry-after': 'Mon, 21 Dec 2026 20:10:00 GMT' } };
    const alone = setup([A], { 'a.example': [answer] });
    assert.deepEqual(await alone.run(), { ok: true });
    assert.deepEqual(alone.calls.map((c) => c.at), [0, 600]);

    const two = setup([A, B], { 'a.example': [answer] });
    while (two.calls.length < 40) await two.run();
    const again = two.calls.filter((c) => c.host === 'a.example')[1];
    assert.ok(again.at >= 600, `a.example kaldt igen efter ${again.at} s`);
});

test('successful calls are spread evenly over the instances, never closer than 20 s', async () => {
    const { calls, run } = setup([A, B, 'https://c.example/api']);
    for (let i = 0; i < 9; i++) await run();
    const perHost = {};
    for (const c of calls) perHost[c.host] = (perHost[c.host] || 0) + 1;
    assert.deepEqual(perHost, { 'a.example': 3, 'b.example': 3, 'c.example': 3 });
    // 20 s from the end of one answer (1 s) to the start of the next call.
    for (let i = 1; i < calls.length; i++) assert.ok(calls[i].at - calls[i - 1].at >= 21, `kald ${i} kom for tidligt`);
});

test('401, 403, 429 and very long waits stop the whole run', async () => {
    for (const status of [401, 403, 429]) {
        const { calls, run } = setup([A, B], { 'a.example': [{ status }] });
        await assert.rejects(run(), polite.StopError);
        assert.equal(calls.length, 1, `HTTP ${status}: intet kald til næste instans`);
    }
    const { run } = setup([A], { 'a.example': [{ status: 503, headers: { 'retry-after': '86400' } }] });
    await assert.rejects(run(), polite.StopError);
});

test('an answer that is not JSON moves on to the next instance, and gives up after four attempts', async () => {
    const xml = { body: '<?xml version="1.0"?>' };
    const { calls, run } = setup([A, B], { 'a.example': [xml] });
    assert.deepEqual(await run(), { ok: true });
    assert.deepEqual(calls.map((c) => c.host), ['a.example', 'b.example']);
    const broken = setup([A], { 'a.example': [xml, xml, xml, xml, xml].map((x) => ({ ...x })) });
    assert.equal(await broken.run(), null);
    assert.equal(broken.calls.length, 4);
});
