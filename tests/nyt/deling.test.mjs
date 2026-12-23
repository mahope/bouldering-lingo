// Sharing a word, the list for print and the names of the groups on the map, in all eight languages.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

const root = path.join(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const json = (...f) => JSON.parse(readFileSync(path.join(root, 'indhold', ...f), 'utf8'));
const { languages } = json('sprog.json');
const { pages: addresses } = json('sider.json');
const { terms, categories } = json('ord', 'ord.json');
const SITE = json('site.json').url;
const read = (url) => readFileSync(path.join(dist, url.endsWith('/') ? `${url}index.html` : url), 'utf8');
const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&#39;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The words as the exercises get them: with the address and the form of the word in the sentence. */
const wordsOf = (code) => JSON.parse(vm.runInNewContext(`${read(`/terms-data/${code}.js`)}\nJSON.stringify(terms)`));

test('every word has a picture of its own sentence, and no picture is left over', () => {
    const used = new Set();
    let bytes = 0;
    for (const { code, quote } of languages) {
        const words = wordsOf(code);
        assert.equal(words.length, terms.length);
        for (const w of words) {
            const hash = createHash('sha256').update(`${w.term}\n${w.example}\n${w.mark}`).digest('hex').slice(0, 10);
            const file = `/images/ord/${code}/${w.id}-${hash}.png`;
            assert.ok(existsSync(path.join(root, 'statisk', file)), `${file} mangler. Kør node scripts/byg-ordbilleder.mjs`);
            const html = read(w.url);
            assert.equal(html.match(/property="og:image" content="([^"]+)"/)[1], SITE + file);
            assert.equal(text(html.match(/property="og:image:alt" content="([^"]+)"/)[1]), quote[0] + w.example + quote[1]);
            used.add(file.slice('/images/ord/'.length));
            bytes += statSync(path.join(root, 'statisk', file)).size;
        }
    }
    const made = readdirSync(path.join(root, 'statisk/images/ord'), { recursive: true }).filter((f) => f.endsWith('.png'));
    assert.deepEqual(made.filter((f) => !used.has(f)), []);
    // The numbers in docs/beslutninger.md: about 14 kB each. A picture in full colour would be several times as large.
    assert.ok(bytes / used.size < 20_000, `${Math.round(bytes / used.size)} bytes i snit`);
});

test('the word is marked in its sentence, as a whole word, and only a few sentences say it in other words', () => {
    let without = 0;
    for (const { code } of languages) {
        const { terms: texts } = json('ord', `${code}.json`);
        for (const w of wordsOf(code)) {
            if (!w.mark) { without++; continue; }
            if (texts[w.id].mark) assert.equal(w.mark, texts[w.id].mark, `${code} ${w.id}`);
            const at = w.example.indexOf(w.mark);
            assert.ok(at >= 0, `${code} ${w.id}: ${w.mark}`);
            assert.doesNotMatch(w.example.slice(0, at), /\p{L}$/u, `${code} ${w.id}: ${w.mark}`);
            assert.doesNotMatch(w.example.slice(at + w.mark.length), /^\p{L}/u, `${code} ${w.id}: ${w.mark}`);
            assert.equal(text(read(w.url).match(/<blockquote[^>]*><p>.*?<mark>(.*?)<\/mark>/)[1]), w.mark, `${code} ${w.id}`);
        }
    }
    // The number in docs/beslutninger.md. A new sentence with the word in another form needs `mark` in indhold/ord/.
    assert.equal(without, 48);
});

test('the button on a word has the sentence and the texts of its language, and the script is only where there is a button', () => {
    for (const { code, quote } of languages) {
        const { term, apeIndex } = json('tekster', `${code}.json`);
        for (const w of wordsOf(code).slice(0, 20)) {
            const [, attributes, label] = read(w.url).match(/<button class="button" type="button" id="share"([^>]*)>([^<]*)/);
            const data = Object.fromEntries([...attributes.matchAll(/data-(\w+)="([^"]*)"/g)].map((m) => [m[1], text(m[2])]));
            assert.deepEqual([text(label), data], [term.share, { text: quote[0] + w.example + quote[1], copy: term.copyLink, copied: apeIndex.copied, failed: apeIndex.copyFailed }], w.url);
            assert.match(read(w.url), /src="\/del\.js\?v=/);
        }
        for (const id of ['home', 'terms', 'gyms']) assert.doesNotMatch(read(addresses[id][code]), /\/del\.js/);
    }
});

test('the list for print has every word once, in its category and in the order of the language, and the address for the foot of each page', () => {
    for (const { code } of languages) {
        const url = addresses.print[code];
        const html = read(url);
        const { terms: texts, categories: names } = json('ord', `${code}.json`);
        const sections = [...html.matchAll(/<section>\s*<h2>(.*?)<\/h2>([\s\S]*?)<\/section>/g)];
        assert.deepEqual(sections.map((s) => text(s[1])), categories.map((c) => names[c.id].name), code);
        const sort = new Intl.Collator(code).compare;
        sections.forEach(([, , body], i) => {
            const shown = [...body.matchAll(/<dt><a href="([^"]+)">(.*?)<\/a><\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1], text(m[2]), text(m[3])]);
            const wanted = wordsOf(code).filter((w) => w.category === categories[i].id).map((w) => [w.url, texts[w.id].term, texts[w.id].definition]).sort((a, b) => sort(a[1], b[1]));
            assert.deepEqual(shown, wanted, `${code} ${categories[i].id}`);
        });
        assert.equal(text(html.match(/<div class="sheet-foot"><p>(.*?)<\/p>/)[1]), `Bouldering Lingo: ${new URL(SITE).host}${url}`);
        assert.ok(read(addresses.terms[code]).includes(`href="${url}"`), `${code}: ordlisten linker ikke til print`);
        assert.ok(readFileSync(path.join(dist, 'sitemaps', `${code}-pages.xml`), 'utf8').includes(`<loc>${SITE}${url}</loc>`), code);
    }
});

test('a group on the map has a name in every language', () => {
    const seen = languages.map(({ code }) => {
        const { mapGroup, words } = JSON.parse(read(addresses.gyms[code]).match(/id="page-data">(.*?)<\/script>/)[1]);
        assert.equal(mapGroup, json('tekster', `${code}.json`).world.mapGroup);
        assert.ok(mapGroup.startsWith(words.countLabel), `${code}: ${mapGroup}`);
        assert.ok(mapGroup.length > words.countLabel.length + 5);
        return mapGroup;
    });
    assert.equal(new Set(seen).size, 8);
});
