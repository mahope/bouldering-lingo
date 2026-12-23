// The exercises in a real browser: the same checks on the old site and on the new one in dist/, saved progress carried
// from one to the other and back, the change of service worker on the same address, and practising without a net.
//
//   node tests/browser/oevelser.mjs [chromium|firefox|webkit]… [only=text] [part=1/3]     default: all three, everything
//
// Needs the same as tests/browser/nyt.mjs. Checks that begin with "gammel" or "ny" are for one of the sites; the shared ones
// are the only tests of app.js, quiz.js, page-scripts.js and gyms-page.js in a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import playwright from 'playwright';
import { serve } from './server.mjs';

const root = path.join(import.meta.dirname, '../..');
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const terms = JSON.parse(readFileSync(path.join(root, 'indhold/ord/ord.json'), 'utf8')).terms;
const words = JSON.parse(readFileSync(path.join(root, 'indhold/ord/da.json'), 'utf8')).terms;
const byName = new Map(terms.map((t) => [words[t.id].term, t]));
const inCategory = (c) => terms.filter((t) => t.category === c);
const PROGRESS = 'bouldering-lingo-progress-v1';
const DAILY = 'bouldering-lingo-daily-v1';
const DANISH = { 'bouldering-lingo-lang': 'da' };

/** What the two sites call the same things. Everything else has the same id on both. */
const SITES = {
    gammel: {
        dir: root, term: '#cardTermBack', question: '#cardTerm', theme: '.theme-toggle', menu: '.nav-toggle', banner: '.lang-banner',
        choose: (page, kind, value) => page.locator(`#practiceFilters [data-${kind}="${value}"]`).click(),
        chosen: (page, kind) => page.locator(`#practiceFilters [data-${kind}][aria-pressed="true"]`).getAttribute(`data-${kind}`),
        freely: async () => {}, gyms: { search: '#gymSearch', chip: 'data-discipline', items: '.gym-card', none: '#gymEmpty' },
    },
    ny: {
        dir: path.join(root, 'dist'), term: '#cardTerm', question: '#cardSaid', theme: '.theme', menu: '.menu-button', banner: '.suggest',
        choose: (page, kind, value) => page.locator(`#${kind}`).selectOption(value),
        chosen: (page, kind) => page.locator(`#${kind}`).inputValue(),
        // The old site opens with free practice, the new one with the panel of the daily round.
        freely: (page) => page.locator('#practiceBtn:not([hidden]), #roundBtn:has(~ #practiceBtn[hidden])').click(), gyms: { search: '#search', chip: 'data-category', items: '.gyms > li', none: '#none' },
    },
};
const servers = { gammel: await serve(SITES.gammel.dir), ny: await serve(SITES.ny.dir) };

async function each(items, limit, job) {
    const queue = [...items];
    await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await job(queue.shift()); }));
}

const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const focused = (page) => page.evaluate(() => document.activeElement.id);
const text = (page, selector) => page.locator(selector).textContent();
const numbers = async (page, selector) => (await text(page, selector)).match(/\d+/g).map(Number);
const answer = async (page, knew) => { await page.locator('#flipBtn').click(); await page.locator(knew ? '#knewBtn' : '#againBtn').click(); };
/** The word on the card, whichever side is up. */
const cardOf = async (page, site) => byName.get(await text(page, site.term));
/** What the visitor can see of their own progress. */
async function shown(page, url) {
    await page.goto(`${url}/da/?mode=daily#practice`);
    const daily = { title: await text(page, '#roundTitle'), text: await text(page, '#roundText'), streak: await page.locator('#roundStreak').isVisible() ? await text(page, '#roundStreak') : '', best: await page.locator('#roundBest').isVisible() ? await text(page, '#roundBest') : '', button: await text(page, '#roundBtn') };
    const learned = await numbers(page, '#progressSummary');
    const list = await page.locator('#progressList > li').evaluateAll((all) => all.map((li) => li.children[2].textContent.split('/').map(Number)));
    await page.goto(`${url}/da/?category=general`);
    const due = await numbers(page, '#trainerStatus');
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    return { daily, learned, list, due, theme, raw: await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort())) };
}

