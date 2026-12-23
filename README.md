# Bouldering Lingo

Climbing terms explained for beginners, in eight languages: flashcards with spaced repetition, a quiz,
one page per term, guides to grades and getting started, an ape index calculator, and a map of climbing gyms.

Live: <https://boulderlingo.com> (the old host <https://boulder.holstjensen.nu> serves the same site; canonical
URLs point to boulderlingo.com).

- 163 terms in 7 categories, each with a definition and an example "as heard in the gym" in every language
- Flashcards with Leitner spaced repetition, by category and difficulty, term first or meaning first
- A daily round of 10 cards with a streak, a four-option quiz and progress per category (all in `localStorage`)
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

All page paths are defined in one place, `indhold/sider.json`. Term slugs come from
the term name in each language (`slugify(text, lang)`, with German ä/ö/ü/ß → ae/oe/ue/ss and Swedish å/ä/ö → a/a/o).

Why English at the root: the domain is international (`.com`), most searches for climbing terms are in English,
and `x-default` should point to the version most visitors can read. Every page has `hreflang` links for all eight
languages plus `x-default` (country and city gym pages only for their indexed languages, see "Gym data"), the right `lang` attribute, translated meta, Open Graph (`og:locale` + seven
`og:locale:alternate`) and JSON-LD. The language picker in the header is a `<details>` menu (works without
JavaScript); the footer lists the same links. Visitors whose browser prefers another of the site's languages get a
one-time suggestion banner, written in the suggested language (no automatic redirects; the choice is remembered in
`localStorage`). Norwegian browsers are offered Danish.

### Adding or changing a language

1. Add the language to `indhold/sprog.json` (prefix, `og:locale`, native name, quote marks), its addresses to every page,
   `termDir` and `gymDir` in `indhold/sider.json`, and the code to the literal list in `tests/data.test.js`.
2. `indhold/ord/<lang>.json`: `{ "categories": { <id>: { name, description } }, "terms": { <id>: { term, definition, example } } }`
   for every category and term in `indhold/ord/ord.json`.
3. `indhold/artikler/<id>.<lang>.html` for every article, with the same HTML and `{{placeholders}}` as English.
4. `indhold/tekster/<lang>.json` with exactly the keys of `en.json`.
5. `node scripts/landeslugs.mjs` proposes the country names and slugs in `indhold/lande.json`.
6. `scripts/tjek.sh` lists everything that is still missing, with file and field. `node scripts/check-translation.mjs <lang>`
   checks 2 and 3 in detail (slug collisions, HTML structure, placeholders), and `npm test` checks the built pages.

Terminology choices per language are documented in `docs/oversaettelse/<lang>.md`.

The old Danish URLs (`/termer.html`, `/haller.html`, …) redirect with 301 to their new `/da/` addresses (nginx).

## How the site is built

The HTML is **generated and committed**. Edit the sources, run the build, commit both.

```bash
node scripts/build.mjs          # write all generated files
node scripts/build.mjs --check  # exit 1 if anything generated is missing or out of date (CI runs this)
npm test                        # node --test, no dependencies needed
scripts/tjek.sh                 # every problem in indhold/ and data/haller/ at once (needs Clang, installs Blood)
```

`scripts/tjek.sh` runs the first part of a new generator in `generator/`, written in Blood. It only checks the data; the site
is still built by `scripts/build.mjs`. The plan and how to work with it: [docs/nyt-site.md](docs/nyt-site.md) (Danish).

Sources:

| File | What |
|------|------|
| `indhold/` | All words, texts, addresses, countries, articles and hand-checked gyms as JSON and HTML, with a JSON Schema per file type. Every file is described in [indhold/LAES-MIG.md](indhold/LAES-MIG.md) (Danish) |
| `data/haller/` | Fetched gym data (see "Gym data") |
| `scripts/config.mjs` | Settings for the build. `SITE_URL`, legacy hosts and Umami settings come from `indhold/site.json` |
| `scripts/lib/layout.mjs` | Page shell: head, meta, hreflang, header, footer |
| `src/sw.js` | Service worker template |
| `*.js`, `styles.css` | Browser code (`app.js` flashcards, `daily-round.js` daily round and streak, `quiz.js`, `learn.js` spaced repetition, …) |

