// Reads indhold/, the one place for every word, text, address and hand-checked gym (see indhold/LAES-MIG.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function contentFile(...parts) {
    return path.join(ROOT, 'indhold', ...parts);
}

export function readContent(...parts) {
    return JSON.parse(fs.readFileSync(contentFile(...parts), 'utf8'));
}