/** Checks for both sites: `[title, address, options, job(page, site, url)]`. */
const shared = [
    ['dagens runde fra start til slut', '/da/?mode=daily#practice', { width: 390 }, async (page, site) => {
        assert.equal(await page.locator('#progressPanel').isVisible(), site === SITES.gammel, 'fremgang uden øvelse');
        await page.locator('#roundBtn').click();
        const seen = [];
        for (let i = 0; i < 10; i++) {
            assert.equal(await text(page, '#trainerStatus'), `Kort ${i + 1} af 10`);
            assert.equal(await focused(page), 'flipBtn');
            seen.push((await cardOf(page, site)).id);
            await answer(page, i % 3 !== 0);
        }
        assert.equal(new Set(seen).size, 10);
        assert.equal(await text(page, '#roundTitle'), 'Runden er klaret');
        assert.equal(await text(page, '#roundText'), 'Du kunne 6 af 10. Der er en ny runde klar i morgen.');
        assert.equal(await text(page, '#roundStreak'), 'Streak: 1 dag');
        assert.equal(await focused(page), 'roundTitle');
        const { cards } = await saved(page, PROGRESS);
        assert.deepEqual(Object.keys(cards), seen);
        assert.deepEqual(seen.map((id) => cards[id].box), seen.map((_, i) => (i % 3 ? 2 : 1)));
        const { streak, best, round } = await saved(page, DAILY);
        assert.deepEqual([streak, best, round.answers], [1, 1, seen.map((_, i) => (i % 3 ? 1 : 0))]);
        // Only fixed values, and never which word.
        const sent = await page.evaluate(() => window.sent);
        assert.equal(sent.filter(([n]) => n === 'Flashcard').length, 10);
        assert.deepEqual(sent[0], ['Flashcard', { action: 'again', box: '1', category: 'all', level: 'all', direction: 'term', lang: 'da', mode: 'daily' }]);
        assert.deepEqual(sent.at(-1), ['Flashcards Done', { category: 'all', level: 'all', direction: 'term', lang: 'da', mode: 'daily' }]);
        await page.reload();
        assert.equal(await text(page, '#roundTitle'), 'Runden er klaret');
        assert.equal(await text(page, '#roundBtn'), 'Øv videre');
        await page.locator('#roundBtn').click();
        assert.equal(await page.locator('#flashcard').isVisible(), true);
        assert.equal((await numbers(page, '#trainerStatus')).length, 2, 'fri øvelse');
    }],
    ['en halv runde fortsætter på det samme kort', '/da/?mode=daily#practice', {}, async (page, site) => {
        await page.locator('#roundBtn').click();
        for (const knew of [true, false, true, true]) await answer(page, knew);
        const next = await cardOf(page, site);
        await page.reload();
        assert.equal(await text(page, '#roundText'), 'Du er nået 4 af 10 kort.');
        assert.equal(await text(page, '#roundBtn'), 'Fortsæt runden');
        await page.locator('#roundBtn').click();
        assert.equal(await text(page, '#trainerStatus'), 'Kort 5 af 10');
        assert.equal((await cardOf(page, site)).id, next.id);
    }],
    ['fri øvelse med kategori og sværhedsgrad', '/da/', { width: 390 }, async (page, site) => {
        await site.freely(page);
        assert.deepEqual(await numbers(page, '#trainerStatus'), [0, terms.length]);
        for (const level of ['1', '2', '3']) {
            await site.choose(page, 'category', 'gear');
            await site.choose(page, 'level', level);
            const wanted = inCategory('gear').filter((t) => t.level === Number(level));
            assert.deepEqual(await numbers(page, '#trainerStatus'), [0, wanted.length], level);
            assert.ok(wanted.includes(await cardOf(page, site)));
        }
        assert.deepEqual((await page.evaluate(() => window.sent)).filter(([n]) => n === 'Category').at(-1), ['Category', { category: 'gear', lang: 'da', page: 'flashcards' }]);
    }],
    ['et ord, man ikke kunne, kommer igen tre kort senere', '/da/?category=body', {}, async (page, site) => {
        const first = await cardOf(page, site);
        const order = [];
        await answer(page, false);
        for (let i = 0; i < 3; i++) { order.push((await cardOf(page, site)).id); await answer(page, true); }
        assert.ok(!order.includes(first.id));
        assert.equal((await cardOf(page, site)).id, first.id);
    }],
    ['et link vælger kategori og sværhedsgrad', '/da/?category=gear&level=3', {}, async (page, site) => {
        assert.deepEqual([await site.chosen(page, 'category'), await site.chosen(page, 'level')], ['gear', '3']);
        assert.deepEqual(await numbers(page, '#trainerStatus'), [0, 4], 'Udstyr har mere end ét svært ord');
    }],
    ['et ukendt valg i adressen giver alle kort', '/da/?category=constructor&level=9', {}, async (page, site) => {
        assert.deepEqual([await site.chosen(page, 'category'), await site.chosen(page, 'level')], ['all', 'all']);
        assert.deepEqual(await numbers(page, '#trainerStatus'), [0, terms.length]);
        assert.ok(await cardOf(page, site));
    }],
    ['alt er gennemgået, og man kan øve alligevel', '/da/?category=gear', { saved: { ...DANISH, [PROGRESS]: JSON.stringify({ v: 1, cards: Object.fromEntries(inCategory('gear').map((t) => [t.id, { box: 5, due: 99999, seen: 6 }])) }) } }, async (page, site) => {
        assert.equal(await page.locator('#doneTitle').isVisible(), true);
        assert.equal(await page.locator('#flashcard').isVisible(), false);
        await page.locator('#anywayBtn').click();
        assert.equal(await focused(page), 'flipBtn');
        const t = await cardOf(page, site);
        await answer(page, true);
        assert.equal((await saved(page, PROGRESS)).cards[t.id].box, 5);
        assert.equal((await page.evaluate(() => window.sent)).at(-1)[1].mode, 'practice');
    }],
    ['forklaring først skjuler ordet', '/da/?category=grip', {}, async (page, site) => {
        await page.locator('#meaningFirst').click();
        for (let i = 0; i < 6; i++) {
            const t = await cardOf(page, site);
            const front = await text(page, site.question);
            assert.ok(front.length > 20 && !new RegExp(`(^|[^\\p{L}])${words[t.id].term}([^\\p{L}]|$)`, 'iu').test(front), front);
            assert.equal(await text(page, '#flipBtn'), 'Vis termen');
            await answer(page, true);
        }
        assert.equal((await page.evaluate(() => window.sent)).at(-1)[1].direction, 'meaning');
    }],
    ['tastaturet alene', '/da/?category=wall', {}, async (page, site) => {
        const now = async () => (await cardOf(page, site)).id;
        const box = async (id) => (await saved(page, PROGRESS)).cards[id]?.box;
        await page.locator('#flashcard').scrollIntoViewIfNeeded();
        let id = await now();
        await page.keyboard.press('ArrowRight');
        assert.equal(await now(), id, 'en pil svarer ikke på et kort, der ikke er vendt');
        await page.keyboard.press(' ');
        assert.equal(await focused(page), 'knewBtn');
        await page.keyboard.press('ArrowRight');
        assert.equal(await box(id), 2);
        assert.equal(await focused(page), 'flipBtn');
        id = await now();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await box(id), 1);
        id = await now();
        await page.keyboard.press(' ');
        await page.keyboard.press('2');
        assert.equal(await box(id), 2);
        // A key held down turns one card and stops there.
        id = await now();
        await page.keyboard.down('Enter');
        for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        assert.equal(await now(), id);
        assert.equal(await page.locator('#knewBtn').isVisible(), true);
        // A digit outside the exercise belongs to the reader's own tools (WCAG 2.1.4).
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('2');
        assert.equal(await now(), id);
        await page.keyboard.press('ArrowLeft');
        assert.equal(await box(id), 1);
    }],
    ['swipe med en finger', '/da/?category=wall', { width: 390, hasTouch: true }, async (page, site) => {
        const swipe = (dx, dy = 0) => page.evaluate(([x, y]) => {
            const card = document.getElementById('flashcard');
            const { left, top, width } = card.getBoundingClientRect();
            const at = (type, k) => card.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch', clientX: left + width / 2 + x * k, clientY: top + 90 + y * k }));
            at('pointerdown', 0); at('pointermove', 0.5); at('pointermove', 1); at('pointerup', 1);
        }, [dx, dy]);
        const open = () => page.locator('#knewBtn').isVisible();
        await swipe(80, 200);
        assert.equal(await open(), false, 'den, der ruller, vender ikke kortet');
        for (const [dx, box] of [[120, 2], [-120, 1]]) {
            const { id } = await cardOf(page, site);
            await swipe(dx);
            assert.equal(await open(), true);
            await swipe(dx);
            assert.equal((await saved(page, PROGRESS)).cards[id].box, box);
            assert.equal(await page.evaluate(() => document.getElementById('flashcard').style.transform), '');
            await page.waitForTimeout(80);
        }
    }],
    ['nulstil: nej ændrer intet, ja sletter alt', '/da/?mode=daily#practice', { saved: { ...DANISH, [PROGRESS]: JSON.stringify({ v: 1, cards: { crimp: { box: 4, due: 1, seen: 5 } } }), [DAILY]: JSON.stringify({ v: 1, streak: 3, best: 5, lastDay: Math.floor(Date.now() / 864e5) - 1, round: null }) } }, async (page) => {
        assert.deepEqual([(await numbers(page, '#progressSummary'))[0], await text(page, '#roundStreak'), await text(page, '#roundBest')], [1, 'Streak: 3 dage', 'Længste: 5 dage']);
        page.once('dialog', (d) => d.dismiss());
        await page.locator('#resetBtn').click();
        assert.equal((await saved(page, PROGRESS)).cards.crimp.box, 4);
        page.once('dialog', (d) => d.accept());
        await page.locator('#resetBtn').click();
        assert.equal(await text(page, '#resetStatus'), 'Alt er nulstillet: fremgang, streak og dagens runde.');
        assert.deepEqual([await saved(page, PROGRESS), (await saved(page, DAILY)).best, (await numbers(page, '#progressSummary'))[0]], [{ v: 1, cards: {} }, 0, 0]);
    }],
    ['quizzen med rigtige og forkerte svar', '/da/quiz.html?category=grade', { width: 390 }, async (page) => {
        assert.equal(await page.locator('#quizSetup [data-category="grade"]').getAttribute('aria-pressed'), 'true');
        await page.locator('#quizStart').click();
        const missed = [];
        for (let i = 0; i < 10; i++) {
            assert.equal(await text(page, '#quizProgress'), `Spørgsmål ${i + 1} af 10`);
            assert.equal(await focused(page), 'quizQuestion');
            const id = byName.get((await text(page, '#quizQuestion')).match(/»(.+)«/)[1]).id;
            assert.equal(terms.find((t) => t.id === id).category, 'grade');
            const options = page.locator('#quizOptions button');
            assert.equal(await options.count(), 4);
            const right = i % 5 !== 0;
            const picked = right ? page.locator(`#quizOptions [data-id="${id}"]`) : page.locator(`#quizOptions button:not([data-id="${id}"])`).first();
            await picked.click();
            if (!right) missed.push(words[id].term);
            assert.equal(await text(page, '#quizFeedback'), right ? 'Rigtigt!' : 'Ikke helt. Det rigtige svar er markeret.');
            assert.match(await text(page, `#quizOptions [data-id="${id}"]`), /\(Rigtigt!\)$/, 'det rigtige svar kan også høres');
            assert.equal(await options.evaluateAll((all) => all.every((b) => b.disabled)), true);
            assert.equal((await saved(page, PROGRESS)).cards[id].box, right ? 2 : 1);
            assert.equal(await focused(page), 'quizNext');
            await page.keyboard.press('Enter');
        }
        assert.equal(await text(page, '#quizScore'), 'Du fik 8 ud af 10 rigtige');
        assert.equal(await text(page, '#quizMessage'), 'Stærkt! Du kan dit klatresprog.');
        assert.equal(await focused(page), 'quizScore');
        assert.deepEqual(await page.locator('#quizMissedList a').allTextContents(), missed);
        assert.deepEqual(await page.evaluate(() => window.sent), [['Quiz', { action: 'start', category: 'grade', lang: 'da' }], ['Quiz', { action: 'complete', category: 'grade', lang: 'da', score_band: '80-99' }]]);
        const answers = await page.request.get(await page.locator('#quizMissedList a').first().evaluate((a) => a.href));
        assert.equal(answers.status(), 200);
        await page.locator('#quizAgain').click();
        assert.equal(await focused(page), 'quizStart');
        await page.locator('#quizSetup [data-category="all"]').click();
        await page.locator('#quizStart').click();
        assert.equal(await page.locator('#quizPlay').isVisible(), true);
    }],
    ['en ukendt kategori i quizzen giver alle', '/da/quiz.html?category=constructor', {}, async (page) => {
        assert.equal(await page.locator('#quizSetup [data-category="all"]').getAttribute('aria-pressed'), 'true');
        await page.locator('#quizStart').click();
        assert.equal(await page.locator('#quizOptions button').count(), 4);
    }],
    ['dagens ord er det samme på alle sprog', '/da/', {}, async (page, _, url) => {
        const slug = () => page.locator('#dailyLink').getAttribute('href');
        assert.equal(await page.locator('#dailyTerm').isVisible(), true);
        const id = byName.get(await text(page, '#dailyName')).id;
        assert.equal(await text(page, '#dailyDefinition'), words[id].definition);
        assert.equal((await page.request.get(url + await slug())).status(), 200);
        const german = JSON.parse(readFileSync(path.join(root, 'indhold/ord/de.json'), 'utf8')).terms;
        await page.goto(`${url}/de/`);
        assert.equal(await text(page, '#dailyName'), german[id].term);
    }],
    ['tema, menu og sprog', '/', { width: 390, saved: {} }, async (page, site, url) => {
        const banner = page.locator(site.banner);
        assert.equal(await banner.isVisible(), true);
        assert.equal(await banner.getAttribute('lang'), 'da');
        await banner.locator('button').click();
        assert.equal(await page.evaluate(() => localStorage.getItem('bouldering-lingo-lang')), 'en');
        const theme = page.locator(site.theme);
        const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        assert.equal(await theme.getAttribute('aria-pressed'), 'false');
        await theme.click();
        assert.equal(await theme.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => localStorage.getItem('bouldering-lingo-theme')), 'dark');
        await page.goto(`${url}/quiz.html`);
        assert.equal(await banner.count(), 0);
        assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark');
        assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), before);
        const menu = page.locator(site.menu);
        await menu.click();
        assert.equal(await menu.getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Escape');
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        assert.equal(await menu.evaluate((b) => b === document.activeElement), true);
    }],
    ['haller kan søges og filtreres', '/da/haller/danmark.html', {}, async (page, { gyms }) => {
        const visible = page.locator(`${gyms.items}:visible`);
        const all = await visible.count();
        assert.ok(all > 50, String(all));
        await page.locator(gyms.search).fill('århus');
        const found = await visible.count();
        assert.ok(found < all);
        await page.locator(gyms.search).fill('aarhus');
        assert.ok(await visible.count() > 0);
        await page.locator(gyms.search).fill('zzzz');
        assert.equal(await visible.count(), 0);
        assert.equal(await page.locator(gyms.none).isVisible(), true);
        await page.locator(gyms.search).fill('');
        await page.locator(`button[${gyms.chip}="boulder"]`).click();
        const bouldering = await visible.count();
        await page.locator(`button[${gyms.chip}="rope"]`).click();
        const rope = await visible.count();
        assert.ok(bouldering > 0 && rope > 0 && bouldering < all && rope < all, `${all} ${bouldering} ${rope}`);
        await page.locator(`button[${gyms.chip}="all"]`).click();
        assert.equal(await visible.count(), all);
    }],
];

