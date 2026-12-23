// Wikidata's place for a gym (P131, English label) to the city name the rest of the site uses, with the tables in
// indhold/haller/bynavne.json.
import { readContent } from './indhold.mjs';

const { variants, regions } = readContent('haller', 'bynavne.json');

// English names of cities that OpenStreetMap spells in the local language. The value is OpenStreetMap's most common
// spelling in data/haller/osm (checked by a test), so a gym from Wikidata lands in the same city as its neighbours.
export const CITY_VARIANTS = variants;

// P131 is "located in the administrative entity", which can be a whole state or province. That is not a city. Told
// apart by Wikidata id, never by name: Washington is a state (Q1223) and also a city in Pennsylvania (Q594697).
// The ids are the items with an ISO 3166-2 code (P300) for the 8 Australian states and territories, the 13 Canadian
// provinces and territories and the 50 US states.
export const REGION_IDS = new Set(Object.values(regions).flatMap((r) => Object.keys(r)));

// The city Wikidata states, in the site's spelling, or null when it states none (or only a state or province).
export function cityFromWikidata(country, place, placeId) {
    if (!place || REGION_IDS.has(placeId)) return null;
    return CITY_VARIANTS[country]?.[place] ?? place;
}
