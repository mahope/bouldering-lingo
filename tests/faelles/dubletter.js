// A hand-checked gym with a wrong position is not recognised in the OpenStreetMap data, so the gym is shown twice.
// Reads only the published GeoJSON. Two real gyms with similar names go in indhold/haller/ikke-dubletter.json.
// The same tests run against both sites: tests/gym-duplicates.test.js and tests/nyt/resultat.test.mjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/** `dir` has the built pages. */
module.exports = function duplicateTests(dir) {
const { features } = JSON.parse(fs.readFileSync(path.join(dir, 'data/gyms/world.geojson'), 'utf8'));
const allowed = require('../../indhold/haller/ikke-dubletter.json').pairs;

const FILLER = /\b(the|and|og|climbing|gym|club|klub|klatring|klatreklub|klatrehal|klatrecenter|bouldering)\b/g;
function simplify(name) {
    return name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/g, 'o').replace(/æ/g, 'ae')
        .replace(FILLER, ' ').replace(/[^\p{L}\p{N}]+/gu, '');
}
// "Boulders - Aarhus N" is Boulders Aarhus Nord, so one name may be a part of the other. A name with only the city left
// ("Aalborg Klatreklub") must match exactly, or it would match every gym named after the city.
function sameName(a, b) {
    const [x, y] = [a, b].map((f) => simplify(f.properties.name));
    const partOf = (part, whole, f) => part.length > 2 && part !== simplify(f.properties.city || '') && whole.includes(part);
    return x !== '' && (x === y || partOf(x, y, a) || partOf(y, x, b));
}
function km(a, b) {
    const [lng1, lat1] = a.geometry.coordinates;
    const [lng2, lat2] = b.geometry.coordinates;
    const rad = Math.PI / 180;
    return 6371 * Math.hypot((lat2 - lat1) * rad, (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad));
}
// OpenStreetMap often names the suburb (Tilst, Tårnby), so "the same city" is also anything within 10 km.
const sameCity = (a, b) => a.properties.country === b.properties.country
    && ((a.properties.city && a.properties.city === b.properties.city) || km(a, b) <= 10);

const manual = features.filter((f) => f.properties.source === 'manual');
const others = features.filter((f) => f.properties.source !== 'manual');
const pairs = manual.flatMap((m) => others.filter((o) => sameCity(m, o) && sameName(m, o)).map((o) => [m, o]));

test('no hand-checked gym is shown a second time from OpenStreetMap in the same city', () => {
    assert.ok(manual.length > 0 && others.length > 0);
    const isAllowed = ([m, o]) => allowed.some((p) => p.manual === m.id && p.other === o.id);
    const twice = pairs.filter((p) => !isAllowed(p)).map(([m, o]) => `${m.id} (${m.properties.name}) og ${o.id} (${o.properties.name}), ${km(m, o).toFixed(1)} km fra hinanden`);
    assert.deepEqual(twice, [], 'ret positionen i indhold/haller/manuelle.json, eller tilføj parret med begrundelse i indhold/haller/ikke-dubletter.json');
});

test('every exception is a pair that is still shown, with a reason', () => {
    for (const p of allowed) {
        assert.ok(p.reason && p.reason.length > 20, `${p.manual}: begrundelse mangler`);
        assert.ok(pairs.some(([m, o]) => m.id === p.manual && o.id === p.other), `${p.manual} og ${p.other} vises ikke længere som et par`);
    }
});
};
