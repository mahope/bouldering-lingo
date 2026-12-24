// Screenshots of every type of page in dist/, in Danish, English and German, light and dark, on a phone and a computer.
// Writes docs/nyt-design/faerdig/*.webp and an index.html that shows them all.
//
//   scripts/byg.sh && node scripts/skaermbilleder.mjs [part=1/2] [only=forside]
//
// `part` takes every second picture, so two can run at the same time, and `only` one type of page.
// The pictures of the map are left out: they belong to OpenStreetMap, and a plain colour looks the same every time.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { serve } from '../tests/browser/server.mjs';

const root = path.join(import.meta.dirname, '..');
const out = path.join(root, 'docs/nyt-design/faerdig');
const LANGS = { da: 'Dansk', en: 'Engelsk', de: 'Tysk' };
const WIDTHS = [390, 1366];
const THEMES = { lys: 'light', moerk: 'dark' };
const TILE = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dde"/></svg>';

const flip = async (page) => { await page.locator('#flipBtn').click(); await page.locator('#knewBtn').waitFor(); };
const top = (selector) => async (page) => { await page.locator(selector).first().evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 20)); };
/** Type, title, the Danish address (the other languages are found from its hreflang), and what to do first. */
const PAGES = [
    ['forside', 'Forside', '/da/'],
    ['oevelse-kort', 'Øvelse: kortet', '/da/?category=grip'],
    ['oevelse-vendt', 'Øvelse: vendt kort', '/da/?category=grip', flip],
    ['ordliste', 'Ordbog', '/da/termer.html'],
    ['ord-crimp', 'Ordside', '/da/termer/crimp.html'],
    ['kategorier', 'Kategorier', '/da/kategorier.html'],
    ['begyndere', 'Ord for begyndere', '/da/klatretermer-for-begyndere.html'],
    ['print-side', 'Ordliste til print', '/da/klatretermer-til-print.html'],
    ['quiz', 'Quiz', '/da/quiz.html'],
    ['quiz-svar', 'Quiz: et svar', '/da/quiz.html', async (page) => { await page.locator('#quizStart').click(); await page.locator('#quizOptions button').first().click(); }],
    ['grader', 'Grader', '/da/gradering.html'],
    ['ape-index', 'Ape index', '/da/ape-index-beregner.html', async (page) => {
        await page.locator('#heightCm').fill('180');
        await page.locator('#spanCm').fill('185');
        await page.locator('#apeForm button[type=submit]').click();
    }],
    ['haller', 'Haller i verden', '/da/haller.html'],
    ['land-tyskland', 'Stor landeside', '/da/haller/tyskland.html'],
    ['land-tyskland-liste', 'Stor landeside: listen', '/da/haller/tyskland.html', top('.finder')],
    ['by-koebenhavn', 'Byside', '/da/haller/danmark/koebenhavn.html'],
    ['hvad-er-bouldering', 'Hvad er bouldering', '/da/hvad-er-bouldering.html'],
    ['guide', 'Begynderguide', '/da/begynderguide.html'],
    ['om', 'Om', '/da/om.html'],
    ['data', 'Data', '/da/data/index.html'],
    ['404', 'Siden findes ikke', '/da/findes-ikke.html'],
    ['sprogforslag', 'Forslag om et andet sprog', '/da/termer/crimp.html', null, { suggest: true }],
];

const option = (name) => process.argv.slice(2).find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const [part, parts] = (option('part') ?? '1/1').split('/').map(Number);
const only = option('only');
const site = await serve(path.join(root, 'dist'));
const browser = await chromium.launch();
const address = (lang, danish) => {
    const [file, query = ''] = danish.split('?');
    if (lang === 'da') return danish;
    if (file.endsWith('findes-ikke.html')) return `${lang === 'en' ? '' : `/${lang}`}/findes-ikke.html`;
    const html = readFileSync(path.join(root, 'dist', file.endsWith('/') ? `${file}index.html` : file), 'utf8');
    const link = html.match(new RegExp(`<a [^>]*href="([^"]+)"[^>]*hreflang="${lang}"`)) ?? html.match(new RegExp(`<a [^>]*hreflang="${lang}"[^>]*href="([^"]+)"`));
    if (!link) throw new Error(`${danish} findes ikke på ${lang}`);
    return link[1] + (query && `?${query}`);
};
const jobs = PAGES.flatMap(([type, , danish, act, how = {}]) => Object.keys(LANGS).flatMap((lang) => WIDTHS.flatMap((width) => Object.keys(THEMES).map((theme) => ({ type, url: address(lang, danish), act, how, lang, width, theme })))))
    .filter((job, i) => (!only || job.type === only) && i % parts === part - 1);
