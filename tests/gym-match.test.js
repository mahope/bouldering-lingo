// Matching of hand-verified gyms against OSM candidates (scripts/research/match.mjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');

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
