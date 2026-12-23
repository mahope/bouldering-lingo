// Matching of hand-verified gyms against OSM candidates (scripts/research/match.mjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const load = () => import('../scripts/research/match.mjs');
const manual = { id: 'dk-torup', name: 'Torup Klatreklub', city: 'Torup', lat: 55.983653, lng: 11.943687 };

test('a name match further away beats a nearer neighbour without a shared name', async () => {
    const { matchGyms } = await load();
    const wall = { osm: 'node/1', name: 'Klatrevæg', lat: 55.984, lng: 11.9438 };
    const club = { osm: 'node/2', name: 'Torup Klatreklub', lat: 55.979994, lng: 11.942756 };
    const { matched } = matchGyms([manual], [wall, club]);
    assert.equal(matched.get('dk-torup').osm, 'node/2');
    assert.equal(matched.get('dk-torup').check, false);
});

test('without any shared name the nearest candidate within 250 m is matched and flagged', async () => {
    const { matchGyms } = await load();
    const wall = { osm: 'node/1', name: 'Klatrevæg', lat: 55.984, lng: 11.9438 };
    const { matched } = matchGyms([manual], [wall]);
    assert.equal(matched.get('dk-torup').check, true);
});

test('the trial script runs on a cached answer without fetching', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'osm-trial-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cache = path.join(dir, 'cache.json');
    const feature = (id, lat, lng, tags) => ({ properties: { osm_type: 'N', osm_id: id, tags }, geometry: { coordinates: [lng, lat] } });
    const { gyms } = require('../indhold/haller/manuelle.json');
    const gym = gyms.find((g) => g.id === 'dk-boulders-aalborg');
    fs.writeFileSync(cache, JSON.stringify({
        postpass_properties: { timestamp: '2026-12-22T00:00:00Z' },
        features: [
            feature(1, gym.lat, gym.lng, { name: gym.name, sport: 'climbing', leisure: 'sports_centre' }),
            feature(2, 54.9, 8.6, { name: 'New gym', sport: 'climbing', leisure: 'sports_centre' }),
            feature(3, 55, 9, { name: 'Crag', sport: 'climbing', natural: 'cliff' })
        ]
    }));
    execFileSync(process.execPath, [path.join(__dirname, '../scripts/research/osm-trial.mjs'), 'DK', '--backend', 'postpass', '--cache', cache, '--out', dir]);
    const result = JSON.parse(fs.readFileSync(path.join(dir, 'osm-dk.json'), 'utf8'));
    assert.deepEqual(result.matched.map((m) => m.osm), ['node/1']);
    assert.deepEqual(result.onlyOsm.map((o) => o.osm), ['node/2']);
    assert.equal(result.onlyManual.length, gyms.filter((g) => g.country === 'DK').length - 1);
});
