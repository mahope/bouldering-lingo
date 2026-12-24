#!/usr/bin/env node
// Makes the illustrations in statisk/billeder/ from the approved drawings in docs/nyt-design/img/ (see LAES-MIG.md there).
//   npm install && node scripts/byg-billeder.mjs
// Only needed when a drawing changes; commit the WebP files.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FROM = path.join(ROOT, 'docs', 'nyt-design', 'img');
const TO = path.join(ROOT, 'statisk', 'billeder');

// sRGB <-> OKLab (Björn Ottosson's matrices), so lightness can change without changing the hue.
const toLinear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
function toLab(r, g, b) {
    const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    ];
}
function fromLab(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
        toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
    ];
}
const clamp = (v) => Math.min(1, Math.max(0, v));

// The hall in the evening: pale, colourless surfaces (walls, window, floor) turn dark green, everything with a colour
// (people, holds, mats) keeps it and gets a little darker, as when the lamps are dimmed.
function evening(L, a, b) {
    const pale = clamp((L - 0.8) / 0.08) * clamp((0.055 - Math.hypot(a, b)) / 0.02);
    return [
        (1 - pale) * L * 0.8 + pale * (0.4 - (L - 0.88) * 1.5),
        (1 - pale) * a * 0.95 + pale * -0.048,
        (1 - pale) * b * 0.95 + pale * 0.006
    ];
}

function darkened(data) {
    const dark = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i += 3) dark.set(fromLab(...evening(...toLab(data[i], data[i + 1], data[i + 2]))), i);
    return dark;
}

async function hall() {
    const file = path.join(FROM, 'hal.webp');
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const dark = darkened(data);
    for (const [name, image] of [['hal', () => sharp(file)], ['hal-aften', () => sharp(dark, { raw: { width: info.width, height: info.height, channels: 3 } })]]) {
        await image().resize({ width: 1600 }).webp({ quality: 76, effort: 6 }).toFile(path.join(TO, `${name}-1600.webp`));
        // The phone's is the largest thing on the front page there, so it has to be small: about half of the same in WebP.
        await image().resize({ width: 800 }).avif({ quality: 42, effort: 6 }).toFile(path.join(TO, `${name}-800.avif`));
    }
}
// The wall behind the exercises, by day and in the evening.
async function wall() {
    const file = path.join(FROM, 'vaeg.webp');
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await sharp(file).webp({ quality: 76, effort: 6 }).toFile(path.join(TO, 'vaeg.webp'));
    await sharp(darkened(data), { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 76, effort: 6 }).toFile(path.join(TO, 'vaeg-aften.webp'));
}

// The two small drawings lose their cream paper, so they stand on the page's own colour in both themes. Only paper that
// is connected to the edge goes; a pale spot inside the drawing stays.
async function cutOut(name, width) {
    const { data, info } = await sharp(path.join(FROM, `${name}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const paper = toLab(data[0], data[1], data[2]);
    const distance = (i) => Math.hypot(...toLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]).map((v, k) => v - paper[k]));
    const seen = new Uint8Array(w * h);
    const queue = [];
    const visit = (i) => { if (!seen[i]) { seen[i] = 1; queue.push(i); } };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    while (queue.length) {
        const i = queue.pop();
        const alpha = clamp((distance(i) - 0.03) / 0.09);
        data[i * 4 + 3] = Math.round(alpha * 255);
        if (alpha > 0.5) continue;
        const x = i % w;
        if (x > 0) visit(i - 1);
        if (x < w - 1) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i < w * (h - 1)) visit(i + w);
    }
    await sharp(data, { raw: { width: w, height: h, channels: 4 } }).resize({ width }).webp({ quality: 80, effort: 6 }).toFile(path.join(TO, `${name}.webp`));
}

fs.mkdirSync(TO, { recursive: true });
await hall();
await wall();
await cutOut('sko', 480);
await cutOut('spring', 720);
for (const f of fs.readdirSync(TO)) console.log(f, fs.statSync(path.join(TO, f)).size);
