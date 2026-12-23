# Klatrehaller i hele verden: plan, research og det, der er bygget

Issue [#1](https://git.mahoje.dk/mahope/bouldering-lingo/issues/1). Første del beskriver det, der er bygget og live
(december 2026). Anden del er researchen bag: kilder, licenser og prøvehentningen for Danmark. Til sidst står det, der
mangler. Tal pr. land står i [haller-status.md](haller-status.md), valgene i [beslutninger.md](beslutninger.md).

## Fra anbefaling til det byggede

| Anbefaling i researchen | Bygget |
|---|---|
| OpenStreetMap som eneste massekilde, ét land ad gangen | Ja. Wikidata (CC0) supplerer |
| De manuelle haller beholdes og vinder ved dubletter | Ja |
| Postpass som primær tjeneste, Overpass som reserve | Nej. Overpass, fordelt på flere offentlige instanser |
| Nye haller vises først efter et menneskeligt tjek | Nej. En fast regel (`isShown`) afgør det, og usikre objekter vises ikke |
| Hele haldatabasen udgives under ODbL | Ja, med kreditering på alle hal-sider og download på `/data/` |
| Ret de danske data først | Rettet bagefter, 23/12-2026 (se [Fejl i de nuværende data](#fejl-i-de-nuværende-data)) |
| Natligt cron-job på agent-worker | Ikke bygget. Forslaget står under [Drift](#drift-månedlig-opdatering-forslag-ikke-bygget) |
| Byg halsiderne i Docker | Nej. HTML'en genereres og committes som resten af sitet |

# Bygget og live

## Hentning (`scripts/hent-haller.mjs`)

- Overpass-forespørgsel pr. land (store lande i fliser): `sport=climbing`/`bouldering` på `leisure=sports_centre`, `club=sport`, `climbing:boulder=yes`, bygninger og `amenity`-varianter. Byer (`place=city|town`) hentes med, så haller uden `addr:city` får nærmeste by.
- Drosling: ét kald ad gangen, mindst 20 s mellem kald, stop ved 401/403/429 med besked i loggen, højst 4 forsøg pr. land og derefter videre. Hvert kald går til den næste offentlige Overpass-instans, også når det forrige lykkedes. `Retry-After` overholdes pr. instans, både som sekunder og som dato, og en instans, der fejler, får længere og længere pause (`scripts/lib/polite-fetch.mjs`).
- Landelisten er hele ISO 3166-1 plus Kosovo. Syv områder uden fast civil befolkning hentes ikke: AQ, BV, GS, HM, IO, TF og UM.
- Generisk User-Agent `bouldering-lingo-datahentning/1.0`, ingen personlige data.
- Cache pr. land i `data/haller/osm/<CC>.json` (committet). Scriptet springer lande over, der allerede er hentet, og kan genoptages; `--max-minutes` begrænser en kørsel, `--refresh-days N` henter lande igen, der er ældre end N dage (standard 30), og `--only DK,SE` henter udvalgte lande.

Wikidata hentes i ét kald af `scripts/hent-wikidata.mjs` (klassen Q109882149, climbing gym) med samme drosling.

## Datamodel

Pr. hal: `id`, `osm` (fx `node/123`), `name`, `country` (ISO 3166-1 alpha-2), `city`, `cityId` (stedets Wikidata-id, kun i `data/haller/wikidata.json`), `lat`/`lng`, `type` (`boulder`, `rope`, `both`, `unknown`), `indoor` (true/false/null), `website`, `source` (`osm`, `manual` eller `wikidata`), `license`, `lastSeen` og `flags` (`disused`, `no-name`, `no-website`).

Dubletter samles i `mergeGyms`: samme hal, hvis to punkter ligger under 150 m fra hinanden, eller under 1 km med samme forenklede navn. Den manuelle hal vinder og husker OSM-id'et.

Wikidata lægges på bagefter i `supplementWithWikidata`. Dér gælder op til 2 km, når både navn og hjemmeside er ens, fordi Wikidata ofte afrunder koordinaten til to decimaler (Central Rock Gym Framingham lå 1,13 km fra OSM's punkt og stod to gange).

Telefonnumre og e-mailadresser gemmes ikke, heller ikke når OSM har dem.

## To matchere, to opgaver

Repoet har to stykker kode, der parrer haller. De er med vilje forskellige og må ikke bruges i stedet for hinanden:

| | `mergeGyms` i `scripts/lib/osm-gyms.mjs` | `matchGyms` i `scripts/research/match.mjs` |
|---|---|---|
| Bruges af | Bygget: afgør, hvad der vises på sitet | Kun prøven `scripts/research/osm-trial.mjs` |
| Spørgsmål | Er to poster samme hal, så kun den ene skal vises? | Hvor mange af vores haller genfinder OSM, og hvilke par skal et menneske se på? |
| Regel | Under 150 m, eller under 1 km med samme forenklede navn. Flere OSM-poster kan falde sammen med én hal | Én til én. Eksakt navn, så fælles særord (under 2 km), så nærmeste under 250 m, som markeres `check` |
| Sprog | Navne i alle skriftsystemer | Danske fyldord ("klatreklub", "klatrehal") |
| Test | `tests/gyms-world.test.js` | `tests/gym-match.test.js` |

Før adresserne blev rettet 23/12-2026, genkendte `mergeGyms` 20 af de 64 manuelle haller på den committede danske
cache (72 objekter), og `matchGyms` fandt 16 blandt de 41 navngivne kandidater, 3 af dem med `check`. Tre af byggets ekstra par er OSM-objekter uden navn, som
prøven sorterer fra, og ét er "Boulders" i Valby, hvor navnet kun består af et fyldord. Den eneste hal, de parrer
forskelligt, er Torup Klatreklub: Bygget husker OSM-id'et på en løs "Klatrevæg" tæt på, prøven finder klubben 411 m
væk. På sitet er forskellen kun det gemte OSM-id, for begge OSM-poster falder sammen med den manuelle hal.

## Kvalitet

Kun haller, der er kendt indendørs, har navn og website og ikke er markeret `disused`/`abandoned`/lukket, bliver vist (`isShown`). Objekter med ukendt inde/ude er i stikprøver (AT, CH) overvejende klipper, butikker og guider, så de udelades frem for at gætte. Alt bliver i cachen, så reglen kan ændres uden ny hentning.

"Ret en fejl" ved hver hal åbner en anonym note i OpenStreetMap på hallens position (ingen konto, intet backend). Rettelser kommer med ved næste månedlige opdatering.

## Visning

- Verdensoversigt (`/gyms.html` og sprogvarianter): kort med én markør pr. land, søgning i lande og byer, "haller nær mig" og lande grupperet pr. kontinent.
- Landeside for hvert land med haller, på alle 8 sprog. Med en eller to haller er siden `noindex` og ikke i sitemappet. Resten er kun indekseret på landets egne sprog og engelsk (`content/gym-index.json`). Byer med mindst 3 haller får egen byside; resten står under "Andre steder" på landesiden.
- Kortet på lande- og bysider henter kun landets GeoJSON (`/data/gyms/<CC>.geojson`) og klynger markører med Leaflet.markercluster. Leaflet og markercluster ligger i `vendor/` og indlæses med SRI.
- "Nær mig": positionen fra browserens geolocation bruges kun lokalt til at vælge lande og regne afstand; den gemmes og sendes ikke, og analytics får kun `found`/`none`/`failed`/`denied`.
- `/data/`: licens, felter og downloads (pr. land og hele verden) under ODbL.
- Landesidernes adresser ligger fast i `content/country-slugs.json`, så en ny Node-version ikke kan flytte en side.

## Drift: månedlig opdatering (forslag, ikke bygget)

Anbefaling: en cron på agent-worker første søndag i måneden kl. 03:

1. `git pull` på en fast arbejdskopi, `node scripts/hent-wikidata.mjs` og `node scripts/hent-haller.mjs --refresh-days 25 --max-minutes 240` (genoptages næste nat, hvis den ikke når igennem).
2. `node scripts/build.mjs && node scripts/haller-status.mjs && npm test`.
3. Commit på en gren `data/haller-<dato>` og push. Forgejo-CI kører testene, og PR-robotten opretter PR'en, så et menneske ser diffen (antal haller pr. land) før merge og deploy.

Alternativet, Forgejo-CI i et natvindue, er muligt, men et job på 2-4 timer med 20 s pauser binder en runner, og CI-runnere bør ikke lave udgående massekald. Cron på agent-worker er derfor valgt som forslag.

# Research før bygningen

Tal og prøvehentning er fra 22. december 2026. Afsnittene er bevaret, fordi de begrunder valg af kilder og licens.

## Kilder

| Kilde | Licens og vilkår | Estimeret antal haller | Brug |
|-------|------------------|------------------------|------|
| OpenStreetMap | ODbL 1.0: kreditering og share-alike | ca. 2.800–4.500 (skøn, se nedenfor) | Hovedkilde |
| Wikidata | CC0 | ca. 60 (DE 22, US 13, CA 4, CH 4, resten 1–3, DK 0); 37 har koordinater og klassen Q109882149 | Kun supplement, fx officiel website |
| Hallernes egne sider | Fakta (navn, adresse) må noteres. Respektér `robots.txt` og vilkår | 0 nye, bruges til verifikation | Tjek og rettelser, ikke opdagelse |
| 27crags | Vilkårene forbyder automatiske forespørgsler og scraping af indhold | 0 | Bruges ikke uden skriftlig tilladelse |
| Mountain Project (ejet af onX) | onX' vilkår: kun privat, ikke-kommerciel brug, ingen crawlere eller scrapere | 0 | Bruges ikke |
| theCrag | Vilkårssiden svarede 403, så vilkårene er **ikke læst** | 0 | Bruges ikke, før de er læst og der er givet tilladelse |

Et OSM-objekt, der blot linker til et af de lukkede kataloger som website, er i orden: linket er OSM-data.

### Grundlaget for OSM-skønnet

Skønnet er fra før verdenshentningen. Den gav 12.722 objekter i cachen, og 2.721 haller i 81 lande opfylder
visningsreglen, altså lige under skønnets nedre grænse.

- [taginfo](https://taginfo.openstreetmap.org/tags/sport=climbing): 96.299 objekter har `sport=climbing`, men
  langt de fleste er ruter og klipper (52.050 har `climbing=route_bottom`, 13.860 `climbing=crag`).
- 5.140 objekter har både `sport=climbing` og `leisure=sports_centre`. Det er det bedste enkelttal for haller.
- Et samlet verdensudtræk med vores filter blev ikke talt: forespørgslen løb tør for tid efter 5 minutter.
- I Danmark gav filteret 50 "hal"-kandidater og 12 usikre. Et groft gennemsyn af navnene tyder på, at kun
  omkring 55–65 % af de 50 er rigtige klatresteder. Den nedre grænse på 2.800 er 5.140 ganget med 55 %
  (65 % giver 3.300). Den øvre grænse på 4.500 er et løst gæt, der giver plads til haller, som ikke er tagget
  `leisure=sports_centre`. Det er et **skøn fra ét land**, ikke en optælling.

### Prøvens forespørgsel

Den importør, der er bygget, har sin egen forespørgsel i `scripts/hent-haller.mjs`.

```
nwr["sport"~"climbing|bouldering"](area.a);
nwr["climbing:boulder"](area.a);
nwr["disused:sport"~"climbing|bouldering"](area.a);
nwr["abandoned:sport"~"climbing|bouldering"](area.a);
nwr["leisure"~"^(sports_centre|fitness_centre|sports_hall)$"]["name"~"boulder|klatre|klatring|bloc",i](area.a);
```

Navnefiltret skal oversættes pr. sprog (kletter, escalade, escalada, wspinacz, ボルダリング …). `club=sport`,
`building=*` og `indoor=yes` bruges til at klassificere, ikke til at hente.

De to `disused:`/`abandoned:`-linjer henter lukkede haller, der er omtagget. Frasorteres (lukkede dog først efter
opslag mod kendte OSM-id'er, se "Kvalitet"): uden navn, `natural=*`, `climbing=crag|area|route|…`, `type=site`, legepladser, butikker og
`disused:*`/`abandoned:*`. Uden tegn på indendørs brug bliver objektet "usikker" og vises ikke uden tjek.

## Prøvehentning: Danmark

Script: [`scripts/research/osm-trial.mjs`](../scripts/research/osm-trial.mjs). Resultat med alle match:
[`haller-proevehentning/osm-dk.json`](haller-proevehentning/osm-dk.json)
(© OpenStreetMap-bidragydere, ODbL 1.0). OSM-data pr. 22/12-2026.

| | Antal |
|---|---|
| Objekter hentet | 103 |
| Heraf "hal" / "usikker" | 50 / 12 |
| Uden navn / udendørs / lukket / legeplads | 28 / 10 / 2 / 1 |
| Manuelt verificerede haller | 64 |
| Matchet automatisk | 18 (4 af dem skal tjekkes manuelt) |
| Kun hos os | 46, mest små klubvægge |
| Kun i OSM | 44 |

**De 18 er et lavt tal.** Mindst 5 af vores haller står i "kun i OSM", fordi vores koordinater er forkerte eller
navnet i OSM er generisk: Boulders Amager, Hvidovre, Valby (i OSM blot "Boulders"), Aarhus Nord og Blocs & Walls.
Korrigeret genfinder OSM ca. 23 af 64 (36 %), har højst 39 nye kandidater, og 41 haller findes kun hos os.
Korrektionen er lavet i hånden ud fra navnene og ikke verificeret hal for hal.

Prøvens match prioriterer navn før afstand (eksakt navn, derefter fælles særord, derefter nærmeste). Byggets
sammenlægning gør det anderledes; se [To matchere, to opgaver](#to-matchere-to-opgaver).

**Det OSM har, som vi mangler** (kandidater, ikke verificeret): Beta Boulders (Østerbro, Sydhavn, Vanløse),
Bison Boulders (to steder), Aalborg Klatreklub (to steder), GAME Streetmekka Aalborg og Sydfyns Forening for
Kreativ Bevægelse.

**Det OSM har, som ikke hører til:** træklatre- og aktivitetsparker (GoMonkey, Gorilla Park, Camp Adventure,
Junglefun) og fx Skjoldnæs Fyr. Ingen enkelt tag skiller dem sikkert fra.

**Typen mangler ofte:** kun 11 af de 44 OSM-kandidater kan få en disciplin (boulder/reb) ud fra tags og navn.

### Fejl i de nuværende data

Rettet 23/12-2026. [boulders.dk/gyms](https://boulders.dk/gyms) angav andre adresser end `gyms.js` for 6 af 11
Boulders-haller, og Blocs & Walls havde både forkert adresse og position. Alle adresser er læst på hallens egen side.
Koordinaten er OSM-postens og passer med adressen; for Boulders-hallerne ligger den højst 160 m fra den position,
boulders.dk selv viser på sit kort.

| Hal | Før | Nu, fra hallens egen side | OSM-post |
|-----|-----|---------------------------|----------|
| Boulders Amager | Vermlandsgade 51 | Amager Landevej 233, 2770 Kastrup | node/11760931112 |
| Boulders Hvidovre | Avedøreholmen 90 | Strandmarksvej 20, 2650 Hvidovre | node/10929149518 |
| Boulders Valby | Gammel Køge Landevej 55 | Pakkerivej 27, 2500 Valby | node/10059083734 |
| Boulders Vanløse | Vanløse Allé 100 | Vanløse Torv 1, 2720 Vanløse | node/13008996891 |
| Boulders Sydhavn | Sjællandsbroen 2 | Bådehavnsgade 38, 2450 København | node/13517512416 |
| Boulders Aarhus Nord | Katrinebjergvej 105 | Graham Bells Vej 18A, 8200 Aarhus N | node/9344095747 |
| Blocs & Walls | Prags Boulevard 47 | Refshalevej 163D, 1432 København ([dbkk.dk](https://www.dbkk.dk)) | node/2513626946 |

Boulders Odense er stavet rigtigt (Wichmandsgade 11). Boulders' anden Odense-hal, Rosengårdcentret (Ørbækvej 75), står
som "Åbner 2027" og skal først på kortet, når den er åbnet.

Fem haller blev vist to gange og vises nu én gang: Amager, Hvidovre, Aarhus Nord, Blocs & Walls og Sydhavn, som også
stod under sit gamle navn "Copenhagen Boulders" (node/5339458622; hjemmesiden i den post sender videre til
boulders.dk/gyms). Danmark har derfor 73 viste haller mod 78 før.

De 64 manuelle haller er holdt op mod alle viste danske OSM-haller. `tests/gym-duplicates.test.js` holder øje fremover.
**Stadig åbent**, fordi hallens egen side ikke afgør det, eller fordi det er en anden fejltype:

- **Esbjerg Boulderklub** (Strandby Kirkevej 36, bekræftet på klubbens side) og OSM's **Esbjerg Klatrehal**
  (node/4142852928) ligger 2,9 km fra hinanden. Linket i OSM-posten svarer 404, så det er uvist, om den hal findes endnu.
- **DBKK Sundholm** står i `gyms.js` på Skotlands Plads 6, men [dbkk.dk/sundholm](https://www.dbkk.dk/sundholm) siger
  Sundholmsvej 28B, 2300 København S. Hallen vises kun én gang, og OSM har ingen navngiven post at tage positionen fra.
- **Beta Boulders Vanløse** (Kastanie Allé 8, node/6413895871) er en rigtig hal, men vises ikke: Den ligger under 1 km fra
  Boulders Vanløse, og "Beta Boulders Vanløse" indeholder det navn, så `sameName` tager dem for samme hal. Det kræver
  en ændring af matchreglen.
- Adresserne på de øvrige klubber er ikke læst igennem på klubbernes egne sider.

## Postpass og drosling

Prøvens anbefaling, som ikke er fulgt i den byggede hentning. Den er relevant, hvis Overpass-instanserne igen bliver
ustabile, eller hvis den månedlige opdatering skal automatiseres.

`overpass-api.de` svarede med timeout eller 502 på alle forsøg under prøven, og serveren skriver selv, at den
ikke er til automatiske kørsler. Prøven er derfor hentet fra
[Postpass](https://postpass.geofabrik.de/) (Geofabrik, samme OSM-data som SQL).

- **Primært Postpass**, Overpass som reserve. Postpass' vilkår tillader ansvarlige automatiske kald: én tråd,
  cache, egen `User-Agent`, ingen masseudtræk og ingen AI-agenter, der selv kalder den gentagne gange. Der er
  ingen driftsgaranti. Jobbet skal derfor være et almindeligt script uden AI, og bliver sitet populært, forventer
  Geofabrik, at man betaler eller hoster selv. Reserveplan: regionsudtræk fra Geofabrik filtreret med `osmium`.
- Ét land = én forespørgsel. Højst 10 lande pr. nat, mindst 60 sekunder imellem, kun kl. 01–05 (dansk tid).
  Ca. 200 lande giver en fuld runde på cirka tre uger, så hvert land opdateres højst månedligt.
- Højst 4 forsøg pr. land (30, 60, 120 sekunders pause). Derefter springes landet over.
- **Stop hele kørslen ved 401, 403 eller 429**, og efter 3 fejlede lande i træk.
- Råsvar caches på agent-worker uden for git. Et svar med `remark` (delvise data) afvises.
- Falder antallet af haller i et land med mere end 20 % i forhold til sidst, gemmes intet, og der sendes besked.

Prøvescriptet har loftet på 4 forsøg, stop ved 401/403/429, cache og `User-Agent`. Resten (natvindue,
landerotation, 20 %-vagten) hører til importøren, som ikke er bygget.

## Licens

ODbL kræver kreditering, og at en afledt database deles under ODbL. Når manuelle og OSM-poster samles og
afdubleres, er resultatet en afledt database. Derfor: kreditering på kort og halsider, `data/LICENSE` med ODbL
for haldata (koden forbliver MIT) og downloadlink til landefilerne.

I dag ligger krediteringen på hal-siderne og licensen på `/data/` og i hver GeoJSON-fil. En særskilt `data/LICENSE` er
ikke lavet.

# Mangler og idéer

1. **De sidste danske data** (se "Stadig åbent" under [Fejl i de nuværende data](#fejl-i-de-nuværende-data)).
2. **Den månedlige opdatering**, inklusive researchens vagt: Falder antallet af haller i et land med mere end 20 %,
   gemmes intet, og der sendes besked.
3. **`type=unknown`-hallerne:** en lille regel for navne ("Boulder", "Bloc", "Kletterhalle") kan give type uden at gætte
   på inde/ude.
4. **Strengere dubletregler** fra researchen, som ikke er bygget:

| Regel | Handling |
|-------|----------|
| Samme OSM-id | Samme hal |
| Fælles særord i navnet og under 2 km | Saml. Navnematch går forud for en nærmere nabo uden fælles navn |
| Under 250 m, men forskellige navne | `review` (i prøven: Søborg Klatreklub og Bison Boulders, 1 m) |
| Samme navn, 2–10 km | `review` (fanger forkerte koordinater) |

Ved sammenlægning vinder manuelle felter. OSM udfylder kun tomme felter.

5. **Lukkede haller og gennemgang** fra researchen, som ikke er bygget ud over `disused`-flaget. "Ret en fejl" åbner i
   dag en OSM-note; `mailto:` blev fravalgt (se [beslutninger.md](beslutninger.md)).

**Lukkede haller**

- `disused:*`/`abandoned:*` i OSM sætter `closed`. Omtaggede haller hentes med de to ekstra linjer i
  forespørgslen, og kendte OSM-id'er (`externalIds.osm`), der mangler i svaret, slås op direkte (samlet i ét kald
  pr. land), så en omtagning uden `disused:sport` også fanges. En manuel post sættes ikke automatisk til `closed`,
  men kommer på `review`-listen.
- Er en hal væk fra to hentninger i træk, bliver den `missing` og skjules efter den tredje. Manuelle poster
  skjules aldrig automatisk.
- Månedligt tjek af websites (ét kald pr. domæne). DNS-fejl eller 404 to gange giver `review`, ikke sletning.
  Facebook-sider kan ikke tjekkes sådan.

**Fejlmelding uden konto**

- På hver halside og i kortets popup: "Meld en fejl".
- Version 1: et `mailto:`-link med halens id i emnet, plus et link til en OSM-note på positionen, så rettelsen
  når kilden. Om anonyme noter stadig er tilladt, skal tjekkes, før linket bygges.
- En formular kræver en server og spamværn. Sitet er statisk, så det venter, til der er et behov.

**Gennemgang:** jobbet skriver `review`-listen til en fil i datagrenen. Godkendelser og afvisninger gemmes i
`data/gyms/overrides.json`, så de overlever næste hentning.

6. **Træklatreparker:** researchen anbefaler klubvægge ja, parker nej. Ingen enkelt tag skiller dem sikkert fra, så fx
   GoMonkey vises i dag. Det kræver en liste over undtagelser eller en regel på navne.

## Ikke undersøgt

- theCrags vilkår (siden svarede 403).
- Datakvaliteten uden for Danmark ud over stikprøver i AT og CH.
- Om Postpass' landegrænser virker for alle lande (kun DK er prøvet), og lande med oversøiske områder.
