# Bouldering Lingo

Climbing terms explained for beginners, in eight languages: flashcards with spaced repetition, a quiz,
one page per term, guides to grades and getting started, an ape index calculator, and a map of climbing gyms.

Live: <https://boulderlingo.com> (the old host <https://boulder.holstjensen.nu> serves the same site; canonical
URLs point to boulderlingo.com).

- 163 terms in 7 categories, each with a definition and an example "as heard in the gym" in every language
- Flashcards with Leitner spaced repetition, by category and difficulty, term first or meaning first
- A line from the gym to share for every term, and a term list made for paper
- A daily round of 10 cards with a streak, a four-option quiz and progress per category (all in `localStorage`)
- Works offline and installs as an app (service worker + web app manifest)
- Plain HTML, CSS and a little JavaScript, no framework. nginx serves finished files: nothing runs on the server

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
`localStorage`, and the banner lies at the bottom of the screen, so the page never jumps). Norwegian browsers are offered Danish.

### Adding or changing a language

1. Add the language to `indhold/sprog.json` (prefix, `og:locale`, native name, quote marks), its addresses to every page,
   `termDir` and `gymDir` in `indhold/sider.json`, and the code to the literal list in `tests/data.test.js`.
2. `indhold/ord/<lang>.json`: `{ "categories": { <id>: { name, description } }, "terms": { <id>: { term, definition, example } } }`
   for every category and term in `indhold/ord/ord.json`.
3. `indhold/artikler/<id>.<lang>.html` for every article, with the same HTML and `{{placeholders}}` as English.
4. `indhold/tekster/<lang>.json` with exactly the keys of `en.json`.
5. `node scripts/landeslugs.mjs` proposes the country names and slugs in `indhold/lande.json`.
6. `scripts/tjek.sh` lists everything that is still missing, with file and field. `node scripts/check-translation.mjs <lang>`
   checks 2 and 3 in detail (slug collisions, HTML structure, placeholders), and `npm run nyt:test` checks the built pages.

Terminology choices per language are documented in `docs/oversaettelse/<lang>.md`.

The old Danish URLs (`/termer.html`, `/haller.html`, …) redirect with 301 to their new `/da/` addresses (nginx).

## How the site is built

The site is built into `dist/`, which is never committed. The generator is written in Blood and only runs
when the site is built. Two builds of the same commit give the same bytes: it reads neither the clock nor the net.

```bash
npm ci --ignore-scripts
scripts/byg.sh               # writes dist/ (needs Clang 16+, installs the pinned Blood)
scripts/tjek.sh              # only the data: every problem in indhold/ and data/haller/ at once
npm test                     # the data and the scripts that fetch gyms, no dependencies needed
npm run nyt:test             # the built site
```

| Folder | What |
|--------|------|
| `indhold/` | All words, texts, addresses, countries, articles and hand-checked gyms as JSON and HTML, with a JSON Schema per file type. Every file is described in [indhold/LAES-MIG.md](indhold/LAES-MIG.md) (Danish) |
| `data/haller/` | Fetched gym data (see "Gym data") |
| `generator/` | The generator: `kerne/` computes and cannot touch files or the net, `program/` reads and writes them |
| `klient/` | Styles and browser code (TypeScript, checked with `tsc`, bundled with esbuild) |
| `statisk/` | The font, pictures and icons as they lie on the site |
| `dist/` | The finished site: every page, `oeveord/<lang>.js` (one language per file), sitemaps, `robots.txt`, manifests, `sw.js` and `nginx.conf` |

Structure, rules and how to work with Blood: [docs/nyt-site.md](docs/nyt-site.md) (Danish). The design and pictures of every page:
[docs/nyt-design](docs/nyt-design/LAES-MIG.md) and `docs/nyt-design/faerdig/index.html` (`node scripts/skaermbilleder.mjs`).

In article pages you can use `{{url:<page-id>}}`, `{{term:<term-id>}}`, `{{count}}` and `{{categories}}`. The ape index
page also uses `{{calculator}}`, `{{averages}}`, `{{sources}}` and `{{source:<study-id>}}`. The build
fails on unknown placeholders, so links between pages and terms never break.

### Tests

