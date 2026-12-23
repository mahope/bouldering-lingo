const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const WEBSITE_ID = 'b8fa3d63-c118-4879-a6fe-437dc6c82614';
const SKIP = new Set(['node_modules', '.git', 'src', 'tests', 'scripts', 'docs', 'vendor', 'indhold', 'generator', 'klient', 'dist', 'statisk']);
function htmlFiles(base = '') {
    return fs.readdirSync(path.join(root, base), { withFileTypes: true }).flatMap((e) => {
        const rel = path.posix.join(base, e.name);
        if (e.isDirectory()) return base === '' && SKIP.has(e.name) ? [] : htmlFiles(rel);
        return e.name.endsWith('.html') ? [rel] : [];
    });
}
const pages = htmlFiles();
const scripts = fs.readdirSync(root).filter((f) => f.endsWith('.js'));

test('every page loads page-extras.js and then the self-hosted Umami script for both hosts', () => {
    assert.ok(pages.length > 300);
    for (const page of pages) {
        const html = read(page);
        const tag = html.match(/<script[^>]*src="https:\/\/stats\.mahoje\.dk\/s\.js"[^>]*>/);
        assert.ok(tag, `${page}: Umami-scriptet mangler`);
        assert.ok(tag[0].includes(`data-website-id="${WEBSITE_ID}"`), `${page}: forkert website-id`);
        assert.ok(tag[0].includes('data-domains="boulderlingo.com,boulder.holstjensen.nu"'), `${page}: data-domains skal dække begge værter`);
        assert.ok(tag[0].includes('data-before-send="umamiBeforeSend"'), `${page}: data-before-send mangler`);
        const extras = html.match(/<script[^>]*src="\/page-extras\.js\?v=[0-9a-f]+"[^>]*>/);
        assert.ok(extras, `${page}: page-extras.js mangler`);
        assert.ok(html.indexOf(extras[0]) < html.indexOf(tag[0]), `${page}: page-extras.js skal komme før s.js`);
        assert.ok(!html.includes('analytics.js'), `${page}: henviser stadig til analytics.js`);
    }
});

