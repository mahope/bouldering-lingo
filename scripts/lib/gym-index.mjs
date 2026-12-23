// Which languages of a country or city gym page search engines may index, from content/gym-index.json: the country's own
// languages and English. The other versions are still built and linked, but get noindex and stay out of the sitemap.
import fs from 'node:fs';
import path from 'node:path';
import { LANGS, DEFAULT_LANG } from '../config.mjs';
import { ROOT } from './site.mjs';

const RULES = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'gym-index.json'), 'utf8'));

// c and city are entries from buildWorld(). A thin country is never indexed, and has no city pages.
export function countryIndexLangs(c) {
    if (c.thin) return [];
    return LANGS.filter((l) => l === DEFAULT_LANG || RULES.countries[l].includes(c.cc));
}
export function cityIndexLangs(c, city) {
    return countryIndexLangs(c).filter((l) => l !== DEFAULT_LANG || city.gyms.length >= RULES.englishCityMinGyms);
}
