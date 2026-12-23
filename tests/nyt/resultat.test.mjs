// The tests of the old site's output, run on the new one in dist/.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import duplicateTests from '../faelles/dubletter.js';
import gymPageTests from '../faelles/halsider.js';
import siteTests from '../faelles/site.js';

const dir = path.join(import.meta.dirname, '../../dist');
siteTests({
    dir, cleaner: 'side.js',
    picker: /<details class="languages">[\s\S]*?<ul>([\s\S]*?)<\/ul>/,
    worker: (sw) => {
        const [, version, core, offline] = sw.match(/^const VERSION="([0-9a-f]+)",CORE=(\[.*?\]),HOMES=(\{.*?\});$/m);
        return { version, core: JSON.parse(core), offline: JSON.parse(offline) };
    },
    scripts: () => readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'sw.js'),
});

/** The gyms on a page. The list has no ids, so a gym is known by its name and by the place its link for errors points to. */
const entries = (html) => [...html.matchAll(/<li data-category="[^"]*"[^>]*>[\s\S]*?<\/li>/g)].map((m) => m[0]);
const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
gymPageTests({
    dir,
    gyms: (html, features) => new Map(entries(html).map((li) => {
        const [, lat, lng] = li.match(/note\/new\?lat=([\d.-]+)&amp;lon=([\d.-]+)#/);
        const name = text(li.match(/<h3>([\s\S]*?)<\/h3>/)[1]);
        const found = features.filter((f) => String(f.geometry.coordinates) === `${lng},${lat}` && f.properties.name === name);
        if (found.length !== 1) throw new Error(`${name}: ${found.length} haller i GeoJSON passer`);
        return [found[0].id, li];
    })),
    count: (html) => entries(html).length,
    search: (html) => new Map([...html.matchAll(/<li data-names="([^"]*)"><a href="([^"]+)"[\s\S]*?(?=\n<li data-names|\n<\/ul>)/g)].map((m) => [m[2], `${m[1]} ${m[0].replace(/<[^>]*>/g, ' ')}`.toLowerCase()])),
});
duplicateTests(dir);
