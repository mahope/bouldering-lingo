// Generated site: one source for absolute URLs, hreflang, internal links, sitemap and service worker.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'src', 'tests', 'scripts', 'docs', 'vendor', 'indhold', 'generator', 'klient', 'dist', 'statisk']);

function htmlFiles(dir = root, base = '') {
    return fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((entry) => {
        const rel = path.posix.join(base, entry.name);
        if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) && base === '' ? [] : htmlFiles(dir, rel);
        return entry.name.endsWith('.html') ? [rel] : [];
    });
}

// 404 pages and most gym pages (tests/gym-index.test.js checks which) are not for search engines.
const isNoindex = (html) => html.includes('<meta name="robots" content="noindex">');
const read = (file, dir = root) => fs.readFileSync(path.join(dir, file), 'utf8');
const urlToFile = (url) => {
    const p = url.replace(/^\//, '').split(/[?#]/)[0];
    return p === '' || p.endsWith('/') ? p + 'index.html' : p;
};

let config, GYM_DIR;
test.before(async () => {
    config = await import('../scripts/config.mjs');
    ({ GYM_DIR } = await import('../scripts/lib/site.mjs'));
});

test('generated files are up to date with indhold/ and SITE_URL', () => {
    const output = execFileSync(process.execPath, ['scripts/build.mjs', '--check'], { cwd: root, encoding: 'utf8' });
    assert.match(output, /^OK:/);
});

test('no generated page has trailing whitespace', () => {
    for (const file of htmlFiles()) {
        const line = read(file).split('\n').findIndex((l) => /\s$/.test(l));
        assert.equal(line, -1, `${file}:${line + 1}`);
    }
});

test('articles and scripts never hard-code the site host', () => {
    const dirs = ['indhold/artikler', '.'];
    for (const dir of dirs) {
        for (const f of fs.readdirSync(path.join(root, dir))) {
            if (!/\.(html|js)$/.test(f) || (dir === '.' && f.endsWith('.html'))) continue;
            const text = read(path.join(dir, f));
            assert.ok(!text.includes(config.SITE_HOST), `${dir}/${f} indeholder ${config.SITE_HOST}`);
            for (const legacy of config.LEGACY_HOSTS) assert.ok(!text.includes(legacy), `${dir}/${f} indeholder ${legacy}`);
        }
    }
});

test('building with another SITE_URL changes every absolute URL (single source of truth)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bl-site-'));
    try {
        execFileSync(process.execPath, ['scripts/build.mjs', '--out', tmp], { cwd: root, env: { ...process.env, SITE_URL: 'https://example.test' }, encoding: 'utf8' });
        const files = htmlFiles(tmp);
        assert.ok(files.length > 300);
        for (const file of [...files, 'sitemap.xml', 'robots.txt', 'CNAME']) {
            const text = read(file, tmp).replace(/data-domains="[^"]*"/g, '');
            assert.ok(!text.includes(config.SITE_HOST), `${file} har stadig ${config.SITE_HOST} med en anden SITE_URL`);
        }
        assert.match(read('index.html', tmp), /<link rel="canonical" href="https:\/\/example\.test\/">/);
        assert.equal(read('CNAME', tmp).trim(), 'example.test');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('versioned generated assets carry the hash of their actual content', () => {
    const crypto = require('node:crypto');
    for (const lang of config.LANGS) {
        const html = read(lang === 'en' ? 'index.html' : `${lang}/index.html`);
        const m = html.match(new RegExp(`src="(/terms-data/${lang}\\.js)\\?v=([0-9a-f]+)"`));
        assert.ok(m, `${lang}: forsiden indlæser ikke /terms-data/${lang}.js`);
        const hash = crypto.createHash('sha256').update(read(m[1].slice(1))).digest('hex').slice(0, 10);
        assert.equal(m[2], hash, `${m[1]}: ?v passer ikke til indholdet`);
        assert.ok(!html.includes('src="/data.js'), `${lang}: forsiden henter stadig alle sprog fra /data.js`);
    }
});

// The rest is the same for both sites: tests/faelles/site.js.
require('./faelles/site.js')({
    dir: root, skip: SKIP_DIRS, cleaner: 'page-extras.js',
    picker: /<ul class="lang-menu-list">([\s\S]*?)<\/ul>/,
    worker: (sw) => ({
        version: sw.match(/const CACHE = 'bouldering-lingo-([0-9a-f]+)'/)[1],
        core: JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1]),
        offline: JSON.parse(sw.match(/const OFFLINE = (\{[\s\S]*?\});/)[1]),
    }),
    scripts: () => fs.readdirSync(root).filter((f) => f.endsWith('.js') && f !== 'sw.js'),
});
