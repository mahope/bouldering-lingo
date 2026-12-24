// "Near me" on the world page, run for real: the site's own script in a sandbox with a small DOM, the generated page data
// and the generated GeoJSON files. Every network call, map call, storage write and analytics event is recorded.
// Written for the old site and passed by both. Run by tests/nyt/privatliv.test.mjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/**
 * site: { dir, script, showsNear({ calls, layers }) }. `dir` has the built pages, `script` is the file with "near me", and
 * `showsNear` says whether the map shows the nearest gyms now. `filters` are the kinds the nearest gyms can be filtered by.
 */
module.exports = function nearMeTests(site) {
const read = (file) => fs.readFileSync(path.join(site.dir, file), 'utf8');
const pageJson = read('gyms.html').match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1];
const pageData = JSON.parse(pageJson);

const OULU = { latitude: 65.0123456, longitude: 25.4712345 };
const fromDisk = async (url) => ({ ok: true, status: 200, json: async () => JSON.parse(read(url.split('?')[0].slice(1))) });

function node(tag) {
    let text = '';
    return {
        tag, children: [], hidden: false, attributes: {}, listeners: {}, dataset: {},
        focus() {},
        get textContent() { return text + this.children.map((c) => c.textContent).join(' '); },
        set textContent(value) { text = String(value); this.children = []; },
        appendChild(child) { this.children.push(child); return child; },
        addEventListener(type, fn) { this.listeners[type] = fn; },
        setAttribute(name, value) { this.attributes[name] = value; },
        getAttribute(name) { return this.attributes[name] ?? null; },
        querySelector: () => null,
        querySelectorAll: () => []
    };
}

// locate(success, failure) plays the browser's geolocation; fetchImpl answers the GeoJSON requests.
function boot({ locate = (success) => success({ coords: OULU }), fetchImpl = fromDisk } = {}) {
    const calls = { fetch: [], map: [], track: [], storage: [] };
    const ids = Object.fromEntries(['gymMap', 'placeSearch', 'placeEmpty', 'nearMe', 'nearStatus', 'nearResults', 'nearList', 'nearCount', 'nearNone', 'page-data'].map((id) => [id, node(id)]));
    const filters = Object.fromEntries((site.filters ?? []).map((category) => {
        const [button, amount] = [node('button'), node('span')];
        return [category, Object.assign(button, { dataset: { category }, amount, querySelector: () => amount })];
    }));
    ids.nearResults.querySelectorAll = () => Object.values(filters);
    ids.nearResults.querySelector = (what) => (what === 'button' ? filters.all ?? null : null);
    const reset = node('button');
    ids.nearNone.querySelector = () => reset;
    ids['page-data'].textContent = pageJson;
    ids.nearResults.hidden = true;
    const layers = new Set();
    // Leaflet: every method records its arguments and returns the same kind of object.
    const leaflet = (kind) => new Proxy({}, {
        get: (_, name) => name === 'then' ? undefined : name === 'MarkerCluster' ? { prototype: {}, include() {} } : (...args) => {
            calls.map.push([`${kind}.${String(name)}`, args.map((a) => (a && a.leafletKind) || a)]);
            if (name === 'addTo') layers.add(kind);
            if (name === 'removeLayer') layers.delete(args[0].leafletKind);
            return name === 'addTo' || name === 'bindPopup' || name === 'setView' ? self(kind) : self(String(name));
        }
    });
    const self = (kind) => new Proxy(leaflet(kind), { get: (target, name) => (name === 'leafletKind' ? kind : target[name]) });
    const storage = { getItem: () => null, setItem: (...args) => calls.storage.push(args) };
    const document = {
        readyState: 'complete', documentElement: { lang: 'en' }, addEventListener() {}, dispatchEvent() {},
        getElementById: (id) => ids[id] || null,
        createElement: node,
        createTextNode: (text) => ({ textContent: text }),
        querySelectorAll: () => [],
        head: { appendChild: (el) => { if (el.onload) el.onload(); } }
    };
    Object.defineProperty(document, 'cookie', { get: () => '', set: (value) => calls.storage.push([value]) });
    const window = {
        umami: { track: (...args) => calls.track.push(args) },
        BL: { page: pageData, track: (...args) => calls.track.push(args), format: (text, vars) => text.replace(/\{(\w+)\}/g, (m, key) => vars[key]) },
        matchMedia: () => ({ matches: true }),
        L: self('L'), localStorage: storage, sessionStorage: storage, addEventListener() {}
    };
    vm.runInNewContext(read(site.script), {
        window, document, localStorage: storage, sessionStorage: storage, Intl, Promise, Set, URL, setTimeout, clearTimeout,
        navigator: { geolocation: { getCurrentPosition: locate }, sendBeacon: (...args) => calls.fetch.push(args) },
        fetch: (...args) => { calls.fetch.push(args); return fetchImpl(...args); }
    });
    const click = async () => {
        ids.nearMe.listeners.click();
        await new Promise((r) => setTimeout(r, 50));
    };
    return { calls, ids, click, filters, reset, showsNear: () => site.showsNear({ calls, layers }) };
}

