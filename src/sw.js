// Bouldering Lingo service worker (template). scripts/build.mjs fills in the cache version and file lists.
// Pages: network first, so new content shows up straight away, with the cached copy as offline fallback.
// Assets (with ?v=<hash>): cache first, because a new file always gets a new URL.
'use strict';

const CACHE = 'bouldering-lingo-__CACHE_VERSION__';
const CORE = __CORE__;
const PAGES = __PAGES__;

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(CORE);
        // Term pages: cache them too, but a single failed page must not block the install.
        for (let i = 0; i < PAGES.length; i += 20) {
            await Promise.all(PAGES.slice(i, i + 20).map((url) => cache.add(url).catch(() => {})));
        }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key.startsWith('bouldering-lingo-') && key !== CACHE).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

async function networkFirst(request) {
    const cache = await caches.open(CACHE);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
    } catch (err) {
        const url = new URL(request.url);
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        return (await cache.match(url.pathname.startsWith('/da/') ? '/da/' : '/')) || Response.error();
    }
}

async function cacheFirst(request) {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return; // map tiles and statistics go straight to the network
    if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request));
    } else {
        event.respondWith(cacheFirst(request));
    }
});
