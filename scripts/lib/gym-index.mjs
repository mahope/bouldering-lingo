// Which languages of a country or city gym page search engines may index, from indhold/haller/indeks.json: the country's own
// languages and English. The other versions are still built and linked, but get noindex and stay out of the sitemap.
import { LANGS, DEFAULT_LANG } from '../config.mjs';
import { readContent } from './indhold.mjs';

const RULES = readContent('haller', 'indeks.json');

// c and city are entries from buildWorld(). A thin country is never indexed, and has no city pages.
export function countryIndexLangs(c) {
    if (c.thin) return [];
    return LANGS.filter((l) => l === DEFAULT_LANG || RULES.countries[l].includes(c.cc));
}
export function cityIndexLangs(c, city) {
    return countryIndexLangs(c).filter((l) => l !== DEFAULT_LANG || city.gyms.length >= RULES.englishCityMinGyms);
}
