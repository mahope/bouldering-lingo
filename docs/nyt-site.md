# Det nye site

Sitet skrives om i syv trin. Designet er valgt og ligger i [nyt-design/](nyt-design/LAES-MIG.md). Den nuværende generator (`scripts/build.mjs`) bygger det site, der er live, indtil det sidste trin.

## Opbygning

| Mappe | Indhold |
|---|---|
| `indhold/` | Alle ord, tekster, adresser og haller som JSON med skemaer. Kender ingen generator. Se [indhold/LAES-MIG.md](../indhold/LAES-MIG.md) |
| `generator/` | Den nye generator i Blood. `kerne/` regner og har ingen adgang til filer eller net. `program/` læser og skriver filer |
| `klient/` | Koden i browseren, i TypeScript. Findes ikke endnu |
| `dist/` | Det byggede site. Kommer aldrig i git |

Blood bruges kun, når sitet bygges. Serveren får færdige filer.

## De syv trin

| Nr. | Gren | Indhold | Status |
|---|---|---|---|
| 1 | `nyt/data` | Data i `indhold/`, skemaer og `tjek` | Færdig, klar til PR |
| 2 | `nyt/ord` | Ordsiderne | |
| 3 | `nyt/haller` | Halsiderne | |
| 4 | `nyt/sider` | Forsiden, artiklerne og resten af siderne | |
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
| `blood test`, 31 tests | 17 s | 500 MB |
| Byg og kør `tjek` | 12 s | 371 MB |
| Heraf `tjek` alene på 327 filer | 0,2 s processortid | 45 MB |

## Næste skridt

- Trin 2: ordsiderne i `generator/`. Prøven i `nyt-design/blood-proeve/` viser en mulig opbygning, men skal gennemgås, ikke kopieres.
- `SITE_URL`, sitets navn, forfatter og statistikkens indstillinger står stadig i `scripts/config.mjs`. De skal i `indhold/`, når den nye generator får brug for dem.
- Testen "slugify giver de samme adresser som den gamle generator" læser de gamle ordsider i git. Den skal skiftes ud, når de sider forsvinder i trin 7.
- `tjek` kender ikke `format`, `oneOf` og andre dele af JSON Schema, som vores skemaer ikke bruger. Et ukendt nøgleord er en fejl, så intet krav bliver sprunget over.
