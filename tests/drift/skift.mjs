// The change of site and the way back, as a visitor meets them: the old and the new image one after the other on the same
// port, with one browser profile that is kept on disk and opened again each time.
//
//   node tests/drift/skift.mjs --gammel <image> --ny <image> [--browser chromium|firefox|webkit]
//
// The visitor practises on the old image until its service worker, progress, daily round, streak, theme and language are
// there. Then old -> new -> old -> new. On each site: everything saved is as it was, the page is the site's own already on
// the first visit, the visitor goes on practising, the other site's service worker and cache are replaced, the pages work
// with the server stopped, and the old addresses still lead somewhere.
//
// Needs Docker. Firefox and WebKit run in Playwright's image, because few machines have what they need. `--indre` is that
// half: it drives the browser and asks the outer half to change the server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { options, start } from './server.mjs';

const root = path.join(import.meta.dirname, '../..');
const { gammel, ny, browser: name = 'chromium', indre } = options();

if (indre === undefined) {
    if (!gammel || !ny) { console.error('Brug: node tests/drift/skift.mjs --gammel <image> --ny <image> [--browser firefox]'); process.exit(2); }
    const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => done(p)); }); });
    const inside = ['tests/drift/skift.mjs', '--indre', String(port), '--browser', name];
    const image = readFileSync(path.join(root, 'tests/Dockerfile'), 'utf8').match(/^FROM (mcr\S+)/m)[1];
    const [command, args] = name === 'chromium' ? ['node', inside]
        : ['docker', ['run', '--rm', '-i', '--init', '--network', 'host', '--shm-size=1g', '--user', `${process.getuid()}:${process.getgid()}`, '-e', 'HOME=/tmp', '-v', `${root}:/w:ro`, '-w', '/w', image, 'node', ...inside]];
    const child = spawn(command, args, { cwd: root, stdio: ['pipe', 'pipe', 'inherit'] });
    let server = null;
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(); server?.stop(); process.exit(1); });
    const lines = readline.createInterface({ input: child.stdout });
    lines.on('line', async (line) => {
        const [, wanted] = line.match(/^@server (\w+)$/) ?? [];
        if (!wanted) { console.log(line); return; }
        try {
            server?.stop();
            server = wanted === 'ingen' ? null : await start({ image: { gammel, ny }[wanted], port });
            child.stdin.write('klar\n');
        } catch (e) { console.error(e.message); child.kill(); }
    });
    const code = await new Promise((done) => { child.on('close', done); });
    server?.stop();
    process.exit(code ?? 1);
}

// ---------- the browser ----------

const { default: playwright } = await import('playwright');
const URL_ = `http://localhost:${indre}`;
const answers = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
/** Puts another image (or nothing) on the port. */
const serve = async (which) => { console.log(`@server ${which}`); assert.equal((await answers.next()).value, 'klar'); };
const profile = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-profil-'));
const saw = [];