const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const HALF = { v: 1, streak: 4, best: 9, lastDay: day - 1, round: { day, ids: terms.slice(0, 10).map((t) => t.id), answers: [1, 0, 1] } };
/** Storage as it can look when a visitor comes back. */
const STATES = {
    'en halv runde og alle kasser': { [PROGRESS]: JSON.stringify({ v: 1, cards: Object.fromEntries(terms.slice(0, 90).map((t, i) => [t.id, { box: (i % 5) + 1, due: day + (i % 4) - 2, seen: i % 7 }])) }), [DAILY]: JSON.stringify(HALF), 'bouldering-lingo-theme': 'dark' },
    'en færdig runde': { [DAILY]: JSON.stringify({ ...HALF, streak: 5, lastDay: day, round: { ...HALF.round, answers: [1, 1, 1, 0, 1, 1, 0, 1, 1, 1] } }), 'bouldering-lingo-theme': 'light' },
    'en brudt streak': { [DAILY]: JSON.stringify({ ...HALF, lastDay: day - 3, round: { ...HALF.round, day: day - 3 } }) },
    'ødelagt lager': { [PROGRESS]: '{"v":1,"cards":', [DAILY]: '{"streak":"9"}', 'bouldering-lingo-theme': 'lilla' },
    'tomme og forkerte typer': { [PROGRESS]: 'null', [DAILY]: '[]' },
};

