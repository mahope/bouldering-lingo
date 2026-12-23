// The visitor's position never leaves the browser: the tests of the old site, run on the new one in dist/.
import path from 'node:path';
import mapPrivacyTests from '../faelles/map-privacy.js';
import nearMeTests from '../faelles/near-me.js';

const dir = path.join(import.meta.dirname, '../../dist');
nearMeTests({
    dir, script: 'haller.js', filters: ['all', 'boulder', 'rope', 'both', 'unknown'],
    // The nearest gyms take the place of the countries in the same group, and the map is fitted to them.
    showsNear: ({ calls }) => calls.map.findLast(([name]) => name.endsWith('.fitBounds') || name.endsWith('.clearLayers'))?.[0].endsWith('.fitBounds') ?? false,
});
mapPrivacyTests({
    dir,
    start: (box) => box.run('haller.js'), filter: 'rope',
    fit: { paddingTopLeft: [90, 30], paddingBottomRight: [30, 40], maxZoom: 13 },
});
