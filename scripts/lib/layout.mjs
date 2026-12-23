// Shared page shell: <head> with meta/hreflang/OG/JSON-LD, header with navigation and language switch, footer.
import { SITE_NAME, UMAMI, THEME_COLORS, LANG_META, LANGS, DEFAULT_LANG, AUTHOR } from '../config.mjs';
import { UI, t } from './i18n.mjs';
import { PAGES, pageUrl, abs, esc, asset, otherLangs } from './site.mjs';

const NAV = ['home', 'quiz', 'terms', 'gyms', 'grades', 'guide'];
const FOOTER = ['home', 'quiz', 'terms', 'categories', 'beginners', 'gyms', 'grades', 'ape-index', 'what', 'guide', 'about'];

// Sets the saved theme and the `js` class before first paint (no flash of the wrong theme).
export const THEME_BOOT = "(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('bouldering-lingo-theme');if(t==='dark'||t==='light')d.setAttribute('data-theme',t)}catch(e){}})();";

const LOGO = '<svg class="logo-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="currentColor"/><circle cx="10" cy="22" r="3.2" fill="var(--logo-dot)"/><circle cx="17" cy="14" r="2.6" fill="var(--logo-dot)"/><circle cx="23.5" cy="8.5" r="2.2" fill="var(--logo-dot)"/></svg>';

// Moon shown in light mode (switch to dark), sun shown in dark mode.
const THEME_ICONS = '<svg class="icon-moon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z"/></svg>'
    + '<svg class="icon-sun" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g></svg>';

/**
 * page: {
 *   id, lang, path (url path), alternates: { <lang>: url path } for every language in LANGS, title, description,
 *   main (html), ogType, jsonLd (array of objects), scripts (array of url paths), styles (array of url paths),
 *   clientData (object embedded as JSON), noindex, active (nav id),
 *   indexLangs: the languages whose version of this page is indexed (default: all, or none with noindex)
 * }
 */
// JSON inside a <script> element: "<" could close the element (OSM names are user-edited), and U+2028/2029 are
// line terminators in older JS parsers. Escaping keeps the JSON value identical.
const scriptJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// [hreflang code, language] for the indexed versions of a page: only pages that are indexed themselves, x-default only
// when the English one is, and nothing at all for a page with a single indexed version.
export function hreflangLangs(indexLangs) {
    if (indexLangs.length < 2) return [];
    return [...indexLangs.map((l) => [l, l]), ...(indexLangs.includes(DEFAULT_LANG) ? [['x-default', DEFAULT_LANG]] : [])];
}

