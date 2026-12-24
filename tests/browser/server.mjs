// A small static server for dist/ that sends the site's real Content-Security-Policy, so a blocked style or script shows up
// in the browser tests, and nginx's caching, which decides what a browser keeps when the site changes. It listens on a free
// port on localhost. `use` puts another built site on the same address.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', webp: 'image/webp', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json', geojson: 'application/geo+json' };

export function policy(dir) {
    const found = readFileSync(path.join(dir, 'nginx.conf'), 'utf8').match(/Content-Security-Policy "([^"]+)"/);
    if (!found) throw new Error('nginx.conf has no Content-Security-Policy');
    // localhost has no certificate.
    return found[1].replace(/;?\s*upgrade-insecure-requests/, '');
}

const cached = (file) => (/sw\.js$|\.html$/.test(file) ? 'no-cache' : /\.(css|js)$/.test(file) ? 'public, max-age=31536000, immutable' : /\.webmanifest$/.test(file) ? 'public, max-age=86400' : 'public, max-age=2592000');

// Without a net WebKit reports each picture that is not kept as two errors on the page: "Load failed" and its address.
export const isMissingPicture = (browser, message) => browser === 'webkit' && /^TypeError: Load failed$|\/billeder\/[\w-]+\.(webp|avif)/.test(message);

export async function serve(dir) {
    let csp = policy(dir);
    const moves = new Map([...readFileSync(path.join(dir, 'nginx.conf'), 'utf8').matchAll(/location = (\S+) \{ return 301 (\/\S+); \}/g)].map((m) => [m[1], m[2]]));
    const server = createServer((req, res) => {
        const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const isFile = (f) => f.startsWith(dir + path.sep) && existsSync(f) && statSync(f).isFile();
        const asked = path.join(dir, url.endsWith('/') ? `${url}index.html` : url);
        // Like nginx: a page that is missing gets the 404 page of its language.
        const own = path.join(dir, url.split('/')[1] ?? '', '404.html');
        const moved = moves.get(url);
        if (moved) return res.writeHead(301, { Location: moved }).end();
        const file = isFile(asked) ? asked : isFile(own) ? own : path.join(dir, '404.html');
        res.writeHead(file === asked ? 200 : 404, { 'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream', 'Content-Security-Policy': csp, 'Cache-Control': cached(file) });
        createReadStream(file).pipe(res);
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    return { url: `http://127.0.0.1:${server.address().port}`, use: (other) => { csp = policy(other); dir = other; }, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
