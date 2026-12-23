// The old site. The tests are in tests/faelles/near-me.js.
require('./faelles/near-me.js')({ dir: require('node:path').join(__dirname, '..'), script: 'gyms-page.js', showsNear: ({ layers }) => layers.has('layerGroup') });
