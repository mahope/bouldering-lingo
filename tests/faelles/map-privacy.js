// "Near me" with the vendored Leaflet and markercluster and the site's own scripts, run in a sandbox with a small DOM.
// Everything that would leave the browser is recorded: tile URLs, fetches, analytics calls, beacons and storage.
// The visitor's position is known, so each of them is compared with what it must be without knowing the position.
// The same tests run against both sites: tests/map-privacy.test.js (the old one) and tests/nyt/privatliv.test.mjs (the new one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/**
 * site: { dir, start(box), fit, filter }. `dir` has the built pages, `start` runs the page's scripts in the sandbox, `fit` is how
 * the map is fitted to the nearest gyms, and `filter` is a kind of gym to choose afterwards, on a site that has the choice.
 */
module.exports = function mapPrivacyTests(site) {
const read = (file) => fs.readFileSync(path.join(site.dir, file), 'utf8');
const pageJson = read('gyms.html').match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1];
const pageData = JSON.parse(pageJson);
const TILE = /^https:\/\/tile\.openstreetmap\.org\/(\d+)\/(\d+)\/(\d+)\.png$/;
const SIZE = { width: 800, height: 500 };

// The Atlantic west of Ireland, with every gym to the east, and the Alps, with gyms all around. A map stretched to the
// position asks for other tiles in the first case, a map centred on it in both.
const POSITIONS = [
    { latitude: 53.4123456, longitude: -11.9876543, outside: true },
    { latitude: 46.5432109, longitude: 9.8765432 }
];

