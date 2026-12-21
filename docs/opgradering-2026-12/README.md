# Opgradering december 2026: skærmbilleder og målinger

## Skærmbilleder

`foer/` er det gamle site (master før opgraderingen), `efter/` er grenen `opgradering/2026-12`, serveret fra
Docker-imaget med den genererede nginx-config. Hver side findes i fire varianter: `mobil` (390 × 844) og
`desktop` (1366 × 900), i `light` og `dark` tema.

| Før | Efter |
|-----|-------|
| `foer/index-*` (dansk forside) | `efter/index-*` (engelsk forside), `efter/da_index-*` (dansk forside) |
| `foer/termer-*` | `efter/da_termer-*`, `efter/terms_crimp-*` (ny side pr. term) |
| `foer/kategorier-*` (siden var tom) | `efter/da_kategorier-*` |
| `foer/haller-*` | `efter/da_haller-*` |
| `foer/gradering-*` | `efter/grades-*` |
| – | `efter/quiz-*` (ny) |

## Lighthouse (mobil, standardindstillinger)

Målt 20/12-2026 mod Docker-imaget på localhost med Lighthouse 13.9 og Chrome Stable.

| Side | Performance | Accessibility | Best practices | SEO |
|------|-------------|---------------|----------------|-----|
| Alle 10 engelske hovedsider og `/terms/heel-hook.html` | 100 | 100 | 100 | 100 |
| Alle 10 danske hovedsider og `/da/termer/haand-fod-match.html` | 100 | 100 | 100 | 100 |

Før rettelserne lå forsiden på 78 (CLS 0,55, fordi JS-elementer blev vist efter indlæsning) og hal-siden på 74.