/** Opens the profile, does the job and closes the browser again, so only what is on disk is carried on. */
async function visit(job, { offline = false } = {}) {
    const context = await playwright[name].launchPersistentContext(profile, { viewport: { width: 390, height: 844 }, locale: 'en-GB' });
    try {
        await context.route(/^https:\/\/stats\.mahoje\.dk\//, (r) => r.abort());
        const page = context.pages()[0] ?? await context.newPage();
        page.setDefaultTimeout(20000);
        const problems = [];
        page.on('pageerror', (e) => problems.push(e.message));
        page.on('request', (q) => { last += `, hentet ${new URL(q.url()).pathname}`; });
        const result = await job(page, context);
        // Without a server WebKit reports pictures that were never seen as errors on the page.
        if (!offline) assert.deepEqual(problems, []);
        return result;
    } finally { await within(20, 'browseren lukker', context.close()); }
}
/** A browser that never answers is an error here, not a test that never ends. */
const within = (seconds, what, job) => {
    let timer;
    return Promise.race([job, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`${what}: intet svar i ${seconds} s, sidst ${last}`)), seconds * 1000); })]).finally(() => clearTimeout(timer));
};
let last = 'start';
const step = async (title, job) => {
    const began = Date.now();
    await within(30, title, job());
    saw.push(title);
    console.log(`ok    ${name}: ${title} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
};

const TERM = { gammel: '#cardTermBack', ny: '#cardTerm' };
// The front page and the quiz of the new site have the style in oev.css, the other pages in stil.css.
const STYLE = { gammel: ['/styles.css'], ny: ['/stil.css', '/oev.css'] };
const text = (page, selector) => page.locator(selector).textContent();
const storage = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort()));
const styles = (page) => page.evaluate(() => [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => new URL(l.href).pathname));
const answer = async (page, knew) => { await page.locator('#flipBtn').click(); await page.locator(knew ? '#knewBtn' : '#againBtn').click(); };
const lager = (page) => page.evaluate(async () => (await caches.keys()).sort());
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller);

/** What a visitor sees of their own progress, the same words on both sites. */
async function look(page) {
    await page.goto(`${URL_}/da/?mode=daily#practice`);
    const daily = [await text(page, '#roundTitle'), await text(page, '#roundText'), await text(page, '#roundStreak'), await text(page, '#roundBest'), await text(page, '#roundBtn')];
    const learned = (await text(page, '#progressSummary')).match(/\d+/g).map(Number);
    const each = await page.locator('#progressList > li').evaluateAll((all) => all.map((li) => li.children[2].textContent));
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    // Somebody who has chosen Danish is not offered another language, although the browser speaks English.
    const offered = await page.locator('.lang-banner:visible, .suggest:visible').count();
    return { daily, learned, each, theme, offered, saved: await storage(page) };
}

try {
    // ---------- the profile, made by using the old image ----------
    await serve('gammel');
    await visit(async (page) => {
        await step('på det gamle image: runde, øvelse, quiz, mørkt tema og dansk', async () => {
            await page.goto(`${URL_}/`);
            await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
            await controlled(page);
            // Finished rounds on the days before today cannot be made with the buttons, so the streak begins with the old site's
            // own format, and today's round goes on from there.
            await page.goto(`${URL_}/da/`);
            await page.evaluate(() => {
                const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
                localStorage.setItem('bouldering-lingo-daily-v1', JSON.stringify({ v: 1, streak: 6, best: 11, lastDay: today - 1, round: null }));
                localStorage.setItem('bouldering-lingo-lang', 'da');
            });
            await page.reload();
            await page.locator('.theme-toggle').click();
            for (const category of ['gear', 'wall']) {
                await page.goto(`${URL_}/da/?category=${category}`);
                for (let i = 0; i < 6; i++) await answer(page, i % 3 !== 0);
            }
            await page.goto(`${URL_}/da/quiz.html`);
            await page.locator('#quizStart').click();
            for (let i = 0; i < 10; i++) { await page.locator('#quizOptions button').first().click(); await page.locator('#quizNext').click(); }
            assert.match(await text(page, '#quizScore'), /Du fik \d+ ud af 10/);
            // Half of today's round. The other half is for the new site.
            await page.goto(`${URL_}/da/?mode=daily#practice`);
            await page.locator('#roundBtn').click();
            for (let i = 0; i < 4; i++) await answer(page, true);
            await page.goto(`${URL_}/da/termer/crimp.html`);
        });
    });
    let before = await visit(look);
    assert.equal(before.theme, 'dark');
    assert.equal(before.offered, 0);
    assert.equal(before.daily[1], 'Du er nået 4 af 10 kort.');
    const cards = (state) => JSON.parse(state.saved['bouldering-lingo-progress-v1']).cards;
    assert.ok(Object.keys(cards(before)).length > 15, 'der skal være noget at miste');
    let cache = await visit(async (page) => { await page.goto(`${URL_}/da/`); return lager(page); });
    assert.equal(cache.length, 1);

    // ---------- there, back again, and there ----------
    let goOn = 6;
    for (const [to, from] of [['ny', 'gammel'], ['gammel', 'ny'], ['ny', 'gammel']]) {
        await serve(to);
        await visit(async (page) => {
            await step(`${from} -> ${to}: det første besøg er det nye svar fra serveren, og alt gemt er uændret`, async () => {
                await page.goto(`${URL_}/da/termer/crimp.html`);
                assert.ok((await styles(page)).some((f) => STYLE[to].includes(f)), String(await styles(page)));
                assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)', 'stilen er hentet');
                assert.deepEqual(await look(page), before);
                assert.ok((await styles(page)).some((f) => STYLE[to].includes(f)));
            });
            await step(`${from} -> ${to}: øvelsen fortsætter på det samme kort`, async () => {
                if (goOn) {
                    await page.locator('#roundBtn').click();
                    assert.equal(await text(page, '#trainerStatus'), `Kort ${11 - goOn} af 10`);
                    for (; goOn; goOn--) await answer(page, true);
                    assert.equal(await text(page, '#roundTitle'), 'Runden er klaret');
                    assert.equal(await text(page, '#roundStreak'), 'Streak: 7 dage');
                    assert.equal(await text(page, '#roundBest'), 'Længste: 11 dage');
                } else {
                    // Today's round is done, so practise something new on this site.
                    const seen = Object.keys(cards(before)).length;
                    await page.goto(`${URL_}/da/?category=${to === 'ny' ? 'body' : 'move'}`);
                    assert.ok(await text(page, TERM[to]));
                    await answer(page, true);
                    assert.ok(Object.keys(cards({ saved: await storage(page) })).length >= seen);
                }
                const now = await look(page);
                for (const id of Object.keys(cards(before))) assert.ok(cards(now)[id], `${id} er væk`);
                before = now;
            });
            await step(`${from} -> ${to}: service workeren og lageret er skiftet ud`, async () => {
                for (let i = 0; ; i++) {
                    const now = await lager(page);
                    if (now.length === 1 && now[0] !== cache[0]) { cache = now; break; }
                    assert.ok(i < 80, `${cache} -> ${now}`);
                    await page.waitForTimeout(250);
                }
            });
            await step(`${from} -> ${to}: gamle og nye adresser fører til en side`, async () => {
                for (const [url, end] of [['/termer.html', '/da/termer.html'], ['/haller.html', '/da/haller.html'], ['/da/haller/danmark.html', '/da/haller/danmark.html'], ['/ape-index-calculator.html', '/ape-index-calculator.html'], ['/gyms/germany/berlin.html', '/gyms/germany/berlin.html']]) {
                    last = `gik til ${url}`;
                    const res = await page.goto(URL_ + url);
                    last = `kom til ${url}`;
                    assert.deepEqual([res.status(), new URL(page.url()).pathname], [200, end]);
                    assert.ok((await styles(page)).some((f) => STYLE[to].includes(f)), url);
                }
                assert.equal((await page.goto(`${URL_}/da/findes-ikke.html`)).status(), 404);
                // The scripts of the old site, which a page that was open during the change can still ask for: sent on by the
                // new one, also through its service worker, and files again when the old one is back.
                last = 'henter /app.js';
                const [app, oev] = await page.evaluate(() => Promise.all(['/app.js?v=proeve', '/oev.js?v=proeve'].map(async (u) => { const r = await fetch(u); return [r.status, await r.text()]; })));
                assert.equal(app[0], 200);
                if (to === 'ny') assert.deepEqual(app, oev);
                else assert.equal(oev[0], 404);
            });
        });
        await serve('ingen');
        await visit(async (page) => {
            await step(`${to} uden server: forside, quiz, ordliste og en besøgt ordside, og der kan øves`, async () => {
                for (const url of ['/da/', '/da/quiz.html', '/da/termer.html', '/da/termer/crimp.html']) {
                    await page.goto(URL_ + url);
                    assert.ok((await styles(page)).some((f) => STYLE[to].includes(f)), url);
                }
                assert.deepEqual(await look(page), before);
                await page.goto(`${URL_}/da/?category=gear`);
                assert.equal(await page.locator('#flashcard').isVisible() || await page.locator('#doneTitle').isVisible(), true);
            });
        }, { offline: true });
    }
    console.log(`${name}: ${saw.length} trin ok`);
} catch (e) {
    console.log(`FEJL  ${name}, efter "${saw.at(-1) ?? 'start'}": ${String(e.stack).split('\n').slice(0, 25).join('\n      ')}`);
    process.exitCode = 1;
} finally {
    rmSync(profile, { recursive: true, force: true });
}
process.exit();
