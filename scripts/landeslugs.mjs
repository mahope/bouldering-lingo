#!/usr/bin/env node
// Fills in missing country names and slugs in indhold/lande.json, for a new country ("XX": { "continent": "asia" }) or a
// new language. The country page URLs are built from the slugs (/gyms/<slug>.html, /da/haller/<slug>.html, …). The
// proposal comes from Node's country names (ICU), which can change between Node versions. That is why the result is
// committed, and why an existing name or slug is never changed here: changing a slug by hand moves public pages and needs
// a 301 redirect in "redirects" in indhold/sider.json.
//
//   node scripts/landeslugs.mjs
import fs from 'node:fs';
import { LANGS, slugify } from './lib/site.mjs';
import { contentFile, readContent } from './lib/indhold.mjs';

const { continents, countries } = readContent('lande.json');
const names = Object.fromEntries(LANGS.map((l) => [l, new Intl.DisplayNames([l], { type: 'region' })]));
let added = 0;
const rows = Object.keys(countries).sort().map((cc) => {
    const country = countries[cc];
    const name = {};
    const slug = {};
    for (const lang of LANGS) {
        name[lang] = country.name?.[lang] ?? names[lang].of(cc);
        slug[lang] = country.slug?.[lang] ?? slugify(name[lang], lang);
        if (!country.slug?.[lang]) added++;
    }
    const fields = { continent: country.continent, name, slug, ...(country.inCountry ? { inCountry: country.inCountry } : {}) };
    return `    ${JSON.stringify(cc)}: {\n${Object.entries(fields).map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n    }`;
});
fs.writeFileSync(contentFile('lande.json'), `{\n  "continents": ${JSON.stringify(continents)},\n  "countries": {\n${rows.join(',\n')}\n  }\n}\n`);
console.log(`${rows.length} countries, ${added} slugs added.`);
