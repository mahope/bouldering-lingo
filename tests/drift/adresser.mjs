// Every address of the old site, asked of the old server and of the new one: it answers as before, or with a 301 to what has
// taken its place.
//
//   node tests/drift/adresser.mjs                                      both sites behind nginx (needs Docker)
//   node tests/drift/adresser.mjs --gammel <image> --ny <image>        two images (needs Docker)
//   node tests/drift/adresser.mjs --gammel http://… --ny http://…      two servers that already run
//
// Both sites must be built from the data in tests/gammelt-site.tar.zst. An image of a later commit has other words and gyms,
// so CI gives this the new site built from the old data, and tests the image itself with nginx.mjs.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { newSite, OLD_SITE } from '../../scripts/lib/facit.mjs';
import { client, each, options, start } from './server.mjs';

const { gammel, ny } = options();
const running = [];
const server = async (wanted, site) => {
    if (/^http:/.test(wanted ?? '')) return client(wanted);
    running.push(await start(wanted ? { image: wanted } : { site }));
    return client(running.at(-1).address);
};
/** The headers a visitor or a search engine sees a difference in. */
const HEADERS = ['content-type', 'location', 'cache-control', 'content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy', 'x-robots-tag'];
const facts = (html) => [html.match(/<title>(.*?)<\/title>/)?.[1], html.match(/<html lang="(\w+)"/)?.[1], html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? 'alle'].join(' | ');

const kinds = new Map();
const wrong = [];
try {
    const [a, b] = await Promise.all([server(gammel, OLD_SITE), server(ny, newSite())]);
    const conf = readFileSync(path.join(OLD_SITE, 'nginx.conf'), 'utf8');
    const files = readdirSync(OLD_SITE, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `/${path.relative(OLD_SITE, path.join(e.parentPath, e.name))}`).filter((f) => !['/nginx.conf', '/CNAME'].includes(f));
    const pages = files.filter((f) => f.endsWith('.html')).flatMap((f) => (f.endsWith('/index.html') ? [f, f.slice(0, -10)] : [f]));
    // The words of the exercises have moved, and with them their folder, which was a 403 that no page links to.
    const folders = [...new Set(files.map((f) => path.dirname(f)).filter((d) => d !== '/' && d !== '/terms-data'))];
    const list = {
        side: pages,
        'gammel omdirigering': [...conf.matchAll(/location = (\S+) \{ return 301/g)].map((m) => m[1]),
        'anden fil': files.filter((f) => !f.endsWith('.html')),
        'mappe med og uden skråstreg': folders.flatMap((d) => [d, `${d}/`]),
        // What is not there, was never public, or left before this change (/data.js and /gyms.js), and nginx's own files.
        'findes ikke': ['/findes-ikke.html', '/x/y/z', '/data.js', '/gyms.js', '/nginx.conf', '/CNAME', '/Dockerfile', '/package.json', '/README.md', '/indhold/site.json', '/data/haller/wikidata.json', '/scripts/build.mjs', '/.git/config', '/terms/findes-ikke.html', '/gyms/findes-ikke.html',
            ...['da', 'de', 'fr', 'es', 'it', 'nl', 'sv'].flatMap((l) => [`/${l}/findes-ikke.html`, `/${l}/x/y/z`])],
    };
    const count = (kind, what) => { const k = `${kind}: ${what}`; kinds.set(k, (kinds.get(k) ?? 0) + 1); };
    for (const [kind, urls] of Object.entries(list)) await each(urls, async (url) => {
        const [old, now] = await Promise.all([a.get(url), b.get(url)]);
        const isPage = /^text\/html/.test(old.headers['content-type'] ?? '');
        if (old.status === 200 && now.status === 301) {
            const to = await b.get(now.headers.location);
            if (to.status === 200 && to.headers['content-type'] === old.headers['content-type'] && now.headers['cache-control'] === 'no-cache') count(kind, `200 før, nu 301 til ${now.headers.location.split('?')[0]}`);
            else wrong.push(`${url}: 301 til ${now.headers.location}, som svarer ${to.status} ${to.headers['content-type']} (${now.headers['cache-control']})`);
            return;
        }
        if (old.status !== now.status) { wrong.push(`${url}: ${old.status} før, ${now.status} nu`); return; }
        for (const h of HEADERS) if (old.headers[h] !== now.headers[h]) wrong.push(`${url}: ${h} var "${old.headers[h]}" og er "${now.headers[h]}"`);
        if (isPage && old.status !== 301 && facts(old.body.toString()) !== facts(now.body.toString())) wrong.push(`${url}: ${facts(old.body.toString())} <> ${facts(now.body.toString())}`);
        const hidden = isPage && old.status === 200 && facts(old.body.toString()).endsWith('| noindex');
        count(kind, `${old.status} på begge${old.status === 301 ? ' til samme adresse' : hidden ? ', noindex' : ''}`);
    });
    for (const [host, url] of [['www.boulderlingo.com', '/da/termer/crimp.html?a=1&b=2'], ['boulder.holstjensen.nu', '/da/'], ['boulder.holstjensen.nu', '/termer.html']]) {
        const [old, now] = await Promise.all([a, b].map((s) => s.get(url, { Host: host })));
        if (old.status !== now.status || old.headers.location !== now.headers.location) wrong.push(`${host}${url}: ${old.status} ${old.headers.location} <> ${now.status} ${now.headers.location}`); else count('anden vært', `${old.status} på begge`);
    }
    a.close();
    b.close();
} finally { for (const s of running) s.stop(); }
for (const [k, n] of [...kinds].sort()) console.log(`${String(n).padStart(5)}  ${k}`);
console.log(`${[...kinds.values()].reduce((x, y) => x + y, 0)} adresser ens eller sendt videre, ${wrong.length} fejl`);
for (const w of wrong.slice(0, 30)) console.log(`  ${w}`);
process.exit(wrong.length ? 1 : 0);
