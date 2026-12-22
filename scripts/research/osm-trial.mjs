#!/usr/bin/env node
// Trial fetch for docs/plan-haller-i-hele-verden.md: compares OpenStreetMap with the hand-verified gyms in gyms.js.
// Research tool, not the production importer. One Overpass query per run, at most MAX_ATTEMPTS requests,
// never retries 401/403/429, and re-uses the cached answer if it exists.
//
//   node scripts/research/osm-trial.mjs DK --cache /tmp/osm-dk.json --out docs/haller-proevehentning [--backend postpass]
//
// Backends: "overpass" (default) and "postpass" (Geofabrik's public OSM query service, SQL over the same data).
//
// Output data is © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const gymsData = createRequire(import.meta.url)('../../gyms.js');

const ENDPOINTS = {
    overpass: 'https://overpass-api.de/api/interpreter',
    postpass: 'https://postpass.geofabrik.de/api/interpreter'
};
const USER_AGENT = 'boulderlingo-research/0.1';
const MAX_ATTEMPTS = 4;
const FIRST_BACKOFF_MS = 30_000;

const country = (process.argv[2] || 'DK').toUpperCase();
const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : fallback;
};
const cacheFile = arg('--cache', `/tmp/osm-${country}.json`);
const outDir = arg('--out', 'docs/haller-proevehentning');
const backend = arg('--backend', 'overpass');
if (!ENDPOINTS[backend]) throw new Error(`Unknown backend: ${backend}`);
if (!/^[A-Z]{2}$/.test(country)) throw new Error(`Not an ISO 3166-1 alpha-2 code: ${country}`);

const QUERY = `[out:json][timeout:90][maxsize:67108864];
area["ISO3166-1"="${country}"][admin_level=2]->.a;
(
  nwr["sport"~"climbing|bouldering"](area.a);
  nwr["climbing:boulder"](area.a);
  nwr["leisure"~"^(sports_centre|fitness_centre|sports_hall)$"]["name"~"boulder|klatre|klatring|bloc",i](area.a);
);
out tags center;`;

// The same selection as QUERY, as SQL. Points and polygons only: a gym is never mapped as an open line.
const SQL = `SELECT p.osm_type, p.osm_id, p.tags, ST_PointOnSurface(p.geom) AS geom
FROM postpass_pointpolygon p, postpass_polygon c
WHERE c.tags->>'boundary' = 'administrative' AND c.tags->>'admin_level' = '2' AND c.tags->>'ISO3166-1' = '${country}'
  AND p.geom && c.geom AND ST_Intersects(p.geom, c.geom)
  AND (p.tags->>'sport' ~ 'climbing|bouldering' OR p.tags ? 'climbing:boulder'
    OR (p.tags->>'leisure' ~ '^(sports_centre|fitness_centre|sports_hall)$' AND p.tags->>'name' ~* 'boulder|klatre|klatring|bloc'))`;