const words = pageData.words;
// Every analytics call must be exactly this: a fixed name, a fixed result and the page's language.
const tracked = (...results) => results.map((result) => ['NearMe', { result, lang: 'en' }]);

test('near me finds gyms across the border: Luleå in Sweden from Oulu in Finland', async () => {
    const { calls, ids, click } = boot();
    await click();
    assert.equal(ids.nearResults.hidden, false);
    assert.ok(calls.fetch.some(([url]) => url.includes('/SE.geojson')), 'Sverige blev ikke hentet');
    assert.match(ids.nearList.textContent, /Luleå/);
    assert.deepEqual(structuredClone(calls.track), tracked('found'));
});

test('near me loads every country with a gym within the radius, wherever you stand', async () => {
    const { distanceKm } = await import('../../scripts/lib/osm-gyms.mjs');
    const gyms = JSON.parse(read('data/gyms/world.geojson')).features.map((f) => ({ cc: f.properties.country, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
    // 290 km north, south, east and west of gyms all over the world, the far north included.
    const sample = gyms.filter((g, i) => i % 40 === 0 || g.lat > 62);
    for (const g of sample) {
        const dLat = 290 / 111.2;
        const dLng = dLat / Math.cos((g.lat * Math.PI) / 180);
        for (const pos of [[g.lat + dLat, g.lng], [g.lat - dLat, g.lng], [g.lat, g.lng + dLng], [g.lat, g.lng - dLng]].map(([lat, lng]) => ({ lat, lng }))) {
            if (Math.abs(pos.lng) > 180) continue;
            const expected = new Set(gyms.filter((x) => distanceKm(pos, x) <= pageData.nearKm).map((x) => x.cc));
            const { calls, click } = boot({
                locate: (success) => success({ coords: { latitude: pos.lat, longitude: pos.lng } }),
                fetchImpl: async () => ({ ok: true, json: async () => ({ features: [] }) })
            });
            click();
            const fetched = calls.fetch.map(([url]) => url.match(/([A-Z]{2})\.geojson/)[1]);
            for (const cc of expected) assert.ok(fetched.includes(cc), `${cc} mangler ved ${pos.lat.toFixed(2)}, ${pos.lng.toFixed(2)}`);
        }
    }
});

test('the position never leaves the browser: not in requests, map calls, storage or analytics', async () => {
    const { calls, ids, click } = boot();
    await click();
    assert.equal(ids.nearResults.hidden, false);
    const drawn = () => calls.map.some(([name]) => name.endsWith('fitBounds'));
    // The map is made in steps of its own, after the list.
    for (let i = 0; i < 100 && !drawn(); i++) await new Promise((r) => setTimeout(r, 20));
    assert.ok(calls.fetch.length && drawn(), 'testen skal nå både netværk og kort');
    for (const [url, ...rest] of calls.fetch) {
        assert.match(url, /^\/data\/gyms\/[A-Z]{2}\.geojson\?v=[0-9a-f]+$/, 'kun faste filer pr. land');
        assert.deepEqual(rest, []);
    }
    assert.deepEqual(calls.storage, []);
    assert.deepEqual(structuredClone(calls.track), tracked('found'));
    // Every number handed to the map is a gym's, never the position's. The tile requests themselves are checked with the
    // real Leaflet in map-privacy.js.
    const numbers = [];
    JSON.stringify(calls.map, (key, value) => { if (typeof value === 'number') numbers.push(value); return value; });
    assert.ok(numbers.length > 10);
    for (const n of numbers) {
        assert.ok(Math.abs(n - OULU.latitude) > 1e-6 && Math.abs(n - OULU.longitude) > 1e-6, `kortet fik positionen: ${n}`);
    }
});

test('no link on the list knows the position, whatever filter is chosen', async () => {
    const gyms = JSON.parse(read('data/gyms/world.geojson')).features;
    const own = new Set(gyms.flatMap((g) => g.geometry.coordinates).map(Number));
    const websites = new Set(gyms.map((g) => g.properties.website));
    const { calls, ids, click, filters } = boot();
    await click();
    const requests = calls.fetch.length;
    const links = (n) => [...(n.href ? [n.href] : []), ...(n.children ?? []).flatMap(links)];
    let seen = 0;
    for (const category of ['none', ...(site.filters ?? [])]) {
        filters[category]?.listeners.click();
        for (const href of links(ids.nearList)) {
            seen++;
            if (websites.has(href)) continue;
            // Every number in the other links is the gym's own place.
            assert.match(href, /^https:\/\/www\.openstreetmap\.org\//);
            const places = decodeURIComponent(href).match(/-?\d+\.\d+/g);
            assert.ok(places?.length >= 2, href);
            for (const n of places) assert.ok(own.has(Number(n)), `${href}: ${n}`);
        }
    }
    assert.ok(seen > 5, String(seen));
    assert.equal(calls.fetch.length, requests, 'et filter må ikke hente noget');
    assert.deepEqual(calls.storage, []);
    const chosen = (site.filters ?? []).map((category) => ['Filter', { category, lang: 'en', page: 'gyms' }]);
    assert.deepEqual(structuredClone(calls.track), [...tracked('found'), ...chosen]);
});

test('a filter without gyms near you says so, and its button gives the whole list back', { skip: !site.filters && 'the old site has no filters here' }, async () => {
    // Only the gyms for bouldering answer, so there is nowhere to climb with a rope.
    const fetchImpl = async (url) => {
        const { features } = await (await fromDisk(url)).json();
        return { ok: true, status: 200, json: async () => ({ features: features.filter((f) => f.properties.type === 'boulder') }) };
    };
    const { ids, click, filters, reset, showsNear } = boot({ fetchImpl });
    let focused = 0;
    filters.all.focus = () => focused++;
    await click();
    const all = ids.nearList.textContent;
    assert.ok(ids.nearList.children.length > 0);
    assert.equal(ids.nearNone.hidden, true);

    filters.rope.listeners.click();
    assert.equal(ids.nearList.children.length, 0);
    assert.equal(ids.nearNone.hidden, false, 'en tom liste uden forklaring');
    assert.equal(ids.nearCount.textContent, words.countLabel.replace('{n}', '0'));
    assert.equal(filters.rope.attributes['aria-pressed'], 'true');

    reset.listeners.click();
    assert.equal(ids.nearNone.hidden, true);
    assert.equal(ids.nearList.textContent, all);
    assert.equal(filters.all.attributes['aria-pressed'], 'true');
    assert.equal(filters.rope.attributes['aria-pressed'], 'false');
    assert.equal(focused, 1, 'knappen forsvinder, så fokus skal flyttes');
    assert.ok(showsNear());
});

test('a failed download, no gyms and a refused position each get their own message, and old results disappear', async () => {
    let fetchImpl = fromDisk;
    let locate = (success) => success({ coords: OULU });
    const { calls, ids, click, showsNear } = boot({ locate: (...args) => locate(...args), fetchImpl: (...args) => fetchImpl(...args) });
    await click();
    assert.ok(ids.nearList.children.length > 0);
    assert.ok(showsNear());

    const expectEmpty = (message) => {
        assert.equal(ids.nearStatus.textContent, message);
        assert.equal(ids.nearResults.hidden, true);
        assert.equal(ids.nearList.children.length, 0, 'gamle resultater blev stående');
        assert.ok(!showsNear(), 'gamle markører blev stående');
    };
    fetchImpl = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await click();
    expectEmpty(words.nearMeFailed);

    fetchImpl = fromDisk;
    await click();
    assert.ok(ids.nearList.children.length > 0, 'et nyt forsøg skal virke efter en fejl');
    fetchImpl = async () => { throw new TypeError('Failed to fetch'); };
    await click();
    expectEmpty(words.nearMeFailed);

    locate = (success) => success({ coords: { latitude: -48.9, longitude: -123.4 } });
    await click();
    expectEmpty(words.nearMeNone.replace('{km}', pageData.nearKm));

    locate = (success, failure) => failure({ code: 1 });
    await click();
    expectEmpty(words.nearMeDenied);
    assert.deepEqual(structuredClone(calls.track), tracked('found', 'failed', 'found', 'failed', 'none', 'denied'));
});
};
