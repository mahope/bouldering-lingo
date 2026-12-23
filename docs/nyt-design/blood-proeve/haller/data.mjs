// node data.mjs forbered <repo> <ud>       lægger manuel.json, bogstaver.json og osm/ klar til Blood
// node data.mjs sammenlign <repo> <fil>    sammenligner Bloods resultat med mergeGyms + isShown
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, repoArg, target] = process.argv.slice(2);
const repo = path.resolve(repoArg);
const load = (f) => import(pathToFileURL(path.join(repo, f)).href);
const site = await load('scripts/lib/site.mjs');
const world = await load('scripts/lib/world-gyms.mjs');
const osm = await load('scripts/lib/osm-gyms.mjs');
const manual = site.loadGyms().gyms.map(world.manualToRecord);
if (mode === 'forbered') {
    fs.mkdirSync(path.join(target, 'osm'), { recursive: true });
    fs.writeFileSync(path.join(target, 'manuel.json'), JSON.stringify(manual));
    fs.cpSync(path.join(repo, 'data/haller/osm'), path.join(target, 'osm'), { recursive: true });
    const plain = { ø: 'o', æ: 'ae', ß: 'ss' };
    for (let c = 0x80; c < 0x30000; c++) {
        if (c >= 0xd800 && c < 0xe000) continue;
        const s = String.fromCodePoint(c);
        const p = s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
        if (p && p !== s && !(s in plain)) plain[s] = p;
    }
    fs.writeFileSync(path.join(target, 'bogstaver.json'), JSON.stringify(plain));
    console.log(`${manual.length} manuelle, ${Object.keys(plain).length} bogstaver i tabellen`);
} else {
    const t = performance.now();
    const want = osm.mergeGyms(manual, world.readOsmCache(repo).map((c) => c.gyms)).filter(osm.isShown);
    const ms = Math.round(performance.now() - t);
    const got = JSON.parse(fs.readFileSync(target, 'utf8'));
    const row = (g) => JSON.stringify([g.id, g.osm ?? null, g.name, g.country, g.city ?? null, g.lat, g.lng, g.type, g.website]);
    const a = want.map(row), b = got.map(row);
    console.log(`JavaScript ${a.length} haller på ${ms} ms, Blood ${b.length}, samme rækkefølge og indhold: ${a.filter((x, i) => x === b[i]).length}`);
    const A = new Set(a), B = new Set(b);
    console.log('kun i JavaScript', a.filter((x) => !B.has(x)).slice(0, 5), 'kun i Blood', b.filter((x) => !A.has(x)).slice(0, 5));
}
