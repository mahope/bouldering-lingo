// The ape index calculator in a real browser: every network call, the keyboard, the live region, sharing and axe.
//   npm install --no-save --ignore-scripts playwright axe-core && npm run test:browser
// NYT=1 runs it on the new site in dist/ instead (see docs/nyt-site.md).
// PW_DIR=<dir with node_modules> uses packages installed somewhere else; SHOTS=<dir> also writes the screenshots,
// and ONLY=<text> runs only the checks whose name contains it.
// Not part of `npm test`, which needs no packages. The site is served from the repo as https://boulderlingo.com with
// the CSP from nginx.conf, so the real page and the real Umami script run; statistics are recorded and never sent.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const nyt = Boolean(process.env.NYT);
const root = nyt ? path.join(repo, 'dist') : repo;
// What the two sites call the same things.
const [SHARE, BACK, SCRIPT] = nyt ? ['#apeShareButton', '.trail a', '/side.js'] : ['#apeShareBtn', '.breadcrumb a', '/page-extras.js'];
const require = createRequire(process.env.PW_DIR ? path.join(process.env.PW_DIR, 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const axePath = require.resolve('axe-core/axe.min.js');

const SITE = 'https://boulderlingo.com';
const PAGES = {
    en: '/ape-index-calculator.html', da: '/da/ape-index-beregner.html', de: '/de/ape-index-rechner.html',
    fr: '/fr/calculateur-ape-index.html', es: '/es/calculadora-ape-index.html', it: '/it/calcolatore-ape-index.html',
    nl: '/nl/ape-index-berekenen.html', sv: '/sv/ape-index-kalkylator.html'
};
const csp = fs.readFileSync(path.join(root, 'nginx.conf'), 'utf8').match(/Content-Security-Policy "([^"]+)"/)[1];
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' };

// The real tracker is a static file; fetching it registers nothing.
const umamiSource = await (await fetch('https://stats.mahoje.dk/s.js', { signal: AbortSignal.timeout(15000) })).text();
assert.match(umamiSource, /data-before-send|before-send/, 'Umami-scriptet blev ikke hentet');

const browser = await chromium.launch({ chromiumSandbox: true });

async function open(lang, { width = 390, height = 844, dark = false, locale = lang, hash = '', init, block, context: extra = {} } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', locale, serviceWorkers: 'block', ...extra });
    const calls = [];
    const problems = [];
    await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        calls.push({ method: request.method(), url: request.url(), body: request.postData() || '', headers: JSON.stringify(request.headers()) });
        if (block && url.pathname === block) return route.abort();
        if (url.origin === SITE) {
            const file = path.join(root, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
            if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ status: 200, headers: { 'content-type': TYPES[file.split('.').pop()] || 'text/plain', 'content-security-policy': csp }, body: fs.readFileSync(file) });
        }
        if (url.href === 'https://stats.mahoje.dk/s.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: umamiSource });
        if (url.origin === 'https://stats.mahoje.dk') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' });
        problems.push(`uventet vært: ${request.url()}`);
        return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(`fejl: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`konsol: ${m.text()}`); });
    if (init) await page.addInitScript(init);
    await page.goto(SITE + PAGES[lang] + hash, { waitUntil: 'networkidle' });
    return { context, page, calls, problems };
}

const value = (page) => page.locator('#apeValue').textContent();
const events = (calls) => calls.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body).payload);
const checks = [];
const check = (name, run) => checks.push({ name, run });

check('tallene forlader aldrig siden: alle kald gennemgås fra delt link til deling', async () => {
    // Numbers that appear nowhere else on the site or in a request.
    const init = () => { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } }); };
    const { context, page, calls, problems } = await open('da', { hash: '#h=187.31&s=193.47&u=cm', init });
    assert.equal(await value(page), '+6,2\u00a0cm, forhold 1,03');
    await page.fill('#heightCm', '176,83');
    await page.fill('#spanCm', '171.29');
    await page.click('#apeForm button[type=submit]');
    assert.equal(await value(page), '−5,5\u00a0cm, forhold 0,97');
    await page.click('button[data-unit="in"]');
    await page.click('#apeForm button[type=submit]');
    await page.click(SHARE);
    assert.match(await page.evaluate(() => window.copied), /^https:\/\/boulderlingo\.com\/da\/ape-index-beregner\.html#h=176\.83&s=171\.29&u=in$/);
    await page.click(BACK); // the next page view, with this page as referrer
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const sent = events(calls);
    assert.ok(sent.length >= 5, `kun ${sent.length} statistikkald, så testen beviser intet`);
    const text = calls.map((c) => `${c.url} ${c.body} ${c.headers}`).join('\n');
    for (const secret of ['187', '193', '176.83', '176,83', '171.29', '171,29', '69.6', '67.4', '6,2', '5,5', '-5.5', '1,03', '0,97', '0.97', '#h', 'h=1']) {
        // The user agent and the asset hashes may hold any digits, so they are left out.
        assert.ok(!text.replace(/"user-agent":"[^"]*"|"sec-ch-ua[^,]*,|\?v=[0-9a-f]+/g, '').includes(secret), `"${secret}" blev sendt`);
    }
    const own = sent.filter((p) => p.name === 'ApeIndex').map((p) => p.data);
    assert.deepEqual(own, [
        { action: 'calculate', unit: 'cm', lang: 'da' }, { action: 'calculate', unit: 'in', lang: 'da' }, { action: 'share', unit: 'in', lang: 'da' }
    ]);
    assert.deepEqual(problems, []);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)).then((s) => /187|176|171|193/.test(s)), false);
    await context.close();
});

check('et delt link sender ikke tallene, selv om scriptet ikke kan hentes', async () => {
    const { context, page, calls } = await open('da', { hash: '#h=187.31&s=193.47&u=cm', block: SCRIPT });
    assert.equal(await value(page), '+6,2\u00a0cm, forhold 1,03');
    assert.equal(await page.evaluate(() => typeof window.umamiBeforeSend), 'undefined', 'scriptet blev indlæst, så testen beviser intet');
    // The same page opened with other numbers, and a real page view after it.
    await page.evaluate(() => { location.hash = '#h=176.83&s=171.29&u=cm'; });
    await page.waitForTimeout(600);
    await page.click(BACK);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    const sent = events(calls);
    assert.ok(sent.some((p) => p.url.includes(PAGES.da)), 'ingen sidevisning blev sendt, så testen beviser intet');
    for (const secret of ['187.31', '193.47', '176.83', '171.29', '#h']) {
        assert.ok(!calls.some((c) => `${c.url} ${c.body} ${c.headers}`.includes(secret)), `"${secret}" blev sendt`);
    }
    await context.close();
});

check('et ugyldigt tal forsvinder ikke uden besked, når enheden skiftes', async () => {
    const { context, page } = await open('en', { locale: 'en-GB' });
    await page.fill('#heightCm', '1.80');
    for (const [unit, text] of [['in', 'between 2 ft 8 in'], ['cm', 'between 80 and 250 cm']]) {
        await page.click(`button[data-unit="${unit}"]`);
        assert.ok(await page.isVisible('#heightError'), `${unit}: ingen fejl`);
        assert.ok((await page.textContent('#heightError')).includes(text), unit);
        assert.equal(await page.isVisible('#spanError'), false, 'et felt, der ikke er rørt, har ingen fejl');
    }
    await context.close();
});

check('kun tastatur: enhed, felter, Enter, fokus ved fejl og deling', async () => {
    const { context, page } = await open('en', { locale: 'en-GB', init: () => { Object.defineProperty(navigator, 'share', { value: undefined }); } });
    const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.unit || '');
    await page.focus('button[data-unit="cm"]');
    await page.keyboard.press('Tab');
    assert.equal(await focused(), 'in');
    await page.keyboard.press('Space');
    assert.equal(await page.getAttribute('button[data-unit="in"]', 'aria-pressed'), 'true');
    for (const [id, text] of [['heightFt', '5'], ['heightIn', '10'], ['spanFt', '6'], ['spanIn', '']]) {
        await page.keyboard.press('Tab');
        assert.equal(await focused(), id);
        if (text) await page.keyboard.type(text);
    }
    await page.keyboard.press('Enter');
    assert.equal(await value(page), '+2\u00a0in, ratio 1.03');
    await page.fill('#heightFt', '');
    await page.fill('#heightIn', '');
    await page.keyboard.press('Enter');
    assert.equal(await focused(), 'heightFt', 'fokus skal gå til det første forkerte felt');
    assert.equal(await page.getAttribute('#heightFt', 'aria-invalid'), 'true');
    assert.equal(await page.textContent('#heightError'), 'Fill in this length.');
    assert.equal(await value(page), '', 'et gammelt resultat må ikke blive stående');
    await page.keyboard.type('5');
    assert.equal(await page.isVisible('#heightError'), false);
    await context.close();
});

check('resultatet læses op: live-området findes før beregningen og får nøjagtig teksten', async () => {
    const { context, page } = await open('de');
    await page.evaluate(() => {
        window.spoken = [];
        const el = document.getElementById('apeResult');
        new MutationObserver(() => window.spoken.push(el.innerText.trim())).observe(el, { childList: true, subtree: true, characterData: true });
    });
    const client = await context.newCDPSession(page);
    const status = async () => (await client.send('Accessibility.getFullAXTree')).nodes.filter((n) => n.role?.value === 'status' && n.properties?.some((p) => p.name === 'live' && p.value.value === 'polite'));
    assert.ok((await status()).length >= 1, 'live-området mangler i tilgængelighedstræet før beregningen');
    await page.fill('#heightCm', '180');
    await page.fill('#spanCm', '185');
    await page.keyboard.press('Enter');
    const spoken = (await page.evaluate(() => window.spoken)).filter(Boolean);
    assert.equal(spoken.length, 1, 'resultatet skal læses op én gang');
    assert.match(spoken[0], /^\+5\u00a0cm, Verhältnis 1,03\s+Deine Armspannweite ist größer/);
    await context.close();
});

check('enhedsskift frem og tilbage 50 gange ændrer hverken felter eller resultat', async () => {
    const { context, page } = await open('fr');
    await page.fill('#heightCm', '181,25');
    await page.fill('#spanCm', '183,75');
    await page.click('#apeForm button[type=submit]');
    const before = await value(page);
    for (let i = 0; i < 50; i++) {
        await page.click('button[data-unit="in"]');
        await page.click('button[data-unit="cm"]');
    }
    assert.deepEqual([await page.inputValue('#heightCm'), await page.inputValue('#spanCm'), await value(page)], ['181,25', '183,75', before]);
    await page.click('button[data-unit="in"]');
    assert.deepEqual([await page.inputValue('#heightFt'), await page.inputValue('#heightIn'), await value(page)], ['5', '11,4', '+1\u00a0po, rapport 1,01']);
    await context.close();
});

check('fejl, deling med Web Share, amerikansk enhed og siden uden JavaScript', async () => {
    const share = await open('en', { locale: 'en-US', init: () => { navigator.share = async (d) => { window.shared = d; }; } });
    assert.equal(await share.page.getAttribute('button[data-unit="in"]', 'aria-pressed'), 'true', 'en-US starter i fod og tommer');
    await share.page.click('button[data-unit="cm"]');
    for (const [h, s, id, text] of [['1.8', '185', '#heightError', 'between 80 and 250'], ['180', 'x', '#spanError', 'Write a number'], ['180', '110', '#spanError', 'too far apart']]) {
        await share.page.fill('#heightCm', h);
        await share.page.fill('#spanCm', s);
        await share.page.keyboard.press('Enter');
        assert.ok((await share.page.textContent(id)).includes(text), `${h}/${s}`);
        assert.equal(await share.page.isVisible('#apeShare'), false);
    }
    await share.page.fill('#spanCm', '180');
    await share.page.keyboard.press('Enter');
    assert.equal(await value(share.page), '0\u00a0cm, ratio 1.00');
    await share.page.click(SHARE);
    const data = await share.page.evaluate(() => window.shared);
    assert.equal(data.url, SITE + PAGES.en + '#h=180&s=180&u=cm');
    assert.equal(data.text, 'My ape index: 0\u00a0cm, ratio 1.00');
    await share.context.close();
    const plain = await open('sv', { context: { javaScriptEnabled: false } });
    assert.equal(await plain.page.isVisible('#apeForm'), false);
    assert.match(await plain.page.innerText('main'), /185 \/ 180 = 1,03/);
    await plain.context.close();
});

const shots = process.env.SHOTS;
for (const lang of Object.keys(PAGES)) {
    check(`${lang}: over folden, ingen vandret rulning, axe uden fund og ingen konsolfejl (390/1366, lys/mørk)`, async () => {
        await Promise.all([[390, 844], [1366, 900]].flatMap(([width, height]) => [false, true].map(async (dark) => {
            const { context, page, problems } = await open(lang, { width, height, dark });
            const where = `${lang} ${width} ${dark ? 'mørk' : 'lys'}`;
            const button = await page.locator('#apeForm button[type=submit]').boundingBox();
            assert.ok(button.y + button.height <= height, `${where}: knappen slutter ved ${button.y + button.height}`);
            const axe = async (state) => {
                await page.evaluate(fs.readFileSync(axePath, 'utf8'));
                const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
                assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes[0].html}`), [], `${where} ${state}`);
            };
            await page.keyboard.press('Escape');
            await page.click('#apeForm button[type=submit]');
            await axe('fejl');
            await page.fill('#heightCm', '180');
            await page.fill('#spanCm', '185');
            await page.click('#apeForm button[type=submit]');
            await axe('resultat');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where}: vandret rulning`);
            await page.click('button[data-unit="in"]');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where}: vandret rulning i tommer`);
            await axe('tommer');
            await page.click('button[data-unit="cm"]');
            if (shots) {
                fs.mkdirSync(shots, { recursive: true });
                await page.evaluate(() => scrollTo(0, 0));
                const name = `${lang}-ape-index-${width}-${dark ? 'dark' : 'light'}`;
                await page.screenshot({ path: path.join(shots, `${name}.png`) });
                if (!dark) await page.screenshot({ path: path.join(shots, `${name}-hele.png`), fullPage: true });
            }
            assert.deepEqual(problems, [], where);
            await context.close();
        })));
    });
}

let failed = 0;
// Five at a time keeps it quick without starving the machine.
const queue = checks.filter((c) => c.name.includes(process.env.ONLY || ''));
const total = queue.length;
assert.ok(total, 'ONLY matcher ingen tjek');
await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) {
        const { name, run } = queue.shift();
        try {
            await run();
            console.log(`ok    ${name}`);
        } catch (err) {
            failed++;
            console.log(`FEJL  ${name}\n      ${String(err.message).split('\n').slice(0, 12).join('\n      ')}`);
        }
    }
}));
await browser.close();
console.log(failed ? `${failed} af ${total} fejlede` : `Alle ${total} browsertjek bestod`);
process.exit(failed ? 1 : 0);
