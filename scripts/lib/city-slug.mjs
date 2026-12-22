// URL slugs for city names in any script. City names are not translated, so a city has the same slug in every language.
//   Latin names            the site's normal slug (Köln -> koln, unchanged since the first version)
//   mixed names            the Latin part, when it is a name in itself (元朗 Yuen Long -> yuen-long)
//   Cyrillic/Greek/Georgian  transliterated letter by letter (Москва -> moskva)
//   every other script     "city-" plus a hash of the name (東京 -> city-xxxxxxxx): stable, and never empty
// Slugs are public URLs: changing a letter in the tables moves pages.
import { slugify, hashContent } from './site.mjs';

const table = (letters, latin) => {
    const to = latin.split(' ').map((s) => (s === '-' ? '' : s));
    return [...letters].map((c, i) => [c, to[i]]);
};
const LETTERS = new Map([
    ...table('абвгґдеёєжзиіїйклмнопрстуўфхцчшщъыьэюяђјљњћџѓќѕ',
        'a b v g g d e e ye zh z i i i y k l m n o p r s t u u f kh ts ch sh shch - y - e yu ya dj j lj nj c dz g k dz'),
    ...table('αβγδεζηθικλμνξοπρσςτυφχψω', 'a v g d e z i th i k l m n x o p r s s t y f ch ps o'),
    ...table('აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ', 'a b g d e v z t i k l m n o p zh r s t u p k gh q sh ch ts dz ts ch kh j h')
]);

export function citySlug(city) {
    if (!city) return '';
    const name = city.normalize('NFC').toLowerCase();
    const latinLetters = (name.match(/\p{Script=Latin}/gu) || []).length;
    const otherLetters = (name.match(/\p{L}/gu) || []).length - latinLetters;
    if (!otherLetters || latinLetters >= 3) return slugify(name, 'en') || `city-${hashContent(name, 8)}`;
    // Accented Greek letters are looked up without the accent; й and ї have their own entry and are kept whole.
    const letter = (c) => LETTERS.get(c) ?? LETTERS.get(c.normalize('NFD')[0]) ?? (/\p{L}/u.test(c) ? null : c);
    const letters = [...name].map(letter);
    return (letters.includes(null) ? '' : slugify(letters.join(''), 'en')) || `city-${hashContent(name, 8)}`;
}
