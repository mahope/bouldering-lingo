// The new site in dist/ in a real browser: layout, axe, keyboard, themes, search and saved progress.
//
//   node tests/browser/nyt.mjs [chromium|firefox|webkit]… [only=text] [part=1/3]     default: all three browsers, everything
//
// `part` runs every third check from the first, so the parts can run at the same time.
//
// Needs `npm ci --ignore-scripts`, `npx playwright install` and a site built with scripts/byg.sh. The pages get the
// Content-Security-Policy from dist/nginx.conf, and statistics are recorded here and never sent.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import playwright from 'playwright';
import { readPdf } from './pdf.mjs';
import { isMissingPicture, serve } from './server.mjs';

const root = path.join(import.meta.dirname, '../..');
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const LANGUAGES = {
    da: ['/da/', '/da/termer.html', '/da/klatretermer-til-print.html', '/da/kategorier.html', '/da/klatretermer-for-begyndere.html', '/da/termer/crimp.html', '/da/termer/crux.html', '/da/haller.html', '/da/haller/danmark.html', '/da/haller/danmark/koebenhavn.html', '/da/data/', '/da/hvad-er-bouldering.html', '/da/begynderguide.html', '/da/gradering.html', '/da/ape-index-beregner.html', '/da/om.html', '/da/quiz.html', '/da/404.html'],
    de: ['/de/', '/de/begriffe.html', '/de/kletterbegriffe-zum-ausdrucken.html', '/de/kategorien.html', '/de/kletterbegriffe-fuer-anfaenger.html', '/de/begriffe/seitgriff.html', '/de/begriffe/koerperschwerpunkt.html', '/de/kletterhallen.html', '/de/kletterhallen/oesterreich.html', '/de/kletterhallen/deutschland/berlin.html', '/de/data/', '/de/was-ist-bouldern.html', '/de/anfaenger-guide.html', '/de/schwierigkeitsgrade.html', '/de/ape-index-rechner.html', '/de/ueber.html', '/de/quiz.html', '/de/404.html'],
    nl: ['/nl/', '/nl/termen.html', '/nl/klimtermen-om-te-printen.html', '/nl/categorieen.html', '/nl/klimtermen-voor-beginners.html', '/nl/termen/pinch.html', '/nl/termen/krachtuithoudingsvermogen.html', '/nl/klimhallen.html', '/nl/klimhallen/belgie.html', '/nl/klimhallen/belgie/gent.html', '/nl/data/', '/nl/wat-is-boulderen.html', '/nl/beginnersgids.html', '/nl/graderingen.html', '/nl/ape-index-berekenen.html', '/nl/over.html', '/nl/quiz.html', '/nl/404.html'],
};
/** A map tile. The real ones are never fetched, but their addresses are recorded. */
const TILE = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dde"/></svg>';
const site = await serve(path.join(root, 'dist'));

/** Runs `job` on every item, `limit` at a time. */
async function each(items, limit, job) {
    const queue = [...items];
    await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await job(queue.shift()); }));
}

