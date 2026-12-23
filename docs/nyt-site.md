# Det nye site

Sitet skrives om i syv trin. Designet er valgt og ligger i [nyt-design/](nyt-design/LAES-MIG.md). Den nuværende generator (`scripts/build.mjs`) bygger det site, der er live, indtil det sidste trin.

## Opbygning

| Mappe | Indhold |
|---|---|
| `indhold/` | Alle ord, tekster, adresser og haller som JSON med skemaer. Kender ingen generator. Se [indhold/LAES-MIG.md](../indhold/LAES-MIG.md) |
| `generator/` | Den nye generator i Blood. `kerne/` regner og har ingen adgang til filer eller net. `program/` læser og skriver filer |
| `klient/` | Stil og kode i browseren: `stil.css` til alle sider, `oev.css` til forsiden og quizzen, og TypeScript uden ramme. Pakkes med esbuild til `klient/build/`, som ikke er i git |
| `statisk/` | Skriften, billederne, ikonerne og delingsbillederne, som de skal ligge på sitet |
| `dist/` | Det byggede site. Kommer aldrig i git |

Blood bruges kun, når sitet bygges. Serveren får færdige filer.

## De syv trin

| Nr. | Gren | Indhold | Status |
|---|---|---|---|
| 1 | `nyt/data` | Data i `indhold/`, skemaer og `tjek` | Færdig, klar til PR |
| 2 | `nyt/ord` | Designet, forsiden, ordsiderne, ordlisten, kategorierne og begyndernes ordliste | Færdig, klar til PR |
| 3 | `nyt/haller` | Halsiderne, kortet, "nær mig" og de åbne data | Færdig, klar til PR |
| 4 | `nyt/sider` | Artiklerne, omregneren, ape index, 404 og filerne rundt om siderne | Færdig, klar til PR |
| 5 | `nyt/oevelser` | Kort, dagens runde, quiz, gentagelse og dagens term | Færdig, klar til PR |
| 6 | `nyt/deling` | Del en sætning, ordlisten til print og filtre på hallerne | Færdig, klar til PR |
| 7 | `nyt/skift` | Det nye site tager over, og den gamle generator slettes | |

## Regler, der gælder alle trin

- Udseendet på det nuværende site ændrer sig ikke før trin 7. `node scripts/build.mjs --check` skal være grøn.
- Brugernes fremskridt i `localStorage` beholder sine nøgler og sit format.
- Samme data giver samme filer: generatoren bruger hverken uret eller nettet.

## Blood

Versionen og dens checksum står ét sted: de to linjer øverst i `scripts/install-blood.sh`. En opgradering er at rette dem, køre `scripts/test-install-blood.sh` og derefter testene. Pakken `regex` følger med compileren. Kør `blood pkg lock` i `generator/` efter en opgradering, og commit `package.lock`.

```bash
export PATH="$(scripts/install-blood.sh):$PATH"   # henter Blood første gang, cirka 125 MB. Kræver Clang 16 eller nyere
cd generator && blood pkg fetch
blood test                                        # hele generatoren
cd .. && scripts/tjek.sh                          # kontrollér alle data
```

Kør ét Blood-kald ad gangen: to samtidige kald i den samme mappe afbryder hinanden. Blood 0.0.19 har ingen formatter (`blood fmt` svarer "formatting is not implemented yet"), så CI tjekker ikke formatet endnu.

`tjek` melder alle fejl på én gang, én pr. linje, med fil og felt:

```
indhold/ord/ord.json: terms[hold].related: henviser til ordet "fodhul", som ikke findes
```

Slutkoden er 0 uden fejl, 1 med fejl og 2 ved forkerte argumenter.

Målt i en ren container med 4 kerner og 8 GB:

| Trin i CI | Tid | Hukommelse |
|---|---|---|
| Installer Clang | 11 s | |
| Hent og udpak Blood (uden cache) | 9 s | |
| Hent den låste pakke | 3 s | |
| `blood test`, 31 tests (trin 1) | 17 s | 500 MB |
| Byg og kør `tjek` | 12 s | 371 MB |
| Heraf `tjek` alene på 327 filer | 0,2 s processortid | 45 MB |

