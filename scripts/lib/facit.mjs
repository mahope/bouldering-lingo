// The site as it was the last time the old generator built it, with the indhold/ and data/haller/ it was built from:
// tests/gammelt-site.tar.zst. The old generator is gone, and the comparison and some of the tests need its output.
//
// The new site is built from the same old data, so the comparison is about the two generators and not about words and gyms
// that have been changed since.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '../..');
const hash = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 12); };

/** Makes `dir` once. Several tests can ask at the same time: each makes its own, and the first one to finish is kept. */
function once(dir, make) {
    if (existsSync(dir)) return dir;
    const own = mkdtempSync(`${dir}.`);
    try {
        make(own);
        try { renameSync(own, dir); } catch (e) { if (!existsSync(dir)) throw e; }
    } finally { rmSync(own, { recursive: true, force: true }); }
    return dir;
}

const archive = readFileSync(path.join(root, 'tests/gammelt-site.tar.zst'));
const facit = once(path.join(root, `dist.facit-${hash(archive)}`), (dir) => {
    execFileSync('tar', ['-x', '-C', dir], { input: zstdDecompressSync(archive) });
    // What the new generator reads besides the data.
    for (const d of ['statisk', 'vendor']) symlinkSync(path.join(root, d), path.join(dir, 'rod', d));
});

/** The old site, with the scripts, styles and pictures that were written by hand. */
export const OLD_SITE = path.join(facit, 'site');
/** The directory with the data both sites are built from. */
export const OLD_ROOT = path.join(facit, 'rod');

/** The new site, built from the old data with the generator scripts/byg.sh made last. */
export function newSite() {
    const [generator, client] = ['generator/build/bl', 'klient/build'].map((f) => path.join(root, f));
    if (!existsSync(generator) || !existsSync(client)) throw new Error('Byg sitet først med scripts/byg.sh');
    const parts = [readFileSync(generator)];
    for (const d of ['klient/build', 'statisk', 'vendor']) parts.push(execFileSync('sh', ['-c', 'find "$1" -type f | LC_ALL=C sort | tr "\\n" "\\0" | xargs -0 sha256sum', 'sh', d], { cwd: root, maxBuffer: 1 << 26 }));
    return once(path.join(facit, `ny-${hash(...parts)}`), (dir) => {
        mkdirSync(dir, { recursive: true });
        execFileSync(generator, ['byg', OLD_ROOT, client, dir], { stdio: ['ignore', 'ignore', 'inherit'] });
    });
}
