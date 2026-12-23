// The new site in dist/ in a real browser: layout, axe, keyboard, themes, search and saved progress.
//
//   node tests/browser/nyt.mjs [chromium|firefox|webkit]…     default: all three
//
// Needs `npm ci --ignore-scripts`, `npx playwright install` and a site built with scripts/byg.sh. The pages get the
// Content-Security-Policy from nginx.conf, and statistics are recorded here and never sent.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import playwright from 'playwright';
import { serve } from './server.mjs';

const root = path.join(import.meta.dirname, '../..');
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const LANGUAGES = {
    da: ['/da/', '/da/termer.html', '/da/kategorier.html', '/da/klatretermer-for-begyndere.html', '/da/termer/crimp.html', '/da/termer/crux.html'],
    de: ['/de/', '/de/begriffe.html', '/de/kategorien.html', '/de/kletterbegriffe-fuer-anfaenger.html', '/de/begriffe/seitgriff.html', '/de/begriffe/koerperschwerpunkt.html'],
    nl: ['/nl/', '/nl/termen.html', '/nl/categorieen.html', '/nl/klimtermen-voor-beginners.html', '/nl/termen/pinch.html', '/nl/termen/krachtuithoudingsvermogen.html'],
};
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
    /** A new visitor. What would have been sent to the statistics ends up in `window.sent`. */
    async function open(url, { width = 1366, dark = false, saved = { 'bouldering-lingo-lang': 'da' }, ...options } = {}) {
        const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 768 }, colorScheme: dark ? 'dark' : 'light', locale: 'da-DK', ...options });
        const problems = [];
        await context.route(/^https:\/\/stats\.mahoje\.dk\//, (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.sent=[];window.umami={track:(n,p)=>window.sent.push([n,p])}' }));
        const page = await context.newPage();
        page.on('pageerror', (e) => problems.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
        page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
        if (options.javaScriptEnabled !== false) await page.addInitScript((s) => { if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, saved);
        await page.goto(site.url + url);
        return { page, problems, close: () => context.close() };
    }
    async function check(title, url, options, job) {
        const o = await open(url, options);
        try {
            await job(o.page);
            assert.deepEqual(o.problems, []);
            passed++;
        } catch (e) { failed.push(`${name}: ${title}\n    ${String(e.message).split('\n').slice(0, 12).join('\n    ')}`); }
        await o.close();
    }
    const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

    const views = Object.values(LANGUAGES).flat().flatMap((url) => [390, 1366].flatMap((width) => [false, true].map((dark) => ({ url, width, dark }))));
    await each(views, 4, ({ url, width, dark }) => check(`axe ${url} ${width} ${dark ? 'mørk' : 'lys'}`, url, { width, dark }, async (page) => {
        // Open answers and menus have text of their own to read.
        await page.evaluate(() => { for (const d of document.querySelectorAll('.shout')) d.open = true; });
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
        await page.evaluate(axe);
        const found = await page.evaluate((tags) => axe.run(document, { runOnly: tags }), TAGS);
        assert.deepEqual(found.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' ')}`), []);
        assert.ok(found.passes.some((p) => p.id === 'color-contrast'));
        assert.equal(await overflow(page), 0);
        assert.equal(await page.evaluate(() => document.fonts.check('700 16px Lexend')), true);
    }));

    // The two languages that write long words as one, on the narrowest phones.
    const words = name !== 'chromium' ? [] : [...['de/begriffe', 'nl/termen'].flatMap((d) => readdirSync(path.join(root, 'dist', d)).map((f) => `/${d}/${f}`)), '/', '/de/', '/nl/', '/fr/', '/es/', '/it/', '/sv/', '/da/', '/de/begriffe.html', '/nl/termen.html'];
    for (const width of words.length ? [320, 390] : []) {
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
            await search.fill('findesikke');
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
        ['sætningerne kan læses, når teksten er dobbelt så stor', '/de/', { width: 1366 }, async (page) => {
            await page.evaluate(() => { for (const s of document.styleSheets) for (const r of [...s.cssRules]) if (r.selectorText === 'body') r.style.fontSize = '2rem'; });
            assert.equal(await overflow(page), 0);
        }],
    ];
    await each(checks, 4, (c) => check(...c));
    await browser.close();
    console.log(`${name} ${browser.version()}: ${passed} ok, ${failed.length} fejl`);
    for (const f of failed) console.log(f);
    return failed.length;
}

const wanted = process.argv.slice(2);
let bad = 0;
for (const name of wanted.length ? wanted : ['chromium', 'firefox', 'webkit']) bad += await run(name);
await site.close();
process.exit(bad ? 1 : 0);
