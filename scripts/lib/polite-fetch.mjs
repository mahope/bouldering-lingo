// Polite HTTP client shared by the data fetchers (scripts/hent-haller.mjs and scripts/hent-wikidata.mjs):
//   - one request at a time, at least MIN_GAP_MS between requests, whichever instance they go to
//   - every request goes to the next instance in the list, also after a success, so no single service carries the run
//   - Retry-After (seconds or HTTP date) is honoured per instance; a failing instance is left alone for longer each time
//   - 401/403/429 stops the whole run (StopError)
// Clock, sleep and fetch can be injected, so tests/fetch.test.js checks the waiting times without waiting.
export const USER_AGENT = 'bouldering-lingo-datahentning/1.0';
export const MIN_GAP_MS = 20_000;
const BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 15 * 60_000;

export class StopError extends Error {}

// Retry-After as milliseconds from now, or null if it is missing or unreadable (RFC 9110 allows both formats).
export function retryAfterMs(header, now = Date.now()) {
    const value = String(header ?? '').trim();
    if (!value) return null;
    if (/^\d+$/.test(value)) return Number(value) * 1000;
    const date = Date.parse(value);
    return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export function createClient({ endpoints, log = () => {}, maxWaitMs = 20 * 60_000, now = Date.now, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    const pool = endpoints.map((url) => ({ url, notBefore: 0, failures: 0 }));
    let next = 0;
    let lastCallEnded = -Infinity;

    // The next instance in the rotation that may be called now; if all are waiting, the one that is ready first.
    function pick() {
        const order = pool.map((_, i) => pool[(next + i) % pool.length]);
        const chosen = order.find((e) => e.notBefore <= now()) || order.reduce((a, b) => (b.notBefore < a.notBefore ? b : a));
        next = (pool.indexOf(chosen) + 1) % pool.length;
        return chosen;
    }

    function failed(endpoint, reason, retryAfter = null) {
        const pause = Math.max(retryAfter ?? 0, Math.min(BACKOFF_MS * 2 ** endpoint.failures, MAX_BACKOFF_MS));
        endpoint.failures++;
        endpoint.notBefore = now() + pause;
        log(`  ${reason} from ${new URL(endpoint.url).host}, leaving it alone for ${Math.round(pause / 1000)} s`);
    }

    // init(url) returns { url, options }; check(json) returns an error text for an answer that is not usable.
    // Returns the parsed JSON, or null when every attempt failed.
    return async function request(init, { attempts = 4, check = () => null, timeoutMs = 300_000 } = {}) {
        for (let attempt = 1; attempt <= attempts; attempt++) {
            const endpoint = pick();
            const wait = Math.max(endpoint.notBefore, lastCallEnded + MIN_GAP_MS) - now();
            if (wait > maxWaitMs) throw new StopError(`All instances asked us to wait; the first is ready in ${Math.round(wait / 60_000)} min. Run again later.`);
            if (wait > 0) await sleep(wait);
            const { url, options } = init(endpoint.url);
            try {
                const res = await fetch(url, { ...options, headers: { 'User-Agent': USER_AGENT, ...options?.headers }, signal: AbortSignal.timeout(timeoutMs) });
                const retryAfter = res.headers.get('retry-after');
                if ([401, 403, 429].includes(res.status)) {
                    throw new StopError(`HTTP ${res.status} from ${new URL(endpoint.url).host} (Retry-After: ${retryAfter || '-'}). Stopping the whole run; try again later.`);
                }
                if (!res.ok) {
                    failed(endpoint, `HTTP ${res.status}`, retryAfterMs(retryAfter, now()));
                    continue;
                }
                const json = await res.json();
                const problem = check(json);
                if (problem) {
                    failed(endpoint, problem);
                    continue;
                }
                endpoint.failures = 0;
                return json;
            } catch (err) {
                if (err instanceof StopError) throw err;
                failed(endpoint, `${err.name}: ${err.message}`);
            } finally {
                lastCallEnded = now(); // the gap counts from when the whole answer has arrived
            }
        }
        return null;
    };
}
