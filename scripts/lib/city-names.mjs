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

// P131 is "located in the administrative entity", which can be a whole state or province. That is not a city.
const REGIONS = {
    AU: ['Australian Capital Territory', 'New South Wales', 'Northern Territory', 'Queensland', 'South Australia', 'Tasmania', 'Victoria', 'Western Australia'],
    CA: ['Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador', 'Northwest Territories', 'Nova Scotia', 'Nunavut', 'Ontario', 'Prince Edward Island', 'Quebec', 'Saskatchewan', 'Yukon'],
    US: ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming']
};

// The city Wikidata states, in the site's spelling, or null when it states none (or only a state or province).
export function cityFromWikidata(country, place) {
    if (!place || REGIONS[country]?.includes(place)) return null;
    return CITY_VARIANTS[country]?.[place] ?? place;
}
