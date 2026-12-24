# Beslutninger, opgradering 2 (december 2026)

Tekniske og designmæssige valg truffet undervejs, med begrundelse. Nyeste nederst.

## Haller i hele verden

- **OpenStreetMap (ODbL) er hovedkilden, Wikidata (CC0) supplerer.** Kommercielle kataloger hentes ikke (se planen). Wikidata udfylder kun huller og overskriver aldrig en OSM- eller manuel hal: en manglende hjemmeside kræver samme navn inden for 1 km, en hal med både samme navn og samme hjemmeside inden for 2 km er den samme (Wikidata afrunder koordinater), og en ny hal må ikke ligge oven i en vist eller lukket hal. Kilden står på hver post (`source`, `websiteSource`, `wikidata`). Wikidata kender kun 37 klatrehaller med koordinater, så gevinsten er lille. En ny hal beholder den by, Wikidata oplyser; kun dokumenterede navnevarianter skrives om til OSM's stavemåde (Bruges til Brugge), og en delstat eller provins i USA, Canada og Australien regnes ikke for en by (`indhold/haller/bynavne.json`). Delstater kendes på deres Wikidata-id (`cityId` i cachen), ikke på navnet: Washington er både en delstat (Q1223) og en by i Pennsylvania (Q594697). Oplyser Wikidata både en delstat og en by, vinder byen. Kun en hal uden by får byen fra den nærmeste hal inden for 6 km.
- **Kun haller, der er kendt indendørs, vises.** Objekter med ukendt inde/ude var i stikprøver for AT og CH mest klipper, butikker og guider. Hellere færre haller end forkerte. Alt bliver i cachen.
- **Det samlede datasæt udgives under ODbL**, også de manuelt tjekkede danske haller, fordi de flettes med OSM-data i én database (ODbL's share-alike).
- **"Ret en fejl" = anonym OSM-note** på hallens position (`openstreetmap.org/note/new`). Virker uden konto og uden backend, og rettelsen lander dér, hvor dataene kommer fra. En `mailto:` blev fravalgt, fordi rettelser så skulle indarbejdes i hånden og ville blive overskrevet ved næste OSM-hentning.
- **Rutevejledning via OpenStreetMap** (`openstreetmap.org/directions?to=…`) frem for Google Maps: ingen tredjepartssporing, og mobilen kan åbne sin egen kortapp derfra.
- **Alle lande med haller har en side, men ingen tynde sider i søgemaskinerne.** Lande med en eller to haller får en almindelig landeside med kort og "Ret en fejl", men den er `noindex` og ikke i sitemappet. Byer kræver stadig mindst 3 haller; mindre byer står under "Andre steder" på landesiden.
- **Byers slug er ens på alle sprog** (bynavne oversættes ikke); landes slug følger sproget (`/de/kletterhallen/oesterreich.html`, `/fr/salles-escalade/autriche.html`). Landenavnene står fast i `indhold/lande.json` (se "Ét datalag" nederst).
- **Landes slug ligger fast i `indhold/lande.json`** (ISO-kode til navn og slug pr. sprog, lavet ud fra de URL'er, der er live). Var de lavet ud fra navnene ved hvert byg, kunne en ny Node flytte en side uden 301. Tabellen dækker alle lande, også dem uden haller endnu. `scripts/landeslugs.mjs` tilføjer kun manglende lande og ændrer aldrig en slug.
- **"I <land>" som én frase pr. sprog (`inCountry` i `indhold/sprog.json` og `indhold/lande.json`)**, så lande med artikel læses rigtigt: "in the United States", "negli Stati Uniti", "in de Verenigde Staten", "en el Reino Unido". Kun lande, der skal have artikel, har deres egen frase i `lande.json`; resten bruger sprogets skabelon i `sprog.json` med navnet fra `lande.json`. Den tyske og franske indledning er skrevet om til "Deutschland: 438 Boulder- und Kletterhallen …" i stedet for "im Land (Deutschland)".
- **Fransk og tysk landeside-overskrift uden præposition** ("Kletterhallen – Schweiz", "Salles d’escalade – Danemark"), fordi "in der Schweiz"/"au Danemark" kræver artikel og køn pr. land.
- **Leaflet.markercluster 1.5.3**, ikke 2.0.0: 2.0.0 kom 25/11-26 (under en måned gammel) og er bygget om til ESM; 1.5.3 er stabil siden 2021, UMD, virker med Leaflet 1.9.4. Hentet med `npm pack` (ingen installationsscripts), integritet tjekket mod registret (`sha512-vPTw/Bnd…`), lagt i `vendor/` med MIT-licensen.
- **SRI på dynamisk indlæste filer:** `gyms-page.js` sætter `integrity` på Leaflet/markercluster ud fra sha384, som bygget beregner af filerne.
- **"Nær mig" henter de lande, hvis afgrænsning ligger inden for 300 km**, målt i kilometer (en fast margen i grader dækkede for lidt nordpå), og viser de 10 nærmeste haller. Positionen bruges kun i browseren, og kortet zoomer til hallerne, ikke til positionen. Analytics får kun `found`/`none`/`failed`/`denied`.
- **Byer med ikke-latinske navne** får en slug ved translitteration (kyrillisk, græsk, georgisk: `moskva`, `athina`) og ellers `city-` plus en hash af navnet (`東京`). En fuld romanisering af japansk og kinesisk kræver en ordbog, og en forkert læsning er værre end en neutral URL. Søgningen kender både det oprindelige navn og den latinske form.
- **En manuel hal med forkert position rettes i `indhold/haller/manuelle.json`, matchreglen udvides ikke.** Koordinaten tages fra OSM-posten for samme hal, når adressen på hallens egen side passer, og hallen får kilden `manual-2026-12` og licensen `odbl`. `tests/gym-duplicates.test.js` læser den udgivne `world.geojson` og fejler, når en manuel hal og en OSM-hal med samme forenklede navn vises i samme by. "Samme by" er også alt inden for 10 km, fordi OSM ofte skriver forstaden (Tilst, Tårnby). Undtagelser står med begrundelse i `indhold/haller/ikke-dubletter.json`.
- **Boulders Amager står under Kastrup**, som er postbyen i hallens egen adresse, og ikke længere på bysiden for København.
- **Landelisten er hele ISO 3166-1 plus Kosovo**, kontrolleret mod IANA's `iso3166.tab` i en test. AQ, BV, GS, HM, IO, TF og UM er udeladt, fordi de ikke har en fast civil befolkning.
- **OSM Frankrigs Overpass-instans (`overpass.openstreetmap.fr`) står først på listen** over instanser. Den 21/12 kl. 18 svarede overpass-api.de, mail.ru og private.coffee kun med 502/504/500, mens openstreetmap.fr havde ledige pladser og friske data. Droslingen er den samme (ét kald ad gangen, 20 s imellem), og netværksfejl flytter nu også næste forsøg til næste instans.
- **Hvert kald går til næste Overpass-instans, også efter succes** (`scripts/lib/polite-fetch.mjs`). Før skiftede kun fejl instans, så den første hentning gik næsten kun til openstreetmap.fr. `Retry-After` gælder pr. instans, og er alle instanser på pause i over 20 minutter, stopper kørslen.
- **Klyngeradius 70 px og `chunkedLoading` på lande- og bykort.** Med 50 px lå klynger omkring Paris oven i hinanden (axe `target-size`, WCAG 2.5.8). 70 px gav ingen fund på alle 196 engelske lande- og bysider i 390 og 1366 px. `chunkedLoading` deler indlæsningen af fx Tysklands 438 markører i små bidder, så siden ikke blokeres.
- **Lange landesider layoutes efter behov:** halkort uden for skærmen har `content-visibility: auto`, og et pop op-vindue på kortet bygges først, når det åbnes. Tyskland har 438 haller, og begge dele blokerede hovedtråden ved indlæsning.
- **"Ret en fejl"-linkets aria-label begynder med den synlige tekst** på alle sprog (WCAG 2.5.3, label in name), fx "Fehler melden: <hal> auf OpenStreetMap". En test i `tests/gyms-world.test.js` tjekker det på alle hal-sider.
- **Kildedata (`data/haller/`) kommer ikke med i imaget** (`.dockerignore`); kun de genererede `data/gyms/*.geojson` serveres.

## Sikkerhed

- **CSP uden `unsafe-inline`:** den eneste inline-style (kortmarkørens farve) er flyttet til CSS-klasser. Leaflet sætter styles via CSSOM (`el.style.x = …`), som CSP tillader. Det inline theme-script er fortsat tilladt via sin sha256.
- **Al JSON i `<script>`-elementer escapes (`scriptJson` i `scripts/lib/layout.mjs`):** `<`, U+2028 og U+2029 skrives som `\u…`. Hal-navne fra OpenStreetMap kan redigeres af alle og havner i JSON-LD; et navn som `</script>…` kunne ellers lukke elementet og indsætte markup (fundet ved review før deploy). Test i `tests/security.test.js`.
- **"Nær mig"-teksten fortæller, at kortet henter kortbilleder af området fra OpenStreetMap.** Koordinaterne sendes ikke, men fliserne for det viste område gør, som på ethvert kort (`tests/map-privacy.test.js` kører den rigtige Leaflet og kræver, at fliserne er præcis dem, et kort uden kendskab til positionen ville hente); teksten sagde før "sendes ingen steder hen", hvilket var for bredt.
- **`frame-ancestors 'none'` og `X-Frame-Options: DENY`:** sitet skal ikke kunne indlejres.
- **HSTS sættes i nginx** (`max-age=31536000`, uden `includeSubDomains`, fordi vi ikke styrer DNS for alle underdomæner af de to værter). Browsere læser kun HSTS over HTTPS, hvilket svarene er, når Traefik terminerer TLS.
- **`Permissions-Policy: geolocation=(self)`** til "nær mig"; kamera, mikrofon, betaling og USB er slået fra.
- **`/.well-known/security.txt`** genereres med kontakt på mahoje.dk og udløb 360 dage efter seneste haldata, så hver dataopdatering fornyer den. En test fejler, når den er udløbet.

- **Udgående klik sendes til statistikken uden query og hash.** OpenStreetMap-links har hallens koordinater dér, og analytics skal ikke have koordinater.

## SEO

- **Sitemap-indeks** (`/sitemap.xml`) med én sitemap pr. sprog og type (`/sitemaps/<sprog>-pages|terms|gyms.xml`). `lastmod` sættes kun, hvor vi har en rigtig dato (hal-siderne: datoen landet blev hentet); termer og artikler får ingen opdigtet dato.
- **Google ser kun lande- og bysider på landets egne sprog og på engelsk.** De 8 sprogversioner har næsten samme indhold (samme haller, andre overskrifter), så 1.640 af dem var indekseret. Nu er det 214: 101 på engelsk og 113 på de lokale sprog. Tabellen og tærsklen for engelske bysider (mindst 5 haller) ligger i `indhold/haller/indeks.json`, uden for koden, så en anden generator kan læse den samme fil. Et land med flere sprog står under hvert af dem (Schweiz under tysk, fransk og italiensk).
- **Sider uden for indekset er almindelige sider med `noindex`**, ikke redirects: menu, sprogvælger og delte links virker som før. Ikke `nofollow`, så links på siden stadig følges. De har hverken canonical eller hreflang.
- **Ingen hreflang ved kun én indekseret version** og ingen x-default uden en indekseret engelsk side. En dansk side om Odense (4 haller) har derfor kun canonical. Sprogvælgeren linker stadig til alle 8.
- **Strukturerede data:** `SportsActivityLocation` i `ItemList` på lande- og bysider, `BreadcrumbList` på alle hal-sider, `Dataset` på `/data/`.

## Nye funktioner

Graderingsomregneren og dagens term hører til delmål 3, men lå på grenen (7d75c12), før jobbet blev genoptaget med delmål 1 og 2. De er færdige, testede og live sammen med hallerne. Resten af delmål 3 er ikke bygget.

- **Dagens term vælges i browseren** ud fra den lokale dato (`daily-term.js`), så den statiske forside ikke skal bygges om hver dag. Indekset er dag × skridt modulo antal termer, med et skridt der er indbyrdes primisk med antallet, så alle termer vises én gang, før nogen gentages. Termerne sorteres efter id, så nye oversættelser ikke flytter rækkefølgen.
- **Graderingsomregneren har to adskilte tabeller** (boulder: Font/V; ruter: fransk/UIAA/YDS/britisk teknisk). Boulder- og rutegrader omregnes ikke til hinanden. Tabellerne står i HTML'en og virker uden JavaScript; vælgeren fremhæver rækkerne og skriver resultatet i en `role="status"`. Kilde: sammenligningstabellerne i Wikipedia-artiklen "Grade (climbing)". Britisk teknisk grad udelades over 9a, hvor den ikke bruges om hele ruter.
- **Tysk skalanavn "Fb"** for Fontainebleau-skalaen, som tyske klatrere skriver den.

## Øvelsestilstande (delmål 3a)

- **Sværhedsgrad er et felt i `indhold/ord/ord.json` (`level` 1-3), fælles for alle sprog.** Niveauet følger, hvor tidligt en ny klatrer møder ordet, ikke hvor svært trækket er: 1 er de første besøg i hallen, 2 er almindeligt hal-sprog, 3 er specialord og intern jargon. Begyndertermerne er altid niveau 1. Fordelingen er sat i hånden, og alle 21 kombinationer af kategori og niveau har mindst én term (testet), så filtrene aldrig giver en tom liste.
- **Omvendt tilstand er en knap, ikke en tredje tilstand**, så den virker både i fri øvelse og i dagens runde. Begge retninger bruger de samme Leitner-kasser; to sæt kasser ville fordoble gentagelserne og gøre "lært" tvetydigt.
- **Termen skjules i sin egen forklaring** (`[…]`, også med korte endelser), fordi 24-37 forklaringer pr. sprog nævner ordet selv. Sammensatte ord og ordets navn på et andet sprog står stadig og kan være et hint.
- **Dagens runde spørger hvert kort én gang**, uden at "Ikke endnu" kommer igen i runden, så den altid er 10 kort. Svarene tæller i de samme kasser, så kortet kommer igen i fri øvelse.
- **Én sprunget dag stopper streaken.** Det er den regel, folk kender fra andre apps, og den kan forklares i én sætning. Længste streak huskes. Ingen "frys" eller hviledage.
- **Dagen er brugerens lokale kalenderdag.** En runde, der bliver færdig efter midnat, tæller for den dag, den blev startet. Rejser man mod vest, så datoen går én dag tilbage, er runden stadig taget. En dato længere fremme skyldes et forkert ur og ignoreres, så runden ikke kan låse sig.
- **Kan dagens runde ikke gemmes, fortsætter den i hukommelsen under besøget**, også når der ligger en ældre gyldig tilstand i `localStorage` (fuldt lager). Lageret bliver kilden igen, så snart en skrivning lykkes, også hvis det er en anden fane, der gemmer.
- **Dagens runde rører ikke filtrene for fri øvelse.** Statistikken får `all` for kategori og sværhedsgrad, fordi runden aldrig er filtreret.
- **1 og 2 virker kun, når fokus er i øveområdet** (WCAG 2.1.4). Mellemrum og Enter vender kun kortet, når intet andet er i fokus; før tog mellemrum også tasten fra sprogmenuen. En tast, der holdes nede, løber ikke gennem kortene.
- **Kortet skifter uden vendeanimation.** Før drejede det tilbage med det nye korts svar på bagsiden, så svaret kunne ses et øjeblik.
- **Swipe gælder kun touch og pen**, og knapperne gør det samme (WCAG 2.5.7). Lodret bevægelse scroller siden.

## Ape index-beregner

- **Tallene i et delt link ligger i fragmentet** (`#h=180&s=185&u=cm`), ikke i query-strengen. Browseren sender aldrig fragmentet til en server, så højde og armspænd når hverken serverens log, referrer eller statistikken. `umamiBeforeSend` fjerner desuden både query og fragment. Siden sætter også Umamis egen `data-exclude-hash`, så tallene heller ikke sendes, hvis `page-extras.js` ikke kan hentes. Kun denne side har den, for kun her står der tal om brugeren i fragmentet. Felterne har intet `name`, så heller ikke en almindelig formularafsendelse kan lægge tallene i adressen.
- **Statistikken får kun `action`, `unit` og `lang`.** Fortegnet sendes ikke, for det er en oplysning om kroppen.
- **Længder holdes præcise i cm, og kun visningen afrundes.** Skift mellem enheder kan derfor ikke samle afrundingsfejl. Forskellen vises med én decimal og forholdet med to.
- **80 til 250 cm accepteres**, og forholdet skal være mellem 0,8 og 1,25. Uden for det er en tastefejl (fx meter i stedet for cm) mere sandsynlig end et rigtigt mål. Grænserne er vores valg, ikke medicinske.
- **Teksten under resultatet siger kun større, lige stort eller mindre.** Der er ingen "normal"-grænse, for kilderne giver gennemsnit for grupper, ikke en grænse, og siden giver ingen sundhedsråd.
- **Browsere på amerikansk engelsk starter i fod og tommer**, alle andre i cm.
- **Beregning sker på knap eller Enter**, ikke mens man skriver, så skærmlæsere får resultatet læst op én gang. Rettes et tal, forsvinder det gamle resultat.
- **Kilder:** gennemsnit fra den danske DALFUMAT-undersøgelse (2026) og den amerikanske hærs ANSUR II, klatrestudier med DOI. Forskel og forhold i tabellen regnes ved bygget ud fra studiernes gennemsnit. Seks af kilderne er klatrestudier; Laffaye, Mermier og Ginszt er læst som resumé, resten i fuld tekst. Afsnittet om væggen er mærket som klatrelogik, fordi vi ikke fandt forskning om det.
- **Magiera 2013 nævnes også, hvor det går imod.** Studiet giver både et gennemsnit for klatrere og en model, hvor et højere ape index hænger sammen med lavere præstation. Siden skriver begge dele sammen med forfatternes forbehold.
- **Fravalgt:** påstande om kendte klatreres tal (ingen god kilde), et studie af amerikanske studerende (handler om hjertescreening) og FAQ-opmærkning (siden har ingen spørgsmål og svar i det format).
- **Siden ligger i sidefoden, på forsiden, i begynderguiden og på termsiden**, ikke i topmenuen, som har seks punkter i forvejen. Den er med i service workerens faste cache, så den virker i en hal uden dækning.
- **Tekster og kilder ligger i JSON og sidefiler** (`indhold/tekster/<sprog>.json`, `indhold/ape-index.json`, `indhold/artikler/ape-index.<sprog>.html`), så en ny generator kan bruge dem uændret. Testene læser den færdige HTML.
- **Browsertesten er ikke en del af `npm test`**, som fortsat ikke kræver pakker. Den køres med `npm run test:browser`.

## Ét datalag (nyt site, trin 1)

- **Alle data ligger i `indhold/` som JSON, og begge generatorer læser de samme filer.** Den gamle bygger det site, der er live, indtil det nye tager over. Beviset for flytningen er, at `node scripts/build.mjs` skriver nøjagtig de samme 3.384 filer som før.
- **Ét ord er delt i to:** det fælles (id, kategori, niveau, beslægtede ord) står i `ord/ord.json`, teksterne i én fil pr. sprog. Før lå engelsk og dansk i koden og de andre sprog for sig.
- **Tekster, der før var funktioner, er nu tekster med `{felter}`.** Skemaet siger, hvilke felter hver tekst kan få. "i Danmark" laves af skabelonen `inCountry` i `sprog.json` eller af landets egen undtagelse i `lande.json`. Tysk og fransk har ingen skabelon, fordi forholdsordet afhænger af landet, og deres tekster bruger kun landets navn.
- **Landenes navne er skrevet ned** ligesom deres adresser. Før kom navnene fra Node ved hvert byg, så en ny Node kunne ændre teksten på siderne.
- **Ni tekster er slettet**, fordi ingen side har brugt dem siden den gamle danske halside.
- **`/data.js` og `/gyms.js` findes ikke længere på sitet.** De var kilder til bygget og kunne hentes, men ingen side bruger dem. Browseren får ordene fra `terms-data/<sprog>.js` (nu `oeveord/<sprog>.js`). Kommentaren øverst i de filer nævner stadig de gamle kilder, fordi filerne ikke må ændre sig i dette trin.
- **Skemaerne er almindeligt JSON Schema med to egne nøgleord:** `x-sprog` (nøglerne er sitets sprog) og `x-felter` (de felter, en tekst kan få). Andre værktøjer springer dem over.
- **`tjek` er skrevet i Blood og melder alle fejl på én gang.** Kernen får filerne som data og har ingen adgang til disk eller net. Et nøgleord i et skema, som `tjek` ikke kender, er selv en fejl, så intet krav bliver sprunget over i stilhed.
- **Fejlprøverne ødelægger de rigtige data**, ét sted ad gangen, og kræver præcis de beskeder, det skal give. Små opdigtede data ville ikke vise, om skemaerne virker. Prisen er, at en prøve skal rettes, hvis det sted i data, den bruger, forsvinder.
- **En manuel hal må højst ligge 2 grader uden for landets kendte haller.** Det fanger ombyttede koordinater uden et kort over grænserne.
- **En hal kan stå under to lande** i OpenStreetMap-filerne (86 ligger ved en grænse), så id'er skal kun være unikke inden for hver fil.
- **CI henter Blood fra en cache, men regner checksummen af arkivet hver gang.** En ødelagt cache bliver kasseret og hentet igen.

## Det nye design og ordsiderne (nyt site, trin 2)

- **Forsiden begynder med sætninger, man har hørt i hallen**, ikke med øvelsen. Hver sætning er en `<details>`, så forklaringen kan læses uden JavaScript. Sætningerne er ordenes egne eksempler, og valget af seks pr. sprog ligger i `indhold/forside.json`. `tjek` kræver, at det ord, der streges under, står i sætningen præcis én gang.
- **Hvert sprog har sit eget valg af sætninger.** De skal lyde som noget, man råber på det sprog, så de er ikke oversættelser af hinanden. De danske er valgt uden tankestreg, for ordenes gamle eksempler skal være ens på de to sites og bliver ikke skrevet om her.
- **Det mørke tema er hallen om aftenen**, ikke omvendte farver: grønne vægge og mørke ruder, bobler i mørkegrønt og en lys lilla streg. En åbnet boble er gul i begge temaer, fordi gult altid er svaret på et tryk. Kun det billede, temaet bruger, bliver hentet.
- **Farverne til det mørke tema står to gange i CSS** (systemets valg og knappens valg). `light-dark()` ville klare det med én, men findes ikke i ældre Safari. En prøve holder de to ens.
- **Kontrasten regnes ud i en prøve** for tekst (4,5) og for streger, kanter, fokus og tegninger (3), fordi axe kun ser på tekst.
- **Tekst fra data og færdig HTML er to typer i Blood** (`Text` og `Html`). Tekst escapes, når den sættes ind. En prøve lægger `<`, `"` og `&` i alle tekster og kræver, at de aldrig kommer uændret ud.
- **Al tekst bruger Lexend i én fil på 16 kB** med vægtene 400 til 700 og de tegn, de otte sprog bruger. Det smalle franske mellemrum findes ikke i skriften og kommer fra en anden. Det kan ikke ses.
- **Lange ord får mindre skrift i stedet for at blive delt.** Størrelsen vælges ved bygget efter det længste ord. "Krachtuithoudingsvermogen" står på én linje på en telefon på 390 px. På smallere skærme må browseren dele ordet.
- **Syv greb er tegnet i kode.** De genererede billeder af greb blev kasseret, fordi de viste noget forkert. En tegning i kode kan rettes og følger temaet.
- **Søgningen på ordlisten finder også ordet på de andre sprog**, som før. Statistikken får stadig kun, om søgningen gav noget, og hvilken kategori der blev valgt.
- **Browserkoden er én fil til alle sider** (5,6 kB før pakning). En fil pr. sidetype ville spare under 1 kB og koste et ekstra opslag.
- **esbuild, TypeScript, Playwright og axe er kun til udvikling** og installeres uden install-scripts.
- **Sitets adresse, navn, forfatter og statistikkens id er flyttet til `indhold/site.json`**, så begge generatorer læser det samme.

## Hallerne og kortet (nyt site, trin 3)

- **Sortering og accenter er tabeller, der ligger i git** (`indhold/alfabet.json`), fordi Blood ikke kan nogen af delene. Et script laver dem ud fra de regler, browsere bruger. Et tegn, der mangler, er en fejl i `tjek` og ikke en hal på et tilfældigt sted i listen.
- **De udgivne GeoJSON-filer sammenlignes byte for byte** med det gamle sites. Det er det skrappeste bevis for, at fletningen er den samme.
- **Et mærke er mindst 28 px, og mærker inden for 80 px bliver til en gruppe.** Gruppen står på en af sine haller i stedet for midt imellem dem. Midten kunne ende oven på nabogruppen, og hallernes steder ligger altid langt nok fra hinanden.
- **Én finger ruller siden, og to flytter kortet.** Med en mus trækker man i kortet som ellers, og hjulet ruller siden. Det står under kortet på skærme med touch.
- **Man kan ikke nå mærkerne med Tab.** Listen har de samme haller og links, og hundredvis af ekstra stop på vej til den hjælper ingen. Grupperne kan nås.
- **Kortets kreditering står i siden lige under kortet**, ikke oven på det. På en telefon dækkede den ellers et mærke.
- **Kortet hentes først, når det er ved at komme frem på skærmen.** Det fylder mere end resten af siden tilsammen.
- **Kortet får aldrig den besøgendes position**, kun hallerne, der blev fundet. Billederne til kortet hentes fra en anden server, og deres adresser viser, hvor man kigger.
- **Typen har både farve, form og tekst**, så den kan ses uden at kende forskel på farver. Ved vi den ikke, står der "Type ikke oplyst".
- **Forslaget om et andet sprog læser menuen og ikke hreflang.** Ellers fik man det ikke på de halsider, Google ikke må vise.
- **Filerne skrives uden at vente på disken.** Bloods almindelige skrivning venter to gange pr. fil, og sitet har over 3.300. Hele mappen byttes først ind, når bygget er færdigt, så et afbrudt byg ødelægger ikke noget.

## Artiklerne og filerne rundt om siderne (nyt site, trin 4)

- **Artiklerne er de samme filer som på det gamle site.** De har det gamle designs klassenavne, og generatoren skifter dem ud med det nyes. En prøve fejler, hvis en artikel får en klasse, det nye design ikke kender. Klassenavnene kan rettes i selve artiklerne efter skiftet.
- **Omregneren står efter artiklen om grader**, som før, så sidens tekst kommer i samme rækkefølge. Tabellerne kan læses uden JavaScript, og kun valget af grad er skjult.
- **Statistikken får kun, om det var en boulder- eller rutegrad**, der blev regnet om, og hvilken enhed der blev brugt til ape index. Aldrig graden, tallene eller resultatet. Den gamle browserprøve med det rigtige statistikscript kører mod begge sites.
- **Tallene i ape index bliver stående, når man skifter enhed**, fordi det præcise mål huskes ved siden af det afrundede. Man kan skifte frem og tilbage uden at tallet flytter sig.
- **En forfatters navn skrives, som forfatteren selv skriver det**, også når skriften mangler et bogstav (ę). Så tegner browserens egen skrift det ene bogstav.
- **404-siden har ingen strukturerede data og ingen canonical.** Den viser vej til de fem sider, folk oftest leder efter, på det sprog, adressen har.
- **Service workeren er skrevet om i TypeScript**, og generatoren sætter tre konstanter foran den: version, liste og forsider. Så er selve koden den samme fil, der bliver typetjekket.
- **En ny version af service workeren henter sine filer uden om browserens eget lager.** Skrift og ikoner har faste adresser, så ellers kunne de gamle ikoner blive gemt igen efter skiftet. Den gemmer også den side, man kom ind på. Forsidens store billede er ikke med: uden net kan det mangle, men teksten er der.
- **Service workeren gemmer sider uden det, der står efter `#` i adressen.** Et delt link til ape index har højde og armspænd dér, og siden lover, at tallene ikke bliver gemt. Adressen uden `#` som nøgle var ikke nok: Chromium skriver også den adresse, svaret kom fra, i lagerets filer. Derfor bliver der gemt et nyt svar med det samme indhold, som ingen adresse har. En prøve åbner et delt link med en vedvarende profil, lukker browseren og leder efter tallene i lagerets filer på disken. Det gælder kun lageret: browserens egen historik har adressen, som den har alle andre adresser, og det kan et site ikke ændre. Det gamle sites `src/sw.js` gemmer dem stadig ved et besøg. Den forsvinder ved skiftet, og den nye rydder det gamle lager.
- **Sikkerhedspolitikken i `nginx.conf` er uændret.** Sammenligneren fejler, hvis en enkelt blok får et andet hoved.
- **Ikonet er en gul taleboble med en lilla bølget streg.** Det er de to ting, man genkender sitet på, og de kan ses på 16 px. Ikonet til Android har luft nok til at blive skåret rundt.
- **Delingsbilledet viser en sætning fra hallen på sidens eget sprog**, med det samme ord streget under som på forsiden. Billederne er gemt med 192 farver, så de fylder cirka 110 kB i stedet for flere gange så meget.
- **De gamle prøver af det færdige site ligger nu i `tests/faelles/`** og kører mod både rodmappen og `dist/`. De kræver det samme af begge. Prøver, der kun dækker den gamle generators indre, er blevet ved den.
- **HTML-tjekkeren får altid en side med en fejl med**, så "ingen fejl" betyder, at den faktisk har kigget.

## Øvelserne (nyt site, trin 5)

- **Kortet viser en sætning fra hallen og spørger, hvad ordet betyder.** "Forklaring først" vender det om, og så er ordet skjult i forklaringen, hvis det står der.
- **Der er kun én ting ad gangen på skærmen: dagens runde eller kortet.** Når runden er klaret, er der én knap til at øve videre i stedet for to, der gør det samme.
- **Kategori og sværhedsgrad er lister og ikke knapper.** Kategorierne som knapper skubbede kortet ud af skærmen på en telefon.
- **"Din fremgang" vises først, når der er gemt noget.**
- **Knapperne bliver stående, når kortet vendes.** Begge sider af kortet fylder det samme, så tommelfingeren ikke rammer forkert.
- **Fremgangen læses fra lageret, hver gang der gemmes.** Ellers ville to åbne faner slette hinandens svar. Er lageret fyldt eller lukket, fortsætter øvelsen i hukommelsen.
- **Et ødelagt kort i lageret regnes som nyt**, og resten af fremgangen bliver bevaret. Nøgler og format er uændrede, så man kan skifte frem og tilbage mellem de to sites.
- **En ukendt kategori i adressen giver alle ord.** `/?category=constructor` gav før en tom øvelse, fordi navnet findes på alle objekter i JavaScript. Det er rettet på begge sites.
- **Udstyr har fået flere svære ord**, så filteret ikke giver en øvelse med ét kort.
- **Tasterne virker kun, når kortet kan ses.** Ellers ville mellemrum vende et kort uden for skærmen i stedet for at rulle siden.
- **Et forkert svar i quizzen har et kryds og en rød kant**, og det rigtige har et flueben. Teksten bliver ikke streget over, for man skal kunne læse, hvad man tog fejl af.
- **Kommer ordfilen ikke, siger siden det**, og knapperne til øvelserne er væk. Resten af siden virker, og gemt fremgang bliver ikke rørt. Det kan ske, når nettet ryger, mens siden hentes.
- **Med reduceret bevægelse følger kortet ikke fingeren.** Swipe virker stadig, og knappen viser, hvor man er på vej hen.
- **`oev.css` ligger for sig**, fordi kun to sider bruger den. Ellers skulle hver halside hente den. Fra trin 7 har den `stil.css` lagt ind, så forsiden og quizzen nøjes med én fil.
- **Øvelsernes billeder er ikke med i service workerens faste liste.** De gemmes, når de har været vist. Uden dem mangler kun pynten.
- **Statistikken får kun faste værdier**: kategori, niveau, sprog, retning, kasse og et groft interval for quizzens resultat. Aldrig hvilket ord det var.

## Deling, print og filtre (nyt site, trin 6)

- **Alle 163 ord har deres eget billede på alle otte sprog, og ikke kun de mest søgte.** Det blev let nok, da væggen blev tegnet i flade farver i stedet for malet:

| Baggrund | Farver | Pr. billede | Alle 1.304 | Tid |
|---|---|---|---|---|
| Billedet fra hallen | 192 | 117 kB | cirka 153 MB | cirka 4 min |
| Malet væg | 32 | 82 kB | 107 MB | 2 min 14 s |
| Tegnet væg | 32 | 23 kB | cirka 30 MB | cirka 1 min |
| **Tegnet væg (valgt)** | **16** | **14 kB** | **17,9 MB** | **57 s** |

  Tallene med "cirka" er regnet ud fra ét sprog. 16 og 32 farver kan ikke ses fra hinanden på dette motiv.
- **Billederne ligger i git og laves ikke, når sitet bygges.** De kræver en browser, og bygget skal give de samme bytes hver gang. Bygget kopierer dem på 0,1 sekund. `npm run nyt:ordbilleder` laver kun dem, der mangler, og sletter dem, der ikke bruges mere.
- **Navnet på et billede har en hash af ordet og sætningen.** Bliver en tekst rettet, kan det gamle billede ikke komme til at vise den forkerte sætning: siden får sprogets fælles billede, og en prøve fejler, til det nye er lavet.
- **Er ordet bøjet, delt eller sat sammen i sætningen, står formen som `mark` i `indhold/ord/<sprog>.json`** ("Skift fod" for Fodskift, "prese" for Presa). Generatoren finder selv ordet i 1.068 af de 1.304 sætninger, og `mark` dækker 188 mere. `tjek` kræver, at `mark` står i sætningen præcis én gang.
- **48 sætninger har ingen markering, og det er med vilje** (en 4, da 6, de 7, fr 6, es 7, it 6, nl 7, sv 5). De siger det med andre ord, fx "min første V6" for V-skala. Det ville være misvisende at fremhæve noget, der ikke er ordet. Ordet står altid stort nederst på billedet. En prøve holder øje med tallet.
- **Det gamle site får ikke `mark` med i sine datafiler**, så dets output er uændret.
- **Der bliver delt sidens faste adresse**, uden det, man selv er kommet med i adressen. Statistikken får, om der blev delt eller kopieret, og sproget. Aldrig hvilket ord.
- **Ordlisten til print er en almindelig side med link fra ordlisten.** Så kan den findes og læses på en telefon, og browserens egen udskrift giver det samme som knappen.
- **Hver kategori begynder på en ny side**, så man kan nøjes med at printe dem, man skal bruge. Et ord bliver aldrig delt mellem to sider. På dansk fylder listen 10 sider A4.
- **Adressen står nederst på hver side som bunden af en tabel.** Så bliver den gentaget uden at ligge oven i ordene. Det er prøvet i Chromium på A4 og Letter. Firefox og WebKit kan ikke lave en PDF i prøverne, så dér er kun udskriftens stil kontrolleret.
- **"Begge dele" er haller med både bouldering og reb.** De tæller også med under hver af de to, for man kan bouldre i dem. Tallet på en knap følger søgningen.
- **En hal uden oplyst type forsvinder ikke i stilhed.** Vælger man en type, står der, hvor mange haller vi ikke kender typen på, og de har deres egen knap.
- **"Nær mig" har de samme filtre.** De vælger blandt alle haller inden for 300 km, ikke kun de ti nærmeste. Afstanden regnes i browseren, og prøverne fejler, hvis positionen ender i et link, et kald, kortet eller statistikken.
- **Haller uden for skærmen bliver først stillet op, når de er på vej ind** (`content-visibility`), og listen er et gitter i stedet for spalter. Den blokerede tid på Tysklands side faldt fra 166 til 53 ms på en telefon, og det gamle site ligger på 52. At droppe spalterne alene hjalp ikke. At springe en hel by over ad gangen hjalp lige så meget, men så kender browseren ikke højden, og rullebjælken hopper. Hallerne læses nu på tværs i stedet for ned ad hver spalte.
- **En gruppe på kortet hedder "97 haller, zoom ind" for en skærmlæser.** Før hørte man kun tallet.
- **Om-siden nævner børnene uden alder.** Tallene blev forkerte hvert år.

## Skiftet (nyt site, trin 7)

- **Sitet bygges i Docker og ligger ikke længere i git.** Det færdige image er nginx og filer. Alt, bygget henter, er låst med en checksum, og selve sitet bygges uden net. Så giver et commit det samme site, også om et år.
- **Clang hentes fra Debians arkiv på en fast dato** med en checksum på hver pakke. Den almindelige kilde skifter version undervejs, og så kan et gammelt commit ikke bygges igen.
- **Det gamle sites sidste output er gemt som én pakket fil på 2,6 MB**, sammen med de ord og haller, det blev bygget af. Sammenligneren bygger det nye site af de samme, så en rettelse i et ord ikke får den til at fejle.
- **De gamle adresser på kode og stil sendes videre med `no-cache`.** Ellers husker en browser en 301 for altid, og efter en vej tilbage ville det gamle site hente det nyes kode.
- **Service workeren giver et omdirigeret svar videre som et nyt svar.** Firefox blev aldrig færdig med det ellers, så en gammel side, der var åben under skiftet, ville mangle sin kode. Prøven af skiftet fandt det.
- **Forslaget om et andet sprog ligger nederst på skærmen, som på det gamle site.** Øverst skubbede det hele siden ned, når koden var hentet. Siden får plads nederst, så forslaget aldrig dækker det, der har fokus.
- **Mens Lexend hentes, vises en skrift med de samme mål.** Uden den sprang siden på en telefon med langsomt net. Målt med sen skrift og sen kode er flytningen nu under 0,05 på alle sider, der er prøvet, og før op til 0,37.
- **Haller uden for skærmen regnes for 8,8rem høje i stedet for 7,4.** Den højeste hal stak ellers ind over den næste, og så regnes linkene for dækkede.
- **Kortet bygges i flere bidder.** Hallerne læses, mens Leaflet hentes, og mærkerne sættes på bagefter. Det længste stop på Tysklands side faldt fra cirka 220 til 105 ms på en telefon.
- **Forsiden henter ét stilark og beder om hallen med det samme.** Billedet på en telefon er AVIF på 11 kB i stedet for WebP på 20, og `<link rel="preload">` henter det uden at vente på stilen. Alle browsere, sitet er bygget til, kan AVIF. Har man valgt et andet tema end telefonens, bliver ét billede hentet forgæves den første gang.
- **CI prøver de gamle adresser mod det nye site bygget af de gamle data.** Imaget har de nyeste ord og haller, så dér ville en ny hal ligne en fejl. Imaget bliver selv prøvet side for side af `nginx.mjs`.
- **`/50x.html` er væk.** Det var nginx' egen standardside, som ingen linkede til.