function sandbox(position) {
    const sent = { requests: [], fetch: [], track: [], storage: [] };
    class Element {
        constructor(tag) {
            Object.assign(this, { tagName: tag.toUpperCase(), nodeType: 1, children: [], parentNode: null, className: '', hidden: false, attributes: {}, listeners: {}, dataset: {}, text: '' });
            this.style = { setProperty() {} };
            this.clientWidth = this.offsetWidth = SIZE.width;
            this.clientHeight = this.offsetHeight = SIZE.height;
            this.ownerDocument = document;
        }
        get src() { return this.attributes.src || ''; }
        set src(url) { this.attributes.src = url; if (this.tagName !== 'SCRIPT' && !url.startsWith('data:')) sent.requests.push(url); }
        get href() { return this.attributes.href || ''; }
        set href(url) { this.attributes.href = url; }
        get textContent() { return this.text + this.children.map((c) => c.textContent).join(' '); }
        set textContent(value) { this.text = String(value); this.children = []; }
        get innerHTML() { return this.text; }
        set innerHTML(value) { this.textContent = value; }
        get childNodes() { return this.children; }
        get firstChild() { return this.children[0] || null; }
        appendChild(child) { return this.insertBefore(child, null); }
        insertBefore(child, before) {
            if (child.tagName === '#FRAGMENT') { [...child.children].forEach((c) => this.insertBefore(c, before)); return child; }
            if (child.parentNode) child.parentNode.removeChild(child);
            const at = before ? this.children.indexOf(before) : this.children.length;
            this.children.splice(at, 0, child);
            child.parentNode = this;
            return child;
        }
        removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; return child; }
        remove() { if (this.parentNode) this.parentNode.removeChild(this); }
        contains(other) { for (let n = other; n; n = n.parentNode) if (n === this) return true; return false; }
        setAttribute(name, value) { if (name === 'src') this.src = value; else this.attributes[name] = String(value); }
        getAttribute(name) { return this.attributes[name] ?? null; }
        removeAttribute(name) { delete this.attributes[name]; }
        addEventListener(type, fn) { this.listeners[type] = fn; }
        removeEventListener(type) { delete this.listeners[type]; }
        getBoundingClientRect() { return { left: 0, top: 0, right: SIZE.width, bottom: SIZE.height, ...SIZE }; }
        querySelector() { return null; }
        querySelectorAll() { return []; }
        focus() {}
        createSVGRect() {} // Leaflet's test for SVG support
    }
    const document = { nodeType: 9, readyState: 'complete', listeners: {}, addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
    const element = (tag) => new Element(tag);
    const ids = Object.fromEntries(['gymMap', 'placeSearch', 'placeEmpty', 'nearMe', 'nearStatus', 'nearResults', 'nearList', 'nearCount', 'nearNone', 'page-data'].map((id) => [id, element('div')]));
    const filters = ['all', site.filter].filter(Boolean).map((category) => Object.assign(element('button'), { dataset: { category } }));
    ids.nearResults.querySelectorAll = () => filters;
    ids['page-data'].textContent = pageJson;
    ids.nearResults.hidden = true;
    document.dispatchEvent = () => {};
    Object.assign(document, {
        documentElement: element('html'), body: element('body'), head: element('head'),
        createElement: element, createElementNS: (ns, tag) => element(tag),
        createDocumentFragment: () => element('#fragment'),
        createTextNode: (text) => ({ textContent: text, parentNode: null }),
        getElementById: (id) => ids[id] || null
    });
    document.documentElement.lang = 'en';
    Object.defineProperty(document, 'cookie', { get: () => '', set: (value) => sent.storage.push(value) });
    document.body.appendChild(ids.gymMap);
    // The page loads the vendored files itself, by URL: run the real ones. Anything else is a request to be explained.
    document.head.appendChild = (el) => {
        const url = el.attributes.src || el.attributes.href;
        if (!url.startsWith('/vendor/')) { sent.requests.push(url); return el; }
        if (el.tagName === 'SCRIPT') {
            vm.runInContext(read(url.split('?')[0].slice(1)), context);
            el.onload();
        }
        return el;
    };
    const storage = { getItem: () => null, setItem: (...args) => sent.storage.push(args) };
    const request = (kind) => class { constructor(...args) { sent.requests.push([kind, ...args]); } open(...args) { sent.requests.push([kind, ...args]); } send() {} };
    const window = {
        document, Element, localStorage: storage, sessionStorage: storage, console, Intl, URL, URLSearchParams, setTimeout, clearTimeout,
        location: { protocol: 'https:', host: 'boulderlingo.com', href: 'https://boulderlingo.com/gyms.html', origin: 'https://boulderlingo.com' },
        navigator: {
            userAgent: 'test', platform: 'test', language: 'en',
            geolocation: { getCurrentPosition: (success) => success({ coords: position }) },
            sendBeacon: (...args) => sent.requests.push(args)
        },
        matchMedia: () => ({ matches: false }),
        devicePixelRatio: 1, addEventListener() {}, removeEventListener() {},
        getComputedStyle: () => ({ position: 'relative', getPropertyValue: () => '' }),
        requestAnimationFrame: (fn) => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
        XMLHttpRequest: request('xhr'), WebSocket: request('websocket'), EventSource: request('eventsource'),
        Image: function () { return element('img'); },
        fetch: async (...args) => {
            sent.fetch.push(args);
            return { ok: true, status: 200, json: async () => JSON.parse(read(args[0].split('?')[0].slice(1))) };
        },
        umami: { track: (...args) => sent.track.push(args) },
        BL: { page: pageData, format: (text, vars) => text.replace(/\{(\w+)\}/g, (m, key) => vars[key]) }
    };
    window.window = window.self = window;
    const context = vm.createContext(window);
    return { sent, ids, window, element, filters, run: (file) => vm.runInContext(read(file), context) };
}

// Leaflet animates pans and zooms with timers: done when nothing new has been requested for a while.
async function settle({ requests }) {
    for (let seen = -1, quiet = 0; quiet < 3; quiet = requests.length === seen ? quiet + 1 : 0) {
        seen = requests.length;
        await new Promise((r) => setTimeout(r, 200));
    }
}

async function nearMe(position) {
    const box = sandbox(position);
    site.start(box);
    await settle(box.sent);
    const before = box.sent.requests.length;
    box.ids.nearMe.listeners.click();
    await settle(box.sent);
    const chosen = box.sent.requests.length;
    const listed = box.ids.nearList.children.length;
    if (site.filter) box.filters.find((b) => b.dataset.category === site.filter).listeners.click();
    await settle(box.sent);
    return { ...box, listed, world: box.sent.requests.slice(0, before), near: box.sent.requests.slice(before, chosen), filtered: box.sent.requests.slice(chosen) };
}

