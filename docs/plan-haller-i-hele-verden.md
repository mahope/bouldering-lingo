# Plan: klatrehaller i hele verden

Issue [#1](https://git.mahoje.dk/mahope/bouldering-lingo/issues/1). Tal og prøvehentning er fra 22. december 2026.

## Anbefaling i kort form

1. **OpenStreetMap (OSM) som eneste massekilde**, hentet ét land ad gangen, højst én gang om måneden pr. land.
2. **De manuelle haller beholdes** og vinder over OSM ved dubletter. OSM supplerer, men kan ikke erstatte dem:
   i Danmark genfandt prøven automatisk 18 af 64 (28 %), og med et manuelt blik på navnene ca. 23 (36 %).
3. **Nye OSM-haller vises først efter et menneskeligt tjek** for de første lande. Rådata indeholder træklatreparker,
   legetårne og fyrtårne.
4. **Hele haldatabasen udgives under ODbL.** Det er en beslutning for Mads (se "Åbne beslutninger").
5. **Kør hentningen som natligt cron-job på agent-worker**, der pusher en datagren. Siderne bygges i Docker.
6. **Ret de danske data først.** Prøven viste forkerte adresser på det nuværende kort (se nedenfor).

## Kilder

| Kilde | Licens og vilkår | Estimeret antal haller | Brug |
|-------|------------------|------------------------|------|
| OpenStreetMap | ODbL 1.0: kreditering og share-alike | ca. 2.800–4.500 (skøn, se nedenfor) | Hovedkilde |
| Wikidata | CC0 | ca. 60 (DE 22, US 13, CA 4, CH 4, resten 1–3, DK 0) | Kun supplement, fx officiel website |
| Hallernes egne sider | Fakta (navn, adresse) må noteres. Respektér `robots.txt` og vilkår | 0 nye, bruges til verifikation | Tjek og rettelser, ikke opdagelse |
| 27crags | Vilkårene forbyder automatiske forespørgsler og scraping af indhold | 0 | Bruges ikke uden skriftlig tilladelse |
| Mountain Project (ejet af onX) | onX' vilkår: kun privat, ikke-kommerciel brug, ingen crawlere eller scrapere | 0 | Bruges ikke |
| theCrag | Vilkårssiden svarede 403, så vilkårene er **ikke læst** | 0 | Bruges ikke, før de er læst og der er givet tilladelse |

### Grundlaget for OSM-skønnet

- [taginfo](https://taginfo.openstreetmap.org/tags/sport=climbing): 96.299 objekter har `sport=climbing`, men
  langt de fleste er ruter og klipper (52.050 har `climbing=route_bottom`, 13.860 `climbing=crag`).
- 5.140 objekter har både `sport=climbing` og `leisure=sports_centre`. Det er det bedste enkelttal for haller.
- Et samlet verdensudtræk med vores filter blev ikke talt: forespørgslen løb tør for tid efter 5 minutter.
- I Danmark gav filteret 50 "hal"-kandidater og 12 usikre. Et groft gennemsyn af navnene tyder på, at kun
  omkring 55–65 % af de 50 er rigtige klatresteder. Den nedre grænse på 2.800 er 5.140 ganget med 55 %
  (65 % giver 3.300). Den øvre grænse på 4.500 er et løst gæt, der giver plads til haller, som ikke er tagget
  `leisure=sports_centre`. Det er et **skøn fra ét land**, ikke en optælling.

### Forespørgslen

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

Match prioriterer navn før afstand (eksakt navn, derefter fælles særord, derefter nærmeste). Importøren skal
følge samme regel, ellers tager en nabo (fx en løs "Klatrevæg") klubbens plads.

**Det OSM har, som vi mangler** (kandidater, ikke verificeret): Beta Boulders (Østerbro, Sydhavn, Vanløse),
Bison Boulders (to steder), Aalborg Klatreklub (to steder), GAME Streetmekka Aalborg og Sydfyns Forening for
Kreativ Bevægelse.

**Det OSM har, som ikke hører til:** træklatre- og aktivitetsparker (GoMonkey, Gorilla Park, Camp Adventure,
Junglefun) og fx Skjoldnæs Fyr. Ingen enkelt tag skiller dem sikkert fra.

**Typen mangler ofte:** kun 11 af de 44 OSM-kandidater kan få en disciplin (boulder/reb) ud fra tags og navn.

### Fejl i de nuværende data

[boulders.dk/gyms](https://boulders.dk/gyms) angiver andre adresser end `gyms.js` for 6 af 11 Boulders-haller:

| Hal | I `gyms.js` | Hallens egen side |
|-----|-------------|-------------------|
| Amager | Vermlandsgade 51 | Amager Landevej 233, 2770 Kastrup |
| Hvidovre | Avedøreholmen 90 | Strandmarksvej 20, 2650 Hvidovre |
| Valby | Gammel Køge Landevej 55 | Pakkerivej 27, 2500 Valby |
| Vanløse | Vanløse Allé 100 | Vanløse Torv 1, 2720 Vanløse |
| Sydhavn | Sjællandsbroen 2 | Bådehavnsgade 38, 2450 København |
| Aarhus Nord | Katrinebjergvej 105 | Graham Bells Vej 18A, 8200 Aarhus N |

Odense City stemmer (Wichmandsgade 11; `gyms.js` staver den "Wichmannsgade"). Siden viser desuden en anden
Odense-hal, Rosengårdcentret (Ørbækvej 75), som "Åbner 2027". Den skal først på kortet, når den er åbnet.

Målt mod koordinaterne på hallens egen side ligger markøren forkert for Amager (5,6 km), Aarhus Nord (3,5 km),
Hvidovre (2,3 km), Sydhavn og Valby (ca. 400 m). Blocs & Walls (2,8 km) og Esbjerg (2,9 km, muligvis to
forskellige steder) afviger fra OSM og bør også tjekkes. Stikprøven dækker kun
Boulders-adresserne, så resten af de 64 bør gennemgås. Det hører i sit eget issue før verdensudrulningen.

## Drosling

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

## Datamodel

Én fil pr. land, `data/gyms/<cc>.json`, som udvider det skema, `gyms.js` har i dag:

```json
{ "id": "dk-boulders-aalborg", "name": "Boulders Aalborg", "country": "DK", "city": "Aalborg",
  "lat": 57.029041, "lng": 9.9755, "website": "https://boulders.dk",
  "disciplines": ["boulder"], "source": "manual-2026-03", "license": "odbl",
  "externalIds": { "osm": "node/123" }, "lastSeen": "2026-12-22", "status": "active" }
```

- **Type:** `boulder`, `rope`, begge, eller tom (ukendt). Tom skal være tilladt og vises som "ukendt". Gæt ikke.
- **By:** `addr:city`, ellers nærmeste by fra [GeoNames](https://www.geonames.org/) `cities1000` (CC BY 4.0,
  krediteres), slået op lokalt. Ingen massekald til Nominatim.
- **Region:** bliver valgfri. Danmarks regioner beholdes.
- **`status`:** `active`, `missing`, `closed`, `review`.
- **`id`** ændres aldrig. Nye OSM-haller får `<cc>-<slug>`, og OSM-id'et gemmes i `externalIds`.
- **Ingen telefon eller e-mail** gemmes, heller ikke når OSM har dem.

### Dubletter

| Regel | Handling |
|-------|----------|
| Samme OSM-id | Samme hal |
| Fælles særord i navnet og under 2 km | Saml. Navnematch går forud for en nærmere nabo uden fælles navn |
| Under 250 m, men forskellige navne | `review` (i prøven: Søborg Klatreklub og Bison Boulders, 1 m) |
| Samme navn, 2–10 km | `review` (fanger forkerte koordinater) |

Ved sammenlægning vinder manuelle felter. OSM udfylder kun tomme felter.

### Licens

ODbL kræver kreditering, og at en afledt database deles under ODbL. Når manuelle og OSM-poster samles og
afdubleres, er resultatet en afledt database. Derfor: kreditering på kort og halsider, `data/LICENSE` med ODbL
for haldata (koden forbliver MIT) og downloadlink til landefilerne.

## Kvalitet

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

## Visning

- **Sider:** `/gyms.html` bliver verdensoversigt. Nye: `/gyms/<land>/` og `/gyms/<land>/<by>.html`, og på dansk
  `/da/haller/<land>/<by>.html`, med `hreflang`, canonical og `ItemList`-JSON-LD som resten af sitet.
  Bysider laves kun ved mindst 3 haller, så vi undgår tynde sider.
- **Søgning:** et lille indeks (navn, by, land, fil) hentes, når man går i søgefeltet.
- **Data til kortet:** en statisk GeoJSON-fil pr. land, hentet efter behov. Ved udzoomet verdenskort vises ét tal
  pr. land fra en lille oversigtsfil. CSP'en tillader allerede `connect-src 'self'`.
- **Klynger:** [`supercluster`](https://github.com/mapbox/supercluster) (Mapbox, ISC, afhænger af `kdbush`),
  lagt i `vendor/` ligesom Leaflet. Pakken skal vurderes efter reglen for nye pakker, når den installeres.
- **Ydelse:** startsiden og verdenssiden må ikke indlejre alle haller (i dag ligger de i HTML'en). Halsiderne
  **må ikke i service workerens precache**, som i dag tager alle sider undtagen termsiderne.
- **Sitemap:** del i et indeks med en fil pr. sprog.

## Drift

| | agent-worker-cron (anbefalet) | Planlagt CI-job |
|---|---|---|
| Cache og rotation mellem kørsler | Ligger på disken | Skal gemmes særskilt |
| Natvindue og lange pauser | Ligetil | Optager en CI-runner i timevis |
| Overvågning | Skal have egen besked ved fejl | Rødt job |

Flow: cron kl. 01 → script (uden AI) henter op til 10 lande → skriver `data/gyms/*.json` → tests → push af en
datagren → PR og CI → merge → Docker-build → deploy via deploy-hub. De første tre måneder merger Mads selv.

**Byg i Docker i stedet for at committe HTML.** I dag er al HTML genereret og committet. Med tusindvis af halsider
giver det store diffs hver nat. `Dockerfile` bør derfor få et Node-byggetrin, der genererer halsiderne, mens data
(JSON) ligger i git. `.dockerignore` skal tilpasses, for den udelukker i dag `src` og `scripts`.

Sitets README siger, at deploy sker manuelt, og der ligger ingen beskrivelse af deploy-hub i repoet. Koblingen
til deploy-hub skal derfor bekræftes, før trin 5.

## Faser

| Trin | Indhold | Færdig når |
|------|---------|------------|
| 0 | Ret de danske data og tilføj manglende, åbne haller efter tjek | Alle poster tjekket mod hallens egen side |
| 1 | Datamodel: `data/gyms/dk.json`, licensfil, kreditering | Siden ser ud som i dag, tests grønne |
| 2 | Importør med drosling, dubletregler og `review`-liste, tests på gemte svar | Tør kørsel for DK, SE, NO |
| 3 | Visning: landesider, bysider, klynger, søgning, fejlmelding | Lighthouse på mobil ikke dårligere end i dag |
| 4 | Norden, derefter DE, NL, GB, FR, US, et par lande ad gangen | Stikprøve pr. land godkendt |
| 5 | Cron, datagren og deploy | Én måned uden manuelle indgreb |

## Åbne beslutninger (Mads)

1. Må hele haldatabasen udgives under **ODbL**? Ellers skal OSM-data holdes i et helt adskilt lag uden
   sammenlægning med de manuelle poster.
2. Skal **klubvægge, skolevægge og træklatreparker** med? Anbefaling: klubber ja, parker nej.
3. Hvilken **mailadresse** skal fejlmeldinger gå til?
4. Er den manuelle **godkendelse af nye haller** i orden de første måneder?

## Ikke undersøgt

- Dækning og datakvalitet uden for Danmark.
- theCrags vilkår.
- Deploy-hub.
- Om Postpass' landegrænser virker for alle lande (kun DK er prøvet), og lande med oversøiske områder.