## Byg og prøv sitet

```bash
npm ci --ignore-scripts      # TypeScript, esbuild, Playwright og axe. Ingen af dem kommer med på sitet
scripts/byg.sh               # skriver hele sitet i dist/
npm run nyt:test             # det byggede site, browserkodens funktioner og sammenligneren
npm run nyt:ordbilleder      # billederne af sætningerne, når et ord er rettet. Kræver dist/ og Chromium. Byg igen bagefter
npm run nyt:sammenlign       # hver adresse mod det gamle site
npx playwright install chromium firefox webkit
npm run nyt:browser          # layout, axe, tastatur, temaer og siden uden net i tre browsere. Kør én ad gangen med -- firefox
npm run nyt:oevelser         # øvelserne på begge sites, gemt fremgang og skift frem og tilbage på samme adresse
NYT=1 npm run test:browser   # ape index-beregneren med det rigtige statistikscript: tallene må aldrig forlade siden
npm run nyt:nginx            # alle adresser, 301, 404, hoveder, pakning og cache i en rigtig nginx. Kræver Docker
npm run nyt:html             # hver side gennem den HTML-tjekker, der ligger bag validator.w3.org. Kræver Docker
```

Browserprøverne kan deles, så delene kører samtidig: `-- chromium part=1/2` og `-- chromium part=2/2`. De to prøver med Docker bruger et tilfældigt navn og en ledig port og rydder op efter sig selv.

`bl_program byg ROD KLIENT UD` kontrollerer først data som `tjek` og stopper ved fejl. To byg giver de samme bytes.

Skriften og billederne laves sjældent om: `scripts/byg-skrift.py` skærer Lexend til de tegn og vægte, sitet bruger, og `scripts/byg-billeder.mjs` laver billederne i `statisk/billeder/` ud fra dem i `docs/nyt-design/img/`. `scripts/byg-deling.mjs` laver ikonerne og de otte delingsbilleder i `statisk/images/`. Ordene på delingsbillederne kommer fra de byggede forsider, så kør det igen, når forsidens overskrift ændrer sig. En prøve fejler, hvis en side bruger et tegn, skriften ikke har. Navne på haller, byer og forfattere er undtaget.

`scripts/byg-ordbilleder.mjs` laver billedet til hvert ord i `statisk/images/ord/<sprog>/`. Når et ord eller dets sætning er rettet: byg sitet, kør `npm run nyt:ordbilleder`, byg igen, og commit de nye filer. `-- --alle` laver dem alle om, når designet er ændret.

## Sammenligningen med det gamle site

`scripts/sammenlign.mjs` bygger det gamle site i en midlertidig mappe og sammenligner hver side med `dist/`: adresse, titel, beskrivelse, canonical, hreflang, robots, `lang`, delingsfelter (`og:` og `twitter:`), strukturerede data som objekter, links som mængde, overskrifter, brødtekst og tekstens rækkefølge. Tekst og overskrifter er det, der står i `<main>`, før JavaScript kører, uden det, der er skjult for alle eller for skærmlæsere.

Alt, der er anderledes, får den til at fejle, medmindre det står i `scripts/afvigelser.mjs` med en begrundelse. En regel dér fejler selv, når den ikke længere passer på noget. Sidetyper, der ikke er bygget endnu, står i samme fil under `later` med det trin, de hører til. Når et trin er færdigt, skal det slettes derfra.

### Ønskede afvigelser

