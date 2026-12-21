# Plan: klatrehaller i hele verden (issue #1)

Status december 2026: første version er bygget. Data hentes fra OpenStreetMap, flettes med de håndtjekkede danske haller i `gyms.js` og vises som verdensoversigt, landesider, bysider, kort og åbne GeoJSON-filer. Tallene står i [haller-status.md](haller-status.md), valgene i [beslutninger.md](beslutninger.md).

## Kilder

| Kilde | Licens | Brug |
|---|---|---|
| OpenStreetMap via Overpass API | ODbL 1.0 | Primær kilde. Hentes pr. land. |
| Wikidata | CC0 | Supplement. Klassen er Q109882149 (climbing gym). `scripts/hent-wikidata.mjs` henter alle haller med koordinater i ét kald. De udfylder en manglende hjemmeside eller tilføjer en hal, OSM ikke har, med kilden noteret. |
| `gyms.js` (manuelt tjekkede danske haller) | Vores egne data | Går forud for OSM ved dubletter og beholder kilden `manual`. |
| 27crags, theCrag, Mountain Project, Vertical-Life, Bergfreunde o.l. | Proprietære vilkår | Hentes **ikke**. theCrag og Mountain Project forbyder automatiseret hentning og genbrug i deres vilkår, og 27crags/Vertical-Life har intet åbent API til genbrug. Data herfra ville også blande en lukket licens ind i et ODbL-datasæt. Et OSM-objekt, der kun linker til et af dem som website, er i orden (det er OSM-data). |

## Hentning (`scripts/hent-haller.mjs`)

- Overpass-forespørgsel pr. land (store lande i fliser): `sport=climbing`/`bouldering` på `leisure=sports_centre`, `club=sport`, `climbing:boulder=yes`, bygninger og `amenity`-varianter. Byer (`place=city|town`) hentes med, så haller uden `addr:city` får nærmeste by.
- Drosling: ét kald ad gangen, mindst 20 s mellem kald, stop ved 401/403/429 med besked i loggen, højst 4 forsøg pr. land og derefter videre. Hvert kald går til den næste offentlige Overpass-instans, også når det forrige lykkedes. `Retry-After` overholdes pr. instans, både som sekunder og som dato, og en instans, der fejler, får længere og længere pause (`scripts/lib/polite-fetch.mjs`).
- Landelisten er hele ISO 3166-1 plus Kosovo. Syv områder uden fast civil befolkning hentes ikke: AQ, BV, GS, HM, IO, TF og UM.
- Generisk User-Agent `bouldering-lingo-datahentning/1.0`, ingen personlige data.
- Cache pr. land i `data/haller/osm/<CC>.json` (committet). Scriptet springer lande over, der allerede er hentet, og kan genoptages; `--max-minutes` begrænser en kørsel, `--refresh-days N` henter lande igen, der er ældre end N dage (standard 30), og `--only DK,SE` henter udvalgte lande.

## Datamodel

Pr. hal: `id`, `osm` (fx `node/123`), `name`, `country` (ISO 3166-1 alpha-2), `city`, `lat`/`lng`, `type` (`boulder`, `rope`, `both`, `unknown`), `indoor` (true/false/null), `website`, `source` (`osm`, `manual` eller `wikidata`), `license`, `lastSeen` og `flags` (`disused`, `no-name`, `no-website`).

Dubletter samles i `mergeGyms`: samme hal, hvis to punkter ligger under 150 m fra hinanden, eller under 1 km med samme forenklede navn. Den manuelle hal vinder og husker OSM-id'et.

## Kvalitet

Kun haller, der er kendt indendørs, har navn og website og ikke er markeret `disused`/`abandoned`/lukket, bliver vist (`isShown`). Objekter med ukendt inde/ude er i stikprøver (AT, CH) overvejende klipper, butikker og guider, så de udelades frem for at gætte. Alt bliver i cachen, så reglen kan ændres uden ny hentning.

"Ret en fejl" ved hver hal åbner en anonym note i OpenStreetMap på hallens position (ingen konto, intet backend). Rettelser kommer med ved næste månedlige opdatering.

## Visning

- Verdensoversigt (`/gyms.html` og sprogvarianter): kort med én markør pr. land, søgning i lande og byer, "haller nær mig" og lande grupperet pr. kontinent.
- Landeside for hvert land med haller, på alle 8 sprog. Med en eller to haller er siden `noindex` og ikke i sitemappet. Byer med mindst 3 haller får egen byside; resten står under "Andre steder" på landesiden.
- Kortet på lande- og bysider henter kun landets GeoJSON (`/data/gyms/<CC>.geojson`) og klynger markører med Leaflet.markercluster. Leaflet og markercluster ligger i `vendor/` og indlæses med SRI.
- "Nær mig": positionen fra browserens geolocation bruges kun lokalt til at vælge lande og regne afstand; den gemmes og sendes ikke, og analytics får kun `found`/`none`/`failed`/`denied`.
- `/data/`: licens, felter og downloads (pr. land og hele verden) under ODbL.

## Drift: månedlig opdatering (forslag, ikke bygget)

Anbefaling: en cron på agent-worker første søndag i måneden kl. 03:

1. `git pull` på en fast arbejdskopi, `node scripts/hent-wikidata.mjs` og `node scripts/hent-haller.mjs --refresh-days 25 --max-minutes 240` (genoptages næste nat, hvis den ikke når igennem).
2. `node scripts/build.mjs && node scripts/haller-status.mjs && npm test`.
3. Commit på en gren `data/haller-<dato>` og push. Forgejo-CI kører testene, og PR-robotten opretter PR'en, så et menneske ser diffen (antal haller pr. land) før merge og deploy.

Alternativet, Forgejo-CI i et natvindue, er muligt, men et job på 2-4 timer med 20 s pauser binder en runner, og CI-runnere bør ikke lave udgående massekald. Cron på agent-worker er derfor valgt som forslag.

## Næste skridt

1. ~~Hent de resterende lande.~~ Gjort 21/12: 243 lande og områder. De første 202 blev hentet, før kaldene blev fordelt, så næsten alle gik til overpass.openstreetmap.fr. De sidste 41 er fordelt på de instanser, der svarede.
2. ~~Tilføj Wikidata som supplement.~~ Gjort 21/12. Tallene står i [haller-status.md](haller-status.md).
3. Overvej `type=unknown`-hallerne: en lille regel for navne ("Boulder", "Bloc", "Kletterhalle") kan give type uden at gætte på inde/ude.
