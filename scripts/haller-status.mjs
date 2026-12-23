#!/usr/bin/env node
// Writes docs/haller-status.md: gyms per continent and country, fetched vs. shown, from the OSM cache, Wikidata and indhold/haller/manuelle.json.
//   node scripts/haller-status.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadGyms } from './lib/site.mjs';
import { buildWorld, readOsmCache, readWikidata, readNotDuplicates } from './lib/world-gyms.mjs';
import { CONTINENTS, NOT_FETCHED, countryName } from './lib/countries.mjs';

const caches = readOsmCache(ROOT);
const world = buildWorld(loadGyms().gyms, caches, readWikidata(ROOT), readNotDuplicates());
const fetched = new Map(caches.map((c) => [c.country, c]));
const allCodes = Object.values(CONTINENTS).flat();
const lines = [
    '# Klatrehaller: status',
    '',
    'Genereres af `node scripts/haller-status.mjs` ud fra `data/haller/` og `indhold/haller/manuelle.json`. Ret ikke i hånden.',
    '',
    `Senest hentet: ${world.updated || 'aldrig'}. Lande hentet: ${caches.length} af ${allCodes.length}. ` +
        `Objekter i cachen: ${caches.reduce((s, c) => s + c.gyms.length, 0)}. Haller vist på sitet: ${world.gyms.length} i ${world.countries.length} lande.`,
    '',
    '"Vist" er indendørs haller med navn og hjemmeside, som ikke er markeret lukket (se `isShown` i `scripts/lib/osm-gyms.mjs`).',
    '',
    `Wikidata: ${world.gyms.filter((g) => g.source === 'wikidata').length} viste haller findes kun i Wikidata, ${world.gyms.filter((g) => g.websiteSource === 'wikidata').length} har fået deres hjemmeside derfra, og ${world.gyms.filter((g) => g.wikidata && g.source !== 'wikidata').length} haller fra de andre kilder er genkendt i Wikidata.`,
    '',
    `Landelisten er ISO 3166-1 plus Kosovo. Udeladt med vilje, fordi de ikke har en fast civil befolkning: ${NOT_FETCHED.join(', ')}.`,
    '',
    '## Pr. kontinent',
    '',
    '| Kontinent | Lande hentet | Haller vist |',
    '|---|---:|---:|'
];
for (const [cont, codes] of Object.entries(CONTINENTS)) {
    const shown = world.countries.filter((c) => c.continent === cont).reduce((s, c) => s + c.gyms.length, 0);
    lines.push(`| ${cont} | ${codes.filter((cc) => fetched.has(cc)).length} af ${codes.length} | ${shown} |`);
}
lines.push('', '## Pr. land (hentede lande)', '', '| Land | Kode | I cachen | Vist | Egen side | Bysider | Hentet |', '|---|---|---:|---:|---|---:|---|');
const rows = caches.map((c) => {
    const w = world.byCode.get(c.country);
    return { cc: c.country, raw: c.gyms.length, shown: w ? w.gyms.length : 0, page: w && (w.thin ? 'ja (noindex)' : 'ja'), cities: w ? w.bigCities.length : 0, date: (c.fetched || '').slice(0, 10) };
}).sort((a, b) => b.shown - a.shown || a.cc.localeCompare(b.cc));
for (const r of rows) lines.push(`| ${countryName(r.cc, 'da')} | ${r.cc} | ${r.raw} | ${r.shown} | ${r.page || 'nej'} | ${r.cities} | ${r.date} |`);
const missing = allCodes.filter((cc) => !fetched.has(cc));
lines.push('', `## Ikke hentet endnu (${missing.length})`, '', missing.join(', ') || 'Ingen.', '');
fs.writeFileSync(path.join(ROOT, 'docs', 'haller-status.md'), lines.join('\n'));
console.log(`docs/haller-status.md: ${world.gyms.length} haller vist, ${caches.length} lande hentet, ${missing.length} mangler.`);
