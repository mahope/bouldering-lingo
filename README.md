# Bouldering Lingo

Climbing terms explained for beginners, in eight languages: flashcards with spaced repetition, a quiz,
one page per term, guides to grades and getting started, and a map of climbing gyms.

Live: <https://boulderlingo.com> (the old host <https://boulder.holstjensen.nu> serves the same site; canonical
URLs point to boulderlingo.com).

- 163 terms in 7 categories, each with a definition and an example "as heard in the gym" in every language
- Flashcards with Leitner spaced repetition, a four-option quiz and progress per category (all in `localStorage`)
- Works offline and installs as an app (service worker + web app manifest)
- Plain HTML, CSS and JavaScript. No framework, and no build step is needed to *serve* the site

## Languages and URLs

Eight languages: English at `/`, every other language under its own prefix (`/da/`, `/de/`, `/fr/`, `/es/`,
`/it/`, `/nl/`, `/sv/`). Each language has its own slugs, so every language ranks for its own words.

| Language | Home | Terms list | One term | Gyms |
|----------|------|------------|----------|------|
| English (`en`) | `/` | `/terms.html` | `/terms/<slug>.html` | `/gyms.html` |
| Danish (`da`) | `/da/` | `/da/termer.html` | `/da/termer/<slug>.html` | `/da/haller.html` |
| German (`de`) | `/de/` | `/de/begriffe.html` | `/de/begriffe/<slug>.html` | `/de/kletterhallen.html` |
| French (`fr`) | `/fr/` | `/fr/termes.html` | `/fr/termes/<slug>.html` | `/fr/salles-escalade.html` |
| Spanish (`es`) | `/es/` | `/es/terminos.html` | `/es/terminos/<slug>.html` | `/es/rocodromos.html` |
| Italian (`it`) | `/it/` | `/it/termini.html` | `/it/termini/<slug>.html` | `/it/palestre.html` |
| Dutch (`nl`) | `/nl/` | `/nl/termen.html` | `/nl/termen/<slug>.html` | `/nl/klimhallen.html` |
| Swedish (`sv`) | `/sv/` | `/sv/termer.html` | `/sv/termer/<slug>.html` | `/sv/klatterhallar.html` |

All page paths are defined in one place, `PAGE_SLUGS` and `TERM_DIR` in `scripts/lib/site.mjs`. Term slugs come from
the term name in each language (`slugify(text, lang)`, with German ä/ö/ü/ß → ae/oe/ue/ss and Swedish å/ä/ö → a/a/o).

Why English at the root: the domain is international (`.com`), most searches for climbing terms are in English,
and `x-default` should point to the version most visitors can read. Every page has `hreflang` links for all eight
languages plus `x-default`, the right `lang` attribute, translated meta, Open Graph (`og:locale` + seven
`og:locale:alternate`) and JSON-LD. The language picker in the header is a `<details>` menu (works without
JavaScript); the footer lists the same links. Visitors whose browser prefers another of the site's languages get a
one-time suggestion banner, written in the suggested language (no automatic redirects; the choice is remembered in
`localStorage`). Norwegian browsers are offered Danish.

### Adding or changing a language

1. Add the code to `LANGS` and `LANG_META` (prefix, `og:locale`, native name, quote marks) in `scripts/config.mjs`,
   and its slugs to `PAGE_SLUGS`/`TERM_DIR` in `scripts/lib/site.mjs` (and the literal list in `tests/data.test.js`).
2. `content/terms/<lang>.json`: `{ "categories": { <id>: { name, description } }, "terms": { <id>: { term, definition, example } } }`
   for every category and term in `data.js` (English and Danish live in `data.js` itself).
3. `src/pages/<id>.<lang>.html` for every article, with the same HTML and `{{placeholders}}` as English.
4. `scripts/lib/i18n/<lang>.mjs` with exactly the keys of `en.mjs`, and import it in `scripts/lib/i18n.mjs`.
5. `node scripts/check-translation.mjs <lang>` checks 2 and 3 in detail (missing terms, slug collisions, HTML structure,
   placeholders); `npm test` fails if any term, category, UI key or page is missing in any language.

