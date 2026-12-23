#!/usr/bin/env node
// Makes the icons and the picture each language shows when a page is shared, in statisk/images/.
//   npm ci --ignore-scripts && scripts/byg.sh && node scripts/byg-deling.mjs
// The words come from the built front pages, so run it again when the heading or the phrase with "beta" changes, and
// commit the files. The browser is Playwright's Chromium.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import playwright from 'playwright';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const TO = path.join(ROOT, 'statisk', 'images');
const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'nl', 'sv'];

// Something somebody shouts, with a wavy line under it like the words the site explains.
const mark = '<path d="M8 6h16a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H12.5l-6.9 5.3A1 1 0 0 1 4 26.5V10a4 4 0 0 1 4-4z" fill="#ffc83d"/>'
    + '<path d="M8.5 15.5c1.250-4 3.750-4 5-1.5s3.750 2.5 5 0 3.750-2.5 5 1.5" fill="none" stroke="#5b3f98" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
/** `safe` is the part of the side the drawing fills: a mask may cut up to a tenth off every edge. */
const icon = ({ corner = 7, safe = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${corner}" fill="#0a3b30"/><g transform="translate(${16 - 16 * safe} ${16 - 16 * safe}) scale(${safe})">${mark}</g></svg>\n`;

writeFileSync(path.join(TO, 'favicon.svg'), icon());
const png = (svg, size, name) => sharp(Buffer.from(svg), { density: (72 * size) / 32 }).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(TO, name));
await png(icon(), 16, 'favicon-16x16.png');
await png(icon(), 32, 'favicon-32x32.png');
await png(icon(), 192, 'icon-192.png');
await png(icon(), 512, 'icon-512.png');
await png(icon({ corner: 0, safe: 0.78 }), 512, 'icon-maskable-512.png');
await png(icon({ corner: 0, safe: 0.88 }), 180, 'apple-touch-icon.png');

const data = (file, type) => `data:${type};base64,${readFileSync(path.join(ROOT, 'statisk', file)).toString('base64')}`;
const style = `
@font-face { font-family: Lexend; src: url("${data('skrift/lexend.woff2', 'font/woff2')}"); font-weight: 400 700; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; font-family: Lexend; background: url("${data('billeder/hal-1600.webp', 'image/webp')}") 60% 40% / 1200px auto; }
.shout { position: absolute; left: 60px; top: 56px; max-width: 850px; padding: 34px 44px 40px; border-radius: 48px 48px 48px 8px; background: #ffc83d; color: #0a2d25; font-size: 58px; font-weight: 600; line-height: 1.24; letter-spacing: -.02em; text-wrap: balance; }
mark { background: none; color: #5b3f98; font-weight: 700; text-decoration: underline wavy 5px; text-underline-offset: .2em; }
.say { position: absolute; left: 0; bottom: 0; max-width: 900px; padding: 30px 56px 34px 60px; border-radius: 0 48px 0 0; background: #0a3b30; color: #fff; }
.say h1 { font-size: 46px; line-height: 1.15; letter-spacing: -.02em; }
.say p { margin-top: 10px; font-size: 27px; }`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const lang of LANGUAGES) {
    const html = readFileSync(path.join(ROOT, 'dist', lang === 'en' ? '' : lang, 'index.html'), 'utf8');
    const heading = html.match(/<h1>(.*?)<\/h1>/)[1];
    // The one phrase every front page has.
    const answer = html.match(/<summary><span>((?:(?!<\/summary>).)*<mark>(?:beta|Beta|betan|méthode|metodo)<\/mark>.*?)<\/span>/);
    if (!answer) throw new Error(`${lang}: no phrase with beta on the front page`);
    await page.setContent(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${style}</style><p class="shout">${answer[1]}</p><div class="say"><h1>${heading}</h1><p>Bouldering Lingo</p></div></html>`);
    await page.evaluate(async () => {
        await document.fonts.ready;
        // The bubble is as wide as its longest line.
        const [shout, text] = [document.querySelector('.shout'), document.createRange()];
        text.selectNodeContents(shout);
        shout.style.width = `${Math.ceil(text.getBoundingClientRect().width) + 90}px`;
    });
    const shot = await page.screenshot();
    await sharp(shot).png({ palette: true, colours: 192, dither: 0.6, compressionLevel: 9, effort: 10 }).toFile(path.join(TO, `og-${lang}.png`));
}
await browser.close();
