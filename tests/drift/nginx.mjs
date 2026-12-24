// The new site behind a real nginx: every address, every redirect, the 404 pages, the headers, compression and caching.
//
//   node tests/drift/nginx.mjs                                       the site in dist/ (needs Docker)
//   node tests/drift/nginx.mjs --image <image> [--site <directory>]  an image, with the files that went into it (needs Docker)
//   node tests/drift/nginx.mjs --address http://… [--site <directory>]   a server that already runs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { OLD_SITE } from '../../scripts/lib/facit.mjs';
import { client, each, options, start } from './server.mjs';

const root = path.join(import.meta.dirname, '../..');
const { image, address, site: other } = options();
const site = path.resolve(other ?? path.join(root, 'dist'));
const json = (f) => JSON.parse(readFileSync(path.join(root, 'indhold', f), 'utf8'));
const { redirects, pages } = json('sider.json');
const { languages } = json('sprog.json');

let failed = 0;
async function check(title, job) {
    try { console.log(`ok    ${title}${await job() ?? ''}`); } catch (e) {
        failed++;
        console.log(`FEJL  ${title}\n      ${String(e.message).split('\n').slice(0, 14).join('\n      ')}`);
    }
}

// The headers of the old site. The new one may not send fewer.
const live = readFileSync(path.join(OLD_SITE, 'nginx.conf'), 'utf8');
const wanted = Object.fromEntries([...live.slice(0, live.indexOf('\n    location ')).matchAll(/add_header (\S+) "([^"]*)" always;/g)].map((m) => [m[1].toLowerCase(), m[2]]));
assert.equal(Object.keys(wanted).length, 7);
const secure = (res, url) => { for (const [k, v] of Object.entries(wanted)) assert.equal(res.headers[k], v, `${url}: ${k}`); };

const server = address ? { address, stop() {} } : await start(image ? { image } : { site });
const { get, close } = client(server.address);
try {
    const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(site, path.join(e.parentPath, e.name))).filter((f) => !['nginx.conf', 'CNAME'].includes(f));
    await check('every page answers 200 with its own bytes, no-cache and all security headers', async () => {
        const html = files.filter((f) => f.endsWith('.html'));
        await each(html, async (f) => {
            const url = `/${f}`.replace(/\/index\.html$/, '/');
            const res = await get(url);
            assert.equal(res.status, 200, url);
            assert.ok(res.body.equals(readFileSync(path.join(site, f))), url);
            assert.match(res.headers['content-type'], /^text\/html/, url);
            assert.equal(res.headers['cache-control'], 'no-cache', url);
            secure(res, url);
        });
        assert.ok(html.length > 3200);
        return `: ${html.length}`;
    });
    await check('every address in the sitemaps answers 200', async () => {
        const urls = files.filter((f) => /^sitemaps\//.test(f)).flatMap((f) => [...readFileSync(path.join(site, f), 'utf8').matchAll(/<loc>https:\/\/[^/]+(.*?)<\/loc>/g)].map((m) => m[1]));
        assert.ok(urls.length > 1500, String(urls.length));
        await each(urls, async (u) => assert.equal((await get(u)).status, 200, u));
        return `: ${urls.length}`;
    });
    await check('every redirect of the old site is there, answers 301 and leads to a page', async () => {
        const old = [...live.matchAll(/location = (\S+) \{ return 301 (\S+); \}/g)].map((m) => [m[1], m[2]]);
        assert.ok(old.length >= 8);
        assert.deepEqual(Object.entries(redirects).sort(), old.sort());
        for (const [from, to] of old) {
            const res = await get(from);
            assert.deepEqual([res.status, res.headers.location], [301, to], from);
            assert.equal((await get(to)).status, 200, to);
        }
        return `: ${old.length}`;
    });
    await check('the scripts and styles of the old site lead to the new ones, and the browser asks again each time', async () => {
        const old = readdirSync(OLD_SITE).filter((f) => /\.(js|css)$/.test(f) && !files.includes(f));
        assert.ok(old.length >= 12, String(old.length));
        for (const f of old) {
            const res = await get(`/${f}?v=0123456789`);
            assert.deepEqual([res.status, res.headers['cache-control']], [301, 'no-cache'], f);
            secure(res, f);
            const to = await get(res.headers.location);
            assert.equal(to.status, 200, f);
            assert.equal(path.extname(res.headers.location.split('?')[0]), path.extname(f), f);
        }
        return `: ${old.length}`;
    });
    await check('nothing but the site can be read: no configuration, no source and none of nginx\'s own files', async () => {
        for (const url of ['/nginx.conf', '/CNAME', '/50x.html', '/indhold/site.json', '/klient/side.ts', '/generator/workspace.blood', '/package.json', '/data/haller/wikidata.json', '/Dockerfile', '/.git/config']) if (image || address || url !== '/50x.html') assert.ok([403, 404].includes((await get(url)).status), url);
    });
    await check('www leads to the same address without www', async () => {
        for (const url of ['/', '/da/termer/crimp.html?a=1&b=2']) {
            const res = await get(url, { Host: 'www.boulderlingo.com' });
            assert.deepEqual([res.status, res.headers.location], [301, `https://boulderlingo.com${url}`]);
        }
    });
    await check('a page that does not exist answers 404 in its own language', async () => {
        for (const { code, prefix } of languages) for (const url of [`${prefix}/findes-ikke.html`, `${prefix}/x/y/z`]) {
            const res = await get(url);
            assert.equal(res.status, 404, url);
            assert.match(res.body.toString(), new RegExp(`<html lang="${code}"`), url);
            assert.match(res.body.toString(), new RegExp(`href="${pages.home[code]}"`), url);
            secure(res, url);
        }
    });
    await check('types, caching and headers of the other files', async () => {
        const first = (pattern) => `/${files.find((f) => pattern.test(f))}`;
        for (const [url, type, cache] of [
            ['/stil.css', 'text/css', 'public, max-age=31536000, immutable'], ['/side.js', 'application/javascript', 'public, max-age=31536000, immutable'],
            ['/sw.js', 'application/javascript', 'no-cache'], ['/skrift/lexend.woff2', 'font/woff2', 'public, max-age=2592000'],
            [first(/^billeder\/.*webp$/), 'image/webp', 'public, max-age=2592000'], [first(/^billeder\/.*avif$/), 'image/avif', 'public, max-age=2592000'], ['/images/og-da.png', 'image/png', 'public, max-age=2592000'], ['/images/favicon.svg', 'image/svg+xml', 'public, max-age=2592000'],
            ['/manifest.webmanifest', 'application/manifest+json', 'public, max-age=86400'], ['/da/data/', 'text/html', 'no-cache'], ['/sv/manifest.webmanifest', 'application/manifest+json', 'public, max-age=86400'],
            ['/data/gyms/DK.geojson', 'application/geo+json', 'public, max-age=86400'], ['/sitemap.xml', 'text/xml', 'public, max-age=3600'], ['/robots.txt', 'text/plain', 'public, max-age=3600'], ['/.well-known/security.txt', 'text/plain', 'public, max-age=3600'],
        ]) {
            const res = await get(url);
            assert.deepEqual([res.status, res.headers['content-type'].split(';')[0], res.headers['cache-control']], [200, type, cache], url);
            assert.equal(res.headers.server, 'nginx', url);
            secure(res, url);
        }
    });
    await check('text is compressed, also the GeoJSON', async () => {
        for (const url of ['/da/', '/stil.css', '/side.js', '/data/gyms/FR.geojson', '/sitemaps/da-terms.xml']) {
            const [plain, packed] = [await get(url), await get(url, { 'Accept-Encoding': 'gzip' })];
            assert.equal(packed.headers['content-encoding'], 'gzip', url);
            assert.ok(packed.body.length < plain.body.length / 2, url);
            assert.ok(gunzipSync(packed.body).equals(plain.body), url);
        }
    });
    await check('the script that runs inside the page is the one the policy allows', async () => {
        const { createHash } = await import('node:crypto');
        for (const url of ['/', '/da/termer/crimp.html', '/gyms.html', '/da/ape-index-beregner.html', '/da/404.html']) {
            const html = (await get(url)).body.toString();
            const inside = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
            assert.equal(inside.length, 1, url);
            assert.ok(wanted['content-security-policy'].includes(inside[0]), url);
            assert.doesNotMatch(html, /\sstyle="|<style|\son[a-z]+="/, url);
        }
    });
} finally {
    close();
    server.stop();
}
console.log(failed ? `${failed} fejl` : 'Alt bestod');
process.exit(failed ? 1 : 0);
