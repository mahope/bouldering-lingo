/**
 * Service workeren gør siden brugbar uden net. `generator/kerne/drift.blood` sætter de tre konstanter foran filen.
 *
 * Sider hentes fra nettet først, så nyt indhold ses med det samme, og hver side, man besøger, gemmes til næste gang uden
 * net. Uden net og uden en gemt side vises forsiden på samme sprog. Resten hentes fra lageret først. Stil og kode får en
 * ny adresse (`?v=…`), når de ændrer sig. Skrift, ikoner og manifester beholder deres, så dér er det det nye lager, der
 * henter dem igen.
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

/** Adressen uden det efter `#`. Et delt link til ape index har højde og armspænd dér, og de må ikke ende i lageret. */
const bare = (url: string): string => url.split('#', 1)[0] ?? url;

async function install(): Promise<void> {
    const cache = await caches.open(CACHE);
    // Uden om browserens eget lager: skriften og ikonerne har faste adresser og må gemmes dér i 30 dage.
    await cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' })));
    // Siden, man kom ind på, blev hentet, før service workeren fandtes.
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.allSettled(open.map(async ({ url }) => {
        const response = await fetch(bare(url));
        if (response.ok) await cache.put(bare(url), response);
    }));
    await self.skipWaiting();
}
async function activate(): Promise<void> {
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
}
self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));

/**
 * Henter og gemmer. Svaret venter ikke på lageret, men browseren gør, og et fuldt lager må ikke koste svaret.
 *
 * Et svar fra `fetch` husker den adresse, det blev hentet fra, med det efter `#`, og Chromium skriver den på disken, selv om
 * nøglen er uden. Et nyt svar med det samme indhold har ingen adresse. Et omdirigeret svar mister også mærket om det, så det
 * kan vises igen uden net: en sidevisning afviser et svar, der er mærket som omdirigeret.
 */
async function load(cache: Cache, event: FetchEvent): Promise<Response> {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(cache.put(bare(event.request.url), new Response(response.clone().body, response)).catch(() => undefined));
    // Firefox bliver aldrig færdig med en fil, der er omdirigeret undervejs, når den kommer herfra. Det gamle sites kode er
    // sendt videre til den nye, og en side, der var åben under skiftet, kan stadig bede om den.
    return response.redirected ? new Response(response.body, response) : response;
}
async function networkFirst(event: FetchEvent): Promise<Response> {
    const { request } = event;
    const cache = await caches.open(CACHE);
    try { return await load(cache, event); } catch {
        const saved = await cache.match(request, { ignoreSearch: true });
        if (saved) return saved;
        const { pathname } = new URL(request.url);
        const folder = Object.keys(HOMES).find((p) => p !== '/' && pathname.startsWith(p)) ?? '/';
        return (await cache.match(HOMES[folder] ?? '/')) ?? Response.error();
    }
}
async function cacheFirst(event: FetchEvent): Promise<Response> {
    const cache = await caches.open(CACHE);
    return (await cache.match(event.request)) ?? load(cache, event);
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    // Kortets billeder og statistikken går lige til nettet.
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    event.respondWith(request.mode === 'navigate' ? networkFirst(event) : cacheFirst(event));
});