| Side | Afvigelse | Hvorfor |
|---|---|---|
| Alle | Menuens første punkt hedder "Øv" og går til dagens runde. Før hed det "Flashcards" og gik til forsiden | Forsiden er ikke længere selve øvelsen. Logoet går stadig til forsiden |
| Forsiden | Ny overskrift og nyt indhold: seks sætninger med forklaring, dagens runde, fire greb og omregning af grader. Titel, beskrivelse og strukturerede data er uændret | Det valgte design |
| Forsiden | Først vises dagens runde. Kortet kommer frem, når man begynder, eller når adressen har en kategori eller et niveau | Forsiden er ikke længere selve øvelsen |
| Forsiden | Kategori og sværhedsgrad vælges i to lister i stedet for med knapper | De fylder to linjer på en telefon i stedet for en halv skærm |
| Forsiden | "Din fremgang" vises først, når der er gemt noget | Syv tomme bjælker siger ikke en ny besøgende noget |
| Ordsider | Forklaringen kommer lige efter ordet, og sætningen fra hallen kommer senere eller ved siden af | Det valgte design |
| Syv ordsider pr. sprog | Tegning med tekst | Se [nyt-design/greb.md](nyt-design/greb.md) |
| Begyndernes ordliste | Kategorien gentages ikke på hvert ord, og sætningen står før forklaringen | Kategorien er overskriften lige over |
| Ordsider | Knap, der deler sætningen fra hallen. `og:image` er et billede af sætningen, og teksten til billedet er sætningen selv | Ordets sætning er det, der er værd at dele |
| Ordlisten | Link til ordlisten til print | Ny side, én på hvert sprog |
| Halsider | Filtrene har også "Begge dele" og "Type ikke oplyst", og der er et antal på hver | En hal uden oplyst type må ikke forsvinde i stilhed |
| Halsider | "Type ikke oplyst", når kilden ikke siger, om det er bouldering eller reb. Før stod der bare "Klatrehal" | Det lignede et svar |
| Landesider | By og adresse er skilt med et komma i stedet for en midterprik | Sådan skriver man en adresse |
| Bysider | Pilen mellem links i stien er væk fra teksten | Den sættes af stilen, så en skærmlæser ikke læser den op |
| Halsider | "Brug to fingre til at flytte kortet" og krediteringen "© OpenStreetMap" står under kortet | Én finger ruller siden, og krediteringen kan ikke dække et mærke |
| Quizzens side | Tre knapper til at begynde, gå videre og prøve igen står i siden fra start, men er skjult, til de skal bruges | Det gamle site lavede dem i browseren |
| Kategorier og begyndere | Ingen emoji foran kategorien. De var skjult for skærmlæsere, så sammenligneren ser dem ikke | De ser forskellige ud på hver telefon og passer ikke til tegningerne |

Artiklerne, siden om grader, ape index, om-siden og 404 har ingen afvigelser: titel, beskrivelse, strukturerede data, links, overskrifter og tekst er de samme som før.

Filer, der ikke er sider, skal være ens byte for byte. Reglerne for dem, der ikke er det, står under `files` i `scripts/afvigelser.mjs` og sammenligner resten af indholdet:

| Fil | Afvigelse | Hvorfor |
|---|---|---|
| Sitemaps, `robots.txt` og `security.txt` | Linjen om, at filen er skrevet af `scripts/build.mjs`, er væk. Ordlisten til print er kommet med | Den passer ikke længere. De andre adresser og resten er ens |
| `print.css`, `del.js` og `images/ord/` | Nye filer | Ordlisten til print, delknappen og billederne af sætningerne |
| `terms-data/<sprog>.js` | Hvert ord har også sin adresse og den del af sætningen, der skal fremhæves. Resten er ens | Så skal browseren ikke regne det ud |
| Manifesterne | Farverne er det nye designs mørkegrønne, `#0a3b30` | Det valgte design |
| `sw.js` | Skrevet om i TypeScript. Listen over filer har det nye designs filer | Den gemmer de samme sider og falder tilbage til de samme forsider |
| `nginx.conf` | GeoJSON bliver pakket, og `.woff2` caches i 30 dage som billederne. Kommentarerne er andre | Hallerne på kortet fylder mindre, og skriften bliver ikke spurgt efter ved hvert besøg. Hoveder, CSP og alle 301 er ens |
| Ikoner og delingsbilleder | Nye billeder på de gamle adresser | Det valgte design. Adresserne er ens, så ingen, der har delt en side, får et dødt billede |

