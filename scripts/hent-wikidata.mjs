#!/usr/bin/env node
// Fetches climbing gyms from Wikidata (CC0) in one query and saves them to data/haller/wikidata.json. The build uses
// them as a supplement to OpenStreetMap: a missing website, or a gym OpenStreetMap does not have (see
// supplementWithWikidata in scripts/lib/osm-gyms.mjs). Same throttling and stop rules as scripts/hent-haller.mjs.
//
//   node scripts/hent-wikidata.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient, StopError } from './lib/polite-fetch.mjs';
import { normalizeWikidata } from './lib/osm-gyms.mjs';
import { COUNTRY_CONTINENT } from './lib/countries.mjs';
import { ROOT } from './lib/site.mjs';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const OUT_FILE = path.join(ROOT, 'data', 'haller', 'wikidata.json');

// Q109882149 = climbing gym ("sports venue for sport climbing on artificial climbing walls"). P576 (dissolved) and
// P3999 (closed) mark gyms that are gone. ?place is fetched with its label, because the id tells a state from a city of
// the same name.
export const QUERY = `SELECT ?item ?itemLabel ?coord ?website ?cc ?place ?placeLabel ?closed WHERE {
  ?item wdt:P31/wdt:P279* wd:Q109882149 ; wdt:P625 ?coord ; wdt:P17/wdt:P297 ?cc .
  OPTIONAL { ?item wdt:P856 ?website }
  OPTIONAL { ?item wdt:P131 ?place }
  OPTIONAL { ?item wdt:P576|wdt:P3999 ?closed }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "mul,en,de,fr,nl,es,it,da,sv". }
}`;

async function main() {
    const request = createClient({ endpoints: [ENDPOINT], log: console.log });
    try {
        const json = await request((url) => ({ url: `${url}?query=${encodeURIComponent(QUERY)}`, options: { headers: { Accept: 'application/sparql-results+json' } } }));
        if (!json) {
            console.error('Wikidata failed after retries; data/haller/wikidata.json is unchanged.');
            process.exitCode = 1;
            return;
        }
        const fetched = new Date().toISOString();
        const gyms = normalizeWikidata(json.results.bindings, fetched.slice(0, 10)).filter((g) => COUNTRY_CONTINENT[g.country]);
        fs.writeFileSync(OUT_FILE, JSON.stringify({ fetched, source: 'wikidata', license: 'CC0-1.0', count: gyms.length, gyms }, null, 1) + '\n');
        console.log(`Wikidata: ${gyms.length} climbing gyms.`);
    } catch (err) {
        if (!(err instanceof StopError)) throw err;
        console.error(`STOP: ${err.message}`);
        process.exitCode = 2;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
