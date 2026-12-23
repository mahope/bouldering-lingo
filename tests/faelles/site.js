// The finished site: addresses, hreflang, links, sitemaps, service worker, nginx, manifests, security and statistics.
// The same tests run against both sites: tests/site.test.js (the old one) and tests/nyt/resultat.test.mjs (the new one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WEBSITE_ID = 'b8fa3d63-c118-4879-a6fe-437dc6c82614';
const table = Object.fromEntries(Object.entries(require('../../indhold/lande.json').countries).map(([cc, c]) => [cc, c.slug]));

/**
 * What differs between the two sites:
 * dir       the built pages
 * skip      directories in `dir` that are not a part of the site
 * picker    finds the links in the language picker
 * worker    reads { version, core, offline } from sw.js
 * scripts   the scripts that build HTML
 * cleaner   the script that has to run before the statistics
 */
module.exports = function siteTests(site) {
const contents = new Map();
const read = (file) => {
    if (!contents.has(file)) contents.set(file, fs.readFileSync(path.join(site.dir, file), 'utf8'));
    return contents.get(file);
};
let list;
const htmlFiles = () => (list ??= walk(''));
function walk(base) {
    return fs.readdirSync(path.join(site.dir, base), { withFileTypes: true }).flatMap((e) => {
        const rel = path.posix.join(base, e.name);
        if (e.isDirectory()) return base === '' && site.skip?.has(e.name) ? [] : walk(rel);
        return e.name.endsWith('.html') ? [rel] : [];
    });
}
// 404 pages and most gym pages (tests/faelles/halsider.js checks which) are not for search engines.
const isNoindex = (html) => html.includes('<meta name="robots" content="noindex">');
const urlToFile = (url) => {
    const p = url.replace(/^\//, '').split(/[?#]/)[0];
    return p === '' || p.endsWith('/') ? p + 'index.html' : p;
};

let config, GYM_DIR, PAGES;
test.before(async () => {
    config = await import('../../scripts/config.mjs');
    ({ GYM_DIR, PAGES } = await import('../../scripts/lib/site.mjs'));
});

const langOf = (file) => {
    const first = file.split('/')[0];
    return config.LANGS.includes(first) && first !== 'en' ? first : 'en';
};

// The same page in every language, from the language picker in the header: { en: file, da: file, ... }.
function versionsOf(html) {
    const list = html.match(site.picker)[1];
    return Object.fromEntries([...list.matchAll(/<a href="([^"]+)"[^>]*? lang="(\w+)"/g)].map((m) => [m[2], urlToFile(m[1])]));
}
const hreflangs = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));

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
        assert.ok(fs.existsSync(path.join(site.dir, urlToFile(ogImage.slice(config.SITE_URL.length)))), `${file}: ${ogImage} findes ikke`);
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
            assert.ok(fs.existsSync(path.join(site.dir, otherFile)), `${file}: ${otherFile} findes ikke`);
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
            if (!fs.existsSync(path.join(site.dir, target))) missing.add(`${file} -> ${m[1]}`);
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
    assert.deepEqual(listed.filter((f) => !fs.existsSync(path.join(site.dir, f))), [], 'findes ikke');
    assert.deepEqual(listed.filter((f) => isNoindex(read(f))), [], 'noindex-sider i sitemappet');
    const inSitemap = new Set(listed);
    assert.deepEqual(pages.filter((f) => !inSitemap.has(f)), [], 'indekserede sider, som sitemappet mangler');
});

