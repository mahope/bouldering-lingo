import { readContent } from './lib/indhold.mjs';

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

// Languages, from indhold/sprog.json. English lives at the root (international default, x-default); every other language
// under /<lang>/. LANG_META: { <lang>: { prefix, ogLocale, name, short, quote: [open, close], inCountry } }.
const { default: defaultLang, languages } = readContent('sprog.json');
export const LANGS = languages.map((l) => l.code);
export const DEFAULT_LANG = defaultLang;
export const LANG_META = Object.fromEntries(languages.map(({ code, ...meta }) => [code, meta]));

export const THEME_COLORS = { light: '#f6f7f4', dark: '#0d0f0e' };
