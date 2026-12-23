// The ape index calculator: the tests of the old site, run on klient/armspaend.ts and the new pages in dist/.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as armspaend from '../../klient/armspaend.ts';
import apeIndexTests from '../faelles/ape-index.js';

const root = path.join(import.meta.dirname, '../..');
apeIndexTests({
    dir: path.join(root, 'dist'),
    // The same answers in the shape the old site gave them.
    ape: { ...armspaend, calculate: (...a) => armspaend.calculate(...a) ?? { error: 'apart' } },
    code: { 'klient/armspaend.ts': readFileSync(path.join(root, 'klient/armspaend.ts'), 'utf8'), 'dist/ape-index.js': readFileSync(path.join(root, 'dist/ape-index.js'), 'utf8') },
    calculator: /<section class="calculator"[\s\S]*?<\/section>/, trail: /<nav class="trail"[\s\S]*?<\/nav>/,
});
