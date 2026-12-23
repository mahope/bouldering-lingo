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

test('every canonical, og:url, og:image and hreflang uses SITE_URL', () => {
    const files = htmlFiles();
    assert.ok(files.length > 300, `kun ${files.length} HTML-filer`);
    for (const file of files) {
        const html = read(file);
        const tags = [...html.matchAll(/<(?:link|meta)\b[^>]*>/g)].map((m) => m[0]);
        for (const tag of tags) {
            const value = (tag.match(/\b(?:href|content)="(https?:\/\/[^"]+)"/) || [])[1];
            if (!value) continue;
            assert.ok(value.startsWith(config.SITE_URL + '/'), `${file}: ${tag} bruger en anden vært end ${config.SITE_URL}`);
        }
        const ogImage = html.match(/<meta property="og:image" content="([^"]+)">/)[1];
        assert.ok(fs.existsSync(path.join(root, urlToFile(ogImage.slice(config.SITE_URL.length)))), `${file}: ${ogImage} findes ikke`);
        if (!isNoindex(html)) {
            assert.match(html, new RegExp(`<link rel="canonical" href="${config.SITE_URL}/`), `${file}: canonical mangler`);
        }
    }
});

test('JSON-LD only uses SITE_URL for its own URLs', () => {
    for (const file of htmlFiles()) {
        const html = read(file);
        for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
            const walk = (node, key, parentType) => {
                if (Array.isArray(node)) return node.forEach((n) => walk(n, key, parentType));
                if (node && typeof node === 'object') {
                    return Object.entries(node).forEach(([k, v]) => walk(v, k, node['@type'] || parentType));
                }
                if (typeof node !== 'string' || !/^https?:\/\//.test(node) || key === '@context') return;
                const external = (parentType === 'Person' && key === 'url') || (parentType === 'SportsActivityLocation' && key === 'url')
                    || (parentType === 'Dataset' && (key === 'license' || key === 'isBasedOn'));
                if (!external) assert.ok(node.startsWith(config.SITE_URL + '/'), `${file}: JSON-LD ${key}=${node}`);
            };
            walk(JSON.parse(m[1]));
        }
    }
});

test('the old host only appears in the Umami domain list, nowhere else in the generated files', () => {
    const legacy = config.LEGACY_HOSTS[0];
    const manifests = config.LANGS.map((l) => (l === 'en' ? 'manifest.webmanifest' : `${l}/manifest.webmanifest`));
    const files = [...htmlFiles(), 'sitemap.xml', 'robots.txt', 'CNAME', ...manifests, 'sw.js'];
    for (const file of files) {
        const text = read(file).replace(/data-domains="[^"]*"/g, '');
        assert.ok(!text.includes(legacy), `${file} nævner stadig ${legacy}`);
    }
    assert.equal(read('CNAME').trim(), config.SITE_HOST);
    assert.match(read('robots.txt'), new RegExp(`Sitemap: ${config.SITE_URL}/sitemap.xml`));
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

const langOf = (file) => {
    const first = file.split('/')[0];
    return config.LANGS.includes(first) && first !== 'en' ? first : 'en';
};

// The same page in every language, from the language picker in the header: { en: file, da: file, ... }.
function versionsOf(html) {
    const list = html.match(/<ul class="lang-menu-list">([\s\S]*?)<\/ul>/)[1];
    return Object.fromEntries([...list.matchAll(/<a href="([^"]+)"[^>]*? lang="(\w+)"/g)].map((m) => [m[2], urlToFile(m[1])]));
}
const hreflangs = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));

test('every page has the right lang attribute, one canonical to itself and reciprocal hreflang between its indexed versions', () => {
    const gymDirs = Object.values(GYM_DIR).map((d) => d.slice(1));
    for (const file of htmlFiles()) {
        const html = read(file);
        const lang = langOf(file);
        assert.match(html, new RegExp(`<html lang="${lang}">`), `${file}: forkert lang`);
        if (isNoindex(html)) {
            assert.ok(!html.includes('rel="canonical"'), `${file}: noindex må ikke have canonical`);
            assert.deepEqual(hreflangs(html), {}, `${file}: noindex må ikke have hreflang`);
            continue;
        }
        const self = config.SITE_URL + '/' + file.replace(/(^|\/)index\.html$/, '$1');
        const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]);
        assert.deepEqual(canonicals, [self], `${file}: canonical skal være præcis én og pege på siden selv`);
        const alts = hreflangs(html);
        const versions = versionsOf(html);
        assert.deepEqual(Object.keys(versions).sort(), [...config.LANGS].sort(), `${file}: sprogvælgeren`);
        const indexed = config.LANGS.filter((l) => !isNoindex(read(versions[l])));
        // Only country and city gym pages may leave languages out of the index.
        if (!gymDirs.some((d) => file.startsWith(d))) assert.deepEqual(indexed, config.LANGS, `${file}: skal være indekseret på alle sprog`);
        if (indexed.length === 1) {
            assert.deepEqual(alts, {}, `${file}: én indekseret version skal ikke have hreflang`);
            continue;
        }
        assert.deepEqual(Object.keys(alts).sort(), [...indexed, ...(indexed.includes('en') ? ['x-default'] : [])].sort(), `${file}: hreflang`);
        assert.equal(alts[lang], self, `${file}: hreflang peger ikke på siden selv`);
        assert.equal(alts['x-default'], alts.en, `${file}: x-default skal være engelsk`);
        for (const other of indexed) {
            if (other === lang) continue;
            const otherFile = urlToFile(alts[other].slice(config.SITE_URL.length));
            assert.equal(langOf(otherFile), other, `${file}: hreflang=${other} peger ind i et andet sprog (${otherFile})`);
            assert.equal(otherFile, versions[other], `${file}: hreflang=${other} er en anden side end i sprogvælgeren`);
            assert.ok(fs.existsSync(path.join(root, otherFile)), `${file}: ${otherFile} findes ikke`);
            assert.equal(hreflangs(read(otherFile))[lang], self, `${otherFile} linker ikke tilbage til ${file}`);
        }
    }
});

