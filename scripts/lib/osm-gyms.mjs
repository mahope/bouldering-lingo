// Turns OpenStreetMap elements into gym records, and merges them with the hand-checked gyms in indhold/haller/manuelle.json.
// Pure functions, tested in tests/gyms-world.test.js.
import { cityFromWikidata, REGION_IDS } from './city-names.mjs';

const LIFECYCLE = /^(disused|abandoned|was|demolished|removed|razed):/;

function splitSport(value) {
    return String(value || '').split(';').map((s) => s.trim());
}

export function cleanWebsite(raw) {
    if (!raw) return null;
    let url = String(raw).split(';')[0].trim();
    if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
    try {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
        return u.href;
    } catch {
        return null;
    }
}

export function discipline(tags) {
    const sports = splitSport(tags.sport);
    const yes = (k) => tags[k] === 'yes';
    const no = (k) => tags[k] === 'no';
    const boulder = (sports.includes('bouldering') || yes('climbing:boulder')) && !no('climbing:boulder');
    const rope = yes('climbing:toprope') || yes('climbing:sport') || yes('climbing:trad') || yes('climbing:speed') || yes('climbing:multipitch');
    if (boulder && rope) return 'both';
    if (boulder) return 'boulder';
    if (rope) return 'rope';
    return 'unknown';
}

export function indoor(tags) {
    if (tags.indoor === 'yes' || tags['climbing:indoor'] === 'yes') return true;
    if (tags.indoor === 'no' || tags.outdoor === 'yes' || tags['climbing:outdoor'] === 'yes') return false;
    if (['sports_centre', 'sports_hall', 'fitness_centre'].includes(tags.leisure) || tags.building || tags.club === 'sport') return true;
    if (['pitch', 'track', 'park', 'playground'].includes(tags.leisure)) return false;
    return null;
}

export function flags(tags) {
    const out = [];
    const keys = Object.keys(tags);
    if (keys.some((k) => LIFECYCLE.test(k)) || tags.disused === 'yes' || tags.abandoned === 'yes' || /^closed$/i.test(tags.opening_hours || '')) out.push('disused');
    if (!tags.name) out.push('no-name');
    if (!cleanWebsite(tags.website || tags['contact:website'] || tags.url)) out.push('no-website');
    return out;
}

export function isPlace(el) {
    return el.type === 'node' && el.tags && /^(city|town)$/.test(el.tags.place || '') && !el.tags.sport;
}

// City for a gym without addr:city: the nearest city within 12 km, or town within 6 km.
export function nearestPlace(lat, lng, places) {
    let best = null;
    let bestD = Infinity;
    for (const p of places || []) {
        if (Math.abs(p.lat - lat) > 0.15 || Math.abs(p.lng - lng) > 0.3) continue;
        const d = distanceKm({ lat, lng }, p);
        if (d <= (p.town ? 6 : 12) && d < bestD) {
            best = p.name;
            bestD = d;
        }
    }
    return best;
}

export function normalizeElement(el, cc, today, places = []) {
    const tags = el.tags || {};
    const sports = splitSport(tags.sport);
    if (sports.includes('climbing_adventure') && !sports.includes('climbing') && !sports.includes('bouldering')) return null;
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') return null;
    const isIndoor = indoor(tags);
    return {
        id: `osm-${el.type[0]}${el.id}`,
        osm: `${el.type}/${el.id}`,
        name: tags.name || null,
        country: cc,
        city: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || tags['addr:municipality'] || tags['addr:place'] || nearestPlace(lat, lng, places),
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
        type: discipline(tags),
        indoor: isIndoor,
        website: cleanWebsite(tags.website || tags['contact:website'] || tags.url),
        club: tags.club === 'sport' || /club|verein|klub|association/i.test(tags['operator:type'] || '') ? true : undefined,
        source: 'osm',
        license: 'ODbL-1.0',
        lastSeen: today,
        flags: flags(tags)
    };
}

// ---------- merging ----------

export function distanceKm(a, b) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

export function nameKey(name) {
    return String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss')
        .replace(/\b(the|climbing|gym|gmbh|ltd|inc|e\.?\s?v|club|centre|center|kletterhalle|boulderhalle|klatreklub|klatring|escalade|escalada|arrampicata)\b/g, ' ')
        .replace(/[^\p{L}\p{N}]+/gu, '')
        .normalize('NFC');
}

// Too short a key says nothing: at least 3 Latin letters, or 2 characters in other scripts (東京 is a whole name).
const usableKey = (key) => key.length > (/^[\x00-\x7f]*$/.test(key) ? 2 : 1);

export function sameName(a, b) {
    const ka = nameKey(a);
    const kb = nameKey(b);
    return usableKey(ka) && usableKey(kb) && (ka.includes(kb) || kb.includes(ka));
}

// Two records are the same gym if they are within 150 m, or within 1 km with the same (simplified) name.
export function sameGym(a, b) {
    const d = distanceKm(a, b);
    if (d <= 0.15) return true;
    return d <= 1 && sameName(a.name, b.name);
}

// A gym is shown when it is known to be indoors, has a name and a website, and is not disused. Everything else
// stays in the cache but is not published. Records where indoor is unknown are mostly outdoor crags, shops and
// guides (checked by hand for AT and CH in December 2026), so they are left out rather than guessed.
export function isShown(g) {
    return g.indoor === true && !g.flags.includes('disused') && !g.flags.includes('no-name') && !g.flags.includes('no-website');
}