Generated: every `.html` file, `terms/`, the language folders (`da/`, `de/`, …), `terms-data/<lang>.js` (the term data
for the browser, one language per file, so a page never downloads all eight), `sitemap.xml` (an index of `sitemaps/<lang>-pages|terms|gyms.xml`), `robots.txt`, `CNAME`,
every `manifest.webmanifest`, `sw.js` and `nginx.conf`.

In article pages you can use `{{url:<page-id>}}`, `{{term:<term-id>}}`, `{{count}}` and `{{categories}}`. The ape index
page also uses `{{calculator}}`, `{{averages}}`, `{{sources}}` and `{{source:<study-id>}}`. The build
fails on unknown placeholders, so links between pages and terms never break.

### Changing the domain (SITE_URL)

All absolute URLs (canonical, `og:url`, `og:image`, `hreflang`, JSON-LD, sitemap, robots.txt, CNAME and the nginx
`server_name`) come from `url` in `indhold/site.json`.

```bash
# edit "url" in indhold/site.json, then
node scripts/build.mjs && npm test
```

For a one-off build you can also run `SITE_URL=https://example.org node scripts/build.mjs --out /tmp/site`.
`tests/site.test.js` fails if an HTML file contains another host in canonical/meta/JSON-LD, if the old host appears
anywhere except the Umami domain list, or if a build with a different `SITE_URL` still contains the current host.
If you add a host that should keep serving the site, put it under `legacyHosts` in `indhold/site.json`.

### Adding or editing a term

Add the term to `terms` in `indhold/ord/ord.json`:

```json
{"id": "new-term", "category": "move", "level": 2, "related": ["dyno"]}
```

and its text to `terms` in `indhold/ord/<lang>.json` for every language:

```json
"new-term": {"term": "New term", "definition": "…", "example": "…"}
```

`level` is the difficulty: 1 easy (you meet the word on your first visits), 2 medium, 3 hard (specialist words and insider
slang). Terms with `beginner: true` must be level 1, and every category needs terms at every level.

`id` is stable and used for progress in `localStorage` – never change an existing id. The page URL is made from the
term name in each language.
`scripts/tjek.sh` and `tests/data.test.js` fail if a field is missing in any language, if two terms in one language get the
same URL or if `related` points to a term that doesn't exist. Run `node scripts/build.mjs` afterwards.

### Images

Icons (favicon, apple-touch, PWA 192/512/maskable) and the Open Graph images (`images/og-<lang>.png`, one per language)
are made by `npm run images` (`scripts/build-images.mjs`, needs `npm install` for `sharp`). Only needed when the
logo or the OG text changes; commit the PNG files.

## Offline and installable (PWA)

`sw.js` precaches all scripts, styles, term data and icons plus each language's home (flashcards), quiz, term list,
ape index calculator and 404 page. Every other page is cached the first time it is visited; offline without a cached copy you get the home page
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

## Practice modes and the daily round

The logic is in `daily-round.js` (no DOM, tested in `tests/daily-round.test.js`); `app.js` draws it.

- **Practice** filters by category and difficulty. Links can preset it: `/?category=grip&level=3`.
- **Meaning first** shows the definition and asks for the term. If the definition contains the term, it is shown as `[…]`.
  Both directions share the same Leitner boxes.
- **Daily round** (`/?mode=daily`): 10 cards, due cards first, then new ones from easy to hard. Every card is asked once. A
  round can be resumed the same day.
- **Streak**: finished rounds on consecutive local calendar days. One missed day ends it; the longest streak is kept. A
  round finished after midnight counts for the day it was started, and travelling west never counts a day twice.
- **Input**: buttons, Space/Enter to flip, ← "Not yet", → "Knew it" (also 1 and 2), and swipes on touch screens. With
  reduced motion the card does not follow the finger and does not turn.

