#!/usr/bin/env node
// Adds missing countries to content/country-slugs.json, the table the country page URLs are built from
// (/gyms/<slug>.html, /da/haller/<slug>.html, …). The proposal comes from Node's country names (ICU), which can change
// between Node versions. That is why the result is committed, and why an existing slug is never changed here:
// changing one by hand moves public pages and needs a 301 redirect in scripts/lib/nginx.mjs.
//
//   node scripts/landeslugs.mjs
import fs from 'node:fs';
import { ALL_COUNTRIES, countryName } from './lib/countries.mjs';
import { COUNTRY_SLUGS, COUNTRY_SLUGS_FILE } from './lib/country-slugs.mjs';
import { LANGS, slugify } from './lib/site.mjs';

let added = 0;
const table = {};
for (const cc of ALL_COUNTRIES) {
    table[cc] = {};
    for (const lang of LANGS) {
        const existing = COUNTRY_SLUGS[cc]?.[lang];
        table[cc][lang] = existing ?? slugify(countryName(cc, lang), lang);
        if (!existing) added++;
    }
}
const rows = Object.entries(table).map(([cc, slugs]) => ` ${JSON.stringify(cc)}: ${JSON.stringify(slugs)}`);
fs.writeFileSync(COUNTRY_SLUGS_FILE, `{\n${rows.join(',\n')}\n}\n`);
console.log(`${ALL_COUNTRIES.length} countries, ${added} slugs added.`);
