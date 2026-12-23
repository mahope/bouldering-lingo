#!/usr/bin/env node
// Makes indhold/alfabet.json: how the characters in names sort in each language, and each letter without its accent.
// Blood has neither collation nor Unicode normalisation, so the new generator reads both from this file. The rules come
// from Node (ICU), and the result is committed, so a new Node cannot change the order of a page by itself.
//
//   node scripts/lav-alfabet.mjs          write the file
//   node scripts/lav-alfabet.mjs --check  exit code 1 when it would change, or when an order differs from Intl.Collator
//
// Run it when `tjek` reports a character that is not in the file: after new gyms are fetched, or for a new language.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS } from './lib/site.mjs';
import { ROOT, contentFile, readContent } from './lib/indhold.mjs';

const FILE = contentFile('alfabet.json');
// Whole alphabets, so that an ordinary new name does not need a new file. Chinese characters are only those in names.
const RANGES = [[0x20, 0x7e], [0xa0, 0x24f], [0x370, 0x3ff], [0x400, 0x52f], [0x531, 0x556], [0x561, 0x587], [0x5d0, 0x5ea], [0x621, 0x64a], [0x10d0, 0x10fa], [0x1e00, 0x1eff], [0x2010, 0x2027], [0x3041, 0x3096], [0x30a1, 0x30fc]];
// Letters that sort as two, and pairs that sort as one letter in some language.
const PAIRS = { æ: 'ae', œ: 'oe', ß: 'ss', ĳ: 'ij', '№': 'no', þ: 'th' };
// Deprecated, and an apostrophe and an n in every font.
const SKIP = 'ŉ';
// Thai and Lao write these vowels before the consonant they are spoken after, and sort by the consonant.
const VOWEL_FIRST = /([\u0e40-\u0e44\u0ec0-\u0ec4])(\p{L})/gu;
const DIGRAPHS = ['aa', 'ch', 'll', 'ij', 'oe', 'ae', 'ss'];

/** Every name that is sorted on the site: gyms, cities, countries and words. */
export function names() {
    const dir = path.join(ROOT, 'data', 'haller');
    const read = (...f) => JSON.parse(fs.readFileSync(path.join(dir, ...f), 'utf8')).gyms;
    const gyms = [...readContent('haller', 'manuelle.json').gyms, ...read('wikidata.json'), ...fs.readdirSync(path.join(dir, 'osm')).sort().flatMap((f) => read('osm', f))];
    return [...new Set([
        ...gyms.flatMap((g) => [g.name, g.city]).filter(Boolean),
        ...Object.values(readContent('lande.json').countries).flatMap((c) => Object.values(c.name)),
        ...LANGS.flatMap((l) => Object.values(readContent('ord', `${l}.json`).terms).map((t) => t.term)),
    ])];
}

const base = (lang) => new Intl.Collator(lang, { sensitivity: 'base' }).compare;
const accent = new Intl.Collator('en', { sensitivity: 'accent' }).compare;
const full = new Intl.Collator('en').compare;
const root = base('en');

export function makeAlphabet(list) {
    const chars = new Set(list.flatMap((n) => [...n]));
    for (const [from, to] of RANGES) for (let c = from; c <= to; c++) if (/[^\p{C}]/u.test(String.fromCodePoint(c)) && String.fromCodePoint(c) !== SKIP) chars.add(String.fromCodePoint(c));
    const plain = {};
    const pairs = {};
    const silent = [];
    const marks = [];
    const single = [];
    for (const c of [...chars].sort()) {
        const p = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
        if (p !== c && p) plain[c] = p;
        if (/\p{Alphabetic}/u.test(c) && !/[\p{L}\p{N}]/u.test(c)) marks.push(c);
        const two = PAIRS[c.toLowerCase()] ?? c.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
        if (root(c, '') === 0) silent.push(c);
        else if ([...two].length > 1 && [...two].every((t) => chars.has(t)) && root(c, two) === 0) pairs[c] = two;
        else single.push(c);
    }
    single.sort((a, b) => full(a, b) || (a < b ? -1 : 1));
    // Letter by letter; inside a letter, one string per accent; inside the string, small letters first.
    const letters = [];
    for (const c of single) {
        const letter = letters.at(-1);
        if (!letter || root(letter[0][0], c) !== 0) letters.push([[c]]);
        else if (accent(letter.at(-1)[0], c) !== 0) letter.push([c]);
        else letter.at(-1).push(c);
    }
    // What a language does differently: { "å": ["z", 3] } is the third new letter after z, and ["y", 0] is the same as y.
    const own = {};
    const place = new Map(letters.flatMap((l, i) => l.flat().map((c) => [c, i])));
    for (const lang of LANGS) {
        const cmp = base(lang);
        const first = letters.map((l) => l[0][0]);
        const home = (c) => place.get(c);
        const moved = [];
        for (const c of [...single, ...Object.keys(pairs), ...DIGRAPHS]) {
            const same = home(c) !== undefined ? first[home(c)] : pairs[c] ?? c;
            // Has the letter itself moved past one from a to z? Icelandic þ is th in Danish.
            const gone = !DIGRAPHS.includes(c) && [...'abcdefghijklmnopqrstuvwxyz'].some((x) => Math.sign(cmp(x, c)) !== Math.sign(root(x, c)));
            // A pair is one letter when the language sorts it with a letter of its own: Danish aa and å.
            const stays = DIGRAPHS.includes(c) ? !single.some((s) => cmp(s, c) === 0 && root(s, c) !== 0) : cmp(c, same) === 0;
            if (!stays || gone) moved.push(c);
        }
        const result = {};
        for (const c of [...moved]) {
            const two = PAIRS[c.toLowerCase()];
            if (!two || cmp(c, two) !== 0) continue;
            result[c] = two;
            moved.splice(moved.indexOf(c), 1);
        }
        const after = (c) => first.filter((f) => !moved.includes(f) && !result[f] && cmp(f, c) <= 0).at(-1);
        for (const [anchor, group] of Map.groupBy(moved, after)) {
            group.sort((a, b) => cmp(a, b) || (a < b ? -1 : 1));
            let rank = cmp(anchor, group[0]) === 0 ? 0 : 1;
            group.forEach((c, i) => {
                if (i && cmp(group[i - 1], c) !== 0) rank++;
                result[c] = [anchor, rank];
            });
        }
        if (Object.keys(result).length) own[lang] = result;
    }
    return { letters: letters.map((l) => l.map((s) => s.join(''))), pairs, silent: silent.join(''), own, plain, marks: marks.join('') };
}

