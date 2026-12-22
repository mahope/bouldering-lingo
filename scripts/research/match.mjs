// Matching of hand-verified gyms against OSM candidates. Pure functions, used by osm-trial.mjs and its test.
// Research only: one-to-one pairs with a "check by hand" mark. The build merges with mergeGyms in
// scripts/lib/osm-gyms.mjs, which answers another question (see "To matchere, to opgaver" in the plan).

const metres = (a, b) => {
    const rad = Math.PI / 180;
    const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.round(Math.hypot(x, y) * 6_371_000);
};

const GENERIC = new Set(['klatreklub', 'klatreklubben', 'klub', 'klatring', 'klatrecenter', 'klatrehal', 'boulders', 'boulder', 'climbing', 'if']);
const words = (name, city) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !GENERIC.has(w) && w !== city.toLowerCase());

// Same place: within 250 m, or within 2 km and sharing a distinctive word in the name.
const sharesName = (manual, osm) => manual.name.toLowerCase() === osm.name.toLowerCase()
    || words(manual.name, manual.city).some((w) => words(osm.name, manual.city).includes(w));

function score(manual, osm) {
    const d = metres(manual, osm);
    if (d <= 250) return d;
    return sharesName(manual, osm) && d <= 2000 ? d : null;
}

export function matchGyms(manualGyms, candidates) {
    const pairs = [];
    for (const m of manualGyms) {
        for (const o of candidates) {
            const d = score(m, o);
            if (d !== null) pairs.push({ m, o, d });
        }
    }
    // A name match beats pure distance (exact name first): otherwise a nearer neighbour takes the place of the gym itself.
    const rank = ({ m, o }) => (m.name.toLowerCase() === o.name.toLowerCase() ? 0 : sharesName(m, o) ? 1 : 2);
    pairs.sort((a, b) => rank(a) - rank(b) || a.d - b.d);
    const matched = new Map();
    const usedOsm = new Set();
    for (const { m, o, d } of pairs) {
        if (matched.has(m.id) || usedOsm.has(o.osm)) continue;
        // Distance alone is weak: two different venues can share an address. Those pairs need a person.
        matched.set(m.id, { manual: m.name, osm: o.osm, osmName: o.name, metres: d, check: !sharesName(m, o) });
        usedOsm.add(o.osm);
    }
    return { matched, usedOsm };
}
