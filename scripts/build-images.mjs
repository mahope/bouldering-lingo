#!/usr/bin/env node
// Generates icons (favicon, apple-touch, PWA 192/512/maskable) and the Open Graph images per language.
// Needs the dev dependency sharp (`npm install`), so it is a manual step: run it when the logo or the
// OG text changes, and commit the PNG files. The site itself never needs it.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { SITE_NAME, LANGS } from './config.mjs';
import { ROOT } from './lib/site.mjs';

const img = (name) => path.join(ROOT, 'images', name);
const GREEN = '#15803d';
const DARK = '#0d0f0e';

// Logo mark: three climbing holds rising to the right on a green tile.
function iconSvg({ size = 512, padding = 0, background = GREEN, rounded = true }) {
    const inner = size - padding * 2;
    const s = inner / 32;
    const r = rounded ? 8 * s : 0;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${padding ? background : 'none'}"/>
  <g transform="translate(${padding} ${padding})">
    <rect width="${inner}" height="${inner}" rx="${r}" fill="${background}"/>
    <circle cx="${10 * s}" cy="${22 * s}" r="${3.2 * s}" fill="#ffffff"/>
    <circle cx="${17 * s}" cy="${14 * s}" r="${2.6 * s}" fill="#ffffff"/>
    <circle cx="${23.5 * s}" cy="${8.5 * s}" r="${2.2 * s}" fill="#ffffff"/>
  </g>
</svg>`;
}

function ogSvg(lang) {
    const text = {
        en: { line: 'Learn climbing terms with flashcards', badge: 'Free · 8 languages · works offline' },
        da: { line: 'Lær klatretermer med flashcards', badge: 'Gratis · 8 sprog · virker offline' },
        de: { line: 'Kletterbegriffe mit Lernkarten lernen', badge: 'Kostenlos · 8 Sprachen · auch offline' },
        fr: { line: 'Apprends les termes d’escalade avec des cartes', badge: 'Gratuit · 8 langues · marche hors ligne' },
        es: { line: 'Aprende términos de escalada con tarjetas', badge: 'Gratis · 8 idiomas · funciona sin conexión' },
        it: { line: 'Impara i termini dell’arrampicata', badge: 'Gratis · 8 lingue · funziona offline' },
        nl: { line: 'Leer klimtermen met flashcards', badge: 'Gratis · 8 talen · werkt offline' },
        sv: { line: 'Lär dig klättertermer med flashcards', badge: 'Gratis · 8 språk · funkar offline' }
    }[lang];
    const holds = [[980, 120, 34], [1080, 230, 24], [1160, 320, 16], [1120, 420, 30], [1010, 520, 20]]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4ade80" opacity="0.85"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${DARK}"/>
  <rect x="0" y="0" width="14" height="630" fill="#4ade80"/>
  ${holds}
  <g transform="translate(90 150)">${iconSvg({ size: 120 }).replace(/<\/?svg[^>]*>/g, '')}</g>
  <text x="90" y="350" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="84" fill="#eef2ee">${SITE_NAME}</text>
  <text x="90" y="425" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" fill="#a9b3ab">${text.line}</text>
  <rect x="90" y="470" width="${text.badge.length * 15.5 + 48}" height="56" rx="28" fill="#4ade80"/>
  <text x="114" y="507" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="26" fill="#062a13">${text.badge}</text>
</svg>`;
}

async function png(svg, file, size) {
    let pipeline = sharp(Buffer.from(svg));
    if (size) pipeline = pipeline.resize(size, size);
    await pipeline.png({ compressionLevel: 9 }).toFile(img(file));
    console.log('wrote images/' + file);
}

fs.writeFileSync(img('favicon.svg'), iconSvg({ size: 32 }) + '\n');
console.log('wrote images/favicon.svg');
await png(iconSvg({ size: 512 }), 'favicon-32x32.png', 32);
await png(iconSvg({ size: 512 }), 'favicon-16x16.png', 16);
await png(iconSvg({ size: 180, rounded: false }), 'apple-touch-icon.png', 180);
await png(iconSvg({ size: 512 }), 'icon-192.png', 192);
await png(iconSvg({ size: 512 }), 'icon-512.png', 512);
await png(iconSvg({ size: 512, padding: 64, rounded: false }), 'icon-maskable-512.png', 512);
for (const lang of LANGS) await png(ogSvg(lang), `og-${lang}.png`);
