#!/usr/bin/env node
// Fetches climbing gyms from OpenStreetMap (Overpass API), one country at a time, politely:
//   - one request at a time, at least 20 s between requests, spread over several public instances
//   - honours Retry-After (seconds or date), stops the whole run on 401/403/429 and says so in the log
//   - every country is saved to data/haller/osm/<CC>.json as soon as it is done, so the run can be stopped and
//     resumed at any time; countries fetched within --refresh-days are skipped
//   - generic User-Agent, no personal data
//
//   node scripts/hent-haller.mjs                      fetch every country that is missing or older than 30 days
//   node scripts/hent-haller.mjs --only DK,SE          only these countries (still throttled)
//   node scripts/hent-haller.mjs --max-minutes 9       stop cleanly after ~9 minutes (resume later)
//   node scripts/hent-haller.mjs --refresh-days 0      refetch everything
//   node scripts/hent-haller.mjs --dry-run             print the Overpass queries, fetch nothing
//
// The data is © OpenStreetMap contributors, ODbL 1.0. The normalized files in data/haller/osm/ are a derived
// database under the same license (see /data/ on the site and docs/plan-haller-i-hele-verden.md).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALL_COUNTRIES, COUNTRY_TILES } from './lib/countries.mjs';
import { normalizeElement, isPlace } from './lib/osm-gyms.mjs';
import { createClient, StopError, MIN_GAP_MS } from './lib/polite-fetch.mjs';
import { ROOT } from './lib/site.mjs';

// Several public Overpass instances, used in turn (see scripts/lib/polite-fetch.mjs), so none of them carries the whole run.
export const ENDPOINTS = (process.env.OVERPASS_URL || 'https://overpass.openstreetmap.fr/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter,https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter').split(',');
const OUT_DIR = path.join(ROOT, 'data', 'haller', 'osm');
const LOG_FILE = path.join(ROOT, 'data', 'haller', 'hent.log');

const args = process.argv.slice(2);
const arg = (name, fallback) => {
    const i = args.indexOf(name);
    return i > -1 ? args[i + 1] : fallback;
};
const only = arg('--only', '') ? arg('--only').split(',').map((s) => s.trim().toUpperCase()) : null;
const maxMinutes = Number(arg('--max-minutes', '0')) || Infinity;
const refreshDays = Number(arg('--refresh-days', '30'));
const dryRun = args.includes('--dry-run');

function log(message) {
    const line = `${new Date().toISOString()} ${message}`;
    console.log(line);
    if (!dryRun) {
        fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
        fs.appendFileSync(LOG_FILE, line + '\n');
    }
}

// sport=climbing / bouldering (also inside ;-lists, but not climbing_adventure), excluding natural crags
// (climbing=crag/area/route… or natural=*). Plus objects that only say climbing:boulder=yes on a leisure object.
export function overpassQuery(cc, bbox) {
    const b = bbox ? `(${bbox.join(',')})` : '';
    return `[out:json][timeout:240];
area["ISO3166-1"="${cc}"]->.a;
(
  nwr["sport"~"^(.*;)?(climbing|bouldering)(;.*)?$"][!"climbing"][!"natural"](area.a)${b};
  nwr["climbing:boulder"="yes"]["leisure"](area.a)${b};
);
out center tags qt;
node["place"~"^(city|town)$"]["name"](area.a)${b};
out qt;`;
}

const request = createClient({ endpoints: ENDPOINTS, log });

function callOverpass(query) {
    return request((url) => ({
        url,
        options: { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: 'data=' + encodeURIComponent(query) }
    }), { check: (json) => (json.remark && /runtime error|timed out|out of memory/i.test(json.remark) ? `Overpass remark "${json.remark.slice(0, 160)}"` : null) });
}

function isFresh(cc) {
    const file = path.join(OUT_DIR, `${cc}.json`);
    if (!fs.existsSync(file)) return false;
    try {
        const { fetched } = JSON.parse(fs.readFileSync(file, 'utf8'));
        return Date.now() - Date.parse(fetched) < refreshDays * 86_400_000;
    } catch {
        return false;
    }
}

async function fetchCountry(cc, today) {
    const tiles = COUNTRY_TILES[cc] || [null];
    const elements = new Map();
    for (const [i, bbox] of tiles.entries()) {
        const query = overpassQuery(cc, bbox);
        if (dryRun) {
            console.log(`--- ${cc}${bbox ? ` tile ${i + 1}/${tiles.length}` : ''}\n${query}`);
            continue;
        }
        const json = await callOverpass(query);
        if (!json) return null;
        for (const el of json.elements || []) elements.set(`${el.type}/${el.id}`, el);
    }
    if (dryRun) return null;
    const all = [...elements.values()];
    const places = all.filter(isPlace).map((el) => ({ name: el.tags.name, lat: el.lat, lng: el.lon, town: el.tags.place === 'town' }));
    const gyms = all.filter((el) => !isPlace(el))
        .map((el) => normalizeElement(el, cc, today, places))
        .filter(Boolean)
        .sort((a, b) => a.id.localeCompare(b.id));
    return { country: cc, fetched: new Date().toISOString(), source: 'osm', license: 'ODbL-1.0', count: gyms.length, gyms };
}

async function main() {
    const started = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    const countries = (only || ALL_COUNTRIES).filter((cc) => only || !isFresh(cc));
    log(`Start: ${countries.length} countries to fetch (${ENDPOINTS.length} Overpass instances, gap ${MIN_GAP_MS / 1000} s)`);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    let done = 0;
    for (const cc of countries) {
        // Leave room for one more (possibly tiled) country inside the time budget.
        const budgetLeft = maxMinutes * 60_000 - (Date.now() - started);
        if (budgetLeft < (COUNTRY_TILES[cc] ? COUNTRY_TILES[cc].length : 1) * 45_000) {
            log(`Time budget used (${maxMinutes} min). ${countries.length - done} countries left; run again to continue.`);
            break;
        }
        try {
            const result = await fetchCountry(cc, today);
            if (result) {
                fs.writeFileSync(path.join(OUT_DIR, `${cc}.json`), JSON.stringify(result, null, 1) + '\n');
                log(`${cc}: ${result.count} objects`);
            } else if (!dryRun) {
                log(`${cc}: failed after retries, skipped (will be retried on the next run)`);
            }
        } catch (err) {
            if (err instanceof StopError) {
                log(`STOP: ${err.message}`);
                process.exitCode = 2;
                return;
            }
            throw err;
        }
        done++;
    }
    log(`Done for now: ${done} countries in ${Math.round((Date.now() - started) / 1000)} s.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
