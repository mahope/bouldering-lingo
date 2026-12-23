// Countries, from indhold/lande.json: every country and territory in ISO 3166-1 (alpha-2) plus Kosovo (XK), except
// NOT_FETCHED, with continent, name, page slug and "in <country>" per language. Used by scripts/hent-haller.mjs (which
// countries to fetch from OpenStreetMap) and by the build (continent grouping, country pages).
import { LANG_META } from '../config.mjs';
import { readContent } from './indhold.mjs';

const { continents, countries } = readContent('lande.json');

export const COUNTRY_CONTINENT = Object.fromEntries(Object.entries(countries).map(([cc, c]) => [cc, c.continent]));
export const ALL_COUNTRIES = Object.keys(countries).sort();
export const CONTINENTS = Object.fromEntries(continents.map((id) => [id, ALL_COUNTRIES.filter((cc) => COUNTRY_CONTINENT[cc] === id)]));

// ISO 3166-1 codes left out on purpose: no permanent civilian population, so no climbing gyms.
// tests/gyms-world.test.js checks that CONTINENTS and this list together are the whole standard.
export const NOT_FETCHED = ['AQ', 'BV', 'GS', 'HM', 'IO', 'TF', 'UM'];

// Large countries are fetched in bounding-box tiles inside the country area, so one Overpass call never has to
// return a whole continent's worth of objects. [south, west, north, east] per tile.
export const COUNTRY_TILES = {
    US: [
        [24, -125, 37, -100], [37, -125, 50, -100], [24, -100, 37, -85], [37, -100, 50, -85],
        [24, -85, 37, -66], [37, -85, 48, -66], [51, -180, 72, -129], [18, -161, 23, -154]
    ],
    CA: [[41, -141, 84, -100], [41, -100, 84, -75], [41, -75, 84, -52]],
    RU: [[41, 19, 82, 45], [41, 45, 82, 90], [41, 90, 82, 180], [60, -180, 72, -168]],
    CN: [[18, 73, 54, 105], [18, 105, 54, 135]],
    BR: [[-34, -74, -15, -34], [-15, -74, 6, -34]],
    AU: [[-44, 112, -10, 135], [-44, 135, -9, 154]],
    DE: [[47, 5, 51, 16], [51, 5, 56, 16]],
    FR: [[41, -5.5, 46.5, 10], [46.5, -5.5, 51.5, 10]],
    GB: [[49, -9, 53.5, 2], [53.5, -9, 61, 2]],
    JP: [[24, 122, 36, 150], [36, 122, 46, 150]],
    IN: [[6, 68, 22, 98], [22, 68, 37, 98]]
};

export function countryName(cc, lang) {
    return countries[cc].name[lang];
}

// The slug of a country page. Fixed in the file and never made from Node's country names: those follow the ICU version,
// so a new Node could move a page without a redirect. scripts/landeslugs.mjs fills in new countries.
export function countrySlug(cc, lang) {
    const slug = countries[cc]?.slug?.[lang];
    if (!slug) throw new Error(`No ${lang} slug for ${cc}: run node scripts/landeslugs.mjs`);
    return slug;
}

// "in <country>" as a whole phrase, for the country-page templates ({inCountry}). Countries that take an article have
// their own phrase ("in the United States", "negli Stati Uniti"). German and French templates avoid the phrase (article
// and gender per country), so those languages have none.
export function inCountry(cc, lang) {
    return countries[cc].inCountry?.[lang] ?? LANG_META[lang].inCountry?.replace('{country}', countryName(cc, lang));
}
