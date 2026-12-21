// Turns OpenStreetMap elements into gym records, and merges them with the hand-checked gyms in gyms.js.
// Pure functions, tested in tests/gyms-world.test.js.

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
        .replace(/[^a-z0-9]+/g, '');
}

// Two records are the same gym if they are within 150 m, or within 1 km with the same (simplified) name.
export function sameGym(a, b) {
    const d = distanceKm(a, b);
    if (d <= 0.15) return true;
    const ka = nameKey(a.name);
    const kb = nameKey(b.name);
    return d <= 1 && ka.length > 2 && (ka === kb || ka.includes(kb) || kb.includes(ka));
}

// A gym is shown when it is known to be indoors, has a name and a website, and is not disused. Everything else
// stays in the cache but is not published. Records where indoor is unknown are mostly outdoor crags, shops and
// guides (checked by hand for AT and CH in December 2026), so they are left out rather than guessed.
export function isShown(g) {
    return g.indoor === true && !g.flags.includes('disused') && !g.flags.includes('no-name') && !g.flags.includes('no-website');
}

// Merge: manual (checked) gyms first, then OSM records that are not duplicates of an earlier record.
// When OSM duplicates a manual gym, the manual record wins and remembers the OSM id.
export function mergeGyms(manual, osmLists) {
    const merged = manual.map((g) => ({ ...g, flags: [] }));
    const seenOsm = new Set();
    for (const list of osmLists) {
        for (const g of list) {
            if (seenOsm.has(g.osm)) continue;
            seenOsm.add(g.osm);
            const dup = merged.find((m) => Math.abs(m.lat - g.lat) < 0.02 && Math.abs(m.lng - g.lng) < 0.03 && sameGym(m, g));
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
