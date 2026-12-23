// The ape index calculator: the arithmetic and the finished pages in every language.
// The calculator itself is run in a real browser by tests/browser/ape-index.mjs.
// The same tests run against both sites: tests/ape-index.test.js (the old one) and tests/nyt/ape-index.test.mjs (the new one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * What differs between the two sites:
 * dir         the built pages
 * ape         the arithmetic
 * code        { file: text } of the calculator's scripts
 * calculator  finds the calculator on the page
 * trail       finds the breadcrumb
 */
module.exports = function apeIndexTests(site) {
const { ape } = site;
const read = (file) => fs.readFileSync(path.join(site.dir, file), 'utf8');

// Literal on purpose: these addresses must keep answering, whatever builds the site.
const PAGES = {
    en: 'ape-index-calculator.html', da: 'da/ape-index-beregner.html', de: 'de/ape-index-rechner.html',
    fr: 'fr/calculateur-ape-index.html', es: 'es/calculadora-ape-index.html', it: 'it/calcolatore-ape-index.html',
    nl: 'nl/ape-index-berekenen.html', sv: 'sv/ape-index-kalkylator.html'
};
const LANGS = Object.keys(PAGES);
const home = (lang) => (lang === 'en' ? 'index.html' : `${lang}/index.html`);
const mainOf = (html) => html.match(/<main[\s\S]*<\/main>/)[0];

// ---------- the arithmetic ----------

test('centimetres: positive, negative and zero, as a difference and a ratio', () => {
    assert.deepEqual(ape.calculate(180, 185, 'cm'), { difference: 5, ratio: 1.03, sign: 1 });
    assert.deepEqual(ape.calculate(180, 174.5, 'cm'), { difference: -5.5, ratio: 0.97, sign: -1 });
    assert.deepEqual(ape.calculate(172, 172, 'cm'), { difference: 0, ratio: 1, sign: 0 });
});

test('inches: the difference changes with the unit, the ratio does not', () => {
    const height = ape.inchesToCm(70);
    const span = ape.inchesToCm(72);
    assert.deepEqual(ape.calculate(height, span, 'in'), { difference: 2, ratio: 1.03, sign: 1 });
    assert.deepEqual(ape.calculate(height, span, 'cm'), { difference: 5.1, ratio: 1.03, sign: 1 });
    assert.equal(ape.calculate(span, height, 'in').difference, -2);
});

test('a difference that rounds to 0 is called neither longer nor shorter, and never -0', () => {
    for (const span of [180.04, 179.96]) {
        const r = ape.calculate(180, span, 'cm');
        assert.ok(Object.is(r.difference, 0), `${span}: ${r.difference}`);
        assert.equal(r.sign, 0);
    }
});

test('rounding follows the decimal a person reads, also below zero', () => {
    assert.equal(ape.round(1.005, 2), 1.01);
    assert.equal(ape.round(-2.25, 1), -2.3);
    assert.equal(ape.round(2.25, 1), 2.3);
});

test('comma and point are both accepted, everything else is an error', () => {
    assert.deepEqual(ape.readCm('180,5'), { cm: 180.5 });
    assert.deepEqual(ape.readCm(' 180.5 '), { cm: 180.5 });
    assert.deepEqual(ape.readCm(''), { error: 'empty' });
    assert.deepEqual(ape.readCm('   '), { error: 'empty' });
    for (const text of ['abc', '180cm', '1.800,5', '-180', '1e2', '180,', 'NaN', '٣']) assert.deepEqual(ape.readCm(text), { error: 'number' }, text);
});

test('limits: 80 and 250 cm are allowed, metres and typing errors are not', () => {
    assert.deepEqual(ape.readCm('80'), { cm: 80 });
    assert.deepEqual(ape.readCm('250'), { cm: 250 });
    for (const text of ['79.9', '250.1', '1,80', '0', '1850']) assert.deepEqual(ape.readCm(text), { error: 'range' }, text);
    assert.deepEqual(ape.calculate(180, 100, 'cm'), { error: 'apart' });
    assert.deepEqual(ape.calculate(100, 180, 'cm'), { error: 'apart' });
    assert.deepEqual(ape.calculate(0, 180, 'cm'), { error: 'apart' });
});

test('feet and inches: inches may be left out, and everything may be written in inches', () => {
    assert.ok(Math.abs(ape.readFeetInches('5', '10,5').cm - 179.07) < 1e-9);
    assert.ok(Math.abs(ape.readFeetInches('6', '').cm - 182.88) < 1e-9);
    assert.ok(Math.abs(ape.readFeetInches('', '72').cm - 182.88) < 1e-9);
    assert.deepEqual(ape.readFeetInches('', ''), { error: 'empty' });
    assert.deepEqual(ape.readFeetInches('5', '12'), { error: 'range' });
    assert.deepEqual(ape.readFeetInches('5.5', ''), { error: 'number' });
    assert.deepEqual(ape.readFeetInches('5', 'x'), { error: 'number' });
    assert.deepEqual(ape.readFeetInches('9', '0'), { error: 'range' });
});

test('converting to feet and inches never gives 12 inches and stays within the rounding', () => {
    assert.deepEqual(ape.cmToFeetInches(182.87), { feet: 6, inches: 0 });
    for (let cm = 80; cm <= 250; cm += 0.1) {
        const { feet, inches } = ape.cmToFeetInches(cm);
        assert.ok(inches >= 0 && inches < 12, `${cm}: ${feet} ft ${inches} in`);
        assert.ok(Math.abs(ape.inchesToCm(feet * 12 + inches) - cm) <= 0.05 * 2.54 + 1e-9, `${cm}`);
    }
});

test('a shared link carries the numbers in the fragment only and gives the same result back', () => {
    for (const [h, s, unit] of [[180, 185.5, 'cm'], [ape.inchesToCm(70.3), ape.inchesToCm(72.1), 'in'], [250, 250, 'cm']]) {
        const hash = ape.toFragment(h, s, unit);
        const url = new URL('https://example.test/x.html' + hash);
        assert.equal(url.pathname + url.search, '/x.html');
        const back = ape.fromFragment(url.hash);
        assert.equal(back.unit, unit);
        assert.deepEqual(ape.calculate(back.height, back.span, unit), ape.calculate(h, s, unit));
    }
    for (const bad of ['', '#main', '#h=180', '#h=180&s=999&u=cm', '#h=100&s=180&u=cm', '#h=180&s=185&u=<b>', '#h=1e3&s=185&u=cm', null]) {
        assert.equal(ape.fromFragment(bad), null, String(bad));
    }
});

// ---------- the finished pages ----------

test('the page exists in every language with its own title, description, heading and text', () => {
    const seen = { title: new Set(), description: new Set(), h1: new Set(), text: new Set() };
    for (const lang of LANGS) {
        const html = read(PAGES[lang]);
        assert.match(html, new RegExp(`<html lang="${lang}">`));
        const main = mainOf(html);
        seen.title.add(html.match(/<title>([^<]+)</)[1]);
        seen.description.add(html.match(/<meta name="description" content="([^"]+)"/)[1]);
        seen.h1.add(main.match(/<h1>([^<]+)</)[1]);
        seen.text.add(main.match(/<section id="better">[\s\S]*?<\/section>/)[0]);
        assert.match(main, /<h1>[^<]*ape.index/i, `${lang}: "ape index" skal stå i overskriften`);
        assert.ok(!/\{\{|undefined|NaN/.test(main), `${lang}: ufyldt pladsholder`);
        const words = main.replace(/<[^>]+>/g, ' ').split(/\s+/).length;
        assert.ok(words > 450, `${lang}: kun ${words} ord`);
    }
    for (const [what, values] of Object.entries(seen)) assert.equal(values.size, LANGS.length, `${what} er ens på to sprog`);
});

test('every language cites the same studies, and every study in the text is on the source list', () => {
    const reference = [...mainOf(read(PAGES.en)).matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]).sort();
    assert.ok(new Set(reference).size >= 8);
    assert.ok(reference.filter((u) => u.startsWith('https://doi.org/10.')).length >= 7);
    for (const lang of LANGS) {
        const main = mainOf(read(PAGES[lang]));
        assert.deepEqual([...main.matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]).sort(), reference, lang);
        const list = main.match(/<section id="sources">[\s\S]*?<\/ul>/)[0];
        for (const url of new Set(reference)) {
            assert.ok(list.includes(url), `${lang}: ${url} mangler på kildelisten`);
            assert.equal(main.split(`href="${url}"`).length - 1 >= 2, true, `${lang}: ${url} bruges ikke i teksten`);
        }
    }
});

test('the numbers from the studies are the same in every language', () => {
    // Values as they stand in the studies; decimal sign and spacing follow the language.
    const facts = ['44', '58.9', '0.3', '41', '46', '21', '1.05', '1.02', '30', '1.01', '0.02', '77', '688', '908', '177.9', '180.7', '175.62', '181.42', '162.85', '166.03', '+2.8', '+5.8', '+3.2'];
    for (const lang of LANGS) {
        const text = mainOf(read(PAGES[lang])).replace(/<[^>]+>/g, ' ');
        for (const fact of facts) {
            const wanted = lang === 'en' ? fact : fact.replace('.', ',');
            assert.ok(new RegExp(`(^|[^\\d.,])${wanted.replace(/[.+]/g, '\\$&')}(?![\\d]|[.,]\\d)`).test(text), `${lang}: ${wanted} mangler`);
        }
    }
});

test('the answer to "does it make you better" includes the study that points the other way', () => {
    for (const lang of LANGS) {
        const better = mainOf(read(PAGES[lang])).match(/<section id="better">[\s\S]*?<\/section>/)[0];
        const item = better.split('<li>').find((li) => li.includes('10.2478/hukin-2013-0011'));
        assert.ok(item && /77\s?%/.test(item), lang);
    }
});

test('the statistics script is told to leave out the fragment, also when the script of the site fails', () => {
    for (const lang of LANGS) assert.match(read(PAGES[lang]), /<script[^>]*data-website-id=[^>]*data-exclude-hash="true"/, lang);
});

test('without JavaScript the page shows the formula and a worked example', () => {
    for (const lang of LANGS) {
        const main = mainOf(read(PAGES[lang]));
        const ratio = lang === 'en' ? '1.03' : '1,03';
        const noscript = main.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
        for (const text of [noscript, main.match(/<section id="formula">[\s\S]*?<\/section>/)[0]]) {
            assert.ok(text.includes('185 cm − 180 cm = +5 cm') && text.includes(`185 / 180 = ${ratio}`), lang);
        }
    }
});

test('the calculator is labelled, announces its result and cannot put the numbers in the address', () => {
    for (const lang of LANGS) {
        const form = mainOf(read(PAGES[lang])).match(site.calculator)[0];
        const inputs = [...form.matchAll(/<input[^>]*>/g)].map((m) => m[0]);
        assert.equal(inputs.length, 7, lang);
        for (const input of inputs) {
            assert.ok(!/\sname=/.test(input), `${lang}: ${input} har et name og kan havne i adressen`);
            const id = input.match(/id="([^"]+)"/)[1];
            assert.ok(form.includes(`for="${id}"`) || input.includes('aria-label='), `${lang}: ${id} har ingen label`);
        }
        assert.match(form, /id="apeResult" role="status"/, lang);
        assert.ok(!/<form[^>]*\saction=/.test(form), lang);
    }
});

