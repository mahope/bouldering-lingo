// The statistics of the old and the new image: one visitor does the same on both, with the real statistics script, and every
// call it makes is written down and compared, page views and events, field by field. Nothing is ever sent.
//
//   node tests/drift/statistik.mjs --gammel <image or address> --ny <image or address>
//
// Needs a browser and the net: the script is fetched once from the statistics server, which registers nothing.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { client, options, start } from './server.mjs';

const SITE = 'https://boulderlingo.com';
const STATS = 'https://stats.mahoje.dk';
const given = options();
if (!given.gammel || !given.ny) { console.error('Brug: node tests/drift/statistik.mjs --gammel <image> --ny <image>'); process.exit(2); }

const answer = await fetch(`${STATS}/s.js`, { signal: AbortSignal.timeout(15000) });
const script = await answer.text();
assert.ok(answer.ok && script.includes('before-send'), 'statistikscriptet blev ikke hentet');

// Things a visitor writes or is, which must never leave the page. They appear nowhere else.
const SECRETS = ['187.31', '187,31', '193.47', '193,47', '6,2', 'crimpzq', 'aarhuszq', 'landzq', '56.1629', '10.2039', '6C+', '#h'];
const BANDS = ['0-49', '50-79', '80-99', '100'];

async function record(which) {
    const server = given[which].startsWith('http') ? { address: given[which], stop() {} } : await start({ image: given[which] });
    const web = client(server.address);
    const browser = await chromium.launch({ chromiumSandbox: true });
    try {
        const context = await browser.newContext({
            viewport: { width: 1366, height: 900 }, locale: 'da-DK', serviceWorkers: 'block',
            geolocation: { latitude: 56.1629, longitude: 10.2039 }, permissions: ['geolocation'],
        });
        const sent = [];
        const raw = [];
        await context.route('**/*', async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.origin === SITE) {
                const { status, headers, body } = await web.get(url.pathname + url.search);
                return route.fulfill({ status, headers, body });
            }
            if (url.href === `${STATS}/s.js`) return route.fulfill({ contentType: 'text/javascript', body: script });
            if (url.origin === STATS) {
                raw.push(`${request.url()} ${request.postData()} ${JSON.stringify({ ...request.headers(), 'user-agent': '', 'sec-ch-ua': '' })}`);
                if (request.method() === 'POST') sent.push(JSON.parse(request.postData()));
                return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{}' });
            }
            return route.abort();
        });
        await context.addInitScript(() => {
            Object.defineProperty(navigator, 'share', { value: undefined });
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('dialog', (d) => d.accept());
        const steps = {};
        /** Does something, and waits until everything it leads to has been sent. */
        const step = async (name, job, wait = 400) => {
            const from = sent.length;
            await job();
            await page.waitForTimeout(wait);
            steps[name] = sent.slice(from).map(({ type, payload }) => {
                const { data, ...rest } = payload;
                if (data?.score_band) { assert.ok(BANDS.includes(data.score_band)); data.score_band = 'et af fire trin'; }
                return { type, ...rest, ...(data ? { data } : {}) };
            });
        };
        const go = (url) => page.goto(SITE + url, { waitUntil: 'networkidle' });
        const old = which === 'gammel';
        const search = async (id, text) => { await page.locator(old ? id : '#search').fill(text); };

        await step('side: forside på engelsk', () => go('/'));
        await step('side: forside på dansk med kampagne og andet i adressen', () => go('/da/?utm_source=proeve&ref=ven&category=grip&hemmelig=1'));
        await step('øv: kategori', async () => {
            if (old) await page.locator('button[data-category="gear"]').click(); else await page.locator('#category').selectOption('gear');
        });
        await step('øv: to svar', async () => {
            for (const knew of ['#knewBtn', '#againBtn']) { await page.locator('#flipBtn').click(); await page.locator(knew).click(); }
        });
        await step('øv: dagens runde til ende', async () => {
            await page.locator('button[data-mode="daily"]').click();
            if (await page.locator('#roundBtn').isVisible()) await page.locator('#roundBtn').click();
            for (let i = 0; i < 10; i++) { await page.locator('#flipBtn').click(); await page.locator('#knewBtn').click(); }
        });
        await step('øv: nulstil', () => page.locator('#resetBtn').click());
        await step('side: ordbog', () => go('/da/termer.html'));
        await step('ordbog: filter', () => page.locator('button[data-category="grip"]').click());
        await step('ordbog: søgning uden fund', () => search('#termSearch', 'crimpzq'), 1700);
        await step('ordbog: søgning med fund', () => search('#termSearch', 'crimp'), 1700);
        await step('side: ordside via et link', async () => { await page.locator('a[href$="termer/crimp.html"]').first().click(); await page.waitForLoadState('networkidle'); });
        await step('side: grader', () => go('/da/gradering.html'));
        for (const kind of ['boulder', 'route']) {
            await step(`grader: ${kind}`, async () => {
                const value = await page.locator(`#gradePick option[value^="${kind}:"]`).evaluateAll((all) => (all.find((o) => /6C\+/.test(o.value)) ?? all[3]).value);
                await page.locator('#gradePick').selectOption(value);
            });
        }
        await step('side: ape index med delt link', () => go('/da/ape-index-beregner.html#h=187.31&s=193.47&u=cm'));
        await step('ape index: regn og del', async () => {
            await page.locator('#heightCm').fill('187,31');
            await page.locator('#spanCm').fill('193,47');
            await page.locator('#apeForm button[type=submit]').click();
            await page.locator(old ? '#apeShareBtn' : '#apeShareButton').click();
        });
        await step('side: quiz', () => go('/da/quiz.html'));
        await step('quiz: hele quizzen', async () => {
            await page.locator('#quizStart').click();
            for (let i = 0; i < 10; i++) { await page.locator('#quizOptions button').first().click(); await page.locator('#quizNext').click(); }
        });
        await step('side: haller', () => go('/da/haller.html'));
        await step('haller: søgning uden fund', () => search('#placeSearch', 'landzq'), 1700);
        await step('haller: nær mig', async () => { await page.locator('#nearMe').click(); }, 1500);
        await context.clearPermissions();
        await step('haller: nær mig afvist', async () => { await go('/da/haller.html'); await page.locator('#nearMe').click(); }, 1000);
        await step('side: landeside', () => go('/da/haller/danmark.html'));
        await step('landeside: filter', () => page.locator(`button[data-${old ? 'discipline' : 'category'}="boulder"]`).first().click());
        await step('landeside: søgning uden fund', () => search('#gymSearch', 'aarhuszq'), 1700);
        await step('side: by', () => go('/da/haller/danmark/aarhus.html'));
        for (const [name, href] of [['hallens hjemmeside', 'https://www.aarhusklatreklub.dk'], ['rutevejledning', 'https://www.openstreetmap.org/directions']]) {
            await step(`by: ${name}`, async () => { await page.locator(`a[href^="${href}"]`).first().click(); });
            await go('/da/haller/danmark/aarhus.html');
        }
        await step('side: 404', () => go('/da/findes-ikke.html'));
        return { steps, raw };
    } finally { await browser.close(); web.close(); server.stop(); }
}

