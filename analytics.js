// ===== Umami Analytics Helper (selvhostet på https://stats.mahoje.dk) =====
// Umami tæller selv sidevisninger. Custom events sendes med trackEvent(name, props).
// Umami har ingen kø før scriptet er indlæst, så et for tidligt kald prøves igen i op til
// 15 sekunder. Funktionen kaster aldrig.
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
                trackEvent('Outbound Link: Click', { url: url.href });
            }
        } catch (e) {
            // Statistik må aldrig vælte siden
        }
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);
})();