test('every internal link and asset points to a file that exists', () => {
    const missing = new Set();
    for (const file of htmlFiles()) {
        const html = read(file);
        for (const m of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
            const target = urlToFile(m[1]);
            if (!fs.existsSync(path.join(root, target))) missing.add(`${file} -> ${m[1]}`);
        }
    }
    assert.deepEqual([...missing], []);
});

test('the sitemap index lists one sitemap per language and type, which together hold every indexable page once', () => {
    const index = read('sitemap.xml');
    assert.match(index, /<sitemapindex /);
    const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(config.SITE_URL.length));
    for (const lang of config.LANGS) {
        for (const type of ['pages', 'terms', 'gyms']) assert.ok(maps.includes(`/sitemaps/${lang}-${type}.xml`), `sitemap ${lang}-${type} mangler`);
    }
    const locs = [];
    for (const map of maps) {
        const xml = read(map.slice(1));
        const lang = map.match(/\/sitemaps\/(\w+)-/)[1];
        for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
            locs.push(m[1]);
            assert.equal(langOf(urlToFile(m[1].slice(config.SITE_URL.length))), lang, `${m[1]} ligger i forkert sprogs sitemap`);
        }
        for (const [, entry] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
            const loc = entry.match(/<loc>([^<]+)<\/loc>/)[1];
            const alts = Object.fromEntries([...entry.matchAll(/<xhtml:link rel="alternate" hreflang="([\w-]+)" href="([^"]+)"\/>/g)].map((m) => [m[1], m[2]]));
            assert.deepEqual(alts, hreflangs(read(urlToFile(loc.slice(config.SITE_URL.length)))), `${map}: hreflang for ${loc} er ikke som på siden`);
        }
        for (const m of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) assert.match(m[1], /^\d{4}-\d{2}-\d{2}$/);
    }
    const pages = htmlFiles().filter((f) => !isNoindex(read(f)));
    assert.equal(new Set(locs).size, locs.length, 'en side står i sitemappet to gange');
    for (const loc of locs) assert.ok(loc.startsWith(config.SITE_URL + '/'), loc);
    const listed = locs.map((loc) => urlToFile(loc.slice(config.SITE_URL.length)));
    assert.deepEqual(listed.filter((f) => !fs.existsSync(path.join(root, f))), [], 'findes ikke');
    assert.deepEqual(listed.filter((f) => isNoindex(read(f))), [], 'noindex-sider i sitemappet');
    const inSitemap = new Set(listed);
    assert.deepEqual(pages.filter((f) => !inSitemap.has(f)), [], 'indekserede sider, som sitemappet mangler');
});

