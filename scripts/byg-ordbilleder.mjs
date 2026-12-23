#!/usr/bin/env node
// Makes the picture each word shows when its page is shared: the line from the gym with the word marked.
//   npm ci --ignore-scripts && scripts/byg.sh && node scripts/byg-ordbilleder.mjs && scripts/byg.sh
// Run it when a word or its example has changed, and commit the files. The words come from the built terms-data/<lang>.js.
//
//   --alle        make every picture again, after a change to the design below
//   --ud <dir>    write somewhere else than statisk/images/ord/
//
// The name of a file has a hash of its text, the same as `Local.picture_url` in generator/kerne/ordsider.blood. So a picture with
// an old text is never used, a changed one gets a new address (the places it was shared keep their own copy of the old), and
// only what is new has to be made. Until then the page has the picture of its language, and tests/nyt/deling.test.mjs fails.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import playwright from 'playwright';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const out = process.argv.includes('--ud') ? path.resolve(process.argv[process.argv.indexOf('--ud') + 1]) : path.join(ROOT, 'statisk', 'images', 'ord');
const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'];

const jobs = LANGUAGES.flatMap((lang) => {
    const words = JSON.parse(vm.runInNewContext(`${readFileSync(path.join(ROOT, 'dist', 'terms-data', `${lang}.js`), 'utf8')}\nJSON.stringify(terms)`));
    return words.map(({ id, term, example, mark }) => {
        const hash = createHash('sha256').update(`${term}\n${example}\n${mark}`).digest('hex').slice(0, 10);
        return { lang, term, example, mark, file: path.join(out, lang, `${id}-${hash}.png`) };
    });
});
const wanted = new Set(jobs.map((j) => j.file));
for (const lang of LANGUAGES) {
    const dir = path.join(out, lang);
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) if (/-[0-9a-f]{10}\.png$/.test(f) && !wanted.has(path.join(dir, f))) rmSync(path.join(dir, f));
}
const queue = jobs.filter((j) => process.argv.includes('--alle') || !existsSync(j.file));

const data = (file, type) => `data:${type};base64,${readFileSync(path.join(ROOT, 'statisk', file)).toString('base64')}`;
// The colours are those of klient/stil.css. The wall is drawn here in flat colours: with a painted picture behind the words, each
// file would be several times as large.
const HOLD = 'M-30-8C-24-30 8-34 24-20S38 14 22 26-14 30-26 18-34 6-30-8z';
const HOLDS = [[1040, 90, 1.5, '#5b3f98', 20], [1130, 250, 1.9, '#ffc83d', 140], [960, 235, 0.9, '#0f7a5f', 60], [1010, 390, 1.3, '#3f9fc0', 250], [1150, 440, 1, '#5b3f98', 200],
    [880, 430, 0.8, '#ffc83d', 90], [930, 560, 1.4, '#0f7a5f', 300], [1090, 560, 1.7, '#3f9fc0', 30], [1160, 60, 0.7, '#3f9fc0', 0], [780, 560, 0.7, '#5b3f98', 45]];
const wall = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><path fill="#3a8a70" d="M0 0h1200v630H0z"/>
<path fill="#fdf8ec" d="M1010 0c-50 120-20 170-110 250S800 420 650 480 560 580 500 630h700V0z"/>
${HOLDS.map(([x, y, size, fill, turn]) => `<path fill="${fill}" d="${HOLD}" transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"/>`).join('')}</svg>`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Lexend; src: url("${data('skrift/lexend.woff2', 'font/woff2')}"); font-weight: 400 700; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; font-family: Lexend; background: url("data:image/svg+xml,${encodeURIComponent(wall)}"); }
.shout { position: absolute; left: 60px; top: 56px; padding: 36px 48px 44px; border-radius: 48px 48px 48px 8px; background: #ffc83d; color: #0a2d25; font-weight: 600; line-height: 1.26; letter-spacing: -.02em; text-wrap: balance; }
mark { background: none; color: #5b3f98; font-weight: 700; text-decoration: underline wavy 5px; text-underline-offset: .2em; }
.say { position: absolute; left: 0; bottom: 0; max-width: 1100px; padding: 26px 56px 30px 60px; border-radius: 0 48px 0 0; background: #0a3b30; color: #fff; }
.word { font-size: 50px; font-weight: 700; line-height: 1.15; letter-spacing: -.02em; }
.name { margin-top: 6px; font-size: 27px; }
</style><p class="shout"></p><div class="say"><p class="word"></p><p class="name">Bouldering Lingo</p></div>`;

const browser = await playwright.chromium.launch();
await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(html);
    for (let job = queue.pop(); job; job = queue.pop()) {
        await page.evaluate(async ({ lang, term, example, mark }) => {
            await document.fonts.ready;
            document.documentElement.lang = lang;
            document.querySelector('.word').textContent = term;
            const shout = document.querySelector('.shout');
            const at = mark ? example.indexOf(mark) : -1;
            const word = document.createElement('mark');
            word.textContent = mark;
            shout.replaceChildren(...(at < 0 ? [example] : [example.slice(0, at), word, example.slice(at + mark.length)]));
            Object.assign(shout.style, { fontSize: `${example.length < 40 ? 70 : example.length < 65 ? 62 : 54}px`, width: '', maxWidth: '1000px' });
            // The bubble is as wide as its longest line.
            const text = document.createRange();
            text.selectNodeContents(shout);
            shout.style.width = `${Math.ceil(text.getBoundingClientRect().width) + 98}px`;
            if (shout.getBoundingClientRect().bottom > document.querySelector('.say').getBoundingClientRect().top) throw new Error(`${lang} ${term}: the bubble covers the word`);
        }, job);
        await sharp(await page.screenshot()).png({ palette: true, colours: 16, dither: 0, compressionLevel: 9, effort: 7 }).toFile(job.file);
    }
}));
await browser.close();
console.log(`${jobs.length} billeder`);
