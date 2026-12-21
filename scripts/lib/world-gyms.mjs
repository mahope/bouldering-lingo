// The worldwide gym list the build publishes: the hand-checked gyms in gyms.js plus the OpenStreetMap cache in
// data/haller/osm/<CC>.json (written by scripts/hent-haller.mjs), merged, de-duplicated and filtered with isShown().
// Grouped by country and city for the country and city pages, and turned into GeoJSON for the maps and /data/.
import fs from 'node:fs';
import path from 'node:path';
import { mergeGyms, isShown } from './osm-gyms.mjs';
import { COUNTRY_CONTINENT, CONTINENTS } from './countries.mjs';
import { slugify } from './site.mjs';

export const OSM_DIR = path.join('data', 'haller', 'osm');
// Countries and cities need at least this many gyms for their own page; smaller ones are listed on the
// level above, so there are no thin pages.
export const MIN_GYMS_FOR_PAGE = 3;

export function manualToRecord(g) {
    return {
        id: g.id,
        name: g.name,
        country: g.country,
        city: g.city,
        address: g.address || null,
        lat: g.lat,
        lng: g.lng,
        type: g.disciplines.length > 1 ? 'both' : g.disciplines[0],
        indoor: true,
        website: g.website,
        source: 'manual',
        license: 'ODbL-1.0',
        lastSeen: g.lastSeen || null,
        flags: []
    };
}

export function readOsmCache(root) {
    const dir = path.join(root, OSM_DIR);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

const displayNames = new Map();
export function countryName(cc, lang) {
    if (!displayNames.has(lang)) displayNames.set(lang, new Intl.DisplayNames([lang], { type: 'region' }));
    return displayNames.get(lang).of(cc);
}

// City slugs are the same in every language (city names are not translated). Names that slugify to nothing
// (non-Latin scripts) get no city page; their gyms stay on the country page.
export function citySlug(city) {
    return city ? slugify(city, 'en') : '';
}

export function buildWorld(manualGyms, osmCaches) {
    const manual = manualGyms.map(manualToRecord);
    const merged = mergeGyms(manual, osmCaches.map((c) => c.gyms));
    const shown = merged.filter(isShown).filter((g) => COUNTRY_CONTINENT[g.country]);
    const fetched = osmCaches.map((c) => c.fetched).filter(Boolean).sort();
    const updated = (fetched[fetched.length - 1] || '').slice(0, 10) || null;

    const countries = new Map();
    for (const g of shown) {
        if (!countries.has(g.country)) countries.set(g.country, { cc: g.country, continent: COUNTRY_CONTINENT[g.country], gyms: [] });
        countries.get(g.country).gyms.push(g);
    }
    for (const c of countries.values()) {
        c.gyms.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
        const byCity = new Map();
        for (const g of c.gyms) {
            const slug = citySlug(g.city);
            if (!slug) continue;
            if (!byCity.has(slug)) byCity.set(slug, { slug, names: new Map(), gyms: [] });
            const entry = byCity.get(slug);
            entry.gyms.push(g);
            entry.names.set(g.city, (entry.names.get(g.city) || 0) + 1);
        }
        // The most common spelling of a city wins.
        c.cities = [...byCity.values()].map((e) => ({
            slug: e.slug,
            name: [...e.names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
            gyms: e.gyms
        })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
        c.bigCities = c.cities.filter((x) => x.gyms.length >= MIN_GYMS_FOR_PAGE);
        c.hasPage = c.gyms.length >= MIN_GYMS_FOR_PAGE;
        c.lastmod = (osmCaches.find((o) => o.country === c.cc)?.fetched || updated || '').slice(0, 10) || null;
        let [minLat, minLng, maxLat, maxLng] = [90, 180, -90, -180];
        for (const g of c.gyms) {
            minLat = Math.min(minLat, g.lat); maxLat = Math.max(maxLat, g.lat);
            minLng = Math.min(minLng, g.lng); maxLng = Math.max(maxLng, g.lng);
        }
        c.bbox = [minLng, minLat, maxLng, maxLat];
    }
    const sortedCountries = [...countries.values()].sort((a, b) => b.gyms.length - a.gyms.length || a.cc.localeCompare(b.cc));
    return { gyms: shown, countries: sortedCountries, byCode: countries, updated, continents: Object.keys(CONTINENTS) };
}

export function geoJson(gyms) {
    return {
        type: 'FeatureCollection',
        license: 'ODbL-1.0',
        attribution: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
        features: gyms.map((g) => ({
            type: 'Feature',
            id: g.id,
            geometry: { type: 'Point', coordinates: [g.lng, g.lat] },
            properties: {
                name: g.name,
                country: g.country,
                city: g.city || null,
                type: g.type,
                website: g.website,
                source: g.source,
                osm: g.osm || null,
                license: 'ODbL-1.0',
                lastSeen: g.lastSeen || null
            }
        }))
    };
}

// Links that work without an account or a backend: an anonymous OpenStreetMap note at the gym's position,
// and directions from OpenStreetMap (which hands over to the phone's map app from there).
export function reportUrl(g) {
    return `https://www.openstreetmap.org/note/new?lat=${g.lat}&lon=${g.lng}#map=19/${g.lat}/${g.lng}`;
}
export function directionsUrl(g) {
    return `https://www.openstreetmap.org/directions?to=${g.lat}%2C${g.lng}`;
}