Terminology choices per language are documented in `docs/oversaettelse/<lang>.md`.

The old Danish URLs (`/termer.html`, `/haller.html`, …) redirect with 301 to their new `/da/` addresses (nginx).

## How the site is built

The HTML is **generated and committed**. Edit the sources, run the build, commit both.

```bash
node scripts/build.mjs          # write all generated files
node scripts/build.mjs --check  # exit 1 if anything generated is missing or out of date (CI runs this)
npm test                        # node --test, no dependencies needed
```

Sources:

| File | What |
|------|------|
| `scripts/config.mjs` | `SITE_URL`, legacy hosts, Umami settings, languages |
| `data.js` | All terms and categories: ids, relations and the English + Danish text |
| `content/terms/<lang>.json` | Terms and categories in German, French, Spanish, Italian, Dutch and Swedish |
| `gyms.js` | Climbing gyms (see "Gym data") |
| `src/pages/<id>.<lang>.html` | Article pages (what is bouldering, guide, grades, about) with front matter |
| `scripts/lib/i18n/<lang>.mjs` | Every UI string, one file per language (`i18n.mjs` collects them) |
| `scripts/lib/layout.mjs` | Page shell: head, meta, hreflang, header, footer |
| `src/sw.js` | Service worker template |
| `*.js`, `styles.css` | Browser code (`app.js` flashcards, `quiz.js`, `learn.js` spaced repetition, …) |

Generated: every `.html` file, `terms/`, the language folders (`da/`, `de/`, …), `terms-data/<lang>.js` (the term data
for the browser, one language per file, so a page never downloads all eight), `sitemap.xml`, `robots.txt`, `CNAME`,
every `manifest.webmanifest`, `sw.js` and `nginx.conf`.

In article pages you can use `{{url:<page-id>}}`, `{{term:<term-id>}}`, `{{count}}` and `{{categories}}`. The build
fails on unknown placeholders, so links between pages and terms never break.

### Changing the domain (SITE_URL)

All absolute URLs (canonical, `og:url`, `og:image`, `hreflang`, JSON-LD, sitemap, robots.txt, CNAME and the nginx
`server_name`) come from `SITE_URL` in `scripts/config.mjs`.

```bash
# edit SITE_URL in scripts/config.mjs, then
node scripts/build.mjs && npm test
```

For a one-off build you can also run `SITE_URL=https://example.org node scripts/build.mjs --out /tmp/site`.
`tests/site.test.js` fails if an HTML file contains another host in canonical/meta/JSON-LD, if the old host appears
anywhere except the Umami domain list, or if a build with a different `SITE_URL` still contains the current host.
If you add a host that should keep serving the site, put it in `LEGACY_HOSTS`.

### Adding or editing a term

Add an object to `cards` in `data.js`:

```js
{ id: "new-term", category: "move", related: ["dyno"],
  en: { term: "New term", definition: "…", example: "…" },
  da: { term: "Ny term", definition: "…", example: "…" } },
```

`id` is stable and used for progress in `localStorage` – never change an existing id. The page URL is made from the
term name in each language. Add the same id to `terms` in every `content/terms/<lang>.json`.
`tests/data.test.js` fails if a field is missing in any language, if two terms in one language get the
same URL or if `related` points to a term that doesn't exist. Run `node scripts/build.mjs` afterwards.

### Images

Icons (favicon, apple-touch, PWA 192/512/maskable) and the Open Graph images (`images/og-en.png`, `images/og-da.png`)
are made by `npm run images` (`scripts/build-images.mjs`, needs `npm install` for `sharp`). Only needed when the
logo or the OG text changes; commit the PNG files.

## Offline and installable (PWA)