## Filerne rundt om siderne

`generator/kerne/drift.blood` skriver sitemaps, `robots.txt`, `CNAME`, `security.txt`, `nginx.conf`, manifesterne og de tre konstanter øverst i `sw.js`. De kommer af de samme data som siderne: sitemaps har præcis de sider, der har en canonical, og omdirigeringerne står i `indhold/sider.json`.

Service workerens version er en hash af alle sider og filer, den kan gemme. En ændring af en side, et script eller et ikon giver et nyt lager, og det samme byg giver den samme version. Navnet begynder som på det gamle site, så det gamle lager bliver ryddet væk ved det første besøg.

`nginx.conf` ligger i `dist/` sammen med siderne. Den må ikke ligge blandt de filer, serveren viser. `tests/drift/nginx.mjs` flytter den, som trin 7 skal gøre det.

## Hallerne

`generator/kerne/flet.blood` samler de tre kilder (manuelle, OpenStreetMap og Wikidata) efter de samme regler som `scripts/lib/world-gyms.mjs` og `osm-gyms.mjs`. De 82 GeoJSON-filer er ens byte for byte, og sammenligneren fejler, hvis de ikke er det. `halsider.blood` laver verdensoversigten, lande- og bysiderne og siden med åbne data.

Blood 0.0.19 kan hverken sortere efter sprog eller fjerne accenter. Det slås op i to tabeller, som er lavet på forhånd:

| Fil | Indhold | Laves af |
|---|---|---|
| `indhold/alfabet.json` | Bogstavernes rækkefølge på hvert sprog og bogstavet uden accent | `node scripts/lav-alfabet.mjs` |
| `indhold/haller/bogstaver.json` | Kyrilliske, græske og georgiske bogstaver med latinske, til byernes adresser | I hånden |

Får en ny hal et tegn, som ikke er i tabellen, stopper `tjek` og siger, hvad man skal køre. `lav-alfabet.mjs --check` kører i `nyt:test` og sammenligner rækkefølgen med browserens egen for alle navne på sitet.

### Hvad Google må se

En side om et land eller en by må kun vises på de sprog, der står i `indhold/haller/indeks.json` for landet, og på engelsk. En by skal have mindst fem haller for at blive vist på engelsk. Lande med under tre haller vises slet ikke. De andre sider har `noindex` og hverken canonical eller hreflang, og hreflang nævner kun de sprog, der må vises. Reglen er den samme som på det gamle site.

### Kortet

`klient/haller.ts` og `kort.ts` bruges kun på halsiderne. Kortet læser hallerne i listen på siden, så de to altid er enige. Det hentes først, når det er ved at komme frem på skærmen. Uden JavaScript, uden kort og uden position kan listen det samme.

Positionen fra "Nær mig" bruges kun til at regne afstande i browseren. Prøverne i `tests/faelles/` kører mod begge sites og kontrollerer hentninger, links, kort, statistik og lager, også efter at der er valgt et filter.

### Målt på Tyskland (438 haller)

| | Gammel | Ny |
|---|---|---|
| HTML | 490 kB, 61 kB pakket | 392 kB, 50 kB pakket |
| Alt, siden henter på en telefon, uden kortbilleder | 167 kB | 143 kB |
| Forespørgsler på en telefon | 34 | 25 |
| Lighthouse, telefon: hastighed / tilgængelighed / god praksis / SEO | 100 / 100 / 100 / 100 | 98 / 100 / 100 / 100 |
| Lighthouse, computer | 100 / 100 / 100 / 100 | 100 / 100 / 100 / 100 |
| Største indhold vist, telefon | 1,1 s | 1,1 s |
| Blokeret tid (TBT), telefon, målt igen i trin 6 | 52 ms | 53 ms |
| Flytning af indhold (CLS) | 0,002 | 0 |