const [before, after] = await Promise.all([record('gammel'), record('ny')]);
let failed = 0;
const say = (e) => (e.name ? `${e.name} ${JSON.stringify(e.data)}` : `sidevisning ${e.url}`);
const names = new Set();
for (const step of Object.keys(before.steps)) {
    const [a, b] = [before.steps[step], after.steps[step]];
    for (const e of b) if (e.name) names.add(e.name);
    try {
        assert.ok(a.length > 0, 'det gamle site sendte ingenting, så trinnet beviser intet');
        assert.deepEqual(b, a);
        console.log(`ok    ${step}: ${b.length === 1 ? say(b[0]) : `${b.length} kald, sidst ${say(b.at(-1))}`}`);
    } catch (e) { failed++; console.log(`FEJL  ${step}: ${e.message}\n  gammel: ${a.map(say).join(' | ')}\n  ny:     ${b.map(say).join(' | ')}`); }
}
for (const [which, { raw }] of [['gammel', before], ['ny', after]]) {
    const leaked = SECRETS.filter((s) => raw.some((r) => r.includes(s) || r.includes(encodeURIComponent(s))));
    if (leaked.length) { failed++; console.log(`FEJL  ${which}: ${leaked.join(', ')} blev sendt`); } else console.log(`ok    ${which}: ${raw.length} kald uden højde, armspænd, grad, position eller søgetekst`);
}
const wanted = ['ApeIndex', 'Category', 'Filter', 'Flashcard', 'Flashcards Done', 'Grade', 'NearMe', 'Outbound Link: Click', 'Progress Reset', 'Quiz', 'Search'];
if (String([...names].sort()) !== String(wanted)) { failed++; console.log(`FEJL  hændelser: ${[...names].sort()}`); }
console.log(failed ? `${failed} fejl` : `Alle ${Object.keys(before.steps).length} trin sender det samme, med ${names.size} slags hændelser.`);
process.exit(failed ? 1 : 0);
