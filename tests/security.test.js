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