The round and the streak are stored under `bouldering-lingo-daily-v1`; "Reset progress" clears them together with the boxes.
The texts are under `practice` in `indhold/tekster/<lang>.json`.

## Term of the day and grade converter

- The home page shows a term of the day (`daily-term.js`): picked in the browser from the local date, the same for
  everyone on the same day, and every term comes round once before any repeats. No server, no rebuild.
- The grades page has a grade converter: two server-rendered tables (boulder: Font and V-scale; routes: French,
  UIAA, YDS and British technical, from `indhold/grader.json`) plus a picker (`grades-page.js`) that shows the
  rough equivalents and highlights the rows. Boulder and route grades are never converted into each other.

## Ape index calculator

`/ape-index-calculator.html` and its seven translations (`ape-index` in `indhold/sider.json`). `ape-index.js` holds the arithmetic
(no DOM; the build uses it for the table of averages too), `ape-index-page.js` draws the calculator.

- Accepts cm or feet and inches, comma or point. Lengths are kept exact in cm, so switching units never adds up rounding.
- Shows the difference in the chosen unit and the ratio (arm span divided by height). The numbers must be 80–250 cm.
- A shared link holds the numbers in the fragment (`#h=180&s=185&u=cm`), which browsers never send to a server.
  Nothing is stored, and statistics only get the unit. `page-extras.js` strips the fragment, and the page also sets Umami's
  own `data-exclude-hash` (`excludeHash` in `renderPage`), so the numbers stay out even if `page-extras.js` fails to load.
- Without JavaScript the page shows the formula and a worked example.

## Gym data

Gyms worldwide come from three sources, merged by `scripts/lib/world-gyms.mjs` at build time:

- `indhold/haller/manuelle.json`: hand-checked Danish gyms. They win over an OpenStreetMap duplicate (same place within 150 m, or the
  same simplified name within 1 km) and keep their own details. With a wrong position the gym is not recognised and is
  shown twice; `tests/gym-duplicates.test.js` fails when that happens. Two real gyms with similar names in the same city
  go in `indhold/haller/ikke-dubletter.json` with a reason, which also stops the build from merging them.
- `data/haller/osm/<CC>.json`: OpenStreetMap data (ODbL), one cached file per country, fetched by
  `node scripts/hent-haller.mjs` (one Overpass call at a time, at least 20 s apart, stops on 401/403/429, resumable;
  `--only DK,SE`, `--max-minutes N`, `--refresh-days N`). Every call goes to the next public Overpass instance, also
  after a success, and `Retry-After` (seconds or date) is honoured per instance (`scripts/lib/polite-fetch.mjs`;
  override the list with `OVERPASS_URL=a,b`). The cache is committed and covers all of ISO 3166-1 plus Kosovo, except
  seven territories without a permanent civilian population (counts per country in `docs/haller-status.md`).
- `data/haller/wikidata.json`: climbing gyms from Wikidata (CC0), fetched in one query by
  `node scripts/hent-wikidata.mjs`. It adds a missing website (`websiteSource: "wikidata"`) or a gym the others do not
  have (`source: "wikidata"`), and never overrides them. A new gym keeps the city Wikidata states; `indhold/haller/bynavne.json`
  holds the documented spelling variants (Bruges is Brugge) and the Wikidata ids of the states and provinces that are
  not cities (by id, because Washington is both a state and a city).

Only gyms known to be indoors, with a name and a website, and not marked closed are published (`isShown` in
`scripts/lib/osm-gyms.mjs`). The build writes:

| Output | What |
|--------|------|
| `/gyms.html` (and `/da/haller.html`, `/de/kletterhallen.html`, …) | World overview: map with one marker per country, country/city search, "near me" |
| `/gyms/<country>.html` (`/da/haller/<land>.html`, …) | Country page for every country with a gym. With one or two gyms it is `noindex` in every language |
| `/gyms/<country>/<city>.html` | City page, only for cities with at least 3 gyms. Names in other scripts are transliterated (`moskva`) or get `city-<hash>` (`scripts/lib/city-slug.mjs`) |
| `/data/` (and `/<lang>/data/`) | Open data page: licence, fields, downloads |
| `/data/gyms/<CC>.geojson`, `/data/gyms/world.geojson` | GeoJSON per country (what the maps load) and for the whole world, ODbL |

