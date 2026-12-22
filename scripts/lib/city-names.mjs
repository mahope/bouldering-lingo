// Wikidata's place for a gym (P131, English label) to the city name the rest of the site uses.

// English names of cities that OpenStreetMap spells in the local language. The value is OpenStreetMap's most common
// spelling in data/haller/osm (checked by a test), so a gym from Wikidata lands in the same city as its neighbours.
export const CITY_VARIANTS = {
    AT: { Vienna: 'Wien' },
    BE: { Antwerp: 'Antwerpen', Bruges: 'Brugge', Ghent: 'Gent' },
    BG: { Sofia: 'София' },
    CH: { Geneva: 'Genève', Lucerne: 'Luzern' },
    CZ: { Pilsen: 'Plzeň', Prague: 'Praha' },
    DE: { Cologne: 'Köln', Munich: 'München', Nuremberg: 'Nürnberg' },
    DK: { Copenhagen: 'København' },
    ES: { Seville: 'Sevilla' },
    GR: { Athens: 'Αθήνα', Thessaloniki: 'Θεσσαλονίκη' },
    IT: { Genoa: 'Genova', Milan: 'Milano', Padua: 'Padova', Rome: 'Roma', Turin: 'Torino' },
    JP: { Osaka: '大阪市' },
    PL: { Warsaw: 'Warszawa' },
    PT: { Lisbon: 'Lisboa' },
    RO: { Bucharest: 'București' },
    RS: { Belgrade: 'Београд' },
    RU: { Moscow: 'Москва', 'Saint Petersburg': 'Санкт-Петербург' },
    SE: { Gothenburg: 'Göteborg' },
    UA: { Kyiv: 'Київ', Lviv: 'Львів', Odesa: 'Одеса' }
};

// P131 is "located in the administrative entity", which can be a whole state or province. That is not a city. Told
// apart by Wikidata id, never by name: Washington is a state (Q1223) and also a city in Pennsylvania (Q594697).
// The ids are the items with an ISO 3166-2 code (P300) for the 8 Australian states and territories, the 13 Canadian
// provinces and territories and the 50 US states.
const REGIONS = {
    // AU
    Q3258: 'Australian Capital Territory', Q3224: 'New South Wales', Q3235: 'Northern Territory', Q36074: 'Queensland', Q35715: 'South Australia', Q34366: 'Tasmania', Q36687: 'Victoria', Q3206: 'Western Australia',
    // CA
    Q1951: 'Alberta', Q1973: 'British Columbia', Q1948: 'Manitoba', Q1965: 'New Brunswick', Q2003: 'Newfoundland and Labrador', Q2007: 'Northwest Territories', Q1952: 'Nova Scotia', Q2023: 'Nunavut', Q1904: 'Ontario', Q1978: 'Prince Edward Island', Q176: 'Quebec', Q1989: 'Saskatchewan', Q2009: 'Yukon',
    // US
    Q173: 'Alabama', Q797: 'Alaska', Q816: 'Arizona', Q1612: 'Arkansas', Q99: 'California', Q1261: 'Colorado', Q779: 'Connecticut', Q1393: 'Delaware', Q812: 'Florida', Q1428: 'Georgia', Q782: 'Hawaii', Q1221: 'Idaho', Q1204: 'Illinois', Q1415: 'Indiana', Q1546: 'Iowa', Q1558: 'Kansas', Q1603: 'Kentucky', Q1588: 'Louisiana', Q724: 'Maine', Q1391: 'Maryland', Q771: 'Massachusetts', Q1166: 'Michigan', Q1527: 'Minnesota', Q1494: 'Mississippi', Q1581: 'Missouri', Q1212: 'Montana', Q1553: 'Nebraska', Q1227: 'Nevada', Q759: 'New Hampshire', Q1408: 'New Jersey', Q1522: 'New Mexico', Q1384: 'New York', Q1454: 'North Carolina', Q1207: 'North Dakota', Q1397: 'Ohio', Q1649: 'Oklahoma', Q824: 'Oregon', Q1400: 'Pennsylvania', Q1387: 'Rhode Island', Q1456: 'South Carolina', Q1211: 'South Dakota', Q1509: 'Tennessee', Q1439: 'Texas', Q829: 'Utah', Q16551: 'Vermont', Q1370: 'Virginia', Q1223: 'Washington', Q1371: 'West Virginia', Q1537: 'Wisconsin', Q1214: 'Wyoming'
};
export const REGION_IDS = new Set(Object.keys(REGIONS));

// The city Wikidata states, in the site's spelling, or null when it states none (or only a state or province).
export function cityFromWikidata(country, place, placeId) {
    if (!place || REGION_IDS.has(placeId)) return null;
    return CITY_VARIANTS[country]?.[place] ?? place;
}
