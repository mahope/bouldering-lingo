// scripts/sammenlign.mjs must find a mistake in every column. Each case breaks one place on one page of the new site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import rules from '../../scripts/afvigelser.mjs';
import { newSite, OLD_SITE } from '../../scripts/lib/facit.mjs';
import { parsePage } from '../../scripts/lib/laes-side.mjs';
import { COLUMNS, compareSites } from '../../scripts/sammenlign.mjs';

const root = path.join(import.meta.dirname, '../..');
const PAGES = ['da/index.html', 'da/termer.html', 'da/kategorier.html', 'da/klatretermer-for-begyndere.html', 'da/termer/crimp.html', 'da/termer/crux.html'];
const CRUX = 'da/termer/crux.html';
let dir;
const oldDir = () => path.join(dir, 'gammel');
const newDir = () => path.join(dir, 'ny');

before(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-'));
    for (const [from, to] of [[OLD_SITE, 'gammel'], [newSite(), 'ny']]) for (const f of PAGES) {
        mkdirSync(path.dirname(path.join(dir, to, f)), { recursive: true });
        cpSync(path.join(from, f), path.join(dir, to, f));
    }
});
after(() => rmSync(dir, { recursive: true, force: true }));

// A small part of the site does not use every rule, so rules without a match are tested for themselves below.
const faults = (list = rules) => compareSites(oldDir(), newDir(), list).faults.filter((f) => f.way !== 'stale').map((f) => `${COLUMNS[f.column]} ${f.way} ${f.file}`);

/** Runs `check` while `file` on the new site (or the one in `site`) has `old` replaced with `text`. */
function broken(file, old, text, check, site = newDir()) {
    const full = path.join(site, file);
    const html = readFileSync(full, 'utf8');
    assert.ok(html.includes(old), `${file} no longer has ${old}`);
    writeFileSync(full, html.replace(old, () => text));
    try { check(); } finally { writeFileSync(full, html); }
}

test('the untouched pages have no unwanted deviations', () => assert.deepEqual(faults(), []));

const CASES = {
    titel: [CRUX, '<title>Crux', '<title>Krux', ['missing', 'extra']],
    beskrivelse: [CRUX, 'name="description" content="Hvad', 'name="description" content="hvad', ['missing', 'extra']],
    canonical: [CRUX, 'rel="canonical" href="https://boulderlingo.com', 'rel="canonical" href="https://www.boulderlingo.com', ['missing', 'extra']],
    hreflang: [CRUX, '<link rel="alternate" hreflang="sv"', '<link rel="alternate" hreflang="no"', ['missing', 'extra']],
    robots: [CRUX, '<meta name="twitter:card"', '<meta name="robots" content="noindex"><meta name="twitter:card"', ['extra']],
    deling: [CRUX, 'property="og:image" content="https://boulderlingo.com/images/ord/da/', 'property="og:image" content="https://boulderlingo.com/images/ord/en/', ['extra']],
    data: [CRUX, '"@type":"DefinedTerm"', '"@type":"Thing"', ['missing', 'extra']],
    links: [CRUX, '<a href="/da/termer.html?category=', '<a href="/da/termer.html?kategori=', ['missing', 'extra']],
    overskrifter: [CRUX, '<h2>Relaterede termer</h2>', '<h3>Relaterede termer</h3>', ['missing', 'extra']],
    brødtekst: [CRUX, 'class="meaning">Det sværeste', 'class="meaning">Det letteste', ['missing', 'extra']],
};
for (const [column, [file, old, text, ways]] of Object.entries(CASES)) {
    test(`a mistake in ${column} is found`, () => broken(file, old, text, () => assert.deepEqual(faults(), ways.map((w) => `${column} ${w} ${file}`))));
}

test('the picture of another word is found', () => broken(CRUX, '/images/ord/da/crux-', '/images/ord/da/crimp-', () => assert.deepEqual(faults(), [`deling extra ${CRUX}`])));

test('a mistake in lang is found', () => broken(CRUX, '<html lang="da"', '<html lang="en"', () => assert.deepEqual(faults().slice(0, 2), [`lang missing ${CRUX}`, `lang extra ${CRUX}`])));