```bash
npm run nyt:sammenlign       # every address against the last site of the old generator (tests/gammelt-site.tar.zst)
npm run nyt:browser          # layout, axe, keyboard, themes, maps and no net in Chromium, Firefox and WebKit
npm run nyt:oevelser         # flashcards, daily round, quiz and saved progress, also from the old site
npm run test:browser         # the ape index calculator with the real statistics script
npm run nyt:image            # builds the image and tests what it serves (needs Docker, the same as CI)
npm run nyt:html -- dist     # every page through the Nu HTML checker (needs Docker)
npm run nyt:skift -- --gammel <image> --ny <image> [--browser firefox]   # there and back with one browser profile
npm run nyt:adresser -- --gammel <image> --ny <image>                    # every address on both
npm run nyt:statistik -- --gammel <image> --ny <image>                   # every statistics call on both
```

The comparison builds the site from the words and gyms the old one was made of, so it stays green when they change. So does
`nyt:adresser` without arguments and in CI. With two images, both must be built from those words and gyms. Wanted
differences are in `scripts/afvigelser.mjs`, each with a reason.

### Changing the domain (SITE_URL)

All absolute URLs (canonical, `og:url`, `og:image`, `hreflang`, JSON-LD, sitemap, robots.txt, CNAME and the nginx
`server_name`) come from `url` in `indhold/site.json`.

```bash
# edit "url" in indhold/site.json, then
scripts/byg.sh && npm run nyt:test
```

`tests/nyt/site.test.mjs` fails if a page has another host in canonical, meta or JSON-LD.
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
same URL or if `related` points to a term that doesn't exist. Then build, run `npm run nyt:ordbilleder` for the term's share
picture, build again and commit the picture.

### Images

Everything in `statisk/` is committed and copied by the build. `npm run nyt:billeder` makes the pictures, the icons and the share
picture of each language, `npm run nyt:ordbilleder` the share picture of each term (`statisk/images/ord/`, 1,304 files, 18 MB; only
those that are missing), and `scripts/byg-skrift.py` the font. They need Chromium or Python and are only run when something changes.

## Offline and installable (PWA)

`sw.js` precaches all scripts, styles, term data and icons plus each language's home (flashcards), quiz, term list,
ape index calculator and 404 page. Every other page is cached the first time it is visited; offline without a cached copy you get the home page
of the language you are in. Pages are served network-first
(new content shows up right away, the cached copy is the offline fallback); versioned assets are served cache-first.

**The cache version bumps itself:** it is a hash of everything the service worker caches, computed by the build.
Any change to a page, a script, a style or the data gives a new version, and old caches are deleted on activation.
Scripts and styles are referenced with `?v=<content hash>`, so nginx can cache them for a year.

Map tiles (OpenStreetMap) and statistics are not cached.

## Spaced repetition

`klient/gentagelse.ts` implements five Leitner boxes. A new card starts in box 1. "Knew it" on a card that is due moves it up
one box; "Not yet" sends it back to box 1. Intervals: box 1 the same day, box 2 one day, box 3 three days, box 4 a
week, box 5 two weeks. Answering a card early never moves it up, so "learned" (box 4 or higher) always means known
on several different days. The quiz feeds the same boxes. Everything is stored under
`bouldering-lingo-progress-v1` in `localStorage`; nothing leaves the browser.

## Practice modes and the daily round

The logic is in `klient/runde.ts` and `oevelse.ts` (no DOM, tested in `tests/faelles/runde.js`); `oev.ts` draws it.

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

- The home page shows a term of the day: picked in the browser from the local date, the same for
  everyone on the same day, and every term comes round once before any repeats. No server, no rebuild.
- The grades page has a grade converter: two server-rendered tables (boulder: Font and V-scale; routes: French,
  UIAA, YDS and British technical, from `indhold/grader.json`) plus a picker (`klient/grader.ts`) that shows the
  rough equivalents and highlights the rows. Boulder and route grades are never converted into each other.

## Ape index calculator

`/ape-index-calculator.html` and its seven translations (`ape-index` in `indhold/sider.json`). `klient/armspaend.ts` holds the
arithmetic (no DOM), `ape-index.ts` draws the calculator.

- Accepts cm or feet and inches, comma or point. Lengths are kept exact in cm, so switching units never adds up rounding.
- Shows the difference in the chosen unit and the ratio (arm span divided by height). The numbers must be 80–250 cm.
- A shared link holds the numbers in the fragment (`#h=180&s=185&u=cm`), which browsers never send to a server.
  Nothing is stored, and statistics only get the unit. `side.js` strips the fragment, and the page also sets Umami's
  own `data-exclude-hash`, so the numbers stay out even if `side.js` fails to load.
- Without JavaScript the page shows the formula and a worked example.

## Gym data

Gyms worldwide come from three sources, merged by `generator/kerne/flet.blood` at build time:

