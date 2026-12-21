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
