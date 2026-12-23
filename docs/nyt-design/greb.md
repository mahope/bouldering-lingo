# Tegningerne af greb

Syv greb er tegnet i kode i `generator/kerne/greb.blood`: forfra og i tværsnit. Teksten under hver tegning står i `indhold/greb.json` på otte sprog og siger kun det, tegningen viser. Farverne kommer fra temaet, så de samme tegninger bruges i lyst og mørkt.

Skemaet viser, hvilken del af ordets egen forklaring (`indhold/ord/da.json`) hver tegning dækker, og hvad der kun står i teksten.

| Ord | Forklaringen siger | Tegningen viser det sådan | Kun i forklaringen |
|---|---|---|---|
| Crimp | "En lille kant", "fingrene skarpt bøjet i mellemleddet" | Forfra: en smal, vandret liste. Tværsnit: kun fingerspidsen er på kanten, og fingeren knækker skarpt | Tommelen, der låses hen over (full crimp), og belastningen på sener og ringbånd |
| Sloper | "Et afrundet greb uden egentlig kant", "friktion fra hele hånden" | Forfra: en rund kuppel. Tværsnit: buen har ingen kant, og fingre og håndflade følger den | At vægten skal være under grebet |
| Jug | "Et stort, dybt greb, du kan lukke hånden om" | Forfra: en stor åbning foroven. Tværsnit: en dyb læbe, som fingrene når ind over | At det er et godt sted at hvile |
| Pinch | "klemmer mellem tommelen og de andre fingre" | Forfra: et smalt, lodret greb med en pil fra hver side. Tværsnit fra oven: tommelen på den ene side og fingrene på den anden | |
| Pocket | "Et hul, du stikker en eller flere fingre ind i" | Forfra: et hul midt i grebet. Tværsnit: en finger inde i hullet | Hvor mange fingre der er plads til, og at små pockets er hårde for senerne |
| Undercling | "vender nedad", "holder nedefra med håndfladen opad" | Åbningen er i bunden, hånden kommer nedefra, og pilen peger op | At fødderne skal højt, og at kroppen lænes væk fra grebet |
| Sidepull | "Et lodret greb, du trækker sidelæns i" | Samme greb som undercling, vendt en kvart omgang. Pilen peger til siden, væk fra åbningen | Modtrykket fra krop og fødder |

Undercling og sidepull er tegnet som det samme greb med vilje: det er retningen, der gør forskellen.

## Ord, der ikke er tegnet

De andre ord viser deres sætning fra hallen stort i toppen. Gaston, half crimp og open hand kunne også tegnes, men de adskiller sig ved, hvordan armen og fingrene står, og det kan de her enkle tværsnit ikke vise overbevisende.

## En ny tegning

1. Tilføj `front_of` og `section_of` for ordets id i `generator/kerne/greb.blood`.
2. Skriv teksten på otte sprog i `indhold/greb.json`, og vælg `section`: `side` eller `above`.
3. Udfyld en række i skemaet ovenfor. Kan den ikke udfyldes, passer tegningen ikke til forklaringen.
