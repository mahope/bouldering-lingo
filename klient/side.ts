/** Koden på alle sider. Siden kan læses og bruges uden den. */
import { initFinder } from './liste.ts';
import { initCategories } from './ord.ts';
import { initLanguage } from './sprog.ts';
import { initStatistics } from './statistik.ts';
import { initMenu, initTheme } from './top.ts';
import { initOffline } from './offline.ts';

// Statistikken først: Umami-scriptet kommer lige efter og skal kunne finde rensningen af adresser.
for (const init of [initStatistics, initTheme, initMenu, initLanguage, initFinder, initCategories, initOffline]) {
    try { init(); } catch (e) { console.error(e); }
}
