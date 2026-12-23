// The old site. The tests are in tests/faelles/ape-index.js.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
require('./faelles/ape-index.js')({
    dir: root, ape: require('../ape-index.js'),
    code: Object.fromEntries(['ape-index.js', 'ape-index-page.js'].map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')])),
    calculator: /<section class="ape-calculator"[\s\S]*?<\/section>/, trail: /<nav class="breadcrumb"[\s\S]*?<\/nav>/,
});