// Both backends end up as { timestamp, elements: [{ type, id, tags, lat, lon }] }.
function normalise(json) {
    if (backend === 'postpass') {
        if (!Array.isArray(json.features)) throw new Error('Postpass: no features in answer');
        const types = { N: 'node', W: 'way', R: 'relation' };
        return {
            timestamp: json.postpass_properties?.timestamp || null,
            elements: json.features.map((f) => ({ type: types[f.properties.osm_type], id: f.properties.osm_id, tags: f.properties.tags, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
        };
    }
    // A server-side timeout answers 200 with a "remark" and partial data: never accept that.
    if (json.remark) throw new Error(`Overpass remark: ${json.remark}`);
    return { timestamp: json.osm3s?.timestamp_osm_base || null, elements: json.elements.map((e) => ({ ...e, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon })) };
}

async function fetchOsm() {
    if (fs.existsSync(cacheFile)) return normalise(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        let status = 'network error';
        try {
            const res = await fetch(ENDPOINTS[backend], {
                method: 'POST',
                headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ data: backend === 'postpass' ? SQL : QUERY }),
                signal: AbortSignal.timeout(120_000)
            });
            status = res.status;
            if ([401, 403, 429].includes(res.status)) throw Object.assign(new Error(`${backend} ${res.status}: stopping`), { fatal: true });
            if (res.ok) {
                const json = await res.json();
                const data = normalise(json);
                fs.writeFileSync(cacheFile, JSON.stringify(json));
                return data;
            }
        } catch (err) {
            if (err.fatal) throw err;
            status = err.message;
        }
        console.error(`attempt ${attempt}/${MAX_ATTEMPTS} failed: ${status}`);
        if (attempt < MAX_ATTEMPTS) await new Promise((r) => setTimeout(r, FIRST_BACKOFF_MS * 2 ** (attempt - 1)));
    }
    throw new Error(`${backend} unavailable, giving up`);
}

// Outdoor climbing and playground equipment are not gyms.
const OUTDOOR_CLIMBING = /^(crag|area|route|route_bottom|route_top|boulder|site|sector)$/;
function classify(tags) {
    if (!tags.name) return 'unnamed';
    if (tags.natural || OUTDOOR_CLIMBING.test(tags.climbing || '') || tags.type === 'site') return 'outdoor';
    if (tags.playground || tags.leisure === 'playground') return 'playground';
    if (tags.shop) return 'shop';
    if (Object.keys(tags).some((k) => /^(disused|abandoned|was|demolished|razed):/.test(k)) || tags.disused === 'yes') return 'closed';
    const indoor = /^(sports_centre|fitness_centre|sports_hall)$/.test(tags.leisure || '') || tags.indoor === 'yes' || Boolean(tags.building) || tags.club === 'sport';
    return indoor ? 'gym' : 'uncertain';
}

function disciplines(tags) {
    const set = new Set();
    if (tags['climbing:boulder'] === 'yes' || /boulder/i.test(`${tags.sport || ''} ${tags.name}`)) set.add('boulder');
    if (['climbing:sport', 'climbing:toprope', 'climbing:autobelay'].some((k) => tags[k] && tags[k] !== 'no')) set.add('rope');
    return [...set].sort();
}

const metres = (a, b) => {
    const rad = Math.PI / 180;
    const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.round(Math.hypot(x, y) * 6_371_000);
};

const GENERIC = new Set(['klatreklub', 'klatreklubben', 'klub', 'klatring', 'klatrecenter', 'klatrehal', 'boulders', 'boulder', 'climbing', 'if']);
const words = (name, city) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !GENERIC.has(w) && w !== city.toLowerCase());

// Same place: within 250 m, or within 2 km and sharing a distinctive word in the name.
const sharesName = (manual, osm) => manual.name.toLowerCase() === osm.name.toLowerCase()
    || words(manual.name, manual.city).some((w) => words(osm.name, manual.city).includes(w));

function score(manual, osm) {
    const d = metres(manual, osm);
    if (d <= 250) return d;
    return sharesName(manual, osm) && d <= 2000 ? d : null;
}

const raw = await fetchOsm();
const all = raw.elements.map((e) => ({
    osm: `${e.type}/${e.id}`,
    name: e.tags?.name || '',
    lat: e.lat,
    lng: e.lon,
    class: classify(e.tags || {}),
    disciplines: e.tags?.name ? disciplines(e.tags) : [],
    // Only what the plan needs. Contact tags (phone, email) are deliberately dropped.
    website: e.tags?.website || e.tags?.['contact:website'] || null
}));

const candidates = all.filter((x) => x.class === 'gym' || x.class === 'uncertain');
const pairs = [];
for (const m of gymsData.gyms.filter((g) => g.country === country)) {
    for (const o of candidates) {
        const d = score(m, o);
        if (d !== null) pairs.push({ m, o, d });
    }
}
pairs.sort((a, b) => a.d - b.d);
const matchedManual = new Map();
const usedOsm = new Set();
for (const { m, o, d } of pairs) {
    if (matchedManual.has(m.id) || usedOsm.has(o.osm)) continue;
    // Distance alone is weak: two different venues can share an address. Those pairs need a person.
    matchedManual.set(m.id, { manual: m.name, osm: o.osm, osmName: o.name, metres: d, check: !sharesName(m, o) });
    usedOsm.add(o.osm);
}

const manual = gymsData.gyms.filter((g) => g.country === country);
const counts = {};
for (const x of all) counts[x.class] = (counts[x.class] || 0) + 1;
const result = {
    attribution: '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
    country,
    backend,
    osmTimestamp: raw.timestamp,
    query: backend === 'postpass' ? SQL : QUERY,
    elements: all.length,
    classes: counts,
    manualGyms: manual.length,
    matched: [...matchedManual.values()],
    onlyManual: manual.filter((g) => !matchedManual.has(g.id)).map((g) => ({ id: g.id, name: g.name, city: g.city })),
    onlyOsm: candidates.filter((o) => !usedOsm.has(o.osm))
};

fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `osm-${country.toLowerCase()}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ elements: result.elements, classes: counts, manual: manual.length, matched: result.matched.length, onlyManual: result.onlyManual.length, onlyOsm: result.onlyOsm.length, file }, null, 2));
