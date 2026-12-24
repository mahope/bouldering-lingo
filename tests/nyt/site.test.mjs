// The finished site in dist/ (scripts/byg.sh): what a visitor's browser gets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { calculate } from '../../klient/armspaend.ts';
import { newSite, OLD_ROOT, OLD_SITE } from '../../scripts/lib/facit.mjs';
import { parsePage } from '../../scripts/lib/laes-side.mjs';
import { loadGyms } from '../../scripts/lib/site.mjs';
import { buildWorld, readNotDuplicates, readOsmCache, readWikidata } from '../../scripts/lib/world-gyms.mjs';
import { fontCharacters } from './font.mjs';

const root = path.join(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort();
const names = files(dist);
const pages = new Map(names.filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(path.join(dist, f), 'utf8')]));
const css = readFileSync(path.join(dist, 'stil.css'), 'utf8');
const exerciseCss = readFileSync(path.join(dist, 'oev.css'), 'utf8');
const source = ['stil.css', 'oev.css'].map((f) => readFileSync(path.join(root, 'klient', f), 'utf8')).join('\n');
const json = (...f) => JSON.parse(readFileSync(path.join(root, 'indhold', ...f), 'utf8'));
const languages = json('sprog.json').languages;
const addresses = json('sider.json').pages;
/** The HTML of one of the pages in indhold/sider.json. */
const pageOf = (id, lang) => pages.get(addresses[id][lang].slice(1).replace(/(^|\/)$/, '$1index.html'));
const world = buildWorld(loadGyms().gyms, readOsmCache(root), readWikidata(root), readNotDuplicates());
/** Pages with links out of the site and names in every script. */
const GYMS = new Set(['gyms', 'gymCountry', 'gymCity', 'data']);
/** Other pages with links out of the site: the studies behind the ape index and the source of the grade tables. */
const SOURCES = new Set([...GYMS, 'ape-index', 'grades', 'about']);
const packed = (data) => zlib.gzipSync(data, { level: 9 }).length;

test('the site has every page in eight languages', () => {
    const types = Map.groupBy(pages, ([, html]) => parsePage(html).type);
    assert.deepEqual(Object.fromEntries([...types].map(([t, list]) => [t, list.length])), { home: 8, terms: 8, categories: 8, beginners: 8, print: 8, term: 8 * 163, what: 8, guide: 8, grades: 8, about: 8, 'ape-index': 8, quiz: 8, notFound: 8, gyms: 8, data: 8, gymCountry: 8 * world.countries.length, gymCity: 8 * world.countries.flatMap((c) => c.bigCities).length });
});

test('the front page has the six sentences from indhold/forside.json, each with its own word and explanation', () => {
    const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const { phrases } = json('forside.json');
    assert.equal(Object.keys(phrases).length, 8);
    for (const [lang, wanted] of Object.entries(phrases)) {
        const { terms } = json('ord', `${lang}.json`);
        const html = pages.get(lang === 'en' ? 'index.html' : `${lang}/index.html`);
        const shown = [...html.matchAll(/<details class="shout">\s*<summary>(.*?)<\/summary>\s*<div class="answer"><p class="name">(.*?)<\/p><p>(.*?)<\/p>/gs)]
            .map(([, said, name, meaning]) => [text(said), said.match(/<mark>(.*?)<\/mark>/)?.[1], name, meaning].map((v) => text(v ?? '')));
        assert.equal(wanted.length, 6, lang);
        assert.deepEqual(shown, wanted.map((p) => [terms[p.term].example, p.mark, terms[p.term].term, terms[p.term].definition]), lang);
    }
});