async function run(name) {
    const browser = await playwright[name].launch();
    const failed = [];
    let passed = 0;
    let turn = 0;
    async function check(title, options, job) {
        if (!title.includes(only) || turn++ % parts !== part - 1) return;
        const { width = 1366, dark = false, saved: before = DANISH, expected = null, only: _, ...rest } = options;
        const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 768 }, colorScheme: dark ? 'dark' : 'light', locale: 'da-DK', serviceWorkers: 'block', ...rest });
        const problems = [];
        await context.route(/^https:\/\/stats\.mahoje\.dk\//, (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.sent=[];window.umami={track:(n,p)=>window.sent.push([n,p])}' }));
        await context.route(/^https:\/\/tile\.openstreetmap\.org\//, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
        context.on('page', (page) => {
            page.setDefaultTimeout(20000);
            // Without a net WebKit reports each picture that is not kept as two errors on the page: "Load failed" and its address.
            page.on('pageerror', (e) => { if (!(name === 'webkit' && expected?.test(e.message) && /^TypeError: Load failed$|\/billeder\/[\w-]+\.webp/.test(e.message))) problems.push(e.message); });
            page.on('console', (m) => { if (m.type() === 'error' && !expected?.test(m.text())) problems.push(m.text()); });
        });
        // The empty page a tab begins with has no storage.
        if (before) await context.addInitScript((s) => { if (location.protocol === 'http:' && !localStorage.getItem('begun')) { localStorage.setItem('begun', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, before);
        try {
            await job(await context.newPage(), context);
            assert.deepEqual(problems, []);
            passed++;
        } catch (e) { failed.push(`${name}: ${title}\n    ${String(e.message).split('\n').slice(0, 14).join('\n    ')}`); }
        await context.close();
    }

    const jobs = [];
    const add = (title, options, job) => { if (!options.only || options.only === name) jobs.push([title, options, job]); };
    for (const [title, address, options, job] of shared) for (const which of ['gammel', 'ny']) {
        add(`${which}: ${title}`, options, async (page) => {
            await page.goto(servers[which].url + address);
            await job(page, SITES[which], servers[which].url);
        });
    }

    // ---------- the change of site ----------

    for (const [state, before] of Object.entries(STATES)) add(`skift: ${state} ser ens ud på begge sites`, { saved: { ...DANISH, ...before } }, async (page) => {
        const own = await serve(SITES.gammel.dir);
        try {
            const old = await shown(page, own.url);
            own.use(SITES.ny.dir);
            const next = await shown(page, own.url);
            // The new front page greets a visitor without a streak in its own words, and tells about a streak first when there is one.
            const fresh = old.daily.title === 'Dagens runde' && old.daily.button === 'Start dagens runde';
            if (old.daily.streak === 'Ingen streak endnu') old.daily.streak = '';
            if (fresh && next.daily.title === 'Ti kort om dagen') { for (const o of [old, next]) o.daily.title = o.daily.text = ''; }
            assert.deepEqual(next, old);
            own.use(SITES.gammel.dir);
            const back = await shown(page, own.url);
            if (back.daily.streak === 'Ingen streak endnu') back.daily.streak = '';
            if (!old.daily.title) back.daily.title = back.daily.text = '';
            assert.deepEqual(back, old, 'tilbage igen');
        } finally { await own.close(); }
    });
    add('skift: en runde begyndt på det ene site bliver færdig på det andet, begge veje', {}, async (page) => {
        const own = await serve(SITES.gammel.dir);
        try {
            for (const [from, to] of [['gammel', 'ny'], ['ny', 'gammel']]) {
                await page.goto(`${own.url}/da/?mode=daily#practice`);
                await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/-v1$/.test(k)) localStorage.removeItem(k); });
                own.use(SITES[from].dir);
                await page.reload();
                await page.locator('#roundBtn').click();
                for (let i = 0; i < 4; i++) await answer(page, true);
                const half = await saved(page, DAILY);
                own.use(SITES[to].dir);
                await page.reload();
                assert.equal(await text(page, '#roundText'), 'Du er nået 4 af 10 kort.', to);
                await page.locator('#roundBtn').click();
                for (let i = 0; i < 6; i++) await answer(page, i > 1);
                const { streak, round } = await saved(page, DAILY);
                assert.deepEqual([streak, round.ids, round.answers], [1, half.round.ids, [1, 1, 1, 1, 0, 0, 1, 1, 1, 1]], to);
                assert.equal(Object.keys((await saved(page, PROGRESS)).cards).length, 10);
                own.use(SITES[from].dir);
                await page.reload();
                assert.equal(await text(page, '#roundText'), 'Du kunne 8 af 10. Der er en ny runde klar i morgen.', from);
                own.use(SITES.gammel.dir);
            }
        } finally { await own.close(); }
    });
    for (const which of ['gammel', 'ny']) add(`${which}: et fuldt lager mister ikke det gemte, og øvelsen kører videre`, { saved: { ...DANISH, [PROGRESS]: STATES['en halv runde og alle kasser'][PROGRESS], [DAILY]: JSON.stringify(HALF) } }, async (page) => {
        await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('fuldt', 'QuotaExceededError'); }; });
        await page.goto(`${servers[which].url}/da/?mode=daily#practice`);
        await page.locator('#roundBtn').click();
        for (let i = 0; i < 7; i++) await answer(page, true);
        assert.equal(await text(page, '#roundText'), 'Du kunne 9 af 10. Der er en ny runde klar i morgen.');
        assert.equal(await text(page, '#roundStreak'), 'Streak: 5 dage');
        assert.deepEqual([await saved(page, DAILY), await saved(page, PROGRESS)], [HALF, JSON.parse(STATES['en halv runde og alle kasser'][PROGRESS])]);
    });
    for (const which of ['gammel', 'ny']) add(`${which}: uden adgang til lageret kan man øve`, { saved: null }, async (page) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('lukket', 'SecurityError'); } }));
        await page.goto(`${servers[which].url}/da/?mode=daily#practice`);
        await page.locator('#roundBtn').click();
        for (let i = 0; i < 10; i++) await answer(page, true);
        assert.equal(await text(page, '#roundStreak'), 'Streak: 1 dag');
        await page.goto(`${servers[which].url}/da/quiz.html`);
        await page.locator('#quizStart').click();
        assert.equal(await page.locator('#quizOptions button').count(), 4);
    });

    // The pictures are only kept once they have been seen, so without a net they may be missing, and that is all that may.
    // Both workers take over at once, so the visitor's next page is already the other site, with nothing left of the first.
    for (const [from, to] of [['gammel', 'ny'], ['ny', 'gammel']]) add(`service worker: fra ${from} til ${to} på samme adresse`, { serviceWorkers: 'allow', expected: /stats\.mahoje\.dk|ERR_FAILED|FetchEvent|Load failed|\.webp/ }, async (page) => {
        const own = await serve(SITES[from].dir);
        const caches = () => page.evaluate(async () => { const all = await window.caches.keys(); return Promise.all(all.map(async (k) => [k, (await (await window.caches.open(k)).keys()).length])); });
        const looks = () => page.evaluate(() => [...document.querySelectorAll('link[rel="stylesheet"], script[src^="/"]')].map((n) => new URL(n.href || n.src).pathname));
        try {
            await page.goto(`${own.url}/da/`);
            await page.waitForFunction(() => navigator.serviceWorker.controller);
            await page.goto(`${own.url}/da/?category=gear`);
            await answer(page, true);
            const [[first]] = await caches();
            own.use(SITES[to].dir);
            // The very next visit gets the other site from the net, though the worker is still the first one's.
            await page.goto(`${own.url}/da/?category=gear`);
            const files = await looks();
            assert.equal(files.includes('/stil.css'), to === 'ny', files.join(' '));
            assert.equal(files.includes('/styles.css'), to === 'gammel', files.join(' '));
            assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('header')).display) !== 'inline', true);
            await answer(page, true);
            assert.equal(Object.keys((await saved(page, PROGRESS)).cards).length, 2);
            // Its worker is fetched in the background, and the first one's cache is gone.
            for (let i = 0; ; i++) {
                const all = await caches();
                if (all.length === 1 && all[0][0] !== first) break;
                assert.ok(i < 80, JSON.stringify(all));
                await page.waitForTimeout(250);
            }
            const [[, count]] = await caches();
            assert.ok(count > 60, String(count));
            await own.close();
            for (const address of ['/da/quiz.html', '/da/termer.html', '/da/?mode=daily']) {
                await page.goto(own.url + address);
                const now = await looks();
                assert.ok(now.includes(to === 'ny' ? '/stil.css' : '/styles.css'), `${address} uden net: ${now.join(' ')} ${await page.title()}`);
            }
            await page.locator('#roundBtn').click();
            assert.equal(await page.locator('#flashcard').isVisible(), true);
        } finally { await own.close().catch(() => {}); }
    });
    for (const lang of ['da', 'fr']) add(`ny: øvelse uden net efter første besøg (${lang})`, { serviceWorkers: 'allow', width: 390, expected: /.*/ }, async (page) => {
        const own = await serve(SITES.ny.dir);
        await page.goto(`${own.url}/${lang}/?mode=daily#practice`);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        await own.close();
        // Never seen before, and still there.
        await page.goto(`${own.url}/${lang}/quiz.html`);
        await page.locator('#quizStart').click();
        for (let i = 0; i < 10; i++) { await page.locator('#quizOptions button').first().click(); await page.locator('#quizNext').click(); }
        assert.equal(await page.locator('#quizScore').isVisible(), true);
        await page.goto(`${own.url}/${lang}/?mode=daily#practice`);
        await page.locator('#roundBtn').click();
        for (let i = 0; i < 10; i++) await answer(page, true);
        assert.equal((await saved(page, DAILY)).streak, 1);
        assert.equal(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('700 16px Lexend'))), true);
    });
    add('ny: appen kan installeres', { only: 'chromium', serviceWorkers: 'allow', expected: /stats\.mahoje\.dk/ }, async (page, context) => {
        await page.goto(`${servers.ny.url}/da/`);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        const cdp = await context.newCDPSession(page);
        const { errors, data } = await cdp.send('Page.getAppManifest');
        assert.deepEqual(errors, []);
        assert.deepEqual([JSON.parse(data).start_url, JSON.parse(data).display], ['/da/', 'standalone']);
        // A test browser has no profile to install in; nothing else may be wrong.
        const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
        assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'), []);
    });

    // ---------- only the new site ----------

    const go = (page, address) => page.goto(servers.ny.url + address);
    add('ny: to faner overskriver ikke hinanden', {}, async (a, context) => {
        const b = await context.newPage();
        for (const page of [a, b]) await go(page, '/da/?mode=daily#practice');
        await a.locator('#roundBtn').click();
        await b.locator('#roundBtn').click();
        for (let i = 0; i < 3; i++) await answer(a, true);
        // The second tab is behind: its answer is not saved, and it shows where the round has come to.
        await answer(b, false);
        assert.equal(await text(b, '#roundText'), 'Du er nået 3 af 10 kort.');
        assert.deepEqual((await saved(b, DAILY)).round.answers, [1, 1, 1]);
        await b.locator('#roundBtn').click();
        await answer(b, true);
        const { cards } = await saved(a, PROGRESS);
        assert.equal(Object.values(cards).filter((c) => c.box === 2).length, 4);
        await a.waitForFunction(() => document.querySelector('#progressList').textContent.includes('0/'));
    });
    add('ny: en fane, der har stået åben til næste dag, viser den nye runde', {}, async (page) => {
        await page.clock.install({ time: new Date('2026-12-22T20:00:00') });
        await go(page, '/da/?mode=daily#practice');
        await page.locator('#roundBtn').click();
        for (let i = 0; i < 10; i++) await answer(page, true);
        assert.equal(await text(page, '#roundBtn'), 'Øv videre');
        const word = await text(page, '#dailyName');
        await page.clock.setSystemTime(new Date('2026-12-23T08:00:00'));
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        assert.equal(await text(page, '#roundBtn'), 'Start dagens runde');
        assert.equal(await text(page, '#roundStreak'), 'Streak: 1 dag');
        assert.notEqual(await text(page, '#dailyName'), word);
    });
    add('ny: knapperne står stille, når kortet bliver vendt', { width: 390 }, async (page) => {
        await go(page, '/de/?category=general');
        // The cards change height when the font arrives.
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        // Where it is in the page: on a long card Playwright scrolls a little to reach the button.
        const top = (id) => page.evaluate((i) => document.getElementById(i).getBoundingClientRect().top + scrollY, id);
        for (let i = 0; i < 20; i++) {
            const before = await top('flipBtn');
            await page.locator('#flipBtn').click();
            const after = await top('knewBtn');
            assert.ok(Math.abs(before - after) < 1, `${before} ${after}`);
            await page.locator('#knewBtn').click();
        }
    });
    add('ny: kort og spørgsmål kan ses, også når man trykkede langt nede', { width: 390 }, async (page) => {
        const top = async (selector) => { const { y } = await page.locator(selector).boundingBox(); assert.ok(y >= -1 && y < 500, `${selector} ${y}`); };
        await go(page, '/da/?mode=daily#practice');
        for (const button of ['#roundBtn', '#practiceBtn']) {
            await page.locator(button).evaluate((b) => b.scrollIntoView());
            await page.locator(button).click();
            await top('#cardSaid');
            await page.reload();
        }
        await go(page, '/da/quiz.html');
        await page.locator('#quizStart').click();
        for (let i = 0; i < 9; i++) {
            await page.locator('#quizOptions button').last().click();
            await page.locator('#quizNext').click();
            await top('#quizSaid');
        }
        await page.locator('#quizOptions button').last().click();
        await page.locator('#quizNext').click();
        await top('#quizScore');
    });
    add('ny: mellemrum ruller siden, når kortet ikke er på skærmen', {}, async (page) => {
        await go(page, '/da/?category=wall');
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForFunction(() => document.getElementById('flashcard').getBoundingClientRect().top > innerHeight);
        await page.keyboard.press(' ');
        await page.waitForFunction(() => scrollY > 0);
        assert.equal(await page.locator('#knewBtn').isVisible(), false);
    });
    add('ny: et link til en kategori viser øvelsen', { width: 390 }, async (page) => {
        await go(page, '/da/termer/crimp.html');
        await page.locator('.entry .button.go').click();
        await page.waitForURL(/category=grip/);
        const { y } = await page.locator('#trainer').boundingBox();
        assert.ok(y > -5 && y < 60, String(y));
    });
    add('ny: ingen bevægelse, når man har bedt om det', { width: 390, reducedMotion: 'reduce', hasTouch: true }, async (page) => {
        await go(page, '/da/?category=wall');
        await page.locator('#flipBtn').click();
        const moving = await page.evaluate(() => {
            const card = document.getElementById('flashcard');
            for (const [type, x] of [['pointerdown', 100], ['pointermove', 220]]) card.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: 300 }));
            const out = [document.getAnimations().length, card.style.transform, document.getElementById('knewBtn').classList.contains('aim')];
            document.dispatchEvent(new PointerEvent('pointercancel'));
            return out;
        });
        assert.deepEqual(moving, [0, '', true], 'knappen viser stadig, hvor man er på vej hen');
    });
    add('ny: uden JavaScript er der et link til ordlisten og ingen døde knapper', { javaScriptEnabled: false }, async (page) => {
        for (const [address, inside] of [['/da/', '#practice'], ['/da/quiz.html', 'main']]) {
            await go(page, address);
            assert.equal(await page.locator('main button:visible').count(), 0, address);
            assert.equal(await page.locator(`${inside} noscript a[href="/da/termer.html"]`).isVisible(), true, address);
        }
    });

    // The page itself comes from the net, and then the net is gone before the words are here.
    for (const [lang, message] of [['da', 'Ordene kunne ikke hentes. Tjek din forbindelse, og prøv igen.'], ['de', 'Die Wörter konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.']]) {
        const before = { 'bouldering-lingo-lang': lang, [PROGRESS]: STATES['en halv runde og alle kasser'][PROGRESS], [DAILY]: JSON.stringify(HALF) };
        add(`ny: uden ordfilen kan siden læses, og det gemte er uændret (${lang})`, { width: 390, saved: before, expected: /Failed to load resource|terms-data/ }, async (page, context) => {
            await context.route('**/terms-data/**', (r) => r.abort());
            const quiz = JSON.parse(readFileSync(path.join(root, 'indhold/sider.json'), 'utf8')).pages.quiz[lang];
            const buttons = page.locator('#practice button:visible, #quiz button:visible');
            for (const [address, place] of [[`/${lang}/`, '#roundText'], [`/${lang}/?category=gear`, '#roundText'], [quiz, '#quizSetup']]) {
                await go(page, address);
                assert.equal(await text(page, place), message, address);
                assert.equal(await buttons.count(), 0, address);
                // Coming back to the tab must not bring the buttons back.
                await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new StorageEvent('storage', { key: null })); });
                assert.equal(await buttons.count(), 0, address);
                await page.locator('.menu-button').click();
                assert.equal(await page.locator('.menu-button').getAttribute('aria-expanded'), 'true');
                for (const key of [PROGRESS, DAILY]) assert.deepEqual(await saved(page, key), JSON.parse(before[key]), key);
                assert.deepEqual(await page.evaluate(() => window.sent), [], 'nothing for the statistics');
            }
            // With the net back, the round goes on where it was.
            await context.unroute('**/terms-data/**');
            await go(page, `/${lang}/?mode=daily#practice`);
            await page.locator('#roundBtn').click();
            assert.equal((await numbers(page, '#trainerStatus'))[0], HALF.round.answers.length + 1);
        });
    }

    // Every state of the exercises, read by axe.
    const views = ['da', 'de', 'es'].flatMap((lang) => [390, 1366].flatMap((width) => [false, true].map((dark) => ({ lang, width, dark }))));
    for (const { lang, width, dark } of views) add(`ny: axe ${lang} ${width} ${dark ? 'mørk' : 'lys'}`, { width, dark, saved: { 'bouldering-lingo-lang': lang } }, async (page) => {
        const look = async (state) => {
            await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
            const found = await page.evaluate((tags) => axe.run(document, { runOnly: tags }), TAGS);
            assert.deepEqual(found.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' ')}`), [], state);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, state);
        };
        await go(page, `/${lang}/?mode=daily#practice`);
        await page.evaluate(axe);
        await page.locator('#roundBtn').click();
        await look('kort');
        await page.locator('#flipBtn').click();
        await look('vendt kort');
        await page.locator('#knewBtn').click();
        for (let i = 0; i < 9; i++) await answer(page, i % 2 === 0);
        await look('færdig runde og fremgang');
        await page.locator('#roundBtn').click();
        await page.locator('#meaningFirst').click();
        await look('fri øvelse med forklaring først');
        const quiz = JSON.parse(readFileSync(path.join(root, 'indhold/sider.json'), 'utf8')).pages.quiz[lang];
        await go(page, quiz);
        await page.evaluate(axe);
        await look('valg af quiz');
        await page.locator('#quizStart').click();
        await look('spørgsmål');
        const correct = await page.evaluate(() => { const t = document.getElementById('quizQuestion').textContent; return window.terms.filter((x) => t.includes(x.term)).map((x) => x.id); });
        await page.locator('#quizOptions button').evaluateAll((all, ids) => all.find((b) => !ids.includes(b.dataset.id)).click(), correct);
        await look('forkert svar');
        for (let i = 0; i < 9; i++) { await page.locator('#quizNext').click(); await page.locator('#quizOptions button').first().click(); }
        await page.locator('#quizNext').click();
        await look('resultat');
    });

    await each(jobs, 4, (job) => check(...job));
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
for (const s of Object.values(servers)) await s.close();
process.exit(bad ? 1 : 0);
