/** Service workeren, som gør siden brugbar uden net. Den kommer først, når siden er hentet, så den ikke tager båndbredden. */
export function initOffline(): void {
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || local)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((e: unknown) => console.warn('Service worker:', e));
    });
}
