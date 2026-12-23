// The finished site in dist/ (scripts/byg.sh): what a visitor's browser gets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { THEME_BOOT } from '../../scripts/lib/layout.mjs';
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
const source = readFileSync(path.join(root, 'klient/stil.css'), 'utf8');
const world = buildWorld(loadGyms().gyms, readOsmCache(root), readWikidata(root), readNotDuplicates());
/** Pages with links out of the site and names in every script. */
const GYMS = new Set(['gyms', 'gymCountry', 'gymCity', 'data']);
const packed = (data) => zlib.gzipSync(data, { level: 9 }).length;

test('the site has every page in eight languages', () => {
    const types = Map.groupBy(pages, ([, html]) => parsePage(html).type);
    assert.deepEqual(Object.fromEntries([...types].map(([t, list]) => [t, list.length])), { home: 8, terms: 8, categories: 8, beginners: 8, term: 8 * 163, gyms: 8, data: 8, gymCountry: 8 * world.countries.length, gymCity: 8 * world.countries.flatMap((c) => c.bigCities).length });
});

test('the front page has the six sentences from indhold/forside.json, each with its own word and explanation', () => {
    const json = (...f) => JSON.parse(readFileSync(path.join(root, 'indhold', ...f), 'utf8'));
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

test('the Content-Security-Policy does not have to change: nothing inline but the theme script', () => {
    const policy = readFileSync(path.join(root, 'nginx.conf'), 'utf8');
    for (const [file, html] of pages) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        assert.deepEqual(inline, [THEME_BOOT], file);
        assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=|javascript:/i, file);
        const loaded = [...html.matchAll(/<(?:script|img|link rel="(?:stylesheet|preload|icon)"|source|iframe)[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
        assert.deepEqual(loaded.filter((u) => !u.startsWith('/')), ['https://stats.mahoje.dk/s.js'], file);
    }
    assert.ok(policy.includes(`'sha256-${crypto.createHash('sha256').update(THEME_BOOT).digest('base64')}'`));
    assert.doesNotMatch(css, /https?:|@import|data:/);
});

test('every file a page loads is there, and ?v= is the hash of what it says', () => {
    const wanted = new Set([...pages.values()].flatMap((html) => [...html.matchAll(/<(?:script|img|link rel="(?:stylesheet|preload|icon|apple-touch-icon)")[^>]*?(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])));
    for (const m of css.matchAll(/url\(["']?([^"')]+)/g)) wanted.add(m[1]);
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
        for (const m of html.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g)) assert.ok(ids.get(file).has(m[1]), `${file}: ${m[1]}`);
        for (const href of page.links) {
            if (!href.startsWith('/')) { if (!GYMS.has(page.type)) assert.match(href, /^https:\/\/mahoje\.dk$|^#main$/, file); continue; }
            if (/\.geojson$/.test(href)) { assert.ok(names.includes(href.slice(1)), `${file}: ${href}`); continue; }
            const url = new URL(href, 'http://x');
            const target = `${url.pathname.slice(1)}${url.pathname.endsWith('/') ? 'index.html' : ''}`;
            // The other page types are built in later steps, and scripts/sammenlign.mjs knows their addresses.
            if (!ids.has(target)) continue;
            followed++;
            if (url.hash) assert.ok(ids.get(target).has(url.hash.slice(1)), `${file}: ${href}`);
        }
    }
    assert.ok(followed > 20000, String(followed));
});

test('the font has every character on every page', () => {
    const have = fontCharacters(readFileSync(path.join(dist, 'skrift/lexend.woff2')));
    assert.ok(have.has('å'.codePointAt(0)) && !have.has('ж'.codePointAt(0)));
    const missing = new Map();
    for (const [file, html] of pages) {
        // Names of gyms and cities can be in any script, and the reader's own font draws them.
        if (GYMS.has(parsePage(html).type)) continue;
        const body = html.slice(html.indexOf('<body')).replace(/<[^>]*>/g, (tag) => (tag.match(/(?:placeholder|data-text|data-one|data-many)="[^"]*"/g) ?? []).join(''));
        // A space has no shape, so it may come from another font (French has a narrow one before ! and ?).
        for (const c of new Set(body)) if (/\S/.test(c) && !have.has(c.codePointAt(0)) && !missing.has(c)) missing.set(c, file);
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
    const old = (f) => readFileSync(path.join(root, f));
    assert.ok(packed(css) < packed(old('styles.css')), `stil.css ${packed(css)}`);
    const script = packed(readFileSync(path.join(dist, 'side.js')));
    const before = packed(old('page-scripts.js')) + packed(old('page-extras.js'));
    assert.ok(script < before, `side.js ${script} >= ${before}`);
    // A word with a drawing has it in the page itself, so the page is weighed with its styles and script.
    const [shared, sharedBefore] = [packed(css) + script, packed(old('styles.css')) + before];
    for (const [file, html] of pages) assert.ok(packed(html) + shared < packed(old(file)) + sharedBefore, file);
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

test('a gym without a stated type says so and is under neither filter', () => {
    const w = (lang) => JSON.parse(readFileSync(path.join(root, 'indhold/tekster', `${lang}.json`), 'utf8')).world;
    for (const [file, lang] of [['gyms/germany.html', 'en'], ['da/haller/tyskland.html', 'da'], ['de/kletterhallen/deutschland.html', 'de']]) {
        const gyms = [...pages.get(file).matchAll(/<li data-category="([^"]*)"[^>]*>[\s\S]*?<p class="kind kind-(\w+)">([^<]*)/g)];
        assert.equal(gyms.length, world.byCode.get('DE').gyms.length);
        const unknown = gyms.filter((g) => g[2] === 'unknown');
        assert.equal(unknown.length, world.byCode.get('DE').gyms.filter((g) => g.type === 'unknown').length);
        for (const g of unknown) assert.deepEqual([g[1], g[3]], ['', w(lang).typeNotStated]);
        for (const g of gyms) if (g[2] !== 'unknown') assert.equal(g[1], g[2] === 'both' ? 'boulder rope' : g[2]);
    }
});

test('the map files are the ones in vendor/, with the checksum the browser needs', () => {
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
    const TEXT = [['--blaek', '--bund'], ['--blaek', '--maatte'], ['--blaek', '--boble'], ['--svag', '--bund'], ['--svag', '--maatte'], ['--svag', '--boble'], ['--lilla', '--bund'], ['--lilla', '--maatte'], ['--lilla', '--boble'],
        ['#fff', '--top'], ['#fff', '--skov'], ['--gul', '--top'], ['#d5e8e0', '--top'], ['#0a2d25', '--gul'], ['#0a2d25', '--gul-tryk']];
    const SHAPES = [['--kant', '--bund'], ['--kant', '--maatte'], ['--fokus', '--bund'], ['--fokus', '--maatte'], ['--fokus', '--boble'], ['--gul', '--top'], ['--gul', '--skov'], ['#5b3f98', '--gul'],
        ['--h', '--bund'], ['--h', '--v'], ['--h', '--streg'], ['--m', '--h'], ['--p', '--bund'], ['--p', '--v']];
    for (const [name, theme] of [['light', light], ['dark', { ...light, ...dark }]]) {
        const value = (k) => { const v = k.startsWith('--') ? theme[k] : k; return v.startsWith('var(') ? value(v.slice(4, -1)) : v; };
        for (const [pairs, least] of [[TEXT, 4.5], [SHAPES, 3]]) for (const [a, b] of pairs) assert.ok(contrast(value(a), value(b)) >= least, `${name}: ${a} on ${b} is ${contrast(value(a), value(b)).toFixed(2)}`);
        // The hand has to stand out from the hold and from the background, by its fill or by its outline.
        for (const other of ['--bund', '--h']) assert.ok(Math.max(contrast(value('--f'), value(other)), contrast(value('--o'), value(other))) >= 3, `${name}: hand on ${other}`);
    }
});

test('nothing moves for a reader who has asked for less motion', () => {
    const outside = source.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, '').replace(/@keyframes[^\n]*/, '');
    assert.notEqual(outside, source);
    assert.doesNotMatch(outside, /\b(?:animation|transition|transform|scroll-behavior)\s*:/);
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