const total = jobs.length;
await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
        const { type, url, act, how, lang, width, theme } = job;
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 768 }, colorScheme: THEMES[theme], locale: how.suggest && lang !== 'en' ? 'en-GB' : how.suggest ? 'da-DK' : lang, reducedMotion: 'reduce', serviceWorkers: 'block' });
        await context.route(/^https:\/\//, (r) => (r.request().url().includes('tile.openstreetmap') ? r.fulfill({ contentType: 'image/svg+xml', body: TILE }) : r.abort()));
        // The same card and the same questions every time.
        await context.addInitScript(() => { Math.random = () => 0.3; });
        const page = await context.newPage();
        await page.goto(site.url + url, { waitUntil: 'load' });
        await act?.(page);
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        if (type.startsWith('land') || type.startsWith('by') || type === 'haller') await page.locator('.leaflet-marker-icon').first().waitFor({ timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(250);
        await sharp(await page.screenshot()).webp({ quality: 72 }).toFile(path.join(out, `${type}-${lang}-${width}-${theme}.webp`));
        await context.close();
    }
}));
await browser.close();
await site.close();

// ---------- the page that shows them ----------
const name = (type, lang, width, theme) => `${type}-${lang}-${width}-${theme}.webp`;
const shown = new Set();
const figure = (file, text, width) => { shown.add(file); return `<figure><a href="${file}"><img src="${file}" alt="${text}" width="${width}" height="${width === 390 ? 844 : 768}" loading="lazy"></a><figcaption>${text}</figcaption></figure>`; };
const sections = PAGES.map(([type, title]) => `<section id="${type}"><h2>${title}</h2>
${Object.entries(LANGS).map(([lang, language]) => `<div class="row">${WIDTHS.flatMap((w) => Object.keys(THEMES).map((t) => figure(name(type, lang, w, t), `${language}, ${w} px, ${t === 'lys' ? 'lyst' : 'mørkt'}`, w))).join('')}</div>`).join('\n')}
</section>`).join('\n');
const rest = readdirSync(out).filter((f) => f.endsWith('.webp') && !shown.has(f)).sort();
const more = rest.map((f) => figure(f, f.replace('.webp', '').replaceAll('-', ' ').replace(' moerk', ' mørk'), f.includes('-390-') ? 390 : 1366)).join('');
writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="da">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Det færdige site i billeder</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0 auto; padding: 1.5rem; max-width: 110rem; font: 1rem/1.5 system-ui, sans-serif; }
nav { columns: 14rem; }
nav a { display: block; padding: .2rem 0; }
section { margin-top: 3rem; }
.row { display: flex; gap: 1rem; align-items: flex-start; margin: 1rem 0 2rem; overflow-x: auto; }
.row.more { flex-wrap: wrap; }
figure { margin: 0; flex: none; }
img { display: block; width: auto; height: 420px; border: 1px solid #8888; border-radius: 6px; }
figcaption { padding-top: .3rem; font-size: .9rem; }
</style>
</head>
<body>
<h1>Det færdige site i billeder</h1>
<p>Alle sidetyper på dansk, engelsk og tysk, i lyst og mørkt tema, på en telefon (390 px) og en computer (1366 px). Lavet med <code>node scripts/skaermbilleder.mjs</code>. Kortets baggrund er udeladt.</p>
<nav aria-label="Sidetyper">
${PAGES.map(([type, title]) => `<a href="#${type}">${title}</a>`).join('\n')}
<a href="#flere">Andre sprog og tilstande</a>
</nav>
${sections}
<section id="flere"><h2>Andre sprog og tilstande</h2>
<p>Fra de tidligere trin. Ordlisten på papir: <a href="print-a4-da.pdf">A4 på dansk</a> og <a href="print-letter-en.pdf">Letter på engelsk</a>.</p>
<div class="row more">${more}</div>
</section>
</body>
</html>
`);
console.log(`${total} billeder af ${PAGES.length} sidetyper, og ${rest.length} fra før`);