test('tracking goes through one guarded helper, so a blocked helper file cannot throw in the UI', () => {
    for (const file of [...scripts, ...pages]) {
        if (file === 'page-extras.js') continue;
        const text = read(file);
        assert.ok(!/function trackEvent/.test(text), `${file} har sin egen trackEvent`);
        const calls = text.match(/trackEvent\s*\(/g) || [];
        if (file === 'page-scripts.js') {
            assert.equal(calls.length, 1, 'page-scripts.js skal kalde trackEvent præcis ét sted');
            assert.match(text, /if \(window\.trackEvent\) window\.trackEvent\(/, 'kaldet i page-scripts.js er ikke beskyttet');
        } else {
            assert.equal(calls.length, 0, `${file} kalder trackEvent direkte i stedet for BL.track`);
        }
    }
});

// Every custom event may only carry values from a fixed set (no free text, no term names).
test('quiz and spaced repetition events only send enum values', () => {
    const ENUMS = {
        action: ['knew', 'again', 'start', 'complete', 'calculate', 'share'],
        unit: ['cm', 'in'],
        box: ['1', '2', '3', '4', '5'],
        lang: ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'],
        mode: ['practice', 'review', 'daily'],
        level: ['all', '1', '2', '3'],
        direction: ['term', 'meaning'],
        score_band: ['0-49', '50-79', '80-99', '100'],
        results: ['some', 'none'],
        page: ['flashcards', 'terms', 'gyms'],
        result: ['found', 'none', 'failed', 'denied']
    };
    // The literal objects passed to BL.track in the source may only use known keys and values.
    // `category` holds a category id or a gym discipline, both fixed lists from the data files.
    let checked = 0;
    for (const file of ['app.js', 'quiz.js', 'terms-page.js', 'gyms-page.js', 'grades-page.js', 'ape-index-page.js']) {
        const text = read(file);
        for (const m of text.matchAll(/BL\.track\('([^']+)', \{([^}]*)\}\)/g)) {
            checked++;
            const keys = [...m[2].matchAll(/(\w+):/g)].map((k) => k[1]);
            for (const key of keys) {
                assert.ok(key in ENUMS || key === 'category', `${file}: ${m[1]} sender ukendt felt "${key}"`);
            }
            assert.ok(!/term|query|url|name/.test(keys.join(',')), `${file}: ${m[1]} sender fritekst`);
            for (const literal of m[2].matchAll(/(\w+): '([^']*)'/g)) {
                if (literal[1] === 'category') continue;
                assert.ok(ENUMS[literal[1]].includes(literal[2]), `${file}: ${literal[1]}='${literal[2]}' er ikke en kendt værdi`);
            }
        }
    }
    assert.ok(checked >= 8, `kun ${checked} track-kald fundet – er mønsteret ændret?`);
});

// Run page-extras.js as a classic script in a sandbox with a tiny DOM stub.
function boot(extraWindow = {}) {
    const handlers = {};
    const location = { origin: 'https://boulderlingo.com', href: 'https://boulderlingo.com/terms.html', host: 'boulderlingo.com' };
    const window = { location, ...extraWindow };
    const sandbox = {
        window,
        location,
        document: { addEventListener: (type, fn) => (handlers[type] = fn) },
        URL,
        URLSearchParams,
        Date,
        setTimeout
    };
    vm.runInNewContext(read('page-extras.js'), sandbox);
    return { sandbox, window, handlers };
}

const clone = (value) => JSON.parse(JSON.stringify(value));

function link(href) {
    const a = { href };
    return { closest: (selector) => (selector === 'a[href]' ? a : null) };
}

test('trackEvent passes the event name and props to umami.track unchanged', () => {
    const calls = [];
    const { sandbox } = boot({ umami: { track: (...args) => calls.push(clone(args)) } });
    sandbox.trackEvent('Quiz', { action: 'start', category: 'grip', lang: 'en' });
    sandbox.trackEvent('Flashcards Done');
    assert.deepEqual(calls, [
        ['Quiz', { action: 'start', category: 'grip', lang: 'en' }],
        ['Flashcards Done', {}]
    ]);
});

test('trackEvent waits for the script and never throws', async () => {
    const { sandbox, window } = boot();
    assert.doesNotThrow(() => sandbox.trackEvent('Search', { page: 'terms', results: 'some' }));
    const received = [];
    window.umami = { track: (...args) => received.push(clone(args)) };
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual(received, [['Search', { page: 'terms', results: 'some' }]]);

    const broken = boot({ umami: { track: () => { throw new Error('boom'); } } });
    assert.doesNotThrow(() => broken.sandbox.trackEvent('Filter'));
});

test('outbound links are reported, internal links, mailto and right-clicks are not', () => {
    const calls = [];
    const { handlers } = boot({ umami: { track: (...args) => calls.push(clone(args)) } });
    handlers.click({ type: 'click', target: link('https://example.org/hal?lat=55.6&lon=12.5#map=19/55.6/12.5') });
    handlers.click({ type: 'click', target: link('https://boulderlingo.com/about.html') });
    handlers.click({ type: 'click', target: link('mailto:kontakt@example.org') });
    handlers.auxclick({ type: 'auxclick', button: 2, target: link('https://example.org/') });
    assert.deepEqual(calls, [['Outbound Link: Click', { url: 'https://example.org/hal' }]]);
});

function scrub(url, referrer, name) {
    const result = boot().window.umamiBeforeSend('event', { url, referrer, name });
    return result === false ? false : { url: result.url, referrer: result.referrer };
}

test('umamiBeforeSend strips the query string but keeps utm_* and ref', () => {
    assert.equal(scrub('/terms.html?category=grip&x=1').url, '/terms.html');
    assert.equal(scrub('/?utm_source=nyhedsbrev&token=hemmelig&REF=abc').url, '/?utm_source=nyhedsbrev&REF=abc');
});

test('umamiBeforeSend reduces referrers: external to origin and path, same site to the path', () => {
    assert.equal(scrub('/', 'https://example.org/side?token=hemmelig#x').referrer, 'https://example.org/side');
    assert.equal(scrub('/', '/gyms.html?soeg=x').referrer, '/gyms.html');
    assert.equal(scrub('/', 'https://boulderlingo.com/gyms.html?soeg=x').referrer, '/gyms.html');
    assert.equal(scrub('http://'), false);
    assert.equal(scrub('/', 'http://').referrer, undefined);
});

test('umamiBeforeSend counts the same cleaned path once in a row, but never named events', () => {
    const { window } = boot();
    const send = window.umamiBeforeSend;
    assert.ok(send('event', { url: '/gyms.html?filter=a' }));
    assert.equal(send('event', { url: '/gyms.html?filter=b' }), false);
    assert.ok(send('event', { url: '/about.html' }));
    assert.ok(send('event', { url: '/about.html', name: 'Filter' }));
});

// page-scripts.js exposes BL.pickLanguage: which language (if any) to suggest. Never redirects by itself.
function pickLanguage() {
    const window = { matchMedia: null, addEventListener() {} };
    const sandbox = {
        window,
        document: { readyState: 'loading', addEventListener() {}, getElementById: () => null, documentElement: { getAttribute: () => 'en', setAttribute() {}, classList: { add() {} } } },
        navigator: {},
        location: { protocol: 'https:', hostname: 'boulderlingo.com', href: 'https://boulderlingo.com/' },
        localStorage: { getItem: () => null, setItem() {} },
        URL
    };
    vm.runInNewContext(read('page-scripts.js'), sandbox);
    return window.BL.pickLanguage;
}

test('the language suggestion picks the first supported browser language that differs from the page', () => {
    const pick = pickLanguage();
    const all = ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'];
    assert.equal(pick(['de-AT', 'en'], 'en', all), 'de');
    assert.equal(pick(['fr-CA'], 'sv', all), 'fr');
    assert.equal(pick(['pl-PL', 'nl-BE', 'en'], 'en', all), 'nl', 'springer over sprog, sitet ikke har');
    assert.equal(pick(['nb-NO'], 'en', all), 'da', 'norsk får dansk');
    assert.equal(pick(['en-GB', 'de'], 'en', all), null, 'læser allerede et foretrukket sprog');
    assert.equal(pick(['de'], 'en', ['en', 'da']), null, 'kun sprog, siden faktisk findes på');
    assert.equal(pick([''], 'en', all), null);
    assert.equal(pick(['pt-BR', 'ja'], 'de', all), null);
});

test('no page script redirects by language on its own', () => {
    const text = read('page-scripts.js');
    assert.ok(!/location\.(href|assign|replace)\s*[=(]/.test(text.replace(/location\.href\)/g, '')), 'page-scripts.js må ikke omdirigere');
});