export function renderPage(page) {
    const { lang } = page;
    const ui = UI[lang];
    const canonical = abs(page.path);
    const alt = page.alternates;
    const ogImage = abs(`/images/og-${lang}.png`);

    const indexLangs = page.indexLangs ?? (page.noindex ? [] : LANGS);
    const noindex = !indexLangs.includes(lang);
    const hreflang = noindex
        ? ''
        : hreflangLangs(indexLangs).map(([code, l]) => `<link rel="alternate" hreflang="${code}" href="${abs(alt[l])}">`).join('\n    ');
    const ogAlternates = otherLangs(lang).map((l) => `<meta property="og:locale:alternate" content="${LANG_META[l].ogLocale}">`).join('\n    ');

    const jsonLd = (page.jsonLd || []).length
        ? `<script type="application/ld+json">${scriptJson(page.jsonLd.length === 1 ? { '@context': 'https://schema.org', ...page.jsonLd[0] } : { '@context': 'https://schema.org', '@graph': page.jsonLd })}</script>`
        : '';

    const clientData = page.clientData
        ? `<script type="application/json" id="page-data">${scriptJson(page.clientData)}</script>`
        : '';

    // Strings for the language suggestion banner, each in its own language (small, one copy per page).
    const langData = `<script type="application/json" id="lang-data">${scriptJson(Object.fromEntries(LANGS.map((l) => [l, UI[l].self])))}</script>`;

    const navItems = NAV.map((id) => {
        const current = page.active === id ? ' aria-current="page"' : '';
        return `<li><a href="${pageUrl(id, lang)}"${current}>${esc(ui.nav[id])}</a></li>`;
    }).join('');

    const footerItems = FOOTER.map((id) => {
        const label = (ui.navLong && ui.navLong[id]) || ui.nav[id];
        return `<li><a href="${pageUrl(id, lang)}">${esc(label)}</a></li>`;
    }).join('');

    const styles = ['/styles.css', ...(page.styles || [])].map((s) => `<link rel="stylesheet" href="${asset(s)}">`).join('\n    ');
    const scripts = ['/page-scripts.js', ...(page.scripts || [])].map((s) => `<script defer src="${asset(s)}"></script>`).join('\n');

    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>${esc(page.title)}</title>
    <meta name="description" content="${esc(page.description)}">
    ${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}${hreflang && `\n    ${hreflang}`}
    <meta property="og:type" content="${page.ogType || 'website'}">
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:title" content="${esc(page.ogTitle || page.title)}">
    <meta property="og:description" content="${esc(page.description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:locale" content="${LANG_META[lang].ogLocale}">
    ${ogAlternates}
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${esc(SITE_NAME)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="theme-color" content="${THEME_COLORS.light}" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="${THEME_COLORS.dark}" media="(prefers-color-scheme: dark)">
    <meta name="color-scheme" content="light dark">
    <link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="/images/favicon-32x32.png" sizes="32x32" type="image/png">
    <link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
    <link rel="manifest" href="${manifestUrl(lang)}">
    <script>${THEME_BOOT}</script>
    ${styles}${jsonLd && `\n    ${jsonLd}`}
    <script defer src="${asset('/page-extras.js')}"></script>
    <script defer src="${UMAMI.src}" data-website-id="${UMAMI.websiteId}" data-domains="${UMAMI.domains.join(',')}" data-before-send="umamiBeforeSend"${page.excludeHash ? ' data-exclude-hash="true"' : ''}></script>
</head>
<body data-page="${page.id}">
<a class="skip-link" href="#main">${esc(ui.skip)}</a>
<header class="site-header">
    <div class="header-inner">
        <a class="logo" href="${pageUrl('home', lang)}">${LOGO}<span>${SITE_NAME}</span></a>
        <nav class="main-nav" aria-label="${esc(ui.mainNav)}">
            <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-links" hidden><span class="nav-toggle-bars" aria-hidden="true"></span><span class="visually-hidden">${esc(ui.openMenu)}</span></button>
            <ul class="nav-links" id="nav-links">${navItems}</ul>
        </nav>
        <div class="header-tools">
            ${langMenu(lang, alt, 'header')}
            <button class="theme-toggle" type="button" aria-pressed="false" hidden>${THEME_ICONS}<span class="visually-hidden">${esc(ui.darkTheme)}</span></button>
        </div>
    </div>
</header>
<main id="main" tabindex="-1">
${page.main}
</main>
<footer class="site-footer">
    <div class="footer-inner">
        <p class="footer-brand">${LOGO}<span><strong>${SITE_NAME}</strong><br>${esc(ui.tagline)}</span></p>
        <nav aria-label="${esc(ui.footerNav)}"><ul class="footer-links">${footerItems}</ul></nav>
        <nav class="footer-langs" aria-label="${esc(ui.langMenu)}"><ul>${langLinks(lang, alt)}</ul></nav>
        <p class="footer-credit">${esc(ui.madeBy)} <a href="${AUTHOR.url}">Mahope</a></p>
    </div>
</footer>
${langData}
${clientData}
${scripts}
</body>
</html>
`;
}

export function manifestUrl(lang) {
    return lang === DEFAULT_LANG ? '/manifest.webmanifest' : `${LANG_META[lang].prefix}/manifest.webmanifest`;
}

const GLOBE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></g></svg>';

// Links to this page in every language. The current language is marked, the others carry hreflang + lang.
function langLinks(lang, alt) {
    return LANGS.map((l) => l === lang
        ? `<li><a href="${alt[l]}" lang="${l}" aria-current="true">${esc(LANG_META[l].name)}</a></li>`
        : `<li><a href="${alt[l]}" hreflang="${l}" lang="${l}">${esc(LANG_META[l].name)}</a></li>`).join('');
}

// Language picker: a <details> disclosure, so it works without JavaScript and without inline script or style.
function langMenu(lang, alt) {
    const ui = UI[lang];
    return `<details class="lang-menu"><summary class="lang-switch">${GLOBE}<span aria-hidden="true">${LANG_META[lang].short}</span><span class="visually-hidden">${esc(ui.langMenu)}: ${esc(LANG_META[lang].name)}</span></summary><ul class="lang-menu-list">${langLinks(lang, alt)}</ul></details>`;
}

export { PAGES };
