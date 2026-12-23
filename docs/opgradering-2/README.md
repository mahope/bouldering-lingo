# Opgradering 2: skærmbilleder

`efter/` er taget med Playwright (Chrome) mod Docker-imaget for commit-serien efter ecc46ed, 21/12-2026, i 390 og 1366 px, lyst og mørkt tema. OpenStreetMap-fliser og analytics var blokeret under optagelsen, så kortbaggrunden er grå; markører, klynger og lister er de rigtige.

Filnavne: `<sprog>-<side>-<bredde>-<tema>.png`.

| Side | URL |
|---|---|
| `en-world`, `da-world` | `/gyms.html`, `/da/haller.html` (verdensoversigt) |
| `de-country`, `fr-country`, `da-country` | `/de/kletterhallen/oesterreich.html`, `/fr/salles-escalade/suisse.html`, `/da/haller/danmark.html` |
| `en-city` | `/gyms/austria/wien.html` |
| `sv-data` | `/sv/data/` (åbne data) |
| `en-home`, `en-term` | `/`, `/terms/crimp.html` (uændret i denne runde, til sammenligning) |
| `near-me-390-light` | "Find gyms near me" med en position i Innsbruck |

"Før" er skærmbillederne fra første opgradering i [../opgradering-2026-12/efter/](../opgradering-2026-12/efter/), hvor hal-siden kun viste Danmark.

## efter-verden/

Taget 21/12-2026 med Playwright (Chrome) mod Docker-imaget, efter at alle 202 lande var hentet: verdensoversigt (en, da, de), landesider for Tyskland (de, også mørkt tema), Frankrig (fr), USA (en), Spanien (es) og Italien (it), forsider på sv og it, datasiden på nl, en termside og "nær mig" med en position i Innsbruck. Kortfliser og analytics var blokeret, så kortbaggrunden er grå. Samme kørsel kørte axe (WCAG 2.2 AA) på hver side uden fund.

## afslut/

Taget 22/12-2026 mod Docker-imaget efter de låste lande-URL’er og de fjernede blanktegn: Danmark (da), Østrig (de) og Wien (en) i 390 og 1366 px, lyst og mørkt. Siderne skal se ud som før, og det gør de: 14 sider i 4 varianter har samme højde som i cb6feb4, og de pixelforskelle, der blev undersøgt, optræder også, når cb6feb4 måles mod sig selv. axe (WCAG 2.2 AA) gav ét ustabilt fund på Danmark-siden (`target-size` på et "Ret en fejl"-link), som også er set i cb6feb4: 4 af 4 gange i én kørsel, 0 af 12 i den næste. Linket er 44 px højt, og hele fladen kan rammes. Årsagen er ikke fundet.

Efter reviewet: `en-usa-1366-light` og `da-usa-390-dark` viser, at Central Rock Gym Framingham kun står én gang på USA-siden. axe gav 0 fund på USA-siden på en, da og de i 390 og 1366 px, lyst og mørkt.

## oevelse/

Taget 22/12-2026 med Playwright (Chromium) mod Docker-imaget på en, da og de. Alle tilstande i 390 px lyst; `omvendt` og `daglig-start` også i 1366 px mørkt. Filnavne: `<sprog>-<tilstand>-<bredde>-<tema>.png`, hvor tilstanden er `oev` (fri øvelse), `omvendt`, `omvendt-svar`, `daglig-start`, `daglig-kort`, `daglig-faerdig` eller `nulstillet`. Samme kørsel kørte axe (WCAG 2.2 AA) på alle syv tilstande på en, da, de og fr i 390 og 1366 px, lyst og mørkt: 112 målinger uden fund.

Efter reviewet: `fr-daglig-i-gang-390-light` og `it-daglig-i-gang-390-light` viser panelet, når runden genoptages efter ét kort. Taget mod en statisk kopi, ikke Docker-imaget.

Taget 23/12-2026 med Playwright (Chromium) mod Docker-imaget: `omvendt`, `daglig-start` og `daglig-faerdig` på es, it, nl og sv i 390 px lyst. Samme kørsel kørte axe (WCAG 2.2 AA) på alle syv tilstande på da, es, it, nl og sv i 390 og 1366 px, lyst og mørkt: 140 målinger uden fund. En tidligere kørsel gav ét kontrastfund på knappen "Forklaring først" (da, 1366 px, mørkt), målt lige efter et klik; det kunne ikke genskabes i 72 målrettede målinger.

## ape-index/

Taget 23/12-2026 med Playwright (Chrome) mod repoets filer, serveret med CSP'en fra `nginx.conf`: beregneren med et resultat på en, da og de i 390 og 1366 px, lyst og mørkt, og hele siden i lyst tema (`-hele`). Samme kørsel (`npm run test:browser`) kørte axe (WCAG 2.2 AA) på fejl, resultat og fod/tommer på alle 8 sprog i 390 og 1366 px, lyst og mørkt: 96 målinger uden fund.