test('two paragraphs that have changed places are found, also on a page where the order may differ', () => {
    broken('da/kategorier.html', '<p class="amount">25 termer</p>\n<p>Formerne', '<p>Formerne', () => broken('da/kategorier.html', 'pockets og mere.</p>', 'pockets og mere.</p><p>25 termer</p>', () => assert.deepEqual(faults(), ['rækkefølge moved da/kategorier.html'])));
    // The meaning of a word may not end up under the related words.
    const html = readFileSync(path.join(newDir(), CRUX), 'utf8');
    const meaning = html.match(/<p class="meaning">.*?<\/p>/)[0];
    broken(CRUX, meaning, '', () => broken(CRUX, '</article>', `${meaning}</article>`, () => assert.deepEqual(faults(), [`rækkefølge moved ${CRUX}`])));
});

test('a paragraph that is gone, or there twice, is found', () => {
    broken(CRUX, '<p class="meaning">Det sværeste træk eller den sværeste del af et problem eller en rute.</p>', '', () => assert.deepEqual(faults(), [`brødtekst missing ${CRUX}`]));
    broken(CRUX, '</article>', '<p>Det sværeste træk eller den sværeste del af et problem eller en rute.</p></article>', () => assert.deepEqual(faults(), [`brødtekst extra ${CRUX}`, `rækkefølge moved ${CRUX}`]));
});

test('a wanted deviation is wanted only on the page it is for', () => {
    broken(CRUX, '</article>', '<p>Forfra</p></article>', () => assert.deepEqual(faults(), [`brødtekst extra ${CRUX}`]));
    broken(CRUX, '</article>', '<a href="/?mode=daily#practice">x</a></article>', () => assert.deepEqual(faults(), [`links extra ${CRUX}`, `brødtekst extra ${CRUX}`]));
});

test('the front page may only miss the texts of the old practice, and only have the new texts that are in indhold/', () => {
    const front = 'da/index.html';
    const main = readFileSync(path.join(oldDir(), front), 'utf8').match(/<main[^>]*>/)[0];
    for (const text of ['Vigtig tekst, som mangler.', '12 ting, som mangler']) broken(front, main, `${main}<p>${text}</p>`, () => assert.deepEqual(faults(), [`brødtekst missing ${front}`], text), oldDir());
    for (const text of ['Noget helt andet', 'Læs mere om Noget andet']) broken(front, '</main>', `<p>${text}</p></main>`, () => assert.deepEqual(faults().filter((f) => f.startsWith('brødtekst')), [`brødtekst extra ${front}`], text));
});

test('a GeoJSON file with one other byte is found', () => {
    for (const dir of [oldDir(), newDir()]) { mkdirSync(path.join(dir, 'data/gyms'), { recursive: true }); cpSync(path.join(OLD_SITE, 'data/gyms/DK.geojson'), path.join(dir, 'data/gyms/DK.geojson')); }
    try {
        assert.deepEqual(faults(), []);
        broken('data/gyms/DK.geojson', '55.661064', '55.661065', () => assert.deepEqual(faults(), ['brødtekst missing data/gyms/DK.geojson']));
    } finally { for (const dir of [oldDir(), newDir()]) rmSync(path.join(dir, 'data'), { recursive: true }); }
});

test('a mistake in a file around the pages is found, also when a rule lets the file differ', () => {
    const cases = {
        'sitemaps/da-pages.xml': ['<loc>https://boulderlingo.com/da/om.html</loc>', ''],
        'robots.txt': ['Allow: /', 'Disallow: /'],
        '.well-known/security.txt': ['Contact:', 'Kontakt:'],
        'da/manifest.webmanifest': ['"display": "standalone"', '"display": "browser"'],
        'sw.js': ['"/da/quiz.html",', ''],
        'nginx.conf': ['location = /om.html { return 301 /da/om.html; }', 'location = /om.html { return 301 /da/; }'],
        CNAME: ['boulderlingo.com', 'www.boulderlingo.com'],
    };
    const put = (to, file) => { const at = path.join(to, file); mkdirSync(path.dirname(at), { recursive: true }); cpSync(path.join(to === oldDir() ? OLD_SITE : newSite(), file), at); };
    for (const file of Object.keys(cases)) for (const to of [oldDir(), newDir()]) put(to, file);
    try {
        assert.deepEqual(faults(), []);
        for (const [file, [old, text]] of Object.entries(cases)) broken(file, old, text, () => assert.deepEqual(faults(), [`brødtekst missing ${file}`], file));
        // The policy may not get looser in one of the blocks.
        broken('nginx.conf', "object-src 'none'", "object-src 'self'", () => assert.deepEqual(faults(), ['brødtekst missing nginx.conf']));
        // A rule that no file needs is a mistake.
        cpSync(path.join(oldDir(), 'nginx.conf'), path.join(newDir(), 'nginx.conf'));
        const stale = compareSites(oldDir(), newDir(), rules).faults.filter((f) => f.way === 'stale').map((f) => f.value);
        assert.ok(stale.some((v) => v.startsWith('Hoveder, adresser og alle 301')) && !stale.some((v) => v.startsWith('Appens farver')));
    } finally { for (const to of [oldDir(), newDir()]) for (const file of [...Object.keys(cases), 'sitemaps', '.well-known']) rmSync(path.join(to, file), { recursive: true, force: true }); }
});

