const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const WEBSITE_ID = 'b8fa3d63-c118-4879-a6fe-437dc6c82614';
const pages = fs.readdirSync(root).filter((file) => file.endsWith('.html'));

test('there are 9 pages and every one loads the self-hosted Umami script and analytics.js', () => {
    assert.equal(pages.length, 9);
    for (const page of pages) {
        const html = read(page);
        const tag = html.match(/<script[^>]*src="https:\/\/stats\.mahoje\.dk\/s\.js"[^>]*>/);
        assert.ok(tag, `${page}: Umami-scriptet mangler`);
        assert.ok(tag[0].includes(`data-website-id="${WEBSITE_ID}"`), `${page}: forkert website-id`);
        assert.ok(tag[0].includes('data-domains="boulder.holstjensen.nu"'), `${page}: data-domains mangler`);
        assert.ok(/<script[^>]*src="analytics\.js\?v=\d+"/.test(html), `${page}: analytics.js mangler`);
        const scriptHosts = [...html.matchAll(/<script[^>]*src="https?:\/\/([^/"]+)/g)].map((m) => m[1]);
        assert.ok(!scriptHosts.some((host) => host.startsWith('analytics.')), `${page}: gammelt analytics-script`);
    }
});

test('no page defines its own trackEvent any more', () => {
    for (const file of [...pages, 'app.js']) {
        assert.ok(!/function trackEvent/.test(read(file)), `${file} har sin egen trackEvent`);
    }
});

// Kør analytics.js som en klassisk script i en sandbox med et lille DOM-stub.
function boot(extraWindow = {}) {
    const handlers = {};
    const window = { location: { href: 'https://boulder.holstjensen.nu/termer.html', host: 'boulder.holstjensen.nu' }, ...extraWindow };
    const sandbox = {
        window,
        document: { addEventListener: (type, fn) => (handlers[type] = fn) },
        URL,
        Date,
        setTimeout
    };
    vm.runInNewContext(read('analytics.js'), sandbox);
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