// Merge: manual (checked) gyms first, then OSM records that are not duplicates of an earlier record.
// When OSM duplicates a manual gym, the manual record wins and remembers the OSM id.
// notDuplicates lists pairs ({ manual, other }) that look alike but are two gyms (indhold/haller/ikke-dubletter.json).
// scripts/research/match.mjs also pairs gyms, but only to measure coverage; it never decides what is shown.
export function mergeGyms(manual, osmLists, notDuplicates = []) {
    const areTwoGyms = (m, g) => notDuplicates.some((p) => p.manual === m.id && p.other === g.id);
    const merged = manual.map((g) => ({ ...g, flags: [] }));
    const seenOsm = new Set();
    for (const list of osmLists) {
        for (const g of list) {
            if (seenOsm.has(g.osm)) continue;
            seenOsm.add(g.osm);
            const dup = merged.find((m) => Math.abs(m.lat - g.lat) < 0.02 && Math.abs(m.lng - g.lng) < 0.03 && !areTwoGyms(m, g) && sameGym(m, g));
            if (dup) {
                if (dup.source === 'osm') {
                    // Keep the richer record of two OSM duplicates.
                    if (!isShown(dup) && isShown(g)) Object.assign(dup, g);
                } else if (!dup.osm) {
                    dup.osm = g.osm;
                }
                continue;
            }
            merged.push(g);
        }
    }
    return merged;
}

// ---------- Wikidata (CC0) ----------

// SPARQL rows from scripts/hent-wikidata.mjs to gym records. An item can have several rows (two websites, two
// municipalities); the first row wins, except that a city beats a state or province, and a closing date on any row marks
// the gym as closed.
export function normalizeWikidata(rows, today) {
    const byId = new Map();
    for (const row of rows) {
        const id = row.item.value.split('/').pop();
        const point = /^Point\((-?[\d.]+) (-?[\d.]+)\)$/.exec(row.coord?.value || '');
        if (!point) continue;
        const isId = (v) => !v || /^Q\d+$/.test(v); // no label in any language we asked for
        const city = isId(row.placeLabel?.value) ? null : row.placeLabel.value;
        const cityId = city && row.place ? row.place.value.split('/').pop() : null;
        if (!byId.has(id)) {
            const label = row.itemLabel?.value;
            byId.set(id, {
                id: `wd-${id.toLowerCase()}`,
                wikidata: id,
                name: isId(label) ? null : label,
                country: row.cc.value,
                city,
                cityId,
                lat: Math.round(Number(point[2]) * 1e6) / 1e6,
                lng: Math.round(Number(point[1]) * 1e6) / 1e6,
                type: 'unknown',
                indoor: true,
                website: cleanWebsite(row.website?.value),
                source: 'wikidata',
                license: 'CC0-1.0',
                lastSeen: today,
                closed: false
            });
        }
        const gym = byId.get(id);
        if (city && (!gym.city || (REGION_IDS.has(gym.cityId) && !REGION_IDS.has(cityId)))) Object.assign(gym, { city, cityId });
        if (row.closed) gym.closed = true;
    }
    return [...byId.values()].map(({ closed, ...g }) => ({
        ...g, flags: [...(closed ? ['disused'] : []), ...(g.name ? [] : ['no-name']), ...(g.website ? [] : ['no-website'])]
    })).sort((a, b) => a.id.localeCompare(b.id));
}

// Address without protocol, "www." and trailing slash, for comparing only.
const siteKey = (url) => String(url || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

// Wikidata often rounds coordinates to two decimals, so a gym can be more than 1 km off. Up to 2 km counts as the same
// gym, but only when the website matches too: a chain can have two branches that close.
const sameGymRounded = (g, w) => distanceKm(g, w) <= 2 && siteKey(w.website) !== '' && siteKey(g.website) === siteKey(w.website) && sameName(g.name, w.name);

// Wikidata fills gaps after the manual and OpenStreetMap gyms are merged, and never overrides them:
//   - same place and same name: the record remembers the Wikidata item, and gets the website if it had none
//     (websiteSource: 'wikidata') and "indoors" if that was unknown (Wikidata's class is indoor climbing walls).
//     "Same place" is within 1 km, or 2 km when the website is the same too
//   - next to a gym that is already shown, or to one OpenStreetMap marks as closed: a duplicate, left out
//   - otherwise: a new gym with source 'wikidata', in the city Wikidata states (see city-names.mjs). Only a gym without
//     a stated city takes the city of the nearest gym within 6 km
export function supplementWithWikidata(gyms, wikidata) {
    const out = [...gyms];
    for (const w of wikidata) {
        const near = out.filter((g) => Math.abs(g.lat - w.lat) < 0.02 && distanceKm(g, w) <= 1);
        const same = near.find((g) => sameName(g.name, w.name)) ?? out.find((g) => sameGymRounded(g, w));
        if (same) {
            same.wikidata = w.wikidata;
            if (w.flags.includes('disused')) continue;
            if (!same.website && w.website) {
                same.website = w.website;
                same.websiteSource = 'wikidata';
                same.flags = same.flags.filter((f) => f !== 'no-website');
            }
            if (same.indoor === null) same.indoor = true;
            continue;
        }
        if (near.some((g) => sameGym(g, w) && (isShown(g) || g.flags.includes('disused')))) continue;
        const neighbour = () => out.filter((g) => g.city && g.country === w.country && distanceKm(g, w) <= 6)
            .sort((a, b) => distanceKm(a, w) - distanceKm(b, w))[0]?.city ?? null;
        out.push({ ...w, city: cityFromWikidata(w.country, w.city, w.cityId) ?? neighbour() });
    }
    return out;
}
