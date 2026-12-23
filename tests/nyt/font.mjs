// The code points a WOFF2 font has a glyph for, read from its cmap table (formats 4 and 12). The table directory and the
// tables are packed with Brotli, which Node has built in; cmap is one of the tables WOFF2 does not rewrite.
import zlib from 'node:zlib';

const KNOWN = 63;
const CMAP = 0;
const [GLYF, LOCA] = [10, 11];

export function fontCharacters(file) {
    if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 font');
    let at = 48;
    const base128 = () => { let n = 0; for (;;) { const b = file[at++]; n = n * 128 + (b & 127); if (!(b & 128)) return n; } };
    const tables = [];
    for (let i = 0; i < file.readUInt16BE(12); i++) {
        const flags = file[at++];
        const tag = flags & 63;
        if (tag === KNOWN) at += 4;
        const length = base128();
        const version = flags >> 6;
        const transformed = tag === GLYF || tag === LOCA ? version === 0 : version !== 0;
        tables.push({ tag, length: transformed ? base128() : length });
    }
    const data = zlib.brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)));
    const index = tables.findIndex((t) => t.tag === CMAP);
    const start = tables.slice(0, index).reduce((sum, t) => sum + t.length, 0);
    const cmap = data.subarray(start, start + tables[index].length);
    const found = new Set();
    for (let i = 0; i < cmap.readUInt16BE(2); i++) {
        const sub = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
        const format = sub.readUInt16BE(0);
        if (format === 4) {
            const n = sub.readUInt16BE(6);
            for (let s = 0; s < n; s += 2) {
                const [end, first] = [sub.readUInt16BE(14 + s), sub.readUInt16BE(16 + n + s)];
                for (let c = first; c <= end && c !== 0xffff; c++) found.add(c);
            }
        } else if (format === 12) {
            for (let g = 0; g < sub.readUInt32BE(12); g++) for (let c = sub.readUInt32BE(16 + g * 12); c <= sub.readUInt32BE(20 + g * 12); c++) found.add(c);
        }
    }
    return found;
}
