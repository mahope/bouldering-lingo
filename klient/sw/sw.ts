/**
 * Service workeren gør siden brugbar uden net. `generator/kerne/drift.blood` sætter de tre konstanter foran filen.
 *
 * Sider hentes fra nettet først, så nyt indhold ses med det samme, og hver side, man besøger, gemmes til næste gang uden
 * net. Uden net og uden en gemt side vises forsiden på samme sprog. Resten hentes fra lageret først, for en ny fil får altid
 * en ny adresse (`?v=…`).
 */
/** En hash af alt det, der gemmes, så en ændring af siden giver et nyt lager. */
declare const VERSION: string;
/** Det, der hentes ved installationen. */
declare const CORE: string[];
/** Sprogets mappe og dets forside: `{"/": "/", "/da/": "/da/"}`. */
declare const HOMES: Record<string, string>;
declare const self: ServiceWorkerGlobalScope;
export {};

// Det gamle site brugte det samme navn, så dets lager bliver ryddet væk.
const PREFIX = 'bouldering-lingo-';
const CACHE = PREFIX + VERSION;

async function install(): Promise<void> {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
}
async function activate(): Promise<void> {
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
}
self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));

/** Henter og gemmer. Et fuldt lager må ikke koste svaret. */
async function load(cache: Cache, request: Request): Promise<Response> {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone()).catch(() => undefined);
    return response;
}
async function networkFirst(request: Request): Promise<Response> {
    const cache = await caches.open(CACHE);
    try { return await load(cache, request); } catch {
        const saved = await cache.match(request, { ignoreSearch: true });
        if (saved) return saved;
        const { pathname } = new URL(request.url);
        const folder = Object.keys(HOMES).find((p) => p !== '/' && pathname.startsWith(p)) ?? '/';
        return (await cache.match(HOMES[folder] ?? '/')) ?? Response.error();
    }
}
async function cacheFirst(request: Request): Promise<Response> {
    const cache = await caches.open(CACHE);
    return (await cache.match(request)) ?? load(cache, request);
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    // Kortets billeder og statistikken går lige til nettet.
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    event.respondWith(request.mode === 'navigate' ? networkFirst(request) : cacheFirst(request));
});
