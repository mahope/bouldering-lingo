// Security headers, CSP without inline styles, security.txt and no third-party scripts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const SKIP = new Set(['node_modules', '.git', 'src', 'tests', 'scripts', 'docs', 'vendor', 'indhold', 'generator', 'klient', 'dist', 'statisk']);
function files(ext, base = '') {
    return fs.readdirSync(path.join(root, base), { withFileTypes: true }).flatMap((e) => {
        const rel = path.posix.join(base, e.name);
        if (e.isDirectory()) return base === '' && SKIP.has(e.name) ? [] : files(ext, rel);
        return e.name.endsWith(ext) ? [rel] : [];
    });
}

test('every nginx location sends a strict CSP and the security headers', () => {
    const conf = read('nginx.conf');
    const csps = [...conf.matchAll(/Content-Security-Policy "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(csps.length >= 8);
    for (const csp of csps) {
        assert.ok(!csp.includes('unsafe-inline'), 'unsafe-inline i CSP');
        assert.ok(!csp.includes('unsafe-eval'), 'unsafe-eval i CSP');
        assert.match(csp, /frame-ancestors 'none'/);
        assert.match(csp, /object-src 'none'/);
        assert.match(csp, /style-src 'self';/);
        const scriptSrc = csp.match(/script-src ([^;]+)/)[1].split(' ');
        for (const src of scriptSrc) assert.ok(src === "'self'" || src.startsWith("'sha256-") || src === 'https://stats.mahoje.dk', `ukendt script-kilde ${src}`);
    }
    const count = (re) => (conf.match(re) || []).length;
    assert.equal(count(/Strict-Transport-Security "max-age=\d{8,}/g), csps.length);
    assert.equal(count(/Permissions-Policy "[^"]*geolocation=\(self\)/g), csps.length);
    assert.equal(count(/Referrer-Policy "strict-origin-when-cross-origin"/g), csps.length);
    assert.equal(count(/X-Content-Type-Options "nosniff"/g), csps.length);
    assert.equal(count(/X-Frame-Options "DENY"/g), csps.length);
});

test('no inline styles that the CSP would block: no style attributes or <style> in pages or script-built HTML', () => {
    for (const f of files('.html')) {
        const html = read(f);
        assert.ok(!/\sstyle="/.test(html), `${f}: style-attribut`);
        assert.ok(!/<style[\s>]/.test(html), `${f}: <style>`);
    }
    for (const f of files('.js').filter((x) => !x.startsWith('terms-data/') && x !== 'sw.js')) {
        const js = read(f);
        assert.ok(!/style=\\?["']/.test(js), `${f}: bygger HTML med style-attribut`);
        assert.ok(!/setAttribute\(\s*['"]style['"]/.test(js), `${f}: setAttribute('style')`);
    }
});

test('pages only load scripts from the site itself (plus the self-hosted Umami)', () => {
    for (const f of files('.html')) {
        for (const m of read(f).matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
            assert.ok(m[1].startsWith('/') || m[1].startsWith('https://stats.mahoje.dk/'), `${f}: eksternt script ${m[1]}`);
        }
    }
});

test('security.txt has a contact on mahoje.dk and a future expiry date', () => {
    const txt = read('.well-known/security.txt');
    assert.match(txt, /^Contact: mailto:[^@\s]+@mahoje\.dk$/m);
    const expires = txt.match(/^Expires: (\S+)$/m);
    assert.ok(expires, 'Expires mangler');
    assert.ok(Date.parse(expires[1]) > Date.now(), 'security.txt er udløbet');
    assert.match(txt, /^Canonical: https:\/\/boulderlingo\.com\/\.well-known\/security\.txt$/m);
});

test('OpenStreetMap text in JSON-LD cannot close the script tag', async () => {
    const { renderPage } = await import('../scripts/lib/layout.mjs');
    const evil = '</script><img src=x id=pwn>';
    const html = renderPage({
        id: 'gyms', lang: 'en', path: '/gyms.html', alternates: Object.fromEntries(['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'].map((l) => [l, '/gyms.html'])),
        title: 't', description: 'd', main: '<p>x</p>', jsonLd: [{ '@type': 'SportsActivityLocation', name: evil, url: 'https://example.org/\u2028' }]
    });
    assert.ok(!html.includes(evil), 'gym name broke out of the JSON-LD script');
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    assert.equal(JSON.parse(ld).name, evil, 'JSON-LD must still parse to the original text');
    assert.ok(!/[\u2028\u2029]/.test(ld));
});
