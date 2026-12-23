// Reads the text of each page in a PDF printed by Chromium, so a test can see what is on the paper. It knows only the plain PDF
// that Chromium writes: whole objects, Flate streams and fonts with a ToUnicode table, with one byte for each letter in a drawn font (Type 3) and two in the others.
import { inflateSync } from 'node:zlib';

/** @returns {{ width: number, height: number, text: string }[]} One per page; sizes in points. Spaces are left out: a PDF moves the pen instead. */
export function readPdf(buffer) {
    const raw = buffer.toString('latin1');
    const objects = new Map([...raw.matchAll(/(?:^|\n)(\d+) 0 obj\n?([\s\S]*?)\nendobj/g)].map((m) => [m[1], m[2]]));
    const stream = (id) => {
        const body = objects.get(id);
        const bytes = Buffer.from(body.slice(body.indexOf('stream\n') + 7, body.lastIndexOf('\nendstream')), 'latin1');
        return (/\/FlateDecode/.test(body) ? inflateSync(bytes) : bytes).toString('latin1');
    };
    const utf16 = (hex) => String.fromCharCode(...hex.match(/.{4}/g).map((h) => parseInt(h, 16)));
    const letters = new Map();
    const lettersOf = (font) => {
        if (letters.has(font)) return letters.get(font);
        const map = new Map();
        const table = objects.get(font)?.match(/\/ToUnicode (\d+) 0 R/)?.[1];
        if (table) {
            const text = stream(table);
            for (const [, block] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, a, b] of block.matchAll(/<(\w+)> <(\w+)>/g)) map.set(parseInt(a, 16), utf16(b));
            for (const [, block] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
                for (const [, a, b, c] of block.matchAll(/<(\w+)> <(\w+)> <(\w+)>/g)) for (let i = parseInt(a, 16), n = 0; i <= parseInt(b, 16); i++, n++) map.set(i, String.fromCharCode(parseInt(c, 16) + n));
            }
        }
        map.digits = /\/Subtype \/Type3/.test(objects.get(font)) ? /.{2}/g : /.{4}/g;
        letters.set(font, map);
        return map;
    };
    return [...objects.values()].filter((o) => /\/Type \/Page\b(?!s)/.test(o)).map((page) => {
        const [, , width, height] = page.match(/\/MediaBox \[([\d. ]+)\]/)[1].split(' ').map(Number);
        const fonts = Object.fromEntries([...(page.match(/\/Font <<([\s\S]*?)>>/)?.[1] ?? '').matchAll(/\/(\w+) (\d+) 0 R/g)].map((m) => [m[1], m[2]]));
        let now = new Map();
        let text = '';
        for (const [, name, shown] of stream(page.match(/\/Contents (\d+) 0 R/)[1]).matchAll(/\/(\w+) [\d.]+ Tf|((?:<[0-9A-Fa-f]*>|\[[^\]]*\]) ?TJ?j?)/g)) {
            if (name) now = lettersOf(fonts[name]);
            else for (const [, hex] of shown.matchAll(/<([0-9A-Fa-f]*)>/g)) for (const code of hex.match(now.digits) ?? []) text += now.get(parseInt(code, 16)) ?? '';
        }
        return { width, height, text: text.replace(/\s/g, '') };
    });
}