Tallene er medianen af fem kørsler på telefon og to på computer med Lighthouse 13.9.1 mod en lokal server. Kortbilleder og statistik var slået fra. Den blokerede tid er målt igen i trin 6, skiftevis på de to sites, fem gange hver: 34 til 66 ms på det gamle og 34 til 77 ms på det nye. Før stod listen i spalter, og så var tallet 166 ms. Nu springer browseren hallerne uden for skærmen over.

## Øvelserne

| Fil i `klient/` | Indhold |
|---|---|
| `gentagelse.ts` | Kasserne, og hvornår et ord skal ses igen |
| `runde.ts` | Dagens runde og streak |
| `oevelse.ts` og `quizregler.ts` | Udvalg, sværhedsgrad, swipe, dagens term og quizzens spørgsmål |
| `lager.ts` | Læser og skriver `localStorage` og klarer sig uden |
| `oev.ts` og `quiz.ts` | Det, man ser og trykker på |

De fire første regner kun: de rører aldrig siden, og de får lageret og uret udefra. Prøverne i `tests/faelles/` (`gentagelse`, `runde` og `dagens-ord`) kører mod både den gamle og den nye kode.

`tests/browser/oevelser.mjs` kører de samme forløb på begge sites og sammenligner. Den laver fremgang på det ene site, skifter til det andet på samme adresse og kræver de samme tal, også den anden vej og med ødelagte eller fulde lagre. Den prøver også skiftet med den gamle service worker installeret: siden selv er ny ved det første besøg, og den nye service worker tager over cirka et sekund efter.

Ved et skift kan to ting ses kortvarigt. Billeder gemmes først, når de har været vist, så uden net kan de mangle lige efter skiftet. Går man tilbage til det gamle site, kan de nye ikoner blive hængende i browserens eget lager i op til 30 dage.

## Næste skridt

- **Trin 7 og øvelserne:** `terms-data/` kommer fra `dist/`. `tests/browser/oevelser.mjs` og `tests/faelles/` bruger det gamle site og de gamle scripts. Behold en kopi af gemt fremgang fra det gamle site som prøvedata, før de slettes.
- **Trin 7:** Dockerfilen skal hente siderne fra `dist/`, lægge `dist/nginx.conf` i `/etc/nginx/conf.d/default.conf` og fjerne den blandt siderne. `images/`, `scripts/build-images.mjs` og de gamle udgaver af testene slettes sammen med den gamle generator. `tests/drift/nginx.mjs` læser hoveder og omdirigeringer i den gamle `nginx.conf` og skal have dem fra `indhold/` i stedet.
- **CI** kører endnu ikke `nyt:nginx` og `nyt:html`. De kræver Docker, og jobbet, der bygger `dist/`, har det ikke. Når trin 7 bygger imaget fra `dist/`, kan de køre dér.
- **Browserprøverne** (`nyt:browser` og `nyt:oevelser`) kører ikke i CI, fordi runneren ikke har browserne. `app.js`, `quiz.js`, `page-scripts.js`, `gyms-page.js` og skærmdelen af `oev.ts` og `quiz.ts` er kun dækket af `nyt:oevelser`, så en fejl dér bliver først opdaget, når nogen kører den. Giv CI et image med browserne. Indtil da: kør dem lokalt ved ændringer i `klient/` eller i sidernes opbygning. `only=kort` kører kun de prøver, hvis navn indeholder ordet.
- **Ordlisten på papir** er kun prøvet som PDF i Chromium. Print den én gang fra Safari og Firefox, og se, om adressen også dér står på hver side.
- Testen "slugify giver de samme adresser som den gamle generator" læser de gamle ordsider i git. Den skal skiftes ud, når de sider forsvinder i trin 7. Det samme gælder prøverne af vægt og af gemt fremgang i `tests/nyt/`, som læser de gamle filer.
- `tjek` kender ikke `format`, `oneOf` og andre dele af JSON Schema, som vores skemaer ikke bruger. Et ukendt nøgleord er en fejl, så intet krav bliver sprunget over.
