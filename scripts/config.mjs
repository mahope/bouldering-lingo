// The single source of every absolute URL on the site.
// Change SITE_URL here (or set the SITE_URL environment variable for one build) and run
// `node scripts/build.mjs`: canonical, og:url, og:image, hreflang, JSON-LD, sitemap.xml, robots.txt,
// CNAME and the manifests are all written from this value. tests/site.test.js fails if any other
// host sneaks into those places.
export const SITE_URL = (process.env.SITE_URL || 'https://boulderlingo.com').replace(/\/+$/, '');
export const SITE_HOST = new URL(SITE_URL).host;

// Old host that still serves the site (nginx answers on both). Canonical always points to SITE_URL.
export const LEGACY_HOSTS = ['boulder.holstjensen.nu'];

export const SITE_NAME = 'Bouldering Lingo';
export const AUTHOR = { name: 'Mads Holst Jensen', url: 'https://mahoje.dk' };

// Self-hosted, cookie-free Umami. data-domains limits tracking to the real hosts (not localhost).
export const UMAMI = {
    src: 'https://stats.mahoje.dk/s.js',
    websiteId: 'b8fa3d63-c118-4879-a6fe-437dc6c82614',
    domains: [SITE_HOST, ...LEGACY_HOSTS]
};

// English lives at the root (international default, x-default); every other language under /<lang>/.
// quote: [open, close] marks for examples in that language's typography.
export const LANGS = ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'];
export const DEFAULT_LANG = 'en';
export const LANG_META = {
    en: { prefix: '', ogLocale: 'en_US', name: 'English', short: 'EN', quote: ['“', '”'] },
    da: { prefix: '/da', ogLocale: 'da_DK', name: 'Dansk', short: 'DA', quote: ['»', '«'] },
    de: { prefix: '/de', ogLocale: 'de_DE', name: 'Deutsch', short: 'DE', quote: ['„', '“'] },
    fr: { prefix: '/fr', ogLocale: 'fr_FR', name: 'Français', short: 'FR', quote: ['« ', ' »'] },
    es: { prefix: '/es', ogLocale: 'es_ES', name: 'Español', short: 'ES', quote: ['«', '»'] },
    it: { prefix: '/it', ogLocale: 'it_IT', name: 'Italiano', short: 'IT', quote: ['«', '»'] },
    nl: { prefix: '/nl', ogLocale: 'nl_NL', name: 'Nederlands', short: 'NL', quote: ['‘', '’'] },
    sv: { prefix: '/sv', ogLocale: 'sv_SE', name: 'Svenska', short: 'SV', quote: ['”', '”'] }
};

export const THEME_COLORS = { light: '#f6f7f4', dark: '#0d0f0e' };
