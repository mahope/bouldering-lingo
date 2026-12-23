// URL slugs for city names in any script. City names are not translated, so a city has the same slug in every language.
//   Latin names            the site's normal slug (Köln -> koln, unchanged since the first version)
//   mixed names            the Latin part, when it is a name in itself (元朗 Yuen Long -> yuen-long)
//   Cyrillic/Greek/Georgian  letter by letter with indhold/haller/bogstaver.json (Москва -> moskva)
//   every other script     "city-" plus a hash of the name (東京 -> city-xxxxxxxx): stable, and never empty
// Slugs are public URLs: changing a letter in indhold/haller/bogstaver.json moves pages.
import { slugify, hashContent } from './site.mjs';
import { readContent } from './indhold.mjs';

const LETTERS = new Map(Object.entries(readContent('haller', 'bogstaver.json').latin));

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
