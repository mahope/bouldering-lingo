# Indholdet på sitet

Alle ord, tekster, adresser og haller ligger her som JSON, artiklerne som HTML. Filerne ved intet om, hvilken generator der læser dem. Den nuværende (`scripts/build.mjs`) og den nye (`generator/`) bruger de samme filer.

Efter en rettelse:

```bash
scripts/tjek.sh          # alle fejl i data på én gang, med fil og felt (kræver Clang)
node scripts/build.mjs   # skriver sitet
npm test
```

Hver filtype har et JSON Schema i `skema/`, og alle felter er beskrevet dér. Skemaerne siger, hvordan en fil skal se ud. Alt, der går på tværs af filer (henvisninger, dubletter, adresser), står i `generator/kerne/`.

## Filerne

| Fil | Indhold |
|---|---|
| `site.json` | Sitets adresse og navn, gamle værter, forfatter, mailen i `security.txt` og indstillinger til statistikken |
| `forside.json` | Forsidens valg: seks sætninger pr. sprog, fire greb og de grader, der vises. `mark` er det, der streges under, og skal stå i ordets eksempel præcis én gang |
| `greb.json` | Tegningerne af greb: hvilket ord, hvilket snit og teksten under. Selve stregerne er i `generator/kerne/greb.blood` |
| `sprog.json` | Sitets sprog med adressens præfiks, navn, citationstegn, måneder, og hvordan datoer, tusinder og decimaler skrives. Hvor sproget tillader det, også skabelonen for "i {country}". `default` er standardsproget |
| `alfabet.json` | Bogstavernes rækkefølge på hvert sprog og bogstavet uden accent. Skrives af `scripts/lav-alfabet.mjs`. Ret den ikke i hånden |
| `sider.json` | Adressen på hver side på hvert sprog, mapperne til ordsider og halsider og omdirigeringer fra gamle adresser |
| `ord/ord.json` | Kategorier og ord: id, kategori, niveau og beslægtede ord. Fælles for alle sprog |
| `ord/<sprog>.json` | Navn, forklaring og eksempel for hvert ord og navn og beskrivelse for hver kategori. `mark` er ordet, som det står i eksemplet, når det er bøjet eller delt ("Skift fod" for Fodskift). Det bliver fremhævet på ordets side, i øvelserne og på billedet. Uden `mark` leder generatoren selv efter ordet |
| `tekster/<sprog>.json` | Alle tekster i brugerfladen |
| `artikler/<side>.<sprog>.html` | Artikler. Øverst titel og beskrivelse mellem to linjer med `---`, derefter HTML |
| `lande.json` | Verdensdele og lande: navn og adressedel på hvert sprog |
| `grader.json` | Tabellerne i graderingsomregneren |
| `ape-index.json` | Studierne og gennemsnittene på siden om ape index |
| `haller/manuelle.json` | Haller, der er tjekket i hånden, med regioner, kilder og licenser |
| `haller/indeks.json` | Hvilke hal-sider søgemaskinerne må vise |
| `haller/ikke-dubletter.json` | Par af haller, der ligner hinanden, men er to steder |
| `haller/bogstaver.json` | Kyrilliske, græske og georgiske bogstaver med latinske, til byernes adresser. Et ændret bogstav flytter sider |
| `haller/bynavne.json` | Stavemåder af byer og Wikidata-id'er på delstater, der ikke er byer |

De hentede haller ligger i `data/haller/` (OpenStreetMap og Wikidata). Ret dem ikke i hånden: næste hentning skriver dem om. Melder `tjek` et ukendt tegn bagefter, så kør `node scripts/lav-alfabet.mjs`.

## Regler for id'er

- Små bogstaver, tal og bindestreg: `heel-hook`.
- **Et ords id må aldrig ændres.** Brugernes fremskridt ligger i deres egen browser under id'et.
- En manuel hal begynder med landekoden: `dk-boulders-aalborg`. Lande er ISO-koder med store bogstaver.
- Et ords adresse laves af navnet på hvert sprog. Ændres navnet, flytter siden, og så skal den gamle adresse under `redirects` i `sider.json`. Det samme gælder en adressedel i `lande.json`.

## Niveau

`level` er 1 (let, møder man på de første besøg), 2 (mellem) eller 3 (svær, specialord). Ord med `beginner: true` skal have niveau 1, og hver kategori skal have ord på alle tre niveauer, ellers viser filteret en tom liste.

## Pladsholdere

I `tekster/` står pladsholdere i enkelte krøllede parenteser: `{count}`. Hver tekst har sin egen liste i skemaet (`x-felter`), og et sprog skal bruge de samme som standardsproget. `{inCountry}` ("i Danmark") kan kun bruges på sprog med `inCountry` i `sprog.json`. De andre sprog bruger `{country}`.

I `artikler/` er de dobbelte: `{{url:<side>}}`, `{{term:<ord>}}`, `{{source:<studie>}}`, `{{count}}`, `{{categories}}`, `{{calculator}}`, `{{averages}}` og `{{sources}}`.

## Licenser

- **Haldata er ODbL.** Hallerne i `data/haller/osm/` kommer fra OpenStreetMap (© OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright)). Det samlede datasæt, sitet udgiver, er også ODbL, og kilden skal nævnes.
- `data/haller/wikidata.json` kommer fra Wikidata (CC0).
- Hver manuel hal har `license`: `own`, når oplysningerne er samlet af os selv, og `odbl`, når koordinaterne kommer fra OpenStreetMap.