Country and city pages exist in all eight languages with nearly the same content, so search engines only see some of them.
`indhold/haller/indeks.json` decides: English has every country that is not thin and cities with at least `englishCityMinGyms`
gyms; every other language has only the countries listed for it, with all their city pages. The rest are built and linked
as usual, but have `noindex` (links are still followed), no canonical and no `hreflang`, and are not in the sitemap.
`hreflang` in HTML and sitemap only points between indexed versions, `x-default` only to an indexed English page, and a
page with one indexed version has none. `tests/gym-index.test.js` and `tests/site.test.js` check it in the output.

Country slugs come from the committed table `indhold/lande.json` (ISO code to name and slug per language), not from Node's
country names, so a new Node version cannot move a page. `node scripts/landeslugs.mjs` adds missing countries and never
changes an existing slug; changing one by hand needs a redirect under `redirects` in `indhold/sider.json`.

Every gym links to its website, to directions (OpenStreetMap) and to "Report an error", which opens an anonymous
OpenStreetMap note at the gym (no account, no backend). OpenStreetMap is credited on every gym page and the map.
"Near me" uses the browser's geolocation only locally; the position is never stored or sent, nor used to centre the map
(`tests/near-me.test.js` runs it with a known position and checks every request, map call and event;
`tests/map-privacy.test.js` does it with the real Leaflet and compares the tile requests with those of a map that never
knew the position).

The map uses Leaflet 1.9.4 and Leaflet.markercluster 1.5.3, both vendored in `vendor/` and loaded with SRI hashes
computed by the build, with OpenStreetMap tiles (no API key). `node scripts/haller-status.mjs` writes
[docs/haller-status.md](docs/haller-status.md) (gyms per continent and country). What is built, the research behind it
(sources, licences, the Danish trial) and the proposed monthly update are in
[docs/plan-haller-i-hele-verden.md](docs/plan-haller-i-hele-verden.md) (Danish); decisions in
[docs/beslutninger.md](docs/beslutninger.md).

`scripts/research/` is not part of the build: `osm-trial.mjs` made the Danish trial, and its matcher (`match.mjs`)
measures how many hand-checked gyms OpenStreetMap finds. What the site shows is decided by `mergeGyms` in
`scripts/lib/osm-gyms.mjs`; the plan explains why they differ.

A hand-checked gym in `indhold/haller/manuelle.json` (schema: `indhold/skema/haller-manuelle.schema.json`):

```json
{"id": "dk-boulders-aalborg", "name": "Boulders Aalborg", "country": "DK", "region": "DK-81", "city": "Aalborg",
 "address": "…", "lat": 57.029041, "lng": 9.9755, "website": "https://boulders.dk", "disciplines": ["boulder"],
 "operator": "commercial", "source": "manual-2026-03", "license": "own"}
```

The id starts with the country code and never changes. `disciplines` is `boulder` and/or `rope`, `operator` is `commercial`
or `club`, and `source`, `license` and `region` are keys in the same file. `license` is `odbl` when the coordinates come
from OpenStreetMap.

## Security

nginx (`nginx.conf`, generated by `scripts/lib/nginx.mjs`) sends on every response: a CSP without `unsafe-inline`
(the inline theme script is allowed by its sha256; no inline styles anywhere), `frame-ancestors 'none'`,
`X-Frame-Options: DENY`, HSTS, `Permissions-Policy` (geolocation only for the site itself), `Referrer-Policy`,
`X-Content-Type-Options` and `Cross-Origin-Opener-Policy`. `/.well-known/security.txt` is generated with an expiry
360 days after the newest gym data. `tests/security.test.js` checks all of it.

## Analytics

Self-hosted, cookie-free Umami at `stats.mahoje.dk` (`page-extras.js` cleans query strings and reports outbound
links; all calls go through `BL.track()`, which never throws). `data-domains` covers both hosts. Custom events only
carry values from fixed lists:

