# Bouldering Lingo

Climbing terms explained for beginners, in English and Danish: flashcards with spaced repetition, a quiz,
one page per term, guides to grades and getting started, and a map of climbing gyms.

Live: <https://boulderlingo.com> (the old host <https://boulder.holstjensen.nu> serves the same site; canonical
URLs point to boulderlingo.com).

- 163 terms in 7 categories, each with a definition and an example "as heard in the gym" in both languages
- Flashcards with Leitner spaced repetition, a four-option quiz and progress per category (all in `localStorage`)
- Works offline and installs as an app (service worker + web app manifest)
- Plain HTML, CSS and JavaScript. No framework, and no build step is needed to *serve* the site

## Languages and URLs

English lives at `/` and Danish under `/da/`.

| Page | English | Danish |
|------|---------|--------|
| Flashcards | `/` | `/da/` |
| Quiz | `/quiz.html` | `/da/quiz.html` |
| All terms | `/terms.html` | `/da/termer.html` |
| One term | `/terms/<slug>.html` | `/da/termer/<slug>.html` |
| Categories, beginners, gyms, grades, guides, about | `/categories.html` … | `/da/kategorier.html` … |

Why English at the root: the domain is international (`.com`), most searches for climbing terms are in English,
and `x-default` should point to the version most visitors can read. Danish keeps its own slugs (`/da/termer/kalk.html`),
so both languages rank for their own words. Every page has `hreflang` links for `en`, `da` and `x-default`, a
language switch, the right `lang` attribute and translated meta, Open Graph and JSON-LD. Visitors whose browser
prefers the other language get a one-time suggestion banner (no automatic redirects).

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
| `data.js` | All terms and categories, both languages in one object per term |
| `gyms.js` | Climbing gyms (see "Gym data") |
| `src/pages/<id>.<lang>.html` | Article pages (what is bouldering, guide, grades, about) with front matter |
| `scripts/lib/i18n.mjs` | Every UI string in both languages |
| `scripts/lib/layout.mjs` | Page shell: head, meta, hreflang, header, footer |
| `src/sw.js` | Service worker template |
| `*.js`, `styles.css` | Browser code (`app.js` flashcards, `quiz.js`, `learn.js` spaced repetition, …) |

Generated: every `.html` file, `terms/`, `da/`, `sitemap.xml`, `robots.txt`, `CNAME`, both `manifest.webmanifest`
files, `sw.js` and `nginx.conf`.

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
term name in each language. `tests/data.test.js` fails if a field is missing in either language, if two terms get the
same URL or if `related` points to a term that doesn't exist. Run `node scripts/build.mjs` afterwards.

### Images

Icons (favicon, apple-touch, PWA 192/512/maskable) and the Open Graph images (`images/og-en.png`, `images/og-da.png`)
are made by `npm run images` (`scripts/build-images.mjs`, needs `npm install` for `sharp`). Only needed when the
logo or the OG text changes; commit the PNG files.

## Offline and installable (PWA)

`sw.js` precaches every page in both languages, all scripts, styles, data and icons. Pages are served network-first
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

`countries` and `regions` hold names in both languages plus the map center. When importing from an open dataset,
add a new `sources` entry and its license (for example OpenStreetMap data is ODbL and requires attribution).
Only add gyms you can verify. The map uses Leaflet 1.9.4 (vendored in `vendor/`, BSD-2) with OpenStreetMap tiles,
which need no API key.

The plan for gyms worldwide (sources, licences, throttling, data model, pages and operations) is in
[`docs/plan-haller-i-hele-verden.md`](docs/plan-haller-i-hele-verden.md) (Danish). Nothing from it is implemented
yet apart from the research script `scripts/research/osm-trial.mjs`.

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