- `indhold/haller/manuelle.json`: hand-checked Danish gyms. They win over an OpenStreetMap duplicate (same place within 150 m, or the
  same simplified name within 1 km) and keep their own details. With a wrong position the gym is not recognised and is
  shown twice; `tests/faelles/dubletter.js` fails when that happens. Two real gyms with similar names in the same city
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

Only gyms known to be indoors, with a name and a website, and not marked closed are published (the same
rule as `isShown` in `scripts/lib/osm-gyms.mjs`). The build writes:

| Output | What |
|--------|------|
| `/gyms.html` (and `/da/haller.html`, `/de/kletterhallen.html`, …) | World overview: map with one marker per country, country/city search, "near me" |
| `/gyms/<country>.html` (`/da/haller/<land>.html`, …) | Country page for every country with a gym. With one or two gyms it is `noindex` in every language |
| `/gyms/<country>/<city>.html` | City page, only for cities with at least 3 gyms. Names in other scripts are transliterated (`moskva`) or get `city-<hash>` |
| `/data/` (and `/<lang>/data/`) | Open data page: licence, fields, downloads |
| `/data/gyms/<CC>.geojson`, `/data/gyms/world.geojson` | GeoJSON per country (what the maps load) and for the whole world, ODbL |

Country and city pages exist in all eight languages with nearly the same content, so search engines only see some of them.
`indhold/haller/indeks.json` decides: English has every country that is not thin and cities with at least `englishCityMinGyms`
gyms; every other language has only the countries listed for it, with all their city pages. The rest are built and linked
as usual, but have `noindex` (links are still followed), no canonical and no `hreflang`, and are not in the sitemap.
`hreflang` in HTML and sitemap only points between indexed versions, `x-default` only to an indexed English page, and a
page with one indexed version has none. `tests/nyt/site.test.mjs` checks it in the output.

Country slugs come from the committed table `indhold/lande.json` (ISO code to name and slug per language), not from Node's
country names, so a new Node version cannot move a page. `node scripts/landeslugs.mjs` adds missing countries and never
changes an existing slug; changing one by hand needs a redirect under `redirects` in `indhold/sider.json`.

Every gym links to its website, to directions (OpenStreetMap) and to "Report an error", which opens an anonymous
OpenStreetMap note at the gym (no account, no backend). OpenStreetMap is credited on every gym page and the map.
"Near me" uses the browser's geolocation only locally; the position is never stored or sent, nor used to centre the map
(`tests/faelles/near-me.js` runs it with a known position and checks every request, map call and event;
`tests/faelles/map-privacy.js` does it with the real Leaflet and compares the tile requests with those of a map that never
knew the position).

The map uses Leaflet 1.9.4 and Leaflet.markercluster 1.5.3, both in `vendor/` and loaded with SRI hashes
computed by the build, with OpenStreetMap tiles (no API key). `node scripts/haller-status.mjs` writes
[docs/haller-status.md](docs/haller-status.md) (gyms per continent and country). What is built, the research behind it
(sources, licences, the Danish trial) and the proposed monthly update are in
[docs/plan-haller-i-hele-verden.md](docs/plan-haller-i-hele-verden.md) (Danish); decisions in
[docs/beslutninger.md](docs/beslutninger.md).

`scripts/research/` is not part of the build: `osm-trial.mjs` made the Danish trial, and its matcher (`match.mjs`)
measures how many hand-checked gyms OpenStreetMap finds. What the site shows is decided by
`generator/kerne/flet.blood`; the plan explains why they differ.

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

nginx (`nginx.conf`, written by `generator/kerne/drift.blood`) sends on every response: a CSP without `unsafe-inline`
(the inline theme script is allowed by its sha256; no inline styles anywhere), `frame-ancestors 'none'`,
`X-Frame-Options: DENY`, HSTS, `Permissions-Policy` (geolocation only for the site itself), `Referrer-Policy`,
`X-Content-Type-Options` and `Cross-Origin-Opener-Policy`. `/.well-known/security.txt` is generated with an expiry
360 days after the newest gym data. `tests/drift/nginx.mjs` checks all of it on the running image.

## Analytics

Self-hosted, cookie-free Umami at `stats.mahoje.dk` (`klient/statistik.ts` cleans query strings and reports
outbound links, and never throws). `data-domains` covers both hosts. Custom events only
carry values from fixed lists:

| Event | Properties |
|-------|------------|
| `Flashcard` | `action` (knew/again), `box` (1–5), `category`, `level` (all/1/2/3), `direction` (term/meaning), `lang`, `mode` (review/practice/daily) |
| `Flashcards Done` | `category`, `level`, `direction`, `lang`, `mode` (never the streak or the score) |
| `Quiz` | `action` (start/complete), `category`, `lang`, `score_band` (0-49/50-79/80-99/100, on complete) |
| `NearMe` | `result` (found/none/failed/denied), `lang` (never the position) |
| `Grade` | `category` (boulder/route), `lang` (never the grade) |
| `ApeIndex` | `action` (calculate/share), `unit` (cm/in), `lang` (never the numbers or the result) |
| `Share` | `action` (share/copy), `lang` (never which term) |
| `Category`, `Filter` | `category` (category id or gym discipline), `lang`, `page` |
| `Search` | `page`, `lang`, `results` (some/none) – never the search text |
| `Progress Reset` | `lang` |

## Run locally

```bash
scripts/byg.sh && python3 -m http.server 8000 -d dist      # then open http://localhost:8000
```

The service worker only registers on https or localhost. The pages have a statistics script that only counts on the hosts in
`indhold/site.json`, so nothing is counted from localhost.

After new gyms are fetched, `scripts/tjek.sh` may report an unknown character: Blood cannot sort by language, so the order comes
from `indhold/alfabet.json`. Run `node scripts/lav-alfabet.mjs`.

## Docker and deploy

`Dockerfile` has two stages. The first installs Clang and Blood and builds `dist/`; the second is nginx with only the finished
files, so the image has no compiler, Node or source code. Everything that is fetched is pinned: the two images by digest, Clang by
date and SHA-256 (`scripts/clang.sha256`), Blood by SHA-256 (`scripts/install-blood.sh`), its package and the npm packages by
their lock files. The site itself is built with the network turned off. **The machine that builds needs an x86-64-v3 CPU (AVX2) and
about 3 GB of free disk.** The machine that runs the image does not.

nginx answers on `boulderlingo.com`, redirects `www.boulderlingo.com` to it, keeps answering on `boulder.holstjensen.nu`, redirects
the old addresses and serves the 404 page in the right language. TLS is terminated in front of the container.

CI (`.forgejo/workflows/ci.yml`) tests the data, the generator, the site and the comparison, then builds the image and runs
`scripts/proev-image.sh` on it: every page, header, redirect and Chromium test, every address of the old site, and then the HTML checker. Firefox, WebKit,
`nyt:skift` and the tests with the real statistics script are run by hand: run them when `klient/` or the image changes.

Deploys are done by hand, from a commit and not from a working copy:

```bash
# only the first time, when the old site is running: keep it for the way back
docker tag "$(docker inspect --format '{{.Image}}' <container>)" bouldering-lingo:foer-skiftet

commit=$(git rev-parse --short origin/master)
files=$(mktemp -d)
git archive "$commit" | tar -x -C "$files"      # not straight into docker build: then .dockerignore is not used
docker build -t "bouldering-lingo:$commit" "$files"
docker run -d --name bouldering-lingo-test -p 127.0.0.1::80 "bouldering-lingo:$commit"     # look at it on a port of its own

# the change: the same port and settings, only another image
docker rm -f bouldering-lingo-test
docker stop <container> && docker rename <container> "<container>-before-$commit"
docker run -d --name <container> --restart unless-stopped -p <address>:<port>:80 "bouldering-lingo:$commit"
```

### The way back

The old and the new site can be exchanged in both directions, as often as needed. Saved progress has the same keys and format,
each service worker clears the other's cache, and the old script addresses are redirected with `no-cache`, so no browser remembers
the redirect. `npm run nyt:skift` proves it in three browsers. So the way back is the image from before:

```bash
# the image that was tagged before the change
docker stop <container> && docker rename <container> <container>-nyt
docker run -d --name <container> --restart unless-stopped -p <address>:<port>:80 bouldering-lingo:foer-skiftet
```

No style or script has the address of another file on the other site (a test checks it). So a browser that gets the page from
the new site and asks the old one for its script gets a 404, which it does not remember, and never a wrong file that it would
keep for a year. Reloading the page is enough.

On the way back, stop the new site before the old one starts, as above. If both answer for a moment, the old service worker can
follow a redirect while it fills its cache, and keep the new script under the old address until the site data is cleared.

If the old image is gone, it can be built again in the same way from `c5f7ed87`, the last commit
with the old generator. Behind a platform that starts the containers itself, choose
that image or commit there instead. Check afterwards with
`curl -s https://boulderlingo.com/ | grep -o '/[a-z]*\.css'`: the new site answers `/oev.css` and the old one `/styles.css`.

## License

MIT. Leaflet is BSD-2-Clause (see `vendor/leaflet-1.9.4/LICENSE`).
