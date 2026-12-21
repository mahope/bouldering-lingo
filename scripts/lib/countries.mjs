// Countries (ISO 3166-1 alpha-2) grouped by continent. Used by scripts/hent-haller.mjs (which countries to
// fetch from OpenStreetMap) and by the build (continent grouping, country pages). Country names in every
// language come from Intl.DisplayNames, so no translations are kept here.
export const CONTINENTS = {
    europe: [
        'AD', 'AL', 'AT', 'BA', 'BE', 'BG', 'BY', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FO', 'FR', 'GB', 'GI',
        'GR', 'HR', 'HU', 'IE', 'IM', 'IS', 'IT', 'JE', 'GG', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO',
        'PL', 'PT', 'RO', 'RS', 'SE', 'SI', 'SK', 'SM', 'UA', 'XK'
    ],
    asia: [
        'AE', 'AF', 'AM', 'AZ', 'BD', 'BH', 'BN', 'BT', 'CN', 'GE', 'HK', 'ID', 'IL', 'IN', 'IQ', 'IR', 'JO', 'JP', 'KG',
        'KH', 'KR', 'KW', 'KZ', 'LA', 'LB', 'LK', 'MM', 'MN', 'MO', 'MV', 'MY', 'NP', 'OM', 'PH', 'PK', 'PS', 'QA', 'RU',
        'SA', 'SG', 'SY', 'TH', 'TJ', 'TL', 'TM', 'TR', 'TW', 'UZ', 'VN', 'YE'
    ],
    africa: [
        'AO', 'BF', 'BI', 'BJ', 'BW', 'CD', 'CF', 'CG', 'CI', 'CM', 'CV', 'DJ', 'DZ', 'EG', 'ER', 'ET', 'GA', 'GH', 'GM',
        'GN', 'GQ', 'GW', 'KE', 'KM', 'LR', 'LS', 'LY', 'MA', 'MG', 'ML', 'MR', 'MU', 'MW', 'MZ', 'NA', 'NE', 'NG', 'RE',
        'RW', 'SC', 'SD', 'SL', 'SN', 'SO', 'SS', 'ST', 'SZ', 'TD', 'TG', 'TN', 'TZ', 'UG', 'ZA', 'ZM', 'ZW'
    ],
    northAmerica: [
        'AG', 'BB', 'BM', 'BS', 'BZ', 'CA', 'CR', 'CU', 'DM', 'DO', 'GD', 'GL', 'GT', 'HN', 'HT', 'JM', 'KN', 'LC', 'MX',
        'NI', 'PA', 'PR', 'SV', 'TT', 'US', 'VC'
    ],
    southAmerica: ['AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'GY', 'PE', 'PY', 'SR', 'UY', 'VE'],
    oceania: ['AU', 'FJ', 'NC', 'NZ', 'PF', 'PG', 'SB', 'TO', 'VU', 'WS']
};

export const COUNTRY_CONTINENT = Object.fromEntries(
    Object.entries(CONTINENTS).flatMap(([continent, codes]) => codes.map((cc) => [cc, continent]))
);

export const ALL_COUNTRIES = Object.keys(COUNTRY_CONTINENT).sort();

// Large countries are fetched in bounding-box tiles inside the country area, so one Overpass call never has to
// return a whole continent's worth of objects. [south, west, north, east] per tile.
export const COUNTRY_TILES = {
    US: [
        [24, -125, 37, -100], [37, -125, 50, -100], [24, -100, 37, -85], [37, -100, 50, -85],
        [24, -85, 37, -66], [37, -85, 48, -66], [51, -180, 72, -129], [18, -161, 23, -154]
    ],
    CA: [[41, -141, 84, -100], [41, -100, 84, -75], [41, -75, 84, -52]],
    RU: [[41, 19, 82, 45], [41, 45, 82, 90], [41, 90, 82, 180], [60, -180, 72, -168]],
    CN: [[18, 73, 54, 105], [18, 105, 54, 135]],
    BR: [[-34, -74, -15, -34], [-15, -74, 6, -34]],
    AU: [[-44, 112, -10, 135], [-44, 135, -9, 154]],
    DE: [[47, 5, 51, 16], [51, 5, 56, 16]],
    FR: [[41, -5.5, 46.5, 10], [46.5, -5.5, 51.5, 10]],
    GB: [[49, -9, 53.5, 2], [53.5, -9, 61, 2]],
    JP: [[24, 122, 36, 150], [36, 122, 46, 150]],
    IN: [[6, 68, 22, 98], [22, 68, 37, 98]]
};

// "in <country>" as a whole phrase, for the country-page templates ({inCountry}). Countries that take an article
// get it here ("in the United States", "negli Stati Uniti", "in de Verenigde Staten"); German and French templates
// avoid the phrase (article and gender per country), so they have no entry.
const IN_PREFIX = { en: 'in', da: 'i', es: 'en', it: 'in', nl: 'in', sv: 'i' };
const IN_SPECIAL = {
    en: { US: 'in the United States', GB: 'in the United Kingdom', NL: 'in the Netherlands', PH: 'in the Philippines', AE: 'in the United Arab Emirates', DO: 'in the Dominican Republic', BS: 'in the Bahamas' },
    it: { US: 'negli Stati Uniti', GB: 'nel Regno Unito', NL: 'nei Paesi Bassi', PH: 'nelle Filippine', AE: 'negli Emirati Arabi Uniti', DO: 'nella Repubblica Dominicana' },
    nl: { US: 'in de Verenigde Staten', GB: 'in het Verenigd Koninkrijk', PH: 'in de Filipijnen', AE: 'in de Verenigde Arabische Emiraten', DO: 'in de Dominicaanse Republiek' },
    es: { GB: 'en el Reino Unido' }
};
export function inCountry(cc, lang) {
    return (IN_SPECIAL[lang] && IN_SPECIAL[lang][cc]) || `${IN_PREFIX[lang] || 'in'} ${countryName(cc, lang)}`;
}

// Country names through Intl. Falls back to the code if the runtime does not know the region.
const displayNames = new Map();
export function countryName(cc, lang) {
    if (!displayNames.has(lang)) displayNames.set(lang, new Intl.DisplayNames([lang], { type: 'region' }));
    if (cc === 'XK') return { en: 'Kosovo', da: 'Kosovo', de: 'Kosovo', fr: 'Kosovo', es: 'Kosovo', it: 'Kosovo', nl: 'Kosovo', sv: 'Kosovo' }[lang] || 'Kosovo';
    return displayNames.get(lang).of(cc) || cc;
}