/** The key the new generator sorts by (generator/kerne/alfabet.blood), to test the file against Intl.Collator. */
export function sorter(alphabet, lang) {
    const at = new Map(alphabet.letters.flatMap((l, i) => l.flatMap((s, a) => [...s].map((c, k) => [c, [(i + 1) * 8, a + 1, k + 1]]))));
    const own = new Map(Object.entries(alphabet.own[lang] ?? {}).filter(([, v]) => Array.isArray(v)).map(([c, [anchor, rank]]) => [c, [at.get(anchor)[0] + rank, 1, 1]]));
    const pairs = { ...alphabet.pairs, ...Object.fromEntries(Object.entries(alphabet.own[lang] ?? {}).filter(([, v]) => typeof v === 'string')) };
    return (text) => {
        const levels = [[], [], []];
        const add = (w) => w.forEach((v, i) => levels[i].push(v));
        const chars = [...text.replace(VOWEL_FIRST, '$2$1')];
        for (let i = 0; i < chars.length; i++) {
            const two = chars.slice(i, i + 2).join('').toLowerCase();
            if (two.length === 2 && own.has(two)) { add(own.get(two)); i++; continue; }
            const c = chars[i];
            if (own.has(c)) add(own.get(c));
            else if (pairs[c]) for (const p of pairs[c]) add([at.get(p)[0], 1, 9]);
            else if (at.has(c)) add(at.get(c));
            else if (!alphabet.silent.includes(c)) throw new Error(`${c} (U+${c.codePointAt(0).toString(16)}) is not in the alphabet`);
        }
        return levels;
    };
}
const compareList = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };

/** Pairs of names that the file and Intl.Collator put in a different order. */
export function wrongPairs(alphabet, list) {
    const wrong = [];
    for (const lang of LANGS) {
        const cmp = base(lang);
        const key = sorter(alphabet, lang);
        const keys = new Map(list.map((n) => [n, key(n)]));
        const sorted = [...list].sort((a, b) => cmp(a, b) || full(a, b));
        for (let i = 1; i < sorted.length; i++) {
            const [a, b] = [sorted[i - 1], sorted[i]];
            if (Math.sign(compareList(keys.get(a)[0], keys.get(b)[0])) !== Math.sign(cmp(a, b))) wrong.push([lang, a, b]);
        }
    }
    const key = sorter(alphabet, 'en');
    const levels = (a, b) => key(a).map((l, i) => compareList(l, key(b)[i])).find((d) => d !== 0) ?? 0;
    const sorted = [...list].sort(full);
    for (let i = 1; i < sorted.length; i++) if (Math.sign(levels(sorted[i - 1], sorted[i])) !== Math.sign(full(sorted[i - 1], sorted[i]))) wrong.push(['en, alle niveauer', sorted[i - 1], sorted[i]]);
    return wrong;
}

export function write(alphabet) {
    const object = (o, value = JSON.stringify) => { const rows = Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${value(v)}`); return rows.length ? `{\n${chunk(rows, 12).map((r) => `    ${r.join(', ')}`).join(',\n')}\n  }` : '{}'; };
    const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
    return `{
  "about": "Written by scripts/lav-alfabet.mjs, do not edit by hand. letters: the characters in names in sorted order, one list per letter, one string per accent. own: the letters a language puts elsewhere, as [letter, how many places after it], or as two letters. pairs: letters that sort as two. silent: characters that do not count. plain: letters without their accent. marks: signs that are written on a letter and are not letters themselves.",
  "letters": [
${chunk(alphabet.letters.map((l) => JSON.stringify(l)), 10).map((r) => `    ${r.join(', ')}`).join(',\n')}
  ],
  "own": {
${Object.entries(alphabet.own).map(([l, o]) => `    ${JSON.stringify(l)}: {${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')}}`).join(',\n')}
  },
  "pairs": ${object(alphabet.pairs)},
  "silent": ${JSON.stringify(alphabet.silent)},
  "marks": ${JSON.stringify(alphabet.marks)},
  "plain": ${object(alphabet.plain)}
}
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const list = names();
    const alphabet = makeAlphabet(list);
    const text = write(alphabet);
    const wrong = wrongPairs(alphabet, list);
    for (const [lang, a, b] of wrong.slice(0, 40)) console.error(`${lang}: "${a}" <> "${b}" is sorted differently by Intl.Collator`);
    if (process.argv.includes('--check')) {
        if (!fs.existsSync(FILE) || fs.readFileSync(FILE, 'utf8') !== text) { console.error('indhold/alfabet.json is out of date: run node scripts/lav-alfabet.mjs'); process.exitCode = 1; }
    } else fs.writeFileSync(FILE, text);
    if (wrong.length) process.exitCode = 1;
    console.log(`${alphabet.letters.length} letters, ${Object.keys(alphabet.plain).length} without their accent, ${list.length} names, ${wrong.length} in a different order.`);
}