test('structured data: a WebApplication and a breadcrumb that matches the visible one, and no FAQ', () => {
    for (const lang of LANGS) {
        const html = read(PAGES[lang]);
        const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
        assert.deepEqual(graph.map((n) => n['@type']), ['WebApplication', 'BreadcrumbList']);
        const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
        assert.equal(graph[0].url, canonical);
        assert.equal(graph[0].inLanguage, lang);
        const visible = mainOf(html).match(site.trail)[0];
        for (const item of graph[1].itemListElement) assert.ok(visible.includes(`>${item.name}<`), `${lang}: ${item.name} ses ikke`);
        assert.equal(graph[1].itemListElement.at(-1).item, canonical);
    }
});

test('the page is linked from the home page, the guide, the term and every footer, and is in the sitemap and the offline cache', () => {
    const guides = { en: 'beginners-guide', da: 'da/begynderguide', de: 'de/anfaenger-guide', fr: 'fr/guide-debutant', es: 'es/guia-principiantes', it: 'it/guida-principianti', nl: 'nl/beginnersgids', sv: 'sv/nyborjarguide' };
    const terms = { en: 'terms/ape-index', da: 'da/termer/ape-index', de: 'de/begriffe/ape-index', fr: 'fr/termes/ape-index', es: 'es/terminos/indice-de-envergadura', it: 'it/termini/ape-index', nl: 'nl/termen/ape-index', sv: 'sv/termer/ape-index' };
    const sw = read('sw.js');
    for (const lang of LANGS) {
        const link = `href="/${PAGES[lang]}"`;
        for (const file of [home(lang), `${guides[lang]}.html`, `${terms[lang]}.html`]) assert.ok(mainOf(read(file)).includes(link), `${file} linker ikke til beregneren`);
        assert.ok(read(`${guides[lang]}.html`).match(/<footer[\s\S]*<\/footer>/)[0].includes(link), `${lang}: sidefoden`);
        assert.ok(read(`sitemaps/${lang}-pages.xml`).includes(`/${PAGES[lang]}</loc>`), `${lang}: sitemap`);
        assert.ok(sw.includes(`"/${PAGES[lang]}"`), `${lang}: ikke i CORE`);
    }
});

test('the scripts of the calculator make no requests and store nothing', () => {
    for (const [file, text] of Object.entries(site.code)) {
        const code = text.replace(/(^|\s)\/\/.*$/gm, '');
        for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie', 'new Image', 'pushState', 'replaceState']) {
            assert.ok(!code.includes(word), `${file} bruger ${word}`);
        }
    }
});
};