test('a page only one of the sites has is found', () => {
    writeFileSync(path.join(newDir(), 'da/ny.html'), readFileSync(path.join(newDir(), CRUX)));
    assert.deepEqual(faults(), ['adresse extra da/ny.html']);
    rmSync(path.join(newDir(), 'da/ny.html'));
    const html = readFileSync(path.join(newDir(), CRUX));
    rmSync(path.join(newDir(), CRUX));
    assert.deepEqual(faults(), [`adresse missing ${CRUX}`]);
    writeFileSync(path.join(newDir(), CRUX), html);
});

test('an old script may only be gone when nginx sends its address on, without the browser remembering it', () => {
    writeFileSync(path.join(oldDir(), 'app.js'), 'x');
    for (const f of ['nginx.conf', 'oev.js', 'oeveord/da.js']) cpSync(path.join(newSite(), f), path.join(newDir(), f));
    for (const f of ['nginx.conf', 'terms-data/da.js']) cpSync(path.join(OLD_SITE, f), path.join(oldDir(), f));
    const conf = readFileSync(path.join(newDir(), 'nginx.conf'), 'utf8');
    const at = conf.indexOf('location = /app.js {');
    const block = conf.slice(at, conf.indexOf('}', at));
    try {
        assert.deepEqual(faults(), []);
        for (const [old, text] of [['location = /app.js', 'location = /ap.js'], [block, block.replace('no-cache', 'max-age=60')], [block, block.replace('/oev.js', '/findes-ikke.js')]]) {
            broken('nginx.conf', old, text, () => assert.ok(faults().includes('adresse missing app.js'), text));
        }
        // The words of the exercises have moved too, and must still be the same words.
        broken('oeveord/da.js', '"level":3', '"level":2', () => assert.deepEqual(faults(), ['adresse missing terms-data/da.js']));
        broken('nginx.conf', 'location = /terms-data/da.js', 'location = /terms-data/dk.js', () => assert.deepEqual(faults(), ['brødtekst missing nginx.conf', 'adresse missing terms-data/da.js']));
    } finally { for (const f of [path.join(oldDir(), 'app.js'), path.join(oldDir(), 'nginx.conf'), path.join(newDir(), 'nginx.conf'), path.join(newDir(), 'oev.js'), path.join(oldDir(), 'terms-data'), path.join(newDir(), 'oeveord')]) rmSync(f, { recursive: true }); }
});

test('a rule that matches nothing is a mistake', () => {
    const extra = { column: 'title', way: 'missing', pages: ['term'], reason: 'findes ikke', match: () => false };
    const result = compareSites(oldDir(), newDir(), { ...rules, deviations: [...rules.deviations, extra] });
    assert.ok(result.faults.some((f) => f.way === 'stale' && f.value === 'findes ikke'));
});

test('the command ends with 1 on a mistake and says which page and what', () => {
    broken(CRUX, '<title>Crux', '<title>Krux', () => {
        const run = spawnSync(process.execPath, [path.join(root, 'scripts/sammenlign.mjs'), '--gammel', oldDir(), '--ny', newDir()], { encoding: 'utf8' });
        assert.equal(run.status, 1, run.stderr);
        assert.match(run.stdout, /term, titel, er kommet til \(1\):\n {2}da\/termer\/crux\.html: Krux/);
    });
});

test('the page reader joins a sentence, skips what no reader gets, and stops at broken HTML', () => {
    const page = parsePage('<html lang="da"><body data-page="x"><p>uden for</p><main><h1>A <em>b</em></h1><p>Tag et <mark>greb</mark>, &amp; hold\n  fast<br>Nu</p><p hidden>skjult</p><span aria-hidden="true">→</span><img src="a" alt="Et greb"></main></body></html>');
    assert.deepEqual([page.headings, page.text, page.type], [['h1 A b'], ['Tag et greb, & hold fast', 'Nu', 'billede: Et greb'], 'x']);
    assert.throws(() => parsePage('<html><body><p>a</div></body></html>'), /<\/div> closes <p>/);
    assert.throws(() => parsePage('<html><body>'), /never closed/);
});
