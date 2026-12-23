import { readContent } from './lib/indhold.mjs';

const site = readContent('site.json');

// Every absolute URL on the site comes from "url" in indhold/site.json. The tests read it here.
export const SITE_URL = site.url;
export const SITE_HOST = new URL(SITE_URL).host;

// Old host that still serves the site (nginx answers on both). Canonical always points to SITE_URL.
export const LEGACY_HOSTS = site.legacyHosts;

// Languages, from indhold/sprog.json. English lives at the root (international default, x-default); every other language
// under /<lang>/. LANG_META: { <lang>: { prefix, ogLocale, name, short, quote: [open, close], inCountry } }.
const { languages } = readContent('sprog.json');
export const LANGS = languages.map((l) => l.code);
export const LANG_META = Object.fromEntries(languages.map(({ code, ...meta }) => [code, meta]));