| Event | Properties |
|-------|------------|
| `Flashcard` | `action` (knew/again), `box` (1–5), `category`, `level` (all/1/2/3), `direction` (term/meaning), `lang`, `mode` (review/practice/daily) |
| `Flashcards Done` | `category`, `level`, `direction`, `lang`, `mode` (never the streak or the score) |
| `Quiz` | `action` (start/complete), `category`, `lang`, `score_band` (0-49/50-79/80-99/100, on complete) |
| `NearMe` | `result` (found/none/failed/denied), `lang` (never the position) |
| `Grade` | `category` (boulder/route), `lang` (never the grade) |
| `ApeIndex` | `action` (calculate/share), `unit` (cm/in), `lang` (never the numbers or the result) |
| `Share` | `action` (share/copy), `lang` (new site; never which term) |
| `Category`, `Filter` | `category` (category id or gym discipline), `lang`, `page` |
| `Search` | `page`, `lang`, `results` (some/none) – never the search text |
| `Progress Reset` | `lang` |

## Run locally

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

The service worker only registers on https or localhost.

## Browser test

`npm test` needs no packages. The ape index calculator also has a test in a real browser (every network call, keyboard, live
region, sharing, axe in 390 and 1366 px, light and dark):

```bash
npm install --no-save --ignore-scripts playwright axe-core   # and a Chromium for Playwright
npm run test:browser
```

It serves the repo as boulderlingo.com inside the browser and records the statistics calls without sending them.

## The new site

The site is being rewritten in steps, and the live site is not affected until the last one. The new generator is in
`generator/` (Blood), the browser code in `klient/` (TypeScript), and fonts and images in `statisk/`.

```bash
npm ci --ignore-scripts
scripts/byg.sh               # writes dist/ (needs Clang, installs Blood)
npm run nyt:test
npm run nyt:ordbilleder      # share pictures, after a term or its example has changed (needs dist/; build again afterwards)
npm run nyt:sammenlign       # every address against the old site; wanted differences are in scripts/afvigelser.mjs
npm run nyt:browser          # Chromium, Firefox and WebKit
npm run nyt:oevelser         # flashcards, daily round and quiz on both sites, saved progress and switching between them
NYT=1 npm run test:browser   # the ape index calculator with the real statistics script
npm run nyt:nginx            # every address, redirect and header in a real nginx (needs Docker)
npm run nyt:html             # every page through the Nu HTML checker (needs Docker)
```

New on it: every term has a share button and its own share picture with the line from the gym (`statisk/images/ord/`, 1,304
files, 18 MB, made by `scripts/byg-ordbilleder.mjs` and committed), every language has a term list made for paper
(`print` in `indhold/sider.json`), and the gym lists and "near me" can be filtered by bouldering, rope, both or type not
listed, with a count on each.

The gyms are merged in Blood into the same GeoJSON files as today. Blood cannot sort by language, so the order comes from
`indhold/alfabet.json`. Run `node scripts/lav-alfabet.mjs` when `scripts/tjek.sh` reports an unknown character, usually
after new gyms are fetched.

See [docs/nyt-site.md](docs/nyt-site.md) (Danish) for the plan, the status and the wanted differences.

## Docker and deploy

`Dockerfile` serves the repo with `nginx:alpine` and the generated `nginx.conf`, which answers on `boulderlingo.com`,
redirects `www.boulderlingo.com` to it, keeps answering on `boulder.holstjensen.nu`, redirects the old Danish URLs,
sets security headers (including CSP) on every response and serves the 404 page in the right language. TLS is
terminated in front of the container. `docker build` runs `nginx -t`.

CI (`.forgejo/workflows/ci.yml`) runs `build --check`, the tests and the new site's build, tests and comparison on `docker`, then builds the image and
smoke-tests it on `docker-build`. Deploys are done by hand.

## License

MIT. Leaflet is BSD-2-Clause (see `vendor/leaflet-1.9.4/LICENSE`).
