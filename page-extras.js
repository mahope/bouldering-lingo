// ===== Besøgsstatistik: Umami (selvhostet på https://stats.mahoje.dk) =====
// Filen har med vilje et neutralt navn: adblockere blokerer ofte "analytics.js". Alle kald
// går via window.trackEvent?.(...), så siden virker, selv hvis filen eller Umami blokeres.

// Umami gemmer hele query-strengen, men den tidligere statistik gemte kun stien. Kun utm_* og ref
// beholdes, og referrer reduceres til en sti (samme site, hvor den kommer som relativ sti med
// query) eller origin + sti. Umami sender også en sidevisning ved hver replaceState, så samme
// rensede sti tælles kun én gang i træk. Filen indlæses før s.js (begge defer, i rækkefølge).
(function () {
    var last = null;
    window.umamiBeforeSend = function (type, payload) {
        try {
            var u = new URL(payload.url, location.origin), keep = new URLSearchParams();
            u.searchParams.forEach(function (v, k) { if (/^utm_/i.test(k) || k.toLowerCase() === 'ref') keep.set(k, v); });
            var q = keep.toString();
            payload.url = u.pathname + (q ? '?' + q : '');
        } catch (e) { return false; }
        if (payload.referrer) {
            try {
                var r = new URL(payload.referrer, location.origin);
                payload.referrer = r.origin === location.origin ? r.pathname : r.origin + r.pathname;
            } catch (e) { delete payload.referrer; }
        }
        if (!payload.name) { if (payload.url === last) return false; last = payload.url; }
        return payload;
    };
})();

// Custom events: window.trackEvent?.(name, props). Umami har ingen kø før scriptet er indlæst,
// så et for tidligt kald prøves igen i op til 15 sekunder. Funktionen kaster aldrig.
function trackEvent(name, props = {}) {
    var start = Date.now();
    (function attempt() {
        try {
            if (window.umami && typeof window.umami.track === 'function') {
                window.umami.track(name, props);
                return;
            }
            if (Date.now() - start < 15000) setTimeout(attempt, 250);
        } catch (e) {
            // Statistik må aldrig vælte siden
        }
    })();
}

// Udgående links: "Outbound Link: Click" med url, som det gamle script gjorde.
(function () {
    function onClick(event) {
        try {
            // Kun midterknappen tæller for auxclick (ikke højreklik).
            if (event.type === 'auxclick' && event.button !== 1) return;
            var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
            if (!link) return;
            var url = new URL(link.href, window.location.href);
            if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
            if (url.host !== window.location.host) {
                // Uden query og hash: OpenStreetMap-links har hallens koordinater dér.
                trackEvent('Outbound Link: Click', { url: url.origin + url.pathname });
            }
        } catch (e) {
            // Statistik må aldrig vælte siden
        }
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);
})();
