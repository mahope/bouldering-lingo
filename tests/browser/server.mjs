// A small static server for dist/ that sends the site's real Content-Security-Policy, so a blocked style or script shows up
// in the browser tests. It listens on a free port on localhost.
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

export async function serve(dir) {
    const csp = policy(dir);
    const server = createServer((req, res) => {
        const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const isFile = (f) => f.startsWith(dir + path.sep) && existsSync(f) && statSync(f).isFile();
        const asked = path.join(dir, url.endsWith('/') ? `${url}index.html` : url);
        // Like nginx: a page that is missing gets the 404 page of its language.
        const own = path.join(dir, url.split('/')[1] ?? '', '404.html');
        const file = isFile(asked) ? asked : isFile(own) ? own : path.join(dir, '404.html');
        res.writeHead(file === asked ? 200 : 404, { 'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream', 'Content-Security-Policy': csp });
        createReadStream(file).pipe(res);
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