test('the service worker precaches every asset the pages load plus each language\'s core pages', () => {
    const sw = read('sw.js');
    const version = sw.match(/const CACHE = 'bouldering-lingo-([0-9a-f]{12})'/);
    assert.ok(version, 'cache-version mangler');
    const core = JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1]);
    const offline = JSON.parse(sw.match(/const OFFLINE = (\{[\s\S]*?\});/)[1]);
    const cached = new Set(core);
    for (const url of core) assert.ok(fs.existsSync(path.join(root, urlToFile(url))), `${url} i CORE findes ikke`);
    for (const lang of config.LANGS) {
        const prefix = lang === 'en' ? '' : '/' + lang;
        assert.ok(cached.has(prefix + '/'), `${lang}: forsiden er ikke precachet`);
        assert.ok(cached.has(prefix + '/404.html'), `${lang}: 404 er ikke precachet`);
        assert.ok(cached.has(offline[prefix + '/']), `${lang}: offline-forside mangler i CORE`);
    }
    for (const file of htmlFiles()) {
        for (const m of read(file).matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(\/[^"]+\.(?:js|css)\?v=[0-9a-f]+)"/g)) {
            assert.ok(cached.has(m[1]), `${file}: ${m[1]} er ikke i cachen`);
        }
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

test('nginx answers on the new and the old host, redirects old Danish URLs and allows the inline theme script', async () => {
    const conf = read('nginx.conf');
    const { LEGACY_REDIRECTS } = await import('../scripts/lib/site.mjs');
    assert.match(conf, new RegExp(`server_name ${config.SITE_HOST} ${config.LEGACY_HOSTS.join(' ')} _;`));
    assert.match(conf, new RegExp(`server_name www\\.${config.SITE_HOST};\\s+return 301 https://${config.SITE_HOST}\\$request_uri;`));
    for (const [from, to] of Object.entries(LEGACY_REDIRECTS)) {
        assert.ok(conf.includes(`location = ${from} { return 301 ${to}; }`), `mangler redirect for ${from}`);
        assert.ok(fs.existsSync(path.join(root, urlToFile(to))), `${to} findes ikke`);
        assert.ok(!fs.existsSync(path.join(root, urlToFile(from))), `${from} ligger der stadig og ville skygge for redirecten`);
    }
    const inline = read('index.html').match(/<script>([^<]+)<\/script>/)[1];
    const hash = require('node:crypto').createHash('sha256').update(inline).digest('base64');
    assert.ok(conf.includes(`'sha256-${hash}'`), 'CSP mangler hash for det inline tema-script');
    // Every location that sets headers must repeat the security headers (nginx drops inherited ones).
    const blocks = conf.split(/\n\s*location /).slice(1).filter((b) => b.includes('add_header'));
    for (const block of blocks) assert.ok(block.includes('Content-Security-Policy'), `location ${block.split('{')[0]} mangler sikkerhedsheaders`);
});

test('every language\'s manifest is installable: icons exist, start_url and scope are set', () => {
    for (const file of config.LANGS.map((l) => (l === 'en' ? 'manifest.webmanifest' : `${l}/manifest.webmanifest`))) {
        const m = JSON.parse(read(file));
        assert.equal(m.display, 'standalone');
        assert.equal(m.scope, '/');
        assert.ok(m.start_url.startsWith('/'));
        const sizes = m.icons.map((i) => i.sizes);
        assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), `${file}: ikonstørrelser`);
        assert.ok(m.icons.some((i) => i.purpose === 'maskable'), `${file}: maskable ikon mangler`);
        for (const icon of m.icons) assert.ok(fs.existsSync(path.join(root, icon.src.slice(1))), `${icon.src} mangler`);
    }
});