`sw.js` precaches all scripts, styles, term data and icons plus each language's home (flashcards), quiz, term list and
404 page. Every other page is cached the first time it is visited; offline without a cached copy you get the home page
of the language you are in. Pages are served network-first
(new content shows up right away, the cached copy is the offline fallback); versioned assets are served cache-first.

**The cache version bumps itself:** it is a hash of everything the service worker caches, computed by the build.
Any change to a page, a script, a style or the data gives a new version, and old caches are deleted on activation.
`node scripts/build.mjs --check` (and CI) fails if `sw.js` is stale. Scripts and styles are referenced with
`?v=<content hash>`, so nginx can cache them for a year.

Map tiles (OpenStreetMap) and statistics are not cached.

## Spaced repetition

`learn.js` implements five Leitner boxes. A new card starts in box 1. "Knew it" on a card that is due moves it up
one box; "Not yet" sends it back to box 1. Intervals: box 1 the same day, box 2 one day, box 3 three days, box 4 a
week, box 5 two weeks. Answering a card early never moves it up, so "learned" (box 4 or higher) always means known
on several different days. The quiz feeds the same boxes. Everything is stored under
`bouldering-lingo-progress-v1` in `localStorage`; nothing leaves the browser.

## Gym data

`gyms.js` is shaped for gyms worldwide, ready for importing gyms from other countries later:

```js
{ id: "dk-boulders-aalborg",      // country-prefixed slug, stable
  name: "Boulders Aalborg", country: "DK", region: "DK-81", city: "Aalborg", address: "…",
  lat: 57.029041, lng: 9.9755,    // WGS84
  website: "https://boulders.dk",
  disciplines: ["boulder"],       // boulder | rope
  operator: "commercial",         // commercial | club
  source: "manual-2026-03",       // key in gymsData.sources (type, url, retrieved, note per language)
  license: "own" }                // key in gymsData.licenses (name, url, attributionRequired)
```

`countries` and `regions` hold names in English and Danish (other languages fall back to English) plus the map center. When importing from an open dataset,
add a new `sources` entry and its license (for example OpenStreetMap data is ODbL and requires attribution).
Only add gyms you can verify. The map uses Leaflet 1.9.4 (vendored in `vendor/`, BSD-2) with OpenStreetMap tiles,
which need no API key.

## Analytics

Self-hosted, cookie-free Umami at `stats.mahoje.dk` (`page-extras.js` cleans query strings and reports outbound
links; all calls go through `BL.track()`, which never throws). `data-domains` covers both hosts. Custom events only
carry values from fixed lists:

| Event | Properties |
|-------|------------|
| `Flashcard` | `action` (knew/again), `box` (1–5), `category`, `lang`, `mode` (review/practice) |
| `Flashcards Done` | `category`, `lang`, `mode` |
| `Quiz` | `action` (start/complete), `category`, `lang`, `score_band` (0-49/50-79/80-99/100, on complete) |
| `Category`, `Filter` | `category` (category id or gym discipline), `lang`, `page` |
| `Search` | `page`, `lang`, `results` (some/none) – never the search text |
| `Progress Reset` | `lang` |

## Run locally

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

The service worker only registers on https or localhost.

## Docker and deploy

`Dockerfile` serves the repo with `nginx:alpine` and the generated `nginx.conf`, which answers on `boulderlingo.com`,
redirects `www.boulderlingo.com` to it, keeps answering on `boulder.holstjensen.nu`, redirects the old Danish URLs,
sets security headers (including CSP) on every response and serves the 404 page in the right language. TLS is
terminated in front of the container. `docker build` runs `nginx -t`.

CI (`.forgejo/workflows/ci.yml`) runs `build --check` and the tests on `docker`, then builds the image and
smoke-tests it on `docker-build`. Deploys are done by hand.

## License

MIT. Leaflet is BSD-2-Clause (see `vendor/leaflet-1.9.4/LICENSE`).
