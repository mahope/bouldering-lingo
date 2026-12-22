// Country page slugs per language from the committed table content/country-slugs.json, never from Node's country names:
// those follow the ICU version, so a new Node could move a page without a redirect. scripts/landeslugs.mjs adds countries.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './site.mjs';

export const COUNTRY_SLUGS_FILE = path.join(ROOT, 'content', 'country-slugs.json');
export const COUNTRY_SLUGS = fs.existsSync(COUNTRY_SLUGS_FILE) ? JSON.parse(fs.readFileSync(COUNTRY_SLUGS_FILE, 'utf8')) : {};

export function countrySlug(cc, lang) {
    const slug = COUNTRY_SLUGS[cc]?.[lang];
    if (!slug) throw new Error(`No ${lang} slug for ${cc}: run node scripts/landeslugs.mjs`);
    return slug;
}