// The tiles a separate Leaflet map asks for when it goes from the world view to these gyms, and then to those the filter leaves,
// with no position involved.
async function tilesFor(gyms, left) {
    const box = sandbox(null);
    box.run('vendor/leaflet-1.9.4/leaflet.js');
    const { L } = box.window;
    const map = L.map(box.element('div')).setView([30, 10], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    await settle(box.sent);
    const before = box.sent.requests.length;
    map.fitBounds(gyms.map((g) => [g.lat, g.lng]), site.fit);
    await settle(box.sent);
    const chosen = box.sent.requests.length;
    if (left.length) map.fitBounds(left.map((g) => [g.lat, g.lng]), site.fit);
    await settle(box.sent);
    return { world: box.sent.requests.slice(0, before), near: box.sent.requests.slice(before, chosen), filtered: box.sent.requests.slice(chosen) };
}

test.describe('near me with the real map', { concurrency: true }, () => {
for (const position of POSITIONS) {
    test(`at ${position.latitude}, ${position.longitude}: tiles, fetches and analytics do not depend on the position`, async () => {
        const { distanceKm } = await import('../../scripts/lib/osm-gyms.mjs');
        const pos = { lat: position.latitude, lng: position.longitude };
        const gyms = JSON.parse(read('data/gyms/world.geojson')).features
            .map((f) => ({ name: f.properties.name, cc: f.properties.country, type: f.properties.type, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
            .map((g) => ({ ...g, d: distanceKm(pos, g) })).filter((g) => g.d <= pageData.nearKm).sort((a, b) => a.d - b.d);
        const nearest = gyms.slice(0, 10);
        const left = site.filter ? gyms.filter((g) => g.type === site.filter || g.type === 'both').slice(0, 10) : [];
        // West of Ireland no gym has a stated type, so the filter leaves none and the map stays where it is.
        if (site.filter) assert.ok(position.outside ? left.length === 0 : left.length > 1 && left.map((g) => g.name).join() !== nearest.map((g) => g.name).join(), 'filteret skal give andre haller');
        assert.ok(nearest.length > 1);
        assert.ok(nearest[0].d > 5, 'positionen skal ligge et stykke fra hallerne');
        if (position.outside) assert.ok(nearest.every((g) => g.lng > pos.lng + 1), 'positionen skal ligge uden for hallernes udsnit');

        const [{ sent, ids, listed, world, near, filtered }, expected] = await Promise.all([nearMe(position), tilesFor(nearest, left)]);
        assert.equal(ids.nearResults.hidden, false);
        assert.equal(listed, nearest.length);
        if (site.filter) assert.equal(ids.nearList.children.length, left.length);

        // Tiles: exactly those of a map that only knows the gyms, and nothing but z/x/y in the URL.
        assert.ok(world.length > 0 && near.length > 0, 'testen skal nå rigtige fliser både før og efter');
        for (const url of [...world, ...near, ...filtered]) assert.match(String(url), TILE);
        assert.deepEqual([...world].sort(), [...expected.world].sort());
        assert.deepEqual([...near].sort(), [...expected.near].sort());
        assert.deepEqual([...filtered].sort(), [...expected.filtered].sort());

        // Country files: the page's own fixed URLs, without options.
        const files = new Set(pageData.countries.map((c) => c.geo));
        for (const cc of new Set(gyms.map((g) => g.cc))) assert.ok(sent.fetch.some(([url]) => url.includes(`/${cc}.geojson`)), cc);
        for (const args of sent.fetch) {
            assert.equal(args.length, 1);
            assert.ok(files.has(args[0]), args[0]);
        }

        // Analytics: the whole call, names and values.
        assert.deepEqual(structuredClone(sent.track), [['NearMe', { result: 'found', lang: 'en' }], ...(site.filter ? [['Filter', { category: site.filter, lang: 'en', page: 'gyms' }]] : [])]);
        assert.deepEqual(sent.storage, []);
    });
}
});
};
