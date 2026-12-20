const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const WEBSITE_ID = 'b8fa3d63-c118-4879-a6fe-437dc6c82614';
const pages = fs.readdirSync(root).filter((file) => file.endsWith('.html'));

test('there are 9 pages and every one loads page-extras.js and then the self-hosted Umami script', () => {
    assert.equal(pages.length, 9);
    for (const page of pages) {
        const html = read(page);
        const tag = html.match(/<script[^>]*src="https:\/\/stats\.mahoje\.dk\/s\.js"[^>]*>/);
        assert.ok(tag, `${page}: Umami-scriptet mangler`);
        assert.ok(tag[0].includes(`data-website-id="${WEBSITE_ID}"`), `${page}: forkert website-id`);
        assert.ok(tag[0].includes('data-domains="boulder.holstjensen.nu"'), `${page}: data-domains mangler`);
        assert.ok(tag[0].includes('data-before-send="umamiBeforeSend"'), `${page}: data-before-send mangler`);
        const extras = html.match(/<script[^>]*src="page-extras\.js\?v=\d+"[^>]*>/);
        assert.ok(extras, `${page}: page-extras.js mangler`);
        assert.ok(html.indexOf(extras[0]) < html.indexOf(tag[0]), `${page}: page-extras.js skal komme før s.js`);
        assert.ok(!html.includes('analytics.js'), `${page}: henviser stadig til analytics.js`);
        const scriptHosts = [...html.matchAll(/<script[^>]*src="https?:\/\/([^/"]+)/g)].map((m) => m[1]);
        assert.ok(!scriptHosts.some((host) => host.startsWith('analytics.')), `${page}: gammelt analytics-script`);
    }
});

test('every call site is guarded, so a blocked helper file cannot throw in the UI', () => {
    for (const file of [...pages, 'app.js']) {
        const text = read(file);
        assert.ok(!/function trackEvent/.test(text), `${file} har sin egen trackEvent`);
        const unguarded = text.match(/trackEvent\s*\(/g) || [];
        assert.equal(unguarded.length, 0, `${file} har uguardede trackEvent-kald`);
    }
    assert.ok(read('app.js').includes('window.trackEvent?.('), 'app.js bruger ikke trackEvent');
});

// Kør page-extras.js som en klassisk script i en sandbox med et lille DOM-stub.
function boot(extraWindow = {}) {
    const handlers = {};
    const location = { origin: 'https://boulder.holstjensen.nu', href: 'https://boulder.holstjensen.nu/termer.html', host: 'boulder.holstjensen.nu' };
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

// Objekter fra vm-konteksten har en anden prototype: sammenlign som ren JSON.
const clone = (value) => JSON.parse(JSON.stringify(value));

function link(href) {
    const a = { href };
    return { closest: (selector) => (selector === 'a[href]' ? a : null) };
}

test('trackEvent passes the event name and props to umami.track unchanged', () => {
    const calls = [];
    const { sandbox } = boot({ umami: { track: (...args) => calls.push(clone(args)) } });
    sandbox.trackEvent('Flashcard', { action: 'knew', term: 'crimp' });
    sandbox.trackEvent('Session Complete');
    assert.deepEqual(calls, [
        ['Flashcard', { action: 'knew', term: 'crimp' }],
        ['Session Complete', {}]
    ]);
});

test('trackEvent waits for the script and never throws', async () => {
    const { sandbox, window } = boot();
    assert.doesNotThrow(() => sandbox.trackEvent('Search', { query: 'x', page: 'termer' }));
    const received = [];
    window.umami = { track: (...args) => received.push(clone(args)) };
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual(received, [['Search', { query: 'x', page: 'termer' }]]);

    const broken = boot({
        umami: {
            track: () => {
                throw new Error('boom');
            }
        }
    });
    assert.doesNotThrow(() => broken.sandbox.trackEvent('Filter'));
});

test('outbound links are reported, internal links, mailto and right-clicks are not', () => {
    const calls = [];
    const { handlers } = boot({ umami: { track: (...args) => calls.push(clone(args)) } });
    handlers.click({ type: 'click', target: link('https://example.org/hal') });
    handlers.click({ type: 'click', target: link('https://boulder.holstjensen.nu/om.html') });
    handlers.click({ type: 'click', target: link('mailto:kontakt@example.org') });
    handlers.auxclick({ type: 'auxclick', button: 2, target: link('https://example.org/') });
    assert.deepEqual(calls, [['Outbound Link: Click', { url: 'https://example.org/hal' }]]);
});

// Ny sandbox pr. kald: funktionen husker den sidste sti, den har set.
function scrub(url, referrer, name) {
    const result = boot().window.umamiBeforeSend('event', { url, referrer, name });
    return result === false ? false : { url: result.url, referrer: result.referrer };
}

test('umamiBeforeSend strips the query string but keeps utm_* and ref', () => {
    assert.equal(scrub('/termer.html?token=hemmelig&x=1').url, '/termer.html');
    assert.equal(scrub('/?utm_source=nyhedsbrev&token=hemmelig&REF=abc').url, '/?utm_source=nyhedsbrev&REF=abc');
});

test('umamiBeforeSend reduces referrers: external to origin and path, same site to the path', () => {
    assert.equal(scrub('/', 'https://example.org/side?token=hemmelig#x').referrer, 'https://example.org/side');
    assert.equal(scrub('/', '/haller.html?soeg=x').referrer, '/haller.html');
    assert.equal(scrub('/', 'https://boulder.holstjensen.nu/haller.html?soeg=x').referrer, '/haller.html');
    assert.equal(scrub('http://'), false);
    assert.equal(scrub('/', 'http://').referrer, undefined);
});

test('umamiBeforeSend counts the same cleaned path once in a row, but never named events', () => {
    const { window } = boot();
    const send = window.umamiBeforeSend;
    assert.ok(send('event', { url: '/haller.html?filter=a' }));
    assert.equal(send('event', { url: '/haller.html?filter=b' }), false);
    assert.ok(send('event', { url: '/om.html' }));
    assert.ok(send('event', { url: '/om.html', name: 'Filter' }));
});
