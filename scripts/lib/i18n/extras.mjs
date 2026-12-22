// UI strings for the grade converter (grades page) and the term of the day (home page), one block per language.
// Merged into UI[lang].extras by scripts/lib/i18n.mjs, so tests/data.test.js checks these keys too.
// Scale names that climbers use untranslated (Font, UIAA, YDS) stay as they are in every language.
const WIKI = 'https://en.wikipedia.org/wiki/Grade_(climbing)';

export default {
    en: {
        dailyHeading: 'Term of the day',
        dailyMore: 'Read more',
        converterHeading: 'Grade converter',
        converterIntro: 'Pick a grade to see roughly what it is in the other scales. Boulder grades and route grades are converted separately, because a boulder problem and a route of the “same” grade are not the same effort.',
        converterLabel: 'Grade',
        converterChoose: 'Choose a grade',
        converterResult: '{grade} ({scale}) is roughly {list}.',
        boulderCaption: 'Boulder grades: Font and V-scale (approximate)',
        routeCaption: 'Route grades: French, UIAA, YDS and British technical (approximate)',
        scales: { font: 'Font', v: 'V-scale', french: 'French', uiaa: 'UIAA', yds: 'YDS', british: 'British technical' },
        caveat: 'All conversions are approximate. Grades vary between areas, gyms and styles, and the British technical grade describes the hardest move, not the whole route.',
        sourceHtml: `Based on the comparison tables in <a href="${WIKI}" rel="noopener">Grade (climbing)</a> on Wikipedia.`
    },
    da: {
        dailyHeading: 'Dagens term',
        dailyMore: 'Læs mere',
        converterHeading: 'Graderingsomregner',
        converterIntro: 'Vælg en grad og se, hvad den cirka svarer til på de andre skalaer. Boulder- og rutegrader omregnes hver for sig, for et boulderproblem og en rute med den »samme« grad er ikke den samme indsats.',
        converterLabel: 'Grad',
        converterChoose: 'Vælg en grad',
        converterResult: '{grade} ({scale}) svarer cirka til {list}.',
        boulderCaption: 'Bouldergrader: Font og V-skala (omtrentligt)',
        routeCaption: 'Rutegrader: fransk, UIAA, YDS og britisk teknisk (omtrentligt)',
        scales: { font: 'Font', v: 'V-skala', french: 'Fransk', uiaa: 'UIAA', yds: 'YDS', british: 'Britisk teknisk' },
        caveat: 'Alle omregninger er omtrentlige. Graderne svinger mellem områder, haller og stilarter, og den britiske tekniske grad beskriver det sværeste træk, ikke hele ruten.',
        sourceHtml: `Bygger på sammenligningstabellerne i <a href="${WIKI}" rel="noopener">Grade (climbing)</a> på Wikipedia.`
    },
    de: {
        dailyHeading: 'Begriff des Tages',
        dailyMore: 'Mehr dazu',
        converterHeading: 'Grad-Umrechner',
        converterIntro: 'Wähl einen Grad und sieh, was er ungefähr in den anderen Skalen ist. Boulder- und Routengrade werden getrennt umgerechnet, denn ein Boulder und eine Route im „gleichen“ Grad sind nicht dieselbe Anstrengung.',
        converterLabel: 'Grad',
        converterChoose: 'Grad wählen',
        converterResult: '{grade} ({scale}) entspricht ungefähr {list}.',
        boulderCaption: 'Bouldergrade: Fb und V-Skala (ungefähr)',
        routeCaption: 'Routengrade: Französisch, UIAA, YDS und britisch technisch (ungefähr)',
        scales: { font: 'Fb', v: 'V-Skala', french: 'Französisch', uiaa: 'UIAA', yds: 'YDS', british: 'Britisch technisch' },
        caveat: 'Alle Umrechnungen sind Näherungen. Grade schwanken je nach Gebiet, Halle und Stil, und der britische technische Grad beschreibt den schwersten Zug, nicht die ganze Route.',
        sourceHtml: `Grundlage sind die Vergleichstabellen in <a href="${WIKI}" rel="noopener">Grade (climbing)</a> auf Wikipedia.`
    },
    fr: {
        dailyHeading: 'Le terme du jour',
        dailyMore: 'En savoir plus',
        converterHeading: 'Convertisseur de cotations',
        converterIntro: 'Choisis une cotation pour voir à quoi elle correspond à peu près dans les autres échelles. Les cotations de bloc et de voie sont converties séparément : un bloc et une voie de la « même » cotation ne demandent pas le même effort.',
        converterLabel: 'Cotation',
        converterChoose: 'Choisis une cotation',
        converterResult: '{grade} ({scale}) correspond à peu près à {list}.',
        boulderCaption: 'Cotations de bloc : Font et échelle V (approximatif)',
        routeCaption: 'Cotations de voie : française, UIAA, YDS et technique britannique (approximatif)',
        scales: { font: 'Font', v: 'Échelle V', french: 'Française', uiaa: 'UIAA', yds: 'YDS', british: 'Technique britannique' },
        caveat: 'Toutes les conversions sont approximatives. Les cotations varient selon les sites, les salles et les styles, et la cotation technique britannique décrit le mouvement le plus dur, pas toute la voie.',
        sourceHtml: `D’après les tableaux de comparaison de l’article <a href="${WIKI}" rel="noopener">Grade (climbing)</a> sur Wikipédia.`
    },
    es: {
        dailyHeading: 'Término del día',
        dailyMore: 'Leer más',
        converterHeading: 'Conversor de grados',
        converterIntro: 'Elige un grado para ver a qué equivale más o menos en las otras escalas. Los grados de búlder y de vía se convierten por separado, porque un búlder y una vía del «mismo» grado no son el mismo esfuerzo.',
        converterLabel: 'Grado',
        converterChoose: 'Elige un grado',
        converterResult: '{grade} ({scale}) equivale más o menos a {list}.',
        boulderCaption: 'Grados de búlder: Font y escala V (aproximado)',
        routeCaption: 'Grados de vía: francés, UIAA, YDS y técnico británico (aproximado)',
        scales: { font: 'Font', v: 'Escala V', french: 'Francés', uiaa: 'UIAA', yds: 'YDS', british: 'Técnico británico' },
        caveat: 'Todas las conversiones son aproximadas. Los grados cambian según la zona, el rocódromo y el estilo, y el grado técnico británico describe el movimiento más difícil, no toda la vía.',
        sourceHtml: `Basado en las tablas comparativas de <a href="${WIKI}" rel="noopener">Grade (climbing)</a> en Wikipedia.`
    },
    it: {
        dailyHeading: 'Il termine del giorno',
        dailyMore: 'Scopri di più',
        converterHeading: 'Convertitore di gradi',
        converterIntro: 'Scegli un grado per vedere a cosa corrisponde più o meno nelle altre scale. I gradi boulder e quelli delle vie si convertono separatamente, perché un boulder e una via dello «stesso» grado non richiedono lo stesso sforzo.',
        converterLabel: 'Grado',
        converterChoose: 'Scegli un grado',
        converterResult: '{grade} ({scale}) corrisponde più o meno a {list}.',
        boulderCaption: 'Gradi boulder: Font e scala V (indicativo)',
        routeCaption: 'Gradi delle vie: francese, UIAA, YDS e tecnico britannico (indicativo)',
        scales: { font: 'Font', v: 'Scala V', french: 'Francese', uiaa: 'UIAA', yds: 'YDS', british: 'Tecnico britannico' },
        caveat: 'Tutte le conversioni sono indicative. I gradi variano tra zone, palestre e stili, e il grado tecnico britannico descrive il passaggio più duro, non l’intera via.',
        sourceHtml: `Basato sulle tabelle di confronto di <a href="${WIKI}" rel="noopener">Grade (climbing)</a> su Wikipedia.`
    },
    nl: {
        dailyHeading: 'Term van de dag',
        dailyMore: 'Lees meer',
        converterHeading: 'Graderingen omrekenen',
        converterIntro: 'Kies een graad en zie wat die ongeveer is in de andere schalen. Boulder- en routegraden worden apart omgerekend, want een boulder en een route van dezelfde graad vragen niet dezelfde inspanning.',
        converterLabel: 'Graad',
        converterChoose: 'Kies een graad',
        converterResult: '{grade} ({scale}) is ongeveer {list}.',
        boulderCaption: 'Bouldergraden: Font en V-schaal (bij benadering)',
        routeCaption: 'Routegraden: Frans, UIAA, YDS en Brits technisch (bij benadering)',
        scales: { font: 'Font', v: 'V-schaal', french: 'Frans', uiaa: 'UIAA', yds: 'YDS', british: 'Brits technisch' },
        caveat: 'Alle omrekeningen zijn bij benadering. Graden verschillen per gebied, hal en stijl, en de Britse technische graad beschrijft de moeilijkste beweging, niet de hele route.',
        sourceHtml: `Gebaseerd op de vergelijkingstabellen in <a href="${WIKI}" rel="noopener">Grade (climbing)</a> op Wikipedia.`
    },
    sv: {
        dailyHeading: 'Dagens term',
        dailyMore: 'Läs mer',
        converterHeading: 'Gradomvandlare',
        converterIntro: 'Välj en grad och se ungefär vad den motsvarar i de andra skalorna. Boulder- och ledgrader räknas om var för sig, eftersom ett boulderproblem och en led med ”samma” grad inte är samma ansträngning.',
        converterLabel: 'Grad',
        converterChoose: 'Välj en grad',
        converterResult: '{grade} ({scale}) motsvarar ungefär {list}.',
        boulderCaption: 'Bouldergrader: Font och V-skala (ungefärligt)',
        routeCaption: 'Ledgrader: fransk, UIAA, YDS och brittisk teknisk (ungefärligt)',
        scales: { font: 'Font', v: 'V-skala', french: 'Fransk', uiaa: 'UIAA', yds: 'YDS', british: 'Brittisk teknisk' },
        caveat: 'Alla omvandlingar är ungefärliga. Graderna skiljer sig mellan områden, hallar och stilar, och den brittiska tekniska graden beskriver det svåraste draget, inte hela leden.',
        sourceHtml: `Bygger på jämförelsetabellerna i <a href="${WIKI}" rel="noopener">Grade (climbing)</a> på Wikipedia.`
    }
};