test('the service worker precaches every asset the pages load plus each language\'s core pages', () => {
    const sw = read('sw.js');
    const { version, core, offline } = site.worker(sw);
    assert.match(version, /^[0-9a-f]{12}$/, 'cache-version mangler');
    const cached = new Set(core);
    for (const url of core) assert.ok(fs.existsSync(path.join(site.dir, urlToFile(url))), `${url} i CORE findes ikke`);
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

test('nginx answers on the new and the old host, redirects old Danish URLs and allows the inline theme script', async () => {
    const conf = read('nginx.conf');
    const { LEGACY_REDIRECTS } = await import('../../scripts/lib/site.mjs');
    assert.match(conf, new RegExp(`server_name ${config.SITE_HOST} ${config.LEGACY_HOSTS.join(' ')} _;`));
    assert.match(conf, new RegExp(`server_name www\\.${config.SITE_HOST};\\s+return 301 https://${config.SITE_HOST}\\$request_uri;`));
    for (const [from, to] of Object.entries(LEGACY_REDIRECTS)) {
        assert.ok(conf.includes(`location = ${from} { return 301 ${to}; }`), `mangler redirect for ${from}`);
        assert.ok(fs.existsSync(path.join(site.dir, urlToFile(to))), `${to} findes ikke`);
        assert.ok(!fs.existsSync(path.join(site.dir, urlToFile(from))), `${from} ligger der stadig og ville skygge for redirecten`);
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
        for (const icon of m.icons) assert.ok(fs.existsSync(path.join(site.dir, icon.src.slice(1))), `${icon.src} mangler`);
    }
});

// ---------- security and statistics ----------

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
    for (const f of htmlFiles()) {
        const html = read(f);
        assert.ok(!/\sstyle="/.test(html), `${f}: style-attribut`);
        assert.ok(!/<style[\s>]/.test(html), `${f}: <style>`);
    }
    for (const f of site.scripts()) {
        const js = read(f);
        assert.ok(!/style=\\?["']/.test(js), `${f}: bygger HTML med style-attribut`);
        assert.ok(!/setAttribute\(\s*['"]style['"]/.test(js), `${f}: setAttribute('style')`);
    }
});

test('pages only load scripts from the site itself (plus the self-hosted Umami)', () => {
    for (const f of htmlFiles()) {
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

test('every page loads the script that cleans addresses and then the self-hosted Umami script for both hosts', () => {
    const pages = htmlFiles();
    assert.ok(pages.length > 300);
    for (const page of pages) {
        const html = read(page);
        const tag = html.match(/<script[^>]*src="https:\/\/stats\.mahoje\.dk\/s\.js"[^>]*>/);
        assert.ok(tag, `${page}: Umami-scriptet mangler`);
        assert.ok(tag[0].includes(`data-website-id="${WEBSITE_ID}"`), `${page}: forkert website-id`);
        assert.ok(tag[0].includes('data-domains="boulderlingo.com,boulder.holstjensen.nu"'), `${page}: data-domains skal dække begge værter`);
        assert.ok(tag[0].includes('data-before-send="umamiBeforeSend"'), `${page}: data-before-send mangler`);
        const extras = html.match(new RegExp(`<script[^>]*src="/${site.cleaner}\\?v=[0-9a-f]+"[^>]*>`));
        assert.ok(extras, `${page}: ${site.cleaner} mangler`);
        assert.ok(html.indexOf(extras[0]) < html.indexOf(tag[0]), `${page}: ${site.cleaner} skal komme før s.js`);
        assert.ok(!html.includes('analytics.js'), `${page}: henviser stadig til analytics.js`);
    }
});

// ---------- addresses of the countries ----------

// Every country and city page below the gym directory of a language, relative to that directory.
function gymPages(base, lang) {
    const dir = path.join(base, GYM_DIR[lang].slice(1));
    return fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => f.split(path.sep).join('/')).sort();
}

test('every generated country URL is the one in the table, and there are no other country or city pages', () => {
    const published = fs.readdirSync(path.join(site.dir, 'data', 'gyms')).filter((f) => /^[A-Z]{2}\.geojson$/.test(f)).map((f) => f.slice(0, 2));
    for (const lang of config.LANGS) {
        const html = fs.readFileSync(path.join(site.dir, PAGES.gyms[lang].slice(1)), 'utf8');
        const data = JSON.parse(html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/)[1]);
        const expected = Object.fromEntries(published.map((cc) => [cc, `${GYM_DIR[lang]}${table[cc][lang]}.html`]));
        assert.deepEqual(Object.fromEntries(data.countries.map((c) => [c.cc, c.url])), expected, lang);
        const slugs = new Set(published.map((cc) => table[cc][lang]));
        const found = new Set(gymPages(site.dir, lang).map((f) => f.replace(/\.html$/, '').split('/')[0]));
        assert.deepEqual([...found].sort(), [...slugs].sort(), lang);
    }
});
};
