# Det nye site

Sitet skrives om i syv trin. Designet er valgt og ligger i [nyt-design/](nyt-design/LAES-MIG.md). Den nuværende generator (`scripts/build.mjs`) bygger det site, der er live, indtil det sidste trin.

## Opbygning

| Mappe | Indhold |
|---|---|
| `indhold/` | Alle ord, tekster, adresser og haller som JSON med skemaer. Kender ingen generator. Se [indhold/LAES-MIG.md](../indhold/LAES-MIG.md) |
| `generator/` | Den nye generator i Blood. `kerne/` regner og har ingen adgang til filer eller net. `program/` læser og skriver filer |
| `klient/` | Stil og kode i browseren: `stil.css` og TypeScript uden ramme. Pakkes med esbuild til `klient/build/`, som ikke er i git |
| `statisk/` | Skriften og de færdige billeder, som de skal ligge på sitet |
| `dist/` | Det byggede site. Kommer aldrig i git |

Blood bruges kun, når sitet bygges. Serveren får færdige filer.

## De syv trin

| Nr. | Gren | Indhold | Status |
|---|---|---|---|
| 1 | `nyt/data` | Data i `indhold/`, skemaer og `tjek` | Færdig, klar til PR |
| 2 | `nyt/ord` | Designet, forsiden, ordsiderne, ordlisten, kategorierne og begyndernes ordliste | Færdig, klar til PR |
| 3 | `nyt/haller` | Halsiderne | |
| 4 | `nyt/sider` | Artiklerne og resten af siderne | |
| 5 | `nyt/oevelser` | Øvelserne | |
| 6 | `nyt/deling` | Deling | |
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
npm run nyt:sammenlign       # hver adresse mod det gamle site
npx playwright install chromium firefox webkit
npm run nyt:browser          # layout, axe, tastatur og temaer i tre browsere. Kør én ad gangen med -- firefox
```

`bl_program byg ROD KLIENT UD` kontrollerer først data som `tjek` og stopper ved fejl. To byg giver de samme bytes.

Skriften og billederne laves sjældent om: `scripts/byg-skrift.py` skærer Lexend til de tegn og vægte, sitet bruger, og `scripts/byg-billeder.mjs` laver billederne i `statisk/` ud fra dem i `docs/nyt-design/img/`. En prøve fejler, hvis en side bruger et tegn, skriften ikke har.

## Sammenligningen med det gamle site

`scripts/sammenlign.mjs` bygger det gamle site i en midlertidig mappe og sammenligner hver side med `dist/`: adresse, titel, beskrivelse, canonical, hreflang, robots, `lang`, delingsfelter (`og:` og `twitter:`), strukturerede data som objekter, links som mængde, overskrifter, brødtekst og tekstens rækkefølge. Tekst og overskrifter er det, der står i `<main>`, før JavaScript kører, uden det, der er skjult for alle eller for skærmlæsere.

Alt, der er anderledes, får den til at fejle, medmindre det står i `scripts/afvigelser.mjs` med en begrundelse. En regel dér fejler selv, når den ikke længere passer på noget. Sidetyper, der ikke er bygget endnu, står i samme fil under `later` med det trin, de hører til. Når et trin er færdigt, skal det slettes derfra.

### Ønskede afvigelser

| Side | Afvigelse | Hvorfor |
|---|---|---|
| Alle | Menuens første punkt hedder "Øv" og går til dagens runde. Før hed det "Flashcards" og gik til forsiden | Forsiden er ikke længere selve øvelsen. Logoet går stadig til forsiden |
| Forsiden | Ny overskrift og nyt indhold: seks sætninger med forklaring, dagens runde, fire greb og omregning af grader. Titel, beskrivelse og strukturerede data er uændret | Det valgte design |
| Forsiden | Øvelsen, "Dagens term" og "Din fremgang" er der ikke | De bygges i trin 5 |
| Ordsider | Forklaringen kommer lige efter ordet, og sætningen fra hallen kommer senere eller ved siden af | Det valgte design |
| Syv ordsider pr. sprog | Tegning med tekst | Se [nyt-design/greb.md](nyt-design/greb.md) |
| Begyndernes ordliste | Kategorien gentages ikke på hvert ord, og sætningen står før forklaringen | Kategorien er overskriften lige over |
| Kategorier og begyndere | Ingen emoji foran kategorien. De var skjult for skærmlæsere, så sammenligneren ser dem ikke | De ser forskellige ud på hver telefon og passer ikke til tegningerne |

## Næste skridt

- **Trin 5** skal få forsiden til at åbne øvelsen på `/?mode=daily#practice`, `/?category=<kategori>` og `/?level=<niveau>`. Links fra ordsider, kategorier og menuen peger allerede dertil, og afsnittet med `id="practice"` er pladsen til den.
- **Trin 7** skal have service worker, manifester, sitemap, robots.txt og `nginx.conf` med. `/skrift/` og `/billeder/` skal have en cache-regel dér: uden den bliver de spurgt efter ved hvert besøg. Farverne i manifesterne skal passe til det nye design.
- Browserprøverne kører ikke i CI, fordi runneren ikke har browserne. Kør dem lokalt ved ændringer i `klient/` eller i sidernes opbygning.
- Testen "slugify giver de samme adresser som den gamle generator" læser de gamle ordsider i git. Den skal skiftes ud, når de sider forsvinder i trin 7. Det samme gælder prøverne af vægt og af gemt fremgang i `tests/nyt/`, som læser de gamle filer.
- `tjek` kender ikke `format`, `oneOf` og andre dele af JSON Schema, som vores skemaer ikke bruger. Et ukendt nøgleord er en fejl, så intet krav bliver sprunget over.