test('the pages keep to the Content-Security-Policy: nothing inline but the theme script', () => {
    const policy = readFileSync(path.join(dist, 'nginx.conf'), 'utf8');
    for (const [file, html] of pages) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        assert.equal(inline.length, 1, file);
        assert.ok(policy.includes(`'sha256-${crypto.createHash('sha256').update(inline[0]).digest('base64')}'`), file);
        assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=|javascript:/i, file);
        const loaded = [...html.matchAll(/<(?:script|img|link rel="(?:stylesheet|preload|icon)"|source|iframe)[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
        assert.deepEqual(loaded.filter((u) => !u.startsWith('/')), ['https://stats.mahoje.dk/s.js'], file);
    }
    assert.doesNotMatch(css + exerciseCss, /https?:|@import|data:/);
});

test('every file a page loads is there, and ?v= is the hash of what it says', () => {
    const wanted = new Set([...pages.values()].flatMap((html) => [...html.matchAll(/<(?:script|img|link rel="(?:stylesheet|preload|icon|apple-touch-icon)")[^>]*?(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])));
    for (const m of (css + exerciseCss).matchAll(/url\(["']?([^"')]+)/g)) wanted.add(m[1]);
    assert.ok(wanted.size >= 9, [...wanted].join(' '));
    for (const url of wanted) {
        const [file, version] = url.slice(1).split('?v=');
        const data = readFileSync(path.join(dist, file));
        if (version) assert.equal(version, crypto.createHash('sha256').update(data).digest('hex').slice(0, 10), url);
    }
});

test('links between the pages lead to a page and to a place on it', () => {
    const ids = new Map([...pages].map(([file, html]) => [file, new Set(parsePage(html).ids)]));
    let followed = 0;
    for (const [file, html] of pages) {
        const page = parsePage(html);
        assert.equal(new Set(page.ids).size, page.ids.length, `${file}: an id is used twice`);
        for (const m of html.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g)) for (const id of m[1].split(' ')) assert.ok(ids.get(file).has(id), `${file}: ${id}`);
        for (const href of page.links) {
            if (!href.startsWith('/')) { if (href.startsWith('#')) assert.ok(ids.get(file).has(href.slice(1)), `${file}: ${href}`); else if (!SOURCES.has(page.type)) assert.equal(href, 'https://mahoje.dk', file); continue; }
            if (/\.geojson$/.test(href)) { assert.ok(names.includes(href.slice(1)), `${file}: ${href}`); continue; }
            const url = new URL(href, 'http://x');
            const target = `${url.pathname.slice(1)}${url.pathname.endsWith('/') ? 'index.html' : ''}`;
            assert.ok(ids.has(target), `${file}: ${href}`);
            followed++;
            if (url.hash) assert.ok(ids.get(target).has(url.hash.slice(1)), `${file}: ${href}`);
        }
    }
    assert.ok(followed > 80000, String(followed));
});

test('the font has every character on every page', () => {
    const have = fontCharacters(readFileSync(path.join(dist, 'skrift/lexend.woff2')));
    assert.ok(have.has('å'.codePointAt(0)) && !have.has('ж'.codePointAt(0)));
    // Authors are written as they write themselves, so a letter like ę comes from the reader's own font.
    const authors = new Set(readFileSync(path.join(root, 'indhold/ape-index.json'), 'utf8').match(/"authors": "[^"]*"/g).join(''));
    // The two arrow keys in the help under the flashcards.
    const keys = new Set('←→');
    const missing = new Map();
    for (const [file, html] of pages) {
        // Names of gyms and cities can be in any script, and the reader's own font draws them.
        if (GYMS.has(parsePage(html).type)) continue;
        const body = html.slice(html.indexOf('<body')).replace(/<[^>]*>/g, (tag) => (tag.match(/(?:placeholder|data-text|data-one|data-many|data-result|label)="[^"]*"/g) ?? []).join(''))
            // What the calculator writes is in the page's own data.
            + (html.match(/id="page-data">(.*?)<\/script>/)?.[1] ?? '');
        // A space has no shape, so it may come from another font (French has a narrow one before ! and ?).
        for (const c of new Set(body)) if (/\S/.test(c) && !have.has(c.codePointAt(0)) && !authors.has(c) && !(keys.has(c) && parsePage(html).type === 'home') && !missing.has(c)) missing.set(c, file);
    }
    assert.deepEqual([...missing], []);
});

test('the fixed texts on the gym pages are in the font too', () => {
    const have = fontCharacters(readFileSync(path.join(dist, 'skrift/lexend.woff2')));
    for (const lang of ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv']) {
        const { world: w, gyms: g } = JSON.parse(readFileSync(path.join(root, 'indhold/tekster', `${lang}.json`), 'utf8'));
        assert.deepEqual([...new Set(JSON.stringify([w, g]))].filter((c) => /\S/.test(c) && !have.has(c.codePointAt(0))), [], lang);
    }
});

test('the pages, the styles and the script weigh less than on the old site', () => {
    // Both sites from the same data, so a new gym or word does not count.
    const fresh = newSite();
    const old = (f) => readFileSync(path.join(OLD_SITE, f));
    assert.ok(packed(css) < packed(old('styles.css')), `stil.css ${packed(css)}`);
    const script = packed(readFileSync(path.join(dist, 'side.js')));
    const before = packed(old('page-scripts.js')) + packed(old('page-extras.js'));
    assert.ok(script < before, `side.js ${script} >= ${before}`);
    // Each page with all the styles and scripts it asks for itself.
    const sizes = new Map();
    const weight = (dir, html) => [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="\/([^"?]+\.(?:js|css))(?:\?[^"]*)?"/g)].reduce((sum, [, f]) => {
        const at = path.join(dir, f);
        if (!sizes.has(at)) sizes.set(at, packed(readFileSync(at)));
        return sum + sizes.get(at);
    }, packed(html));
    // The list for print is new. It has the same words as the list to search in, so it may weigh no more than that one did.
    const print = Object.fromEntries(languages.map(({ code }) => [addresses.print[code].slice(1), addresses.terms[code].slice(1)]));
    for (const file of files(fresh).filter((f) => f.endsWith('.html'))) {
        const [now, then] = [weight(fresh, readFileSync(path.join(fresh, file), 'utf8')), weight(OLD_SITE, old(print[file] ?? file).toString())];
        assert.ok(now < then, `${file}: ${now} >= ${then}`);
    }
});

// ---------- articles ----------

const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

test('the articles have only class names the design knows, and a table that scrolls can be reached and has a name', () => {
    const known = new Set([...source.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]));
    for (const id of ['what', 'guide', 'grades', 'about', 'ape-index', 'quiz', 'notFound']) for (const { code } of languages) {
        const html = pageOf(id, code);
        const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
        for (const [, list] of main.matchAll(/class="([^"]+)"/g)) for (const name of list.split(' ')) if (!['faq', 'info-card', 'grade-table'].includes(name)) assert.ok(known.has(name), `${id} ${code}: ${name}`);
        assert.doesNotMatch(main, /\{\{|\}\}/);
        for (const [, region, table] of main.matchAll(/<div class="scroll"([^>]*)>([\s\S]*?)<\/table>/g)) {
            const caption = text(table.match(/<caption[^>]*>([\s\S]*?)<\/caption>/)[1]);
            assert.ok(region.includes('tabindex="0" role="region"') && text(region.match(/aria-label="([^"]*)"/)[1]) === caption && caption, `${id} ${code}`);
        }
        assert.equal(main.split('<table').length, main.split('class="scroll"').length, `${id} ${code}: a table that does not scroll`);
    }
});

test('the grade tables and the list to choose from are the ones in indhold/grader.json', () => {
    const grades = json('grader.json');
    for (const { code } of languages) {
        const html = pageOf('grades', code);
        const x = json('tekster', `${code}.json`).extras;
        for (const kind of ['boulder', 'route']) {
            const table = html.match(new RegExp(`<table id="grades-${kind}">[\\s\\S]*?</table>`))[0];
            const rows = [...table.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => text(c[1])));
            assert.deepEqual(rows, [grades[kind].scales.map((s) => x.scales[s]), ...grades[kind].rows.map((r) => r.map((v) => v || '–'))], code);
        }
        const options = [...html.matchAll(/<option value="(\w+):(\d):([^"]+)">([^<]*)</g)].map((m) => m.slice(1));
        const wanted = Object.entries(grades).flatMap(([kind, t]) => t.scales.flatMap((s, i) => [...new Set(t.rows.map((r) => r[i]).filter(Boolean))].map((v) => [kind, String(i), v, `${v} (${x.scales[s]})`])));
        assert.deepEqual(options, wanted, code);
        assert.ok(html.includes(`data-result="${x.converterResult}"`), code);
        assert.ok(text(html).includes(text(x.caveat)), code);
    }
});

test('the averages of height and arm span are rounded and written as the language writes them', () => {
    const { averages } = json('ape-index.json');
    for (const { code } of languages) {
        const n = (value, least, most = least) => new Intl.NumberFormat(code, { minimumFractionDigits: least, maximumFractionDigits: most }).format(value);
        const table = pageOf('ape-index', code).match(/<section id="average">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)[1];
        const rows = [...table.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => text(c[1])));
        assert.deepEqual(rows, averages.map((a) => {
            const { difference, ratio, sign } = calculate(a.height, a.span, 'cm');
            return [json('tekster', `${code}.json`).apeIndex.groups[a.group], n(a.height, 1, 2), n(a.span, 1, 2), `${sign > 0 ? '+' : sign < 0 ? '−' : ''}${n(Math.abs(difference), 1)}`, n(ratio, 2)];
        }), code);
    }
});

test('the questions in the structured data are the ones on the page', () => {
    let found = 0;
    for (const [file, html] of pages) {
        const asked = [...html.matchAll(/<summary><span>(.*?)<\/span><\/summary><div class="answer">([\s\S]*?)<\/div>/g)].map((m) => [text(m[1]), text(m[2]).replace(/ ([.,])/g, '$1')]);
        const ld = parsePage(html).ld.map((d) => (d.startsWith('{') ? JSON.parse(d) : {})).find((d) => d['@type'] === 'FAQPage');
        if (!ld) { if (parsePage(html).type !== 'home') assert.equal(asked.length, 0, file); continue; }
        found++;
        assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), asked, file);
    }
    assert.equal(found, 8);
});

test('a page that is not there says so in the language of its address, with links that work and nothing for search engines', () => {
    for (const { code, prefix } of languages) {
        const html = pages.get(`${prefix.slice(1)}${prefix && '/'}404.html`);
        const page = parsePage(html);
        assert.deepEqual([page.robots, page.canonical, page.hreflang, page.ld], [['noindex'], [], [], []], code);
        assert.deepEqual([...html.slice(html.indexOf('class="ways"'), html.indexOf('</main>')).matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['home', 'terms', 'quiz', 'gyms', 'guide'].map((id) => addresses[id][code]));
    }
});

test('the icons and the shared pictures have the size the pages and the manifests say', () => {
    const size = (url) => { const b = readFileSync(path.join(dist, url)); assert.equal(b.toString('latin1', 1, 4), 'PNG', url); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
    const shared = new Set([...pages.values()].map((html) => html.match(/property="og:image" content="https:\/\/[^/]+([^"]+)"/)?.[1]).filter(Boolean));
    // One for each word in each language, and one for each language on all other pages.
    assert.equal(shared.size, 8 * 163 + 8);
    for (const url of shared) assert.equal(size(url), '1200x630', url);
    const { icons } = JSON.parse(readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
    assert.equal(icons.length, 3);
    for (const { src, sizes } of icons) assert.equal(size(src), sizes, src);
    assert.equal(size('/images/favicon-32x32.png'), '32x32');
    assert.equal(size('/images/apple-touch-icon.png'), '180x180');
});

test('the app opens in its own language, and the pages a climber needs without a net are kept from the first visit', () => {
    const { pages: addresses } = json('sider.json');
    const core = JSON.parse(readFileSync(path.join(dist, 'sw.js'), 'utf8').match(/CORE=(\[.*?\])/)[1]);
    // The icons keep their addresses, so a new version must ask past the browser's own cache.
    assert.match(readFileSync(path.join(dist, 'sw.js'), 'utf8'), /cache: ?"reload"/);
    for (const { code, prefix } of json('sprog.json').languages) {
        assert.equal(JSON.parse(readFileSync(path.join(dist, prefix, 'manifest.webmanifest'), 'utf8')).start_url, addresses.home[code]);
        for (const id of ['home', 'quiz', 'terms', 'ape-index']) assert.ok(core.includes(addresses[id][code]), `${code} ${id}`);
    }
});

test('building for another domain changes every whole address', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-'));
    try {
        const [from, out] = ['rod', 'ud'].map((d) => path.join(dir, d));
        mkdirSync(from);
        for (const d of ['data', 'statisk', 'vendor']) symlinkSync(path.join(root, d), path.join(from, d));
        cpSync(path.join(root, 'indhold'), path.join(from, 'indhold'), { recursive: true });
        const about = json('site.json');
        writeFileSync(path.join(from, 'indhold/site.json'), JSON.stringify({ ...about, url: 'https://example.test' }));
        execFileSync(path.join(root, 'generator/build/bl'), ['byg', from, path.join(root, 'klient/build'), out], { stdio: 'pipe' });
        const host = new URL(about.url).host;
        for (const f of files(out)) if (/\.(?:html|xml|txt|webmanifest|js|conf)$|CNAME$/.test(f) && !f.startsWith('vendor/')) assert.ok(!readFileSync(path.join(out, f), 'utf8').includes(host), f);
        assert.equal(readFileSync(path.join(out, 'CNAME'), 'utf8'), 'example.test\n');
        assert.match(readFileSync(path.join(out, 'index.html'), 'utf8'), /<link rel="canonical" href="https:\/\/example\.test\/">/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a change to a page, a script or an icon gives the service worker a new version, and nothing else does', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-'));
    const version = (d) => readFileSync(path.join(d, 'sw.js'), 'utf8').match(/^const VERSION="(\w+)"/)[1];
    try {
        const from = path.join(dir, 'rod');
        mkdirSync(from);
        for (const d of ['data', 'vendor']) symlinkSync(path.join(root, d), path.join(from, d));
        for (const d of ['indhold', 'statisk']) cpSync(path.join(root, d), path.join(from, d), { recursive: true });
        let n = 0;
        const build = () => { const out = path.join(dir, String(n++)); execFileSync(path.join(root, 'generator/build/bl'), ['byg', from, path.join(root, 'klient/build'), out], { stdio: 'pipe' }); return version(out); };
        const change = (file, edit) => { const at = path.join(from, file); const before = readFileSync(at); writeFileSync(at, edit(before)); const v = build(); writeFileSync(at, before); return v; };
        const seen = [version(dist), change('indhold/artikler/guide.sv.html', (b) => b.toString().replace('</h1>', '!</h1>')), change('statisk/images/icon-192.png', (b) => Buffer.concat([b, Buffer.from('x')]))];
        assert.equal(build(), seen[0]);
        assert.equal(new Set(seen).size, 3, seen.join(' '));
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------- gyms ----------

test('the tables made by scripts/lav-alfabet.mjs fit the names and the sort order in this Node', () => {
    execFileSync(process.execPath, [path.join(root, 'scripts/lav-alfabet.mjs'), '--check'], { stdio: 'pipe' });
});

test('numbers and dates are written as the language writes them', () => {
    const text = (html) => html.replace(/<[^>]*>/g, ' ');
    const total = world.gyms.length;
    for (const { code, prefix } of JSON.parse(readFileSync(path.join(root, 'indhold/sprog.json'), 'utf8')).languages) {
        const data = text(pages.get(`${prefix.slice(1)}${prefix && '/'}data/index.html`));
        const number = new Intl.NumberFormat(code).format(total);
        const date = new Intl.DateTimeFormat(code, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${world.updated}T00:00:00Z`));
        for (const wanted of [number, date]) assert.ok(data.includes(wanted), `${code}: ${wanted}`);
    }
});

test('every page with gyms credits OpenStreetMap and links to the data', () => {
    for (const [file, html] of pages) {
        if (!GYMS.has(parsePage(html).type)) continue;
        const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
        assert.ok(main.includes('<a href="https://www.openstreetmap.org/copyright">'), file);
        assert.match(main, /href="[^"]*\/data\/(?:gyms\/world\.geojson)?"/, file);
    }
});

test('each filter says how many gyms it gives, and a gym without a stated type is counted on its own', () => {
    const w = (lang) => JSON.parse(readFileSync(path.join(root, 'indhold/tekster', `${lang}.json`), 'utf8')).world;
    for (const [file, lang] of [['gyms/germany.html', 'en'], ['da/haller/tyskland.html', 'da'], ['de/kletterhallen/deutschland.html', 'de']]) {
        const gyms = [...pages.get(file).matchAll(/<li data-category="([^"]*)"[^>]*>[\s\S]*?<p class="kind kind-(\w+)">([^<]*)/g)];
        assert.equal(gyms.length, world.byCode.get('DE').gyms.length);
        const unknown = gyms.filter((g) => g[2] === 'unknown');
        assert.equal(unknown.length, world.byCode.get('DE').gyms.filter((g) => g.type === 'unknown').length);
        for (const g of unknown) assert.deepEqual([g[1], g[3]], ['unknown', w(lang).typeNotStated]);
        for (const g of gyms) assert.equal(g[1], g[2] === 'both' ? 'boulder rope both' : g[2]);
    }
    // Every country and city: the numbers come from the gyms and not from the list on the page.
    let checked = 0;
    const row = (html) => Object.fromEntries([...html.slice(html.indexOf('class="filters"')).matchAll(/<button type="button" data-category="(\w+)"[^>]*>[^<]+ <span>([^<]*)<\/span>/g)].map((m) => [m[1], m[2]]));
    for (const [file, html] of pages) {
        if (!['gymCountry', 'gymCity'].includes(parsePage(html).type)) continue;
        const kinds = [...html.matchAll(/<p class="kind kind-(\w+)">/g)].map((m) => m[1]);
        const n = (...of) => kinds.filter((k) => of.includes(k)).length;
        const wanted = { all: kinds.length, boulder: n('boulder', 'both'), rope: n('rope', 'both'), both: n('both'), ...(n('unknown') ? { unknown: n('unknown') } : {}) };
        assert.deepEqual(row(html), Object.fromEntries(Object.entries(wanted).map(([k, v]) => [k, String(v)])), file);
        checked++;
    }
    assert.ok(checked > 1800, String(checked));
});

test('the map files are the ones in vendor/, with the checksum the browser needs', () => {
    // The page has the checksums, and the script must hand them to the browser: one for the styles and one for the code.
    assert.equal(readFileSync(path.join(root, 'klient/kort.ts'), 'utf8').match(/\.integrity = file\.sri/g)?.length, 2);
    const { map } = JSON.parse(pages.get('gyms.html').match(/id="page-data">(.*?)<\/script>/)[1]);
    assert.equal(Object.keys(map).length, 4);
    for (const { url, sri } of Object.values(map)) {
        const data = readFileSync(path.join(root, url.slice(1).split('?')[0]));
        assert.equal(sri, `sha384-${crypto.createHash('sha384').update(data).digest('base64')}`);
        assert.ok(data.equals(readFileSync(path.join(dist, url.slice(1).split('?')[0]))));
    }
});

// ---------- colours ----------

function block(css, selector) {
    const at = css.indexOf(`${selector} {`);
    assert.ok(at > -1, selector);
    return Object.fromEntries([...css.slice(css.indexOf('{', at), css.indexOf('}', at)).matchAll(/([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}
const light = block(source, '\n:root');
const dark = block(source, ':root[data-theme="dark"]');

test('the dark theme is the same from the system and from the button', () => {
    assert.deepEqual(block(source, ':root:not([data-theme="light"])'), dark);
    const missing = Object.keys(light).filter((k) => /^#/.test(light[k]) && !(k in dark));
    assert.deepEqual(missing, []);
});

const luminance = (hex) => {
    const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('text has a contrast of 4.5, and lines, edges, focus rings and drawings that carry meaning have 3', () => {
    const TEXT = [['--blaek', '--bund'], ['--blaek', '--maatte'], ['--blaek', '--boble'], ['--svag', '--bund'], ['--svag', '--maatte'], ['--svag', '--boble'], ['--lilla', '--bund'], ['--lilla', '--maatte'], ['--lilla', '--boble'], ['--fejl', '--maatte'],
        ['#fff', '--top'], ['#fff', '--skov'], ['--gul', '--top'], ['#d5e8e0', '--top'], ['#0a2d25', '--gul'], ['#0a2d25', '--gul-tryk']];
    const SHAPES = [['--kant', '--bund'], ['--kant', '--maatte'], ['--kant', '--boble'], ['--fejl', '--boble'], ['--h', '--maatte'], ['--fokus', '--bund'], ['--fokus', '--maatte'], ['--fokus', '--boble'], ['--gul', '--top'], ['--gul', '--skov'], ['#5b3f98', '--gul'],
        ['--h', '--bund'], ['--h', '--v'], ['--h', '--streg'], ['--m', '--h'], ['--p', '--bund'], ['--p', '--v']];
    for (const [name, theme] of [['light', light], ['dark', { ...light, ...dark }]]) {
        const value = (k) => { const v = k.startsWith('--') ? theme[k] : k; return v.startsWith('var(') ? value(v.slice(4, -1)) : v; };
        for (const [pairs, least] of [[TEXT, 4.5], [SHAPES, 3]]) for (const [a, b] of pairs) assert.ok(contrast(value(a), value(b)) >= least, `${name}: ${a} on ${b} is ${contrast(value(a), value(b)).toFixed(2)}`);
        // The hand has to stand out from the hold and from the background, by its fill or by its outline.
        for (const other of ['--bund', '--h']) assert.ok(Math.max(contrast(value('--f'), value(other)), contrast(value('--o'), value(other))) >= 3, `${name}: hand on ${other}`);
    }
});

test('nothing moves for a reader who has asked for less motion', () => {
    const outside = source.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '').replace(/@keyframes[^\n]*/, '');
    assert.notEqual(outside, source);
    assert.doesNotMatch(outside, /\b(?:animation|transition|transform|scroll-behavior)\s*:/);
});

test('no page has spaces at the end of a line', () => {
    for (const [file, html] of pages) assert.doesNotMatch(html, /[ \t]$/m, file);
});

test('two builds give the same bytes, whatever the clock and the language of the machine', () => {
    const [a, b] = ['', 'x'].map(() => mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-')));
    try {
        const run = (out, env) => execFileSync(path.join(root, 'generator/build/bl'), ['byg', root, path.join(root, 'klient/build'), out], { env: { ...process.env, ...env } });
        run(a, { TZ: 'UTC', LC_ALL: 'C' });
        run(b, { TZ: 'Asia/Tokyo', LC_ALL: 'da_DK.UTF-8' });
        assert.deepEqual(files(a), names);
        assert.deepEqual(files(b), names);
        for (const f of names) {
            const data = readFileSync(path.join(dist, f));
            assert.ok(data.equals(readFileSync(path.join(a, f))) && data.equals(readFileSync(path.join(b, f))), f);
        }
    } finally { for (const d of [a, b]) rmSync(d, { recursive: true, force: true }); }
});

// ---------- the exercises ----------

const wordsOf = (id, lang) => JSON.parse(pageOf(id, lang).match(/id="page-data">(.*?)<\/script>/)[1]);

test('every text the exercises write is on the page in every language, and none is sent without being used', () => {
    for (const [id, file] of [['home', 'oev.ts'], ['quiz', 'quiz.ts']]) {
        const code = readFileSync(path.join(root, 'klient', file), 'utf8');
        const listed = id === 'home' ? code.match(/type Words = ([\s\S]*?);/)[1] : code.match(/pageWords<([\s\S]*?)>\(\)/)[1].replace('ScoreBand', "'0-49' | '50-79' | '80-99' | '100'");
        const wanted = [...listed.matchAll(/'([\w-]+)'/g)].map((m) => m[1]).sort();
        assert.ok(wanted.length > 10, file);
        for (const { code: lang } of languages) {
            const words = wordsOf(id, lang);
            assert.deepEqual(Object.keys(words).sort(), wanted, `${id} ${lang}`);
            for (const [k, v] of Object.entries(words)) {
                assert.ok(v.trim(), `${id} ${lang} ${k}`);
                // The same places to fill in as in English, so no number is lost in a translation.
                const holes = (t) => (t.match(/\{\w+\}/g) ?? []).sort().join(' ');
                assert.equal(holes(v), holes(wordsOf(id, 'en')[k]), `${id} ${lang} ${k}`);
            }
        }
    }
});

test('the words for the exercises are the ones in indhold/, and each address leads to its page', () => {
    const { terms } = json('ord', 'ord.json');
    for (const { code } of languages) {
        const list = JSON.parse(readFileSync(path.join(dist, `oeveord/${code}.js`), 'utf8').match(/^var terms=(.*);\n$/)[1]);
        const texts = json('ord', `${code}.json`).terms;
        assert.deepEqual(list.map((t) => [t.id, t.category, t.level, t.term, t.definition, t.example]), terms.map((t) => [t.id, t.category, t.level, texts[t.id].term, texts[t.id].definition, texts[t.id].example]), code);
        for (const t of list) assert.ok(pages.get(t.url.slice(1))?.includes(`>${t.term.replace(/&/g, '&amp;')}</h1>`), `${code} ${t.url}`);
        // Most sentences use the word itself, so most cards have it underlined.
        assert.ok(list.every((t) => t.example.includes(t.mark)) && list.filter((t) => t.mark).length > list.length * 0.7, code);
    }
});

test('no style or script of the new site has the address of another file on the old one', () => {
    // Both sites answer for a moment during an exchange. A browser that gets the new page and the old file keeps that file for a year.
    const code = (dir) => readdirSync(dir, { recursive: true }).filter((f) => /\.(css|js)$/.test(f) && f !== 'sw.js');
    const old = new Set(code(OLD_SITE));
    const shared = code(newSite()).filter((f) => old.has(f) && !readFileSync(path.join(OLD_SITE, f)).equals(readFileSync(path.join(newSite(), f))));
    assert.deepEqual(shared, []);
});

test('the front page and the quiz with everything they load weigh less than on the old site', () => {
    const old = ['styles.css', 'page-scripts.js', 'page-extras.js', 'learn.js'];
    const now = ['oev.css', 'side.js'];
    const fresh = newSite();
    const addresses = JSON.parse(readFileSync(path.join(OLD_ROOT, 'indhold/sider.json'), 'utf8')).pages;
    const sum = (dir, list) => list.reduce((n, f) => n + packed(readFileSync(path.join(dir, f))), 0);
    for (const { code } of languages) for (const [id, before, after] of [['home', ['app.js', 'daily-round.js', 'daily-term.js'], ['oev.js']], ['quiz', ['quiz.js'], ['quizzen.js']]]) {
        const page = addresses[id][code].slice(1).replace(/(^|\/)$/, '$1index.html');
        const [a, b] = [sum(OLD_SITE, [page, `terms-data/${code}.js`, ...old, ...before]), sum(fresh, [page, `oeveord/${code}.js`, ...now, ...after])];
        assert.ok(b < a, `${id} ${code}: ${b} >= ${a}`);
    }
});

test('the front page is ready to be shown after one style sheet, and a phone asks for its picture before that is read', () => {
    const { length } = [...source.matchAll(/billeder\/hal-(?:aften-)?800\.\w+/g)];
    assert.equal(length, 3);
    for (const { code } of languages) {
        for (const id of ['home', 'quiz']) assert.deepEqual([...pageOf(id, code).matchAll(/<link rel="stylesheet" href="([^?"]+)/g)].map((m) => m[1]), ['/oev.css'], `${id} ${code}`);
        const early = [...pageOf('home', code).matchAll(/<link rel="preload" href="([^"]+)" as="image" type="image\/avif" media="([^"]+)" fetchpriority="high">/g)].map((m) => [m[1], m[2]]);
        // The picture and its theme together: swapped names would fetch the evening picture in the light theme for nothing.
        assert.deepEqual(early, [['hal-800', 'light'], ['hal-aften-800', 'dark']].map(([f, t]) => [`/billeder/${f}.avif`, `(max-width: 820px) and (prefers-color-scheme: ${t})`]), code);
        // A picture the style does not use would be fetched for nothing. In one round trip a server sends about 14 kB.
        for (const [url] of early) {
            assert.ok(source.includes(`url("${url}")`), url);
            assert.ok(statSync(path.join(dist, url)).size < 14000, url);
        }
    }
});

test('the first sentence on the front page has the word people search for, as the title has', () => {
    const search = { en: 'climbing terms', da: 'klatretermer', de: 'Kletterbegriffe', fr: 'escalade', es: 'escalada', it: 'arrampicata', nl: 'klimtermen', sv: 'klättertermer' };
    for (const { code } of languages) {
        const [, title] = pageOf('home', code).match(/<title>(.*?)<\/title>/);
        const [, h1, intro] = pageOf('home', code).match(/<h1>(.*?)<\/h1>\s*<p>(.*?)<\/p>/);
        for (const place of [title, intro]) assert.ok(place.toLowerCase().includes(search[code].toLowerCase()), `${code}: ${place}`);
        assert.equal(text(h1), text(json('tekster', `${code}.json`).front.h1.replace(/&/g, '&amp;')), code);
    }
});

test('Danish has no dash between two parts of a sentence', () => {
    const dash = / [–—] /;
    const { terms, categories } = json('ord', 'da.json');
    const { title, ...rest } = json('tekster', 'da.json').home;
    const all = [...Object.values(terms), ...Object.values(categories)].flatMap((t) => Object.values(t));
    for (const part of ['front', 'client', 'practice', 'extras', 'term', 'quiz']) all.push(...Object.entries(json('tekster', 'da.json')[part]).filter(([k]) => k !== 'title').map(([, v]) => (typeof v === 'string' ? v : JSON.stringify(v))));
    all.push(...Object.values(rest));
    assert.ok(all.length > 500 && title);
    assert.deepEqual(all.filter((t) => dash.test(t)), []);
});