async function run(name) {
    const browser = await playwright[name].launch();
    const failed = [];
    let passed = 0;
    let turn = 0;
    /** A new visitor. What would have been sent to the statistics ends up in `window.sent`. */
    async function open(url, { width = 1366, dark = false, saved = { 'bouldering-lingo-lang': 'da' }, expected = null, broken = null, ownServer = false, ...options } = {}) {
        const from = ownServer ? await serve(path.join(root, 'dist')) : site;
        const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 768 }, colorScheme: dark ? 'dark' : 'light', locale: 'da-DK', serviceWorkers: 'block', ...options });
        const problems = [];
        await context.route(/^https:\/\/stats\.mahoje\.dk\//, (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.sent=[];window.umami={track:(n,p)=>window.sent.push([n,p])}' }));
        await context.route(/^https:\/\/tile\.openstreetmap\.org\//, (r) => r.fulfill({ contentType: 'image/svg+xml', body: TILE }));
        if (broken) await context.route(broken, (r) => r.abort());
        const page = await context.newPage();
        page.on('pageerror', (e) => { if (!(expected?.test(e.message) && isMissingPicture(name, e.message))) problems.push(e.message); });
        page.on('console', (m) => { if (m.type() === 'error' && !expected?.test(m.text())) problems.push(m.text()); });
        page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
        if (options.javaScriptEnabled !== false) await page.addInitScript((s) => { if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, saved);
        await page.goto(from.url + url);
        return { page, problems, from, close: () => context.close() };
    }
    async function check(title, url, options, job) {
        if (!title.includes(only) || turn++ % parts !== part - 1) return;
        const o = await open(url, options);
        try {
            await job(o.page, o.from);
            assert.deepEqual(o.problems, []);
            passed++;
        } catch (e) { failed.push(`${name}: ${title}\n    ${String(e.message).split('\n').slice(0, 12).join('\n    ')}`); }
        await o.close();
    }
    const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    /** Brings the map into view and waits for its markers. */
    const openMap = async (page) => {
        await page.locator('#gymMap').scrollIntoViewIfNeeded();
        await page.locator('#gymMap .leaflet-marker-icon').first().waitFor();
    };
    /** The number of gyms the markers on the map stand for. */
    const onMap = (page) => page.locator('#gymMap .leaflet-marker-icon').evaluateAll((all) => all.reduce((n, m) => n + (m.matches('.gym-group') ? Number(m.textContent.replace(/\D/g, '')) : 1), 0));
    /** Markers that are too small to hit or lie on top of each other. */
    const crowded = (page) => page.locator('#gymMap .leaflet-marker-icon').evaluateAll((all) => {
        // A group that has been folded out is faded and lies behind its gyms.
        const boxes = all.filter((m) => getComputedStyle(m).opacity === '1').map((m) => m.getBoundingClientRect());
        const out = boxes.filter((b) => b.width < 24 || b.height < 24).map((b) => `${b.width} x ${b.height}`);
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${Math.round(a.left)},${Math.round(a.top)} og ${Math.round(b.left)},${Math.round(b.top)}`); }));
        return out;
    });
    const calculate = async (page, height, span) => {
        await page.locator('#heightCm').fill(height);
        await page.locator('#spanCm').fill(span);
        await page.locator('#apeForm button[type=submit]').click();
    };
    const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

    const views = Object.values(LANGUAGES).flat().flatMap((url) => [390, 1366].flatMap((width) => [false, true].map((dark) => ({ url, width, dark }))));
    await each(views, 4, ({ url, width, dark }) => check(`axe ${url} ${width} ${dark ? 'mørk' : 'lys'}`, url, { width, dark }, async (page) => {
        // Open answers and menus have text of their own to read.
        await page.evaluate(() => { for (const d of document.querySelectorAll('.shout')) d.open = true; });
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
        if (await page.locator('#gymMap').count()) await openMap(page);
        // The converter with an answer, and the calculator with a result and a mistake.
        if (await page.locator('#gradePick').count()) await page.locator('#gradePick').selectOption('boulder:0:6A');
        if (await page.locator('#apeForm').count()) {
            await calculate(page, '180', '185');
            assert.equal(await page.locator('#apeShare').isVisible(), true);
            await page.locator('#spanCm').fill('18x');
            await page.locator('#apeForm button[type=submit]').click();
            assert.equal(await page.locator('#spanError').isVisible(), true);
        }
        // Gyms off the screen are not laid out until they are near it, so axe would measure a box that no reader sees.
        await page.evaluate(() => { for (const li of document.querySelectorAll('.gyms > li')) li.style.contentVisibility = 'visible'; });
        await page.evaluate(axe);
        const found = await page.evaluate((tags) => axe.run(document, { runOnly: tags }), TAGS);
        assert.deepEqual(found.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' ')}`), []);
        assert.ok(found.passes.some((p) => p.id === 'color-contrast'));
        assert.equal(await overflow(page), 0);
        assert.equal(await page.evaluate(() => document.fonts.check('700 16px Lexend')), true);
    }));

    // The two languages that write long words as one, on the narrowest phones.
    const words = name !== 'chromium' || !'lange ord'.includes(only) ? [] : [...['de/begriffe', 'nl/termen'].flatMap((d) => readdirSync(path.join(root, 'dist', d)).map((f) => `/${d}/${f}`)), '/', '/de/', '/nl/', '/fr/', '/es/', '/it/', '/sv/', '/da/', '/de/begriffe.html', '/nl/termen.html', ...['de', 'nl'].flatMap((d) => readdirSync(path.join(root, 'dist', d)).filter((f) => f.endsWith('.html')).map((f) => `/${d}/${f}`))];
    for (const width of words.length ? [320, 390] : []) {
        if (turn++ % parts !== part - 1) continue;
        const o = await open('/', { width });
        const pages = [o.page, await o.page.context().newPage(), await o.page.context().newPage(), await o.page.context().newPage()];
        const bad = [];
        await each(words, 4, async (url) => {
            const page = pages.pop();
            await page.goto(site.url + url);
            const wrong = await page.evaluate((phone) => {
                const out = [];
                if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('siden er bredere end skærmen');
                // A word in a heading must stand on one line on an ordinary phone.
                const text = document.querySelector('h1').firstChild;
                if (phone) for (const m of text.data.matchAll(/[^\s-]+/g)) {
                    const r = document.createRange();
                    r.setStart(text, m.index);
                    r.setEnd(text, m.index + m[0].length);
                    if (new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size > 1) out.push(`"${m[0]}" er delt`);
                }
                return out;
            }, width === 390);
            if (wrong.length) bad.push(`${url}: ${wrong.join(', ')}`);
            pages.push(page);
        });
        if (bad.length) failed.push(`${name}: lange ord ved ${width}\n    ${bad.join('\n    ')}`); else passed++;
        await o.close();
    }

    const checks = [
        ['uden JavaScript kan alt læses', '/da/', { width: 390, javaScriptEnabled: false }, async (page) => {
            assert.equal(await page.locator('.menu a:visible').count(), 6);
            for (const hidden of ['.theme', '.menu-button']) assert.equal(await page.locator(hidden).isVisible(), false, hidden);
            assert.equal(await page.locator('.answer:visible').count(), 0);
            await page.locator('.shout summary').first().click();
            assert.equal(await page.locator('.answer').first().isVisible(), true);
            await page.goto(`${site.url}/da/termer.html`);
            assert.equal(await page.locator('.finder').isVisible(), false);
            assert.equal(await page.locator('#dictionary > li:visible').count(), 163);
        }],
        ['tastatur: spring til indhold, sætning, menu og sprog', '/da/', { width: 390 }, async (page) => {
            // WebKit follows the Mac setting where Tab skips links, and Alt+Tab reaches them.
            const tab = name === 'webkit' ? 'Alt+Tab' : 'Tab';
            await page.keyboard.press(tab);
            assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
            assert.ok((await page.locator('.skip').boundingBox()).y >= 0);
            await page.keyboard.press('Enter');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
            await page.keyboard.press(tab);
            assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY');
            assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('.shout').first().evaluate((d) => d.open), true);

            const button = page.locator('.menu-button');
            await button.focus();
            await page.keyboard.press('Enter');
            assert.equal(await button.getAttribute('aria-expanded'), 'true');
            await page.keyboard.press(tab);
            assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Øv');
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('#menu-links').isVisible(), false);
            assert.equal(await button.evaluate((b) => b === document.activeElement), true);

            await page.locator('.languages summary').focus();
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('.languages a:visible').count(), 8);
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('.languages a:visible').count(), 0);
            await page.locator('.languages summary').click();
            await page.mouse.click(100, 700);
            assert.equal(await page.locator('.languages').evaluate((d) => d.open), false);
        }],
        ['temaet følger systemet, til man vælger selv', '/da/', { dark: true }, async (page) => {
            // The button hears about a change of system theme in the next frame.
            const seen = () => page.evaluate(async () => (await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.scene')).backgroundImage.includes('aften'), document.querySelector('.theme').getAttribute('aria-pressed')]));
            const [darkSide, lightSide] = [['rgb(11, 31, 26)', true, 'true'], ['rgb(255, 255, 255)', false, 'false']];
            assert.deepEqual(await seen(), darkSide);
            assert.equal(await saved(page, 'bouldering-lingo-theme'), null);
            await page.emulateMedia({ colorScheme: 'light' });
            assert.deepEqual(await seen(), lightSide);
            await page.locator('.theme').click();
            assert.deepEqual(await seen(), darkSide);
            assert.equal(await saved(page, 'bouldering-lingo-theme'), 'dark');
            await page.reload();
            assert.deepEqual(await seen(), darkSide);
            await page.locator('.theme').click();
            await page.emulateMedia({ colorScheme: 'dark' });
            assert.deepEqual(await seen(), lightSide);
            assert.equal(await saved(page, 'bouldering-lingo-theme'), 'light');
        }],
        ['sproget foreslås én gang, og nej tak huskes', '/', { saved: {} }, async (page) => {
            assert.equal(await page.locator('.suggest').getAttribute('lang'), 'da');
            assert.equal(await page.locator('.suggest a').getAttribute('href'), '/da/');
            await page.locator('.suggest button').click();
            assert.equal(await page.locator('.suggest').count(), 0);
            assert.equal(await saved(page, 'bouldering-lingo-lang'), 'en');
            await page.reload();
            assert.equal(await page.locator('.suggest').count(), 0);
            await page.locator('.languages summary').click();
            await page.locator('.languages a[hreflang="de"]').click();
            await page.waitForURL('**/de/');
            assert.equal(await saved(page, 'bouldering-lingo-lang'), 'de');
        }],
        ['søgning og filter på ordlisten', '/da/termer.html', {}, async (page) => {
            const shown = () => page.locator('#dictionary > li:visible').count();
            const search = page.locator('#search');
            await search.fill('arete');
            assert.ok((await page.locator('#dictionary > li:visible h2').allTextContents()).includes('Arête'));
            // The word in another language finds the Danish one.
            await search.fill('klemmgriff');
            assert.ok((await shown()) < 5);
            // Two searches right after each other count once. On a slow machine the ones above may already have been counted.
            await search.evaluate((input) => {
                for (const typed of ['crimp', 'findesikke']) { input.value = typed; input.dispatchEvent(new Event('input', { bubbles: true })); }
                window.sent.length = 0;
            });
            assert.equal(await shown(), 0);
            assert.equal(await page.locator('#none').isVisible(), true);
            assert.equal(await page.locator('#found').textContent(), '0 termer');
            await page.waitForTimeout(1300);
            await search.fill('');
            assert.equal(await shown(), 163);
            await page.locator('.filters button[data-category="grip"]').click();
            assert.equal(await shown(), 25);
            assert.equal(await page.locator('#found').textContent(), '25 termer');
            assert.deepEqual(await page.locator('.filters [aria-pressed="true"]').allTextContents(), ['Greb 25']);
            assert.deepEqual(await page.evaluate(() => window.sent), [['Search', { page: 'terms', lang: 'da', results: 'none' }], ['Filter', { category: 'grip', lang: 'da', page: 'terms' }]]);
        }],
        ['et link kan vælge kategorien', '/da/termer.html?category=gear', {}, async (page) => {
            assert.equal(await page.locator('#dictionary > li:visible').count(), 14);
            await page.goto(`${site.url}/da/termer.html?category=findes-ikke`);
            assert.equal(await page.locator('#dictionary > li:visible').count(), 163);
        }],
        ['fremgangen fra det gamle site vises på kategorierne', '/da/kategorier.html', { saved: { 'bouldering-lingo-lang': 'da', 'bouldering-lingo-progress-v1': JSON.stringify({ v: 1, cards: { crimp: { box: 4, due: 1, seen: 5 }, jug: { box: 2, due: 1, seen: 1 } } }) } }, async (page) => {
            assert.deepEqual(await page.locator('.learned:visible p').allTextContents(), ['1 af 25 lært']);
            assert.equal(await page.locator('.learned:visible progress').evaluate((p) => p.value / p.max), 1 / 25);
        }],
        ['bevægelse er svaret på et tryk', '/da/', {}, async (page) => {
            assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
            assert.ok(await page.evaluate(() => { document.querySelector('.shout summary').click(); return document.getAnimations().length; }) > 0);
        }],
        ['ingen bevægelse, når man har bedt om det', '/da/', { reducedMotion: 'reduce' }, async (page) => {
            assert.equal(await page.evaluate(() => { document.querySelector('.shout summary').click(); return document.getAnimations().length; }), 0);
            assert.equal(await page.locator('.answer').first().isVisible(), true);
        }],
        ['kortet: intet mærke er for lille eller ligger oven på et andet', '/da/', { reducedMotion: 'reduce' }, async (page) => {
            for (const [url, width] of [['/da/haller.html', 390], ['/da/haller.html', 1366], ['/gyms/germany.html', 390], ['/gyms/germany.html', 1366], ['/gyms/united-kingdom/london.html', 390], ['/gyms/france/paris.html', 1366]]) {
                await page.setViewportSize({ width, height: 844 });
                await page.goto(site.url + url);
                await openMap(page);
                let checked = 0;
                // Into the largest group again and again, until it is folded out or gone.
                for (let step = 0; step < 14; step++) {
                    assert.deepEqual(await crowded(page), [], `${url} ${width}, trin ${step}`);
                    checked += await page.locator('#gymMap .leaflet-marker-icon').count();
                    const largest = await page.locator('#gymMap .gym-group').evaluateAll((all) => {
                        const map = document.getElementById('gymMap').getBoundingClientRect();
                        const inside = all.filter((m) => { const b = m.getBoundingClientRect(); return b.left > map.left + 60 && b.right < map.right && b.top > map.top && b.bottom < map.bottom - 20; });
                        const best = inside.sort((a, b) => Number(b.textContent.replace(/\D/g, '')) - Number(a.textContent.replace(/\D/g, '')))[0];
                        best?.click();
                        return Boolean(best);
                    });
                    if (!largest || await page.locator('.leaflet-popup').count()) break;
                    await page.waitForTimeout(60);
                }
                assert.ok(checked > 5, `${url}: ${checked}`);
            }
        }],
        ['kort og liste viser de samme haller, også når de filtreres', '/da/haller/danmark.html', {}, async (page) => {
            await openMap(page);
            const listed = () => page.locator('.gyms > li:visible').count();
            const all = await listed();
            assert.ok(all > 60);
            assert.equal(await onMap(page), all);
            await page.locator('.filters button[data-category="rope"]').click();
            const rope = await listed();
            assert.ok(rope > 5 && rope < all);
            assert.equal(await onMap(page), rope);
            assert.equal(await page.locator('#found').textContent(), `${rope} haller`);
            assert.equal(await page.locator('.gyms > li:visible .kind-unknown, .gyms > li:visible .kind-boulder').count(), 0);
            await page.locator('.filters button[data-category="all"]').click();
            await page.locator('#search').fill('aarhus');
            assert.ok((await listed()) >= 6);
            assert.equal(await onMap(page), await listed());
            assert.equal(await page.locator('.places section:visible').count(), await page.locator('.places section:visible:has(li:visible)').count());
            await page.locator('#search').fill('findesikke');
            assert.equal(await page.locator('#none').isVisible(), true);
            assert.equal(await page.locator('.places section:visible').count(), 0);
            assert.match(await page.locator('.map-credit').innerHTML(), /openstreetmap\.org\/copyright/);
            assert.deepEqual(await page.evaluate(() => window.sent.filter(([n]) => n === 'Filter').map(([n, p]) => [n, p.page, p.category])), [['Filter', 'gyms', 'rope'], ['Filter', 'gyms', 'all']]);
        }],
        ['filtrene: antal følger søgningen, og haller uden type bliver nævnt', '/da/haller/tyskland.html', {}, async (page) => {
            const row = () => page.locator('.filters button').evaluateAll((all) => Object.fromEntries(all.map((b) => [b.dataset.category, Number(b.querySelector('span').textContent.replace(/\D/g, ''))])));
            const listed = () => page.locator('.gyms > li:visible').count();
            const pick = (category) => page.locator(`.filters button[data-category="${category}"]`).click();
            const note = page.locator('.untyped');
            const all = await row();
            assert.equal(all.all, await listed());
            assert.equal(all.all, all.boulder + all.rope - all.both + all.unknown);
            assert.equal(await note.isVisible(), false);
            for (const category of ['boulder', 'rope', 'both']) {
                await pick(category);
                assert.equal(await listed(), all[category], category);
                assert.equal(await note.textContent(), `For ${all.unknown} haller ved vi ikke, om det er bouldering eller reb. Find dem under »Type ikke oplyst«.`);
            }
            await pick('unknown');
            assert.equal(await listed(), all.unknown);
            assert.equal(await note.isVisible(), false);
            await pick('both');
            await page.locator('#search').fill('berlin');
            const berlin = await row();
            assert.ok(berlin.all > 10 && berlin.all < all.all && berlin.unknown > 0);
            assert.equal(await listed(), berlin.both);
            assert.match(await note.textContent(), new RegExp(`^For ${berlin.unknown} haller`));
            // Nothing found: the page says so, and the way back is a button that keeps the keyboard's place.
            await page.locator('#search').fill('findesikke');
            assert.equal(await page.locator('#none p').first().textContent(), 'Ingen haller passer til din søgning eller dit filter.');
            assert.equal(await page.locator('#found').textContent(), '0 haller');
            await page.locator('#none button').focus();
            await page.keyboard.press('Enter');
            assert.deepEqual(await row(), all);
            assert.equal(await listed(), all.all);
            assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
            assert.equal(await page.locator('#none').isVisible(), false);
        }],
        ['filtrene: byens antal i overskriften er de haller, der er vist', '/da/haller/tyskland.html', {}, async (page) => {
            const towns = () => page.locator('.places section:not([hidden])').evaluateAll((all) => all.map((s) => [s.querySelector('h2 > span')?.textContent, `(${s.querySelectorAll('li:not([hidden]) > h3').length})`]));
            const pick = (category) => page.locator(`.filters button[data-category="${category}"]`).click();
            const before = await towns();
            await pick('rope');
            const roped = await towns();
            assert.notDeepEqual(roped, before);
            for (const [heading, shown] of roped) assert.equal(heading, shown);
            await pick('all');
            assert.deepEqual(await towns(), before);
        }],
        ['en gruppe på kortet siger, hvad den er, til en skærmlæser', '/da/haller/tyskland.html', { reducedMotion: 'reduce' }, async (page) => {
            await openMap(page);
            const groups = page.locator('#gymMap .gym-group');
            const [first, amount] = await groups.first().evaluate((m) => [m.textContent, m.innerText.replace(/\D/g, '')]);
            assert.equal(first.trim(), `${amount} haller, zoom ind`);
            assert.ok(await page.getByRole('button', { name: /^\d+ haller, zoom ind$/ }).count() > 3);
            await page.goto(`${site.url}/sv/klatterhallar.html`);
            await openMap(page);
            assert.ok(await page.getByRole('button', { name: /^[\d\s]+ hallar, zooma in$/ }).count() > 1);
        }],
        ['del sætningen: telefonens menu, ellers en kopi, ellers linket i et felt', '/da/termer/crux.html?utm_source=x#y', { width: 390 }, async (page) => {
            const url = 'https://boulderlingo.com/da/termer/crux.html';
            const press = async (setup) => {
                await page.addInitScript(setup);
                await page.goto(`${site.url}/da/termer/crux.html?utm_source=x`);
                await page.locator('#share').click();
            };
            await press(() => { window.shared = []; Object.defineProperty(navigator, 'share', { value: async (what) => { window.shared.push(what); }, configurable: true }); });
            assert.equal(await page.locator('#share').textContent(), 'Del sætningen');
            const [sent] = await page.evaluate(() => window.shared);
            assert.equal(sent.url, url);
            assert.equal(sent.text, `»${await page.locator('.heard blockquote').innerText()}«`);
            // Which word it was stays here.
            assert.deepEqual(await page.evaluate(() => window.sent), [['Share', { action: 'share', lang: 'da' }]]);
            await press(() => { window.copied = []; Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied.push(t); } }, configurable: true }); });
            assert.equal(await page.locator('#share').textContent(), 'Kopiér link');
            assert.deepEqual(await page.evaluate(() => window.copied), [url]);
            assert.notEqual(await page.locator('#shareStatus').textContent(), '');
            assert.deepEqual(await page.evaluate(() => window.sent), [['Share', { action: 'copy', lang: 'da' }]]);
            await press(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('nej'); } } }); });
            assert.equal(await page.locator('#shareLink').inputValue(), url);
            assert.equal(await page.evaluate(() => document.activeElement.id), 'shareLink');
        }],
        ['ordlisten til print: kun ordene på papiret, og knappen printer', '/da/klatretermer-til-print.html', { dark: true }, async (page) => {
            await page.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; }; });
            await page.locator('#print').click();
            assert.equal(await page.evaluate(() => window.printed), 1);
            await page.emulateMedia({ media: 'print' });
            for (const hidden of ['.top', '.foot', '#print', '.opening p']) assert.equal(await page.locator(hidden).first().isVisible(), false, hidden);
            assert.equal(await page.locator('.sheet dt:visible').count(), 163);
            assert.equal(await page.locator('.sheet-foot p').textContent(), 'Bouldering Lingo: boulderlingo.com/da/klatretermer-til-print.html');
            // Black on white, also when the screen is dark.
            assert.deepEqual(await page.locator('.sheet').evaluate((s) => ['h2', 'dt a', 'dd', '.sheet-foot p'].map((q) => getComputedStyle(s.querySelector(q)).color)), Array(4).fill('rgb(0, 0, 0)'));
            assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)');
        }],
        ['ordlisten på A4 og Letter: adressen på hver side, og hver kategori på sin egen', '/da/klatretermer-til-print.html', { only: 'chromium' }, async (page) => {
            const plain = (text) => text.replace(/\s/g, '');
            for (const [url, format, size] of [['/da/klatretermer-til-print.html', 'A4', [595.92, 842.88]], ['/climbing-terms-to-print.html', 'Letter', [612, 792]], ['/de/kletterbegriffe-zum-ausdrucken.html', 'Letter', [612, 792]]]) {
                await page.goto(site.url + url);
                const [titles, words] = await page.evaluate(() => [[...document.querySelectorAll('.sheet h2')], [...document.querySelectorAll('.sheet dl > div')]].map((all) => all.map((n) => n.textContent)));
                const paper = readPdf(await page.pdf({ format }));
                assert.ok(paper.length >= titles.length && paper.length <= 12, `${url}: ${paper.length} sider`);
                for (const p of paper) {
                    assert.deepEqual([p.width, p.height].map(Math.round), size.map(Math.round));
                    assert.ok(p.text.endsWith(`boulderlingo.com${url}`), `${url}: ${p.text.slice(-60)}`);
                    assert.ok(p.text.length > 400, 'en side er næsten tom');
                }
                const first = plain(await page.locator('h1').textContent());
                titles.forEach((title, i) => assert.equal(paper.filter((p) => p.text.startsWith((i ? '' : first) + plain(title))).length, 1, title));
                // A word and its meaning are on the same page.
                for (const w of words) assert.ok(paper.some((p) => p.text.includes(plain(w))), w);
            }
        }],
        ['et mærke åbner det samme, som står på listen', '/da/haller/danmark/koebenhavn.html', { reducedMotion: 'reduce' }, async (page) => {
            await openMap(page);
            const mark = page.locator('.gym-mark').first();
            const title = await mark.getAttribute('title');
            await mark.click();
            const popup = page.locator('.leaflet-popup-content');
            assert.equal(await popup.locator('strong').textContent(), title);
            const hrefs = (l) => l.locator('a').evaluateAll((all) => all.map((a) => a.href));
            assert.deepEqual(await hrefs(popup), await hrefs(page.locator('.gyms > li').filter({ hasText: title }).first()));
        }],
        ['kortet fanger ikke rul, og med en mus kan det trækkes', '/da/haller/danmark.html', { width: 390 }, async (page) => {
            await openMap(page);
            await page.locator('#gymMap').evaluate((m) => m.scrollIntoView({ block: 'center' }));
            const place = () => page.locator('#gymMap .leaflet-marker-icon').first().evaluate((m) => m.getBoundingClientRect().left - document.getElementById('gymMap').getBoundingClientRect().left);
            const box = await page.locator('#gymMap').boundingBox();
            const [x, y] = [box.x + 200, box.y + 250];
            const [before, scrolled] = [await place(), await page.evaluate(() => scrollY)];
            await page.mouse.move(x, y);
            await page.mouse.wheel(0, 200);
            await page.waitForFunction((from) => scrollY > from + 100, scrolled);
            assert.equal(await place(), before);
            await page.evaluate((to) => scrollTo(0, to), scrolled);
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x - 40, y, { steps: 5 });
            await page.mouse.move(x - 80, y, { steps: 5 });
            await page.mouse.up();
            assert.ok(Math.abs((await place()) - before) > 40);
            // Also after a mouse has been used, the page keeps the scrolling with one finger.
            assert.equal(await page.locator('#gymMap').evaluate((m) => getComputedStyle(m).touchAction), 'pan-x pan-y');
        }],
        ['én finger ruller siden og ikke kortet', '/da/haller/danmark.html', { width: 390, hasTouch: true, only: 'chromium' }, async (page) => {
            await openMap(page);
            await page.locator('#gymMap').evaluate((m) => m.scrollIntoView({ block: 'center' }));
            const place = () => page.locator('#gymMap .leaflet-marker-icon').first().evaluate((m) => m.getBoundingClientRect().top - document.getElementById('gymMap').getBoundingClientRect().top);
            const [before, scrolled] = [await place(), await page.evaluate(() => scrollY)];
            const box = await page.locator('#gymMap').boundingBox();
            const cdp = await page.context().newCDPSession(page);
            const [x, y] = [box.x + 200, box.y + 200];
            // Real touches: Chromium's own scroll gesture moves nothing without a window, not even on plain text.
            const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === null ? [] : [{ x, y: at }] });
            await touch('touchStart', y);
            for (let i = 1; i <= 15; i++) { await touch('touchMove', y - i * 15); await page.waitForTimeout(16); }
            await touch('touchEnd', null);
            assert.ok((await page.evaluate(() => scrollY)) > scrolled + 150);
            assert.equal(await place(), before);
            assert.equal(await page.locator('.map-touch').isVisible(), true);
        }],
        ['halsider uden JavaScript: hele listen, og intet der ikke virker', '/da/haller/danmark.html', { width: 390, javaScriptEnabled: false }, async (page) => {
            const cities = await page.locator('.gyms > li:visible').count();
            assert.ok(cities > 60);
            assert.equal(await page.locator('.gyms > li:visible .links a:visible').count(), cities * 2);
            for (const hidden of ['.map', '.map-touch', '.legend', '.finder']) assert.equal(await page.locator(hidden).isVisible(), false, hidden);
            assert.equal(await page.locator('.credit').isVisible(), true);
            await page.goto(`${site.url}/da/haller.html`);
            assert.equal(await page.locator('.near-me').isVisible(), false);
            assert.ok((await page.locator('.countries > li:visible').count()) > 70);
        }],
        ['listen virker, når kortet ikke kan hentes', '/da/haller/danmark.html', { broken: /leaflet\.js/, expected: /leaflet|ERR_FAILED|Failed to load|Cross-Origin|integrity/i }, async (page) => {
            await page.locator('.map-text', { hasText: 'Kortet kunne ikke indlæses' }).waitFor();
            await page.locator('#search').fill('odense');
            assert.ok((await page.locator('.gyms > li:visible').count()) >= 4);
        }],
        ['søg efter en by på verdenssiden, også med andre bogstaver', '/da/haller.html', {}, async (page) => {
            const shown = () => page.locator('.countries > li:visible > a').allTextContents();
            for (const [q, country] of [['moskva', 'Rusland'], ['Москва', 'Rusland'], ['zurich', 'Schweiz'], ['danmark', 'Danmark']]) {
                await page.locator('#search').fill(q);
                assert.ok((await shown()).includes(country), q);
                assert.ok((await shown()).length < 4, q);
            }
            await page.locator('#search').fill('findesikke');
            assert.deepEqual(await shown(), []);
            assert.equal(await page.locator('#found').textContent(), await page.locator('#none').textContent());
        }],
        ['nær mig: positionen forlader ikke browseren', '/da/haller.html', { permissions: name === 'webkit' ? [] : ['geolocation'], geolocation: { latitude: 55.7123456, longitude: 12.4987654 } }, async (page) => {
            if (name === 'webkit') await page.context().grantPermissions(['geolocation']);
            await openMap(page);
            const asked = [];
            page.on('request', (r) => asked.push(`${r.url()} ${r.postData() ?? ''}`));
            const stored = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]));
            const before = await stored();
            await page.locator('#nearMe').click();
            await page.locator('#nearResults').waitFor();
            assert.equal(await page.locator('#nearList > li').count(), 10);
            assert.match(await page.locator('#nearList > li').first().textContent(), /, \d+(,\d)? km væk/);
            await page.waitForTimeout(700);
            assert.equal(await onMap(page), 10);
            assert.deepEqual(await crowded(page), []);
            assert.ok(asked.some((u) => u.includes('/data/gyms/DK.geojson')) && asked.some((u) => u.includes('tile.openstreetmap.org')), asked.join('\n'));
            for (const u of asked) assert.match(u, new RegExp(`^(${site.url}/data/gyms/[A-Z]{2}\\.geojson\\?v=[0-9a-f]+|https://tile\\.openstreetmap\\.org/\\d+/\\d+/\\d+\\.png) $`));
            // The filters on the nearest gyms: other gyms, still with a distance, and still nothing that tells where the visitor is.
            const links = new Set();
            for (const category of ['rope', 'unknown', 'all']) {
                await page.locator(`#nearResults button[data-category="${category}"]`).click();
                await page.waitForTimeout(300);
                assert.equal(await page.locator('#nearList > li').count(), 10);
                assert.match(await page.locator('#nearCount').textContent(), /^De 10 nærmeste af \d+ haller inden for 300 km\.$/);
                if (category !== 'all') assert.equal(await page.locator(`#nearList .kind-boulder, #nearList .kind-${category === 'rope' ? 'unknown' : 'rope'}`).count(), 0);
                const away = await page.locator('#nearList > li').allTextContents();
                const km = away.map((text) => Number(text.match(/ (\d+(?:,\d)?) km væk/)[1].replace(',', '.')));
                assert.deepEqual(km, km.toSorted((a, b) => a - b));
                for (const href of await page.locator('a[href]').evaluateAll((all) => all.map((a) => a.href))) links.add(href);
            }
            const own = new Set(JSON.parse(readFileSync(path.join(root, 'dist/data/gyms/world.geojson'), 'utf8')).features.flatMap((f) => f.geometry.coordinates));
            const places = [...links].filter((u) => u.startsWith('https://www.openstreetmap.org/')).flatMap((u) => decodeURIComponent(u).match(/-?\d+\.\d+/g) ?? []);
            assert.ok(places.length > 50);
            for (const n of places) assert.ok(own.has(Number(n)), `${n} er ikke en hals sted`);
            for (const u of [...links, ...asked]) assert.doesNotMatch(u, /55[.,]71234|12[.,]49876/);
            for (const u of asked) assert.match(u, new RegExp(`^(${site.url}/data/gyms/[A-Z]{2}\\.geojson\\?v=[0-9a-f]+|https://tile\\.openstreetmap\\.org/\\d+/\\d+/\\d+\\.png) $`));
            assert.equal(await stored(), before);
            assert.deepEqual(await page.evaluate(() => window.sent), [['NearMe', { result: 'found', lang: 'da' }], ...['rope', 'unknown', 'all'].map((category) => ['Filter', { category, lang: 'da', page: 'gyms' }])]);
        }],
        ['en halside, Google ikke må vise, foreslår alligevel ens eget sprog', '/de/kletterhallen/daenemark.html', { saved: {} }, async (page) => {
            assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex');
            assert.equal(await page.locator('.suggest a').getAttribute('href'), '/da/haller/danmark.html');
        }],
        ['omregneren svarer og viser rækken', '/da/gradering.html', { width: 390 }, async (page) => {
            const pick = page.locator('#gradePick');
            await pick.selectOption('boulder:1:V3');
            assert.equal(await page.locator('#gradeResult').textContent(), 'V3 (V-skala) svarer cirka til 6A–6A+ (Font).');
            assert.deepEqual(await page.locator('.match').evaluateAll((all) => all.map((r) => r.closest('table').id)), ['grades-boulder', 'grades-boulder']);
            await pick.selectOption({ index: 0 });
            assert.equal(await page.locator('#gradeResult').textContent(), '');
            assert.equal(await page.locator('.match').count(), 0);
            // Which grade was picked is nobody's business.
            assert.deepEqual(await page.evaluate(() => window.sent), [['Grade', { category: 'boulder', lang: 'da' }]]);
        }],
        ['ape index: resultat, fejl, enheder og et link, der kan deles', '/da/ape-index-beregner.html', { width: 390 }, async (page) => {
            const value = () => page.locator('#apeValue').textContent();
            const asked = [];
            page.on('request', (r) => asked.push(`${r.url()} ${r.postData() ?? ''}`));
            await page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied.push(t); } } }); });
            await calculate(page, '176,83', '171.29');
            assert.equal(await value(), '−5,5\u00a0cm, forhold 0,97');
            await page.locator('button[data-unit="in"]').click();
            assert.equal(await value(), '−2,2\u00a0tommer, forhold 0,97');
            await page.locator('button[data-unit="cm"]').click();
            assert.deepEqual([await page.locator('#heightCm').inputValue(), await page.locator('#spanCm').inputValue()], ['176,83', '171,29']);
            if (!(await page.evaluate(() => 'share' in navigator))) {
                await page.locator('#apeShareButton').click();
                assert.deepEqual(await page.evaluate(() => window.copied), [`${site.url}/da/ape-index-beregner.html#h=176.83&s=171.29&u=cm`]);
            }
            await calculate(page, '1,8', '171');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'heightCm');
            assert.equal(await page.locator('#heightCm').getAttribute('aria-invalid'), 'true');
            assert.match(await page.locator('#heightError').textContent(), /80/);
            assert.equal(await value(), '');
            // The browser asks for the page's icon whenever it likes. The address must be the bare one.
            assert.deepEqual(asked.filter((u) => !/\/images\/(favicon|apple-touch-icon)[\w-]*\.\w+ $/.test(u)), []);
            assert.doesNotMatch(JSON.stringify(await page.evaluate(() => [window.sent, { ...localStorage }])), /17[16]|0,97|5,5/);
        }],
        ['et delt ape index åbner med resultatet', '/da/ape-index-beregner.html#h=180&s=185&u=cm', {}, async (page) => {
            assert.equal(await page.locator('#apeValue').textContent(), '+5\u00a0cm, forhold 1,03');
            await page.evaluate(() => { location.hash = '#h=180&s=180&u=cm'; });
            await page.waitForFunction(() => document.getElementById('apeValue').textContent.startsWith('0'));
        }],
        // Firefox reports an icon it was still fetching when the page was left.
        ['et delt ape index bliver ikke gemt i service workerens lager', '/da/ape-index-beregner.html#h=187.31&s=193.47&u=cm', { serviceWorkers: 'allow', ownServer: true, expected: /stats\.mahoje\.dk|\/images\/[\w-]+\.\w+’\. A ServiceWorker intercepted/ }, async (page, own) => {
            const kept = () => page.evaluate(async () => {
                const all = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
                return all.flat().map((r) => r.url);
            });
            // The page that was open during the install.
            await page.evaluate(async () => { await navigator.serviceWorker.ready; });
            await page.waitForFunction(() => navigator.serviceWorker.controller);
            const first = await kept();
            assert.deepEqual(first.filter((url) => url.includes('#')), []);
            assert.ok(first.includes(`${own.url}/da/ape-index-beregner.html`));
            // Later visits. The term page is not kept from the start, so its address shows when a visit has been stored.
            await page.goto(`${own.url}/da/termer/crimp.html#h=187.31`);
            await page.goto(`${own.url}/da/ape-index-beregner.html#h=187.31&s=193.47&u=cm`);
            assert.equal(await page.locator('#apeValue').textContent(), '+6,2\u00a0cm, forhold 1,03');
            let later = [];
            for (let i = 0; i < 50 && !later.some((url) => url.includes('/da/termer/crimp.html')); i++) {
                await page.waitForTimeout(100);
                later = await kept();
            }
            assert.ok(later.some((url) => url.includes('/da/termer/crimp.html')));
            assert.deepEqual(later.filter((url) => url.includes('#')), []);
        }],
        ['omregner og beregner uden JavaScript: kun det, der virker', '/da/gradering.html', { javaScriptEnabled: false }, async (page) => {
            assert.equal(await page.locator('#gradePick').isVisible(), false);
            assert.equal(await page.locator('#grades-boulder tbody tr:visible').count(), await page.locator('#grades-boulder tbody tr').count());
            await page.goto(`${site.url}/da/ape-index-beregner.html`);
            assert.equal(await page.locator('#apeForm').isVisible(), false);
            assert.match(await page.locator('main').innerText(), /185 \/ 180 = 1,03/);
        }],
        ...['/da/', '/gyms/germany.html', '/de/ape-index-rechner.html'].flatMap((url) => [390, 1366].map((width) => [`sprogforslaget dækker ikke det, der har fokus: ${url} ${width}`, url, { width, saved: {}, locale: 'sv-SE' }, async (page) => {
            const box = page.locator('.suggest');
            await box.waitFor();
            assert.equal(await overflow(page), 0);
            // From the last thing on the page and back: that is where something can end up behind it.
            await page.locator('footer a').last().focus();
            for (let i = 0; i < 25; i++) {
                const covered = await page.evaluate(() => {
                    const [e, bar] = [document.activeElement, document.querySelector('.suggest')];
                    if (bar.contains(e) || e === document.body) return null;
                    const [r, b] = [e.getBoundingClientRect(), bar.getBoundingClientRect()];
                    return r.top >= b.top && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right ? e.outerHTML.slice(0, 120) : null;
                });
                assert.equal(covered, null);
                await page.keyboard.press(name === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
            }
            await page.evaluate(axe);
            for (const dark of [false, true]) {
                await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
                const { violations } = await page.evaluate((tags) => window.axe.run('.suggest', { runOnly: tags }), TAGS);
                assert.deepEqual(violations.map((v) => v.id), []);
            }
        }])),
        // The worst first visit: the code is late, the font even later, and the browser speaks another language than the page.
        ...['/da/', '/', '/da/ape-index-beregner.html', '/da/gradering.html', '/da/termer.html', '/da/termer/crimp.html', '/da/quiz.html', '/de/kletterhallen/deutschland.html'].flatMap((url) => [390, 1366].map((width) => [`siden springer ikke: ${url} ${width}`, url, { width, saved: {}, locale: 'sv-SE', only: 'chromium' }, async (page) => {
            for (const [files, wait] of [['**/side.js*', 500], ['**/skrift/*', 1000]]) await page.context().route(files, async (r) => { await new Promise((done) => { setTimeout(done, wait); }); await r.continue(); });
            await page.addInitScript(() => {
                window.jumps = [];
                new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.jumps.push([e.value, e.sources.map((x) => x.node?.nodeName).join()]); }).observe({ type: 'layout-shift', buffered: true });
            });
            await page.reload();
            await page.locator('.suggest').waitFor();
            await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => { setTimeout(done, 300); })));
            assert.equal(await page.evaluate(() => document.fonts.check('700 16px Lexend')), true);
            const jumps = await page.evaluate(() => window.jumps);
            assert.ok(jumps.reduce((sum, [value]) => sum + value, 0) < 0.05, JSON.stringify(jumps));
        }])),
        ['en side, der ikke findes, svarer på sprogets eget', '/da/', { expected: /404/ }, async (page) => {
            page.removeAllListeners('response');
            for (const [url, lang, home] of [['/da/findes-ikke.html', 'da', '/da/'], ['/nl/x/y.html', 'nl', '/nl/'], ['/findes-ikke', 'en', '/']]) {
                assert.equal((await page.goto(site.url + url)).status(), 404);
                assert.equal(await page.locator('html').getAttribute('lang'), lang);
                assert.equal(await page.locator('.ways a').first().getAttribute('href'), home);
                // The styles and the font come from the root, however deep the address is.
                assert.equal(await page.evaluate(() => document.fonts.check('700 16px Lexend') && getComputedStyle(document.querySelector('h1')).fontFamily.includes('Lexend')), true);
            }
        }],
        // Playwright can only take the net away from a service worker in Chromium, so here the server really stops.
        ['uden net: sider, man har set, øvelsens side og ens eget sprog', '/da/termer/crux.html', { serviceWorkers: 'allow', ownServer: true, expected: /.*/ }, async (page, own) => {
            await page.evaluate(async () => { await navigator.serviceWorker.ready; });
            await page.waitForFunction(() => navigator.serviceWorker.controller);
            await page.goto(`${own.url}/da/termer/crimp.html`);
            const seen = await page.locator('h1').textContent();
            await own.close();
            for (const [url, title] of [['/da/termer/crux.html', 'Crux'], ['/da/termer/crimp.html', seen], ['/da/ape-index-beregner.html', 'Ape index-beregner'], ['/da/termer.html?category=grip', null], ['/da/quiz.html', 'Quiz om klatretermer']]) {
                await page.goto(own.url + url);
                if (title) assert.equal(await page.locator('h1').textContent(), title);
                assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).display), 'flex');
            }
            const home = await page.goto(`${own.url}/da/termer/jug.html`);
            assert.equal(home.ok(), true);
            assert.equal(await page.locator('body').getAttribute('data-page'), 'home');
            assert.equal(await page.locator('html').getAttribute('lang'), 'da');
            assert.deepEqual(await page.evaluate(async () => (await caches.keys()).length), 1);
        }],
        ['sætningerne kan læses, når teksten er dobbelt så stor', '/de/', { width: 1366 }, async (page) => {
            await page.evaluate(() => { for (const s of document.styleSheets) for (const r of [...s.cssRules]) if (r.selectorText === 'body') r.style.fontSize = '2rem'; });
            assert.equal(await overflow(page), 0);
        }],
    ];
    await each(checks.filter(([, , o]) => !o.only || o.only === name), 4, ([title, url, { only, ...o }, job]) => check(title, url, o, job));
    // The API shows only the keys of what is kept. Chromium also writes the address a response came from, so the files on the disk
    // are searched too. The browser's own history has the address, as it has every address: that is not the site's doing.
    const disk = 'et delt ape index og en omdirigeret side på disken';
    if (name === 'chromium' && disk.includes(only) && turn++ % parts === part - 1) {
        const profile = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-profil-'));
        const own = await serve(path.join(root, 'dist'));
        try {
            const context = await playwright.chromium.launchPersistentContext(profile, { locale: 'da-DK' });
            await context.route(/^https:\/\//, (r) => r.abort());
            const page = await context.newPage();
            const shared = `${own.url}/da/ape-index-beregner.html#h=187.31&s=193.47&u=cm`;
            await page.goto(shared);
            await page.evaluate(async () => { await navigator.serviceWorker.ready; });
            await page.waitForFunction(() => navigator.serviceWorker.controller);
            await page.goto(`${own.url}/da/termer/crimp.html`);
            await page.goto(shared);
            assert.equal(await page.locator('#apeValue').textContent(), '+6,2\u00a0cm, forhold 1,03');
            // An old address: the browser is sent on, and only the page it ends on is kept.
            await page.goto(`${own.url}/gradering.html`);
            assert.equal(page.url(), `${own.url}/da/gradering.html`);
            assert.equal((await page.goto(`${own.url}/da/termer/findes-ikke.html`)).status(), 404);
            const wanted = ['/da/ape-index-beregner.html', '/da/termer/crimp.html', '/da/gradering.html'];
            const kept = await page.evaluate(async (urls) => {
                const all = async () => (await Promise.all((await caches.keys()).map(async (key) => (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname)))).flat();
                for (let i = 0; i < 50 && !urls.every((u) => all.now?.includes(u)); i++) { all.now = await all(); await new Promise((r) => setTimeout(r, 100)); }
                return all.now;
            }, wanted);
            for (const url of wanted) assert.ok(kept.includes(url), url);
            for (const url of ['/gradering.html', '/da/termer/findes-ikke.html']) assert.ok(!kept.includes(url), url);
            // The browser writes the last of it when it closes.
            await context.close();
            const written = readdirSync(profile, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.parentPath.includes('CacheStorage')).map((e) => path.join(e.parentPath, e.name));
            const holds = (text) => written.filter((f) => readFileSync(f).includes(text));
            assert.ok(holds('/da/termer/crimp.html').length > 0, 'testen skal kunne finde en adresse på disken');
            assert.deepEqual(holds('187.31').concat(holds('193.47')).map((f) => path.relative(profile, f)), []);
            passed++;
        } catch (e) { failed.push(`${name}: ${disk}\n    ${String(e.message).split('\n').slice(0, 12).join('\n    ')}`); }
        await own.close();
        rmSync(profile, { recursive: true, force: true });
    }
    await browser.close();
    console.log(`${name} ${browser.version()}: ${passed} ok, ${failed.length} fejl`);
    for (const f of failed) console.log(f);
    return failed.length;
}

const only = process.argv.slice(2).find((a) => a.startsWith('only='))?.slice(5) ?? '';
const [part, parts] = (process.argv.slice(2).find((a) => a.startsWith('part='))?.slice(5) ?? '1/1').split('/').map(Number);
assert.ok(part >= 1 && part <= parts, 'part=1/3');
const wanted = process.argv.slice(2).filter((a) => !a.includes('='));
let bad = 0;
for (const name of wanted.length ? wanted : ['chromium', 'firefox', 'webkit']) bad += await run(name);
await site.close();
process.exit(bad ? 1 : 0);
