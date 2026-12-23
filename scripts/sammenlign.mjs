#!/usr/bin/env node
// Compares the site from the old generator (scripts/build.mjs) with the new one in dist/, address by address.
//
//   node scripts/sammenlign.mjs [--ny <dir>] [--gammel <dir>] [--alle]
//
// --ny      the new site (default dist/, built by scripts/byg.sh)
// --gammel  an old site that is already built; by default it is built into a temporary directory
// --alle    print every deviation instead of the first few of each kind
//
// Files that are not pages, such as the GeoJSON files, must have the same bytes, unless a rule under `files` says what is
// different about them.
//
// Wanted deviations are listed with a reason in scripts/afvigelser.mjs. Exit code 1 on any other difference, on a wanted
// deviation that no longer happens, and on a page that only one of the sites has.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORDER, parsePage } from './lib/laes-side.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The columns of the table, in order. `address` is decided before a page is read. */
export const COLUMNS = {
    address: 'adresse', title: 'titel', description: 'beskrivelse', canonical: 'canonical', hreflang: 'hreflang', robots: 'robots',
    lang: 'lang', share: 'deling', ld: 'data', links: 'links', headings: 'overskrifter', text: 'brødtekst', order: 'rækkefølge',
};

/** Splits `from` into what is also in `other` and what is not. Counted, so a paragraph that is there twice must be there twice. */
function split(from, other) {
    const left = new Map();
    for (const v of other) left.set(v, (left.get(v) ?? 0) + 1);
    const [shared, only] = [[], []];
    for (const v of from) {
        const n = left.get(v) ?? 0;
        if (n > 0) left.set(v, n - 1);
        (n > 0 ? shared : only).push(v);
    }
    return { shared, only };
}

/** Every value that is in only one of the two lists. */
export function difference(before, after) {
    const [missing, extra] = [split(before, after).only, split(after, before).only];
    return [...missing.map((value) => ({ way: 'missing', value })), ...extra.map((value) => ({ way: 'extra', value }))];
}

/** All differences between two parsed pages as `{ column, way, value }`. */
export function comparePage(before, after) {
    const out = [];
    for (const column of Object.keys(COLUMNS).slice(1)) {
        if (column === ORDER) {
            // Only what both pages have can be out of order; the rest is already reported under text and headings.
            const a = split(before.order, after.order).shared;
            const b = split(after.order, before.order).shared;
            const at = a.findIndex((v, i) => v !== b[i]);
            if (at > -1) out.push({ column, way: 'moved', value: `${a[at]} <> ${b[at]}` });
        } else out.push(...difference(before[column], after[column]).map((d) => ({ column, ...d })));
    }
    return out;
}

function files(dir, base = '') {
    return readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((e) => {
        const rel = base ? `${base}/${e.name}` : e.name;
        return e.isDirectory() ? files(dir, rel) : [rel];
    });
}

/**
 * Compares two directories. `rules` is the default export of scripts/afvigelser.mjs.
 * @returns {{ rows: Map<string, object>, faults: object[], accepted: Map<object, number>, waiting: Map<string, number> }}
 */
export function compareSites(oldDir, newDir, rules) {
    const { deviations, later } = rules;
    const oldFiles = files(oldDir);
    const newFiles = new Set(files(newDir));
    const oldSet = new Set(oldFiles);
    const rows = new Map();
    const faults = [];
    const accepted = new Map([...deviations, ...(rules.files ?? [])].map((d) => [d, new Set()]));
    const waiting = new Map();
    const row = (type) => {
        if (!rows.has(type)) rows.set(type, { pages: 0, ...Object.fromEntries(Object.keys(COLUMNS).map((c) => [c, { wanted: 0, faults: 0 }])) });
        return rows.get(type);
    };
    const fault = (type, file, column, way, value) => {
        row(type)[column].faults++;
        faults.push({ type, file, column, way, value });
    };
    for (const file of oldFiles) {
        const isPage = file.endsWith('.html');
        const before = isPage ? parsePage(readFileSync(path.join(oldDir, file), 'utf8')) : null;
        const type = isPage ? before.type : 'fil';
        const step = later.find((l) => (isPage ? l.pages?.includes(type) : l.files?.test(file)));
        const exists = newFiles.has(file);
        if (step) {
            waiting.set(step.step, (waiting.get(step.step) ?? 0) + 1);
            if (exists) fault(type, file, 'address', 'extra', `står stadig under "${step.step}" i afvigelser.mjs, men er bygget`);
            continue;
        }
        row(type).pages++;
        if (!exists) { fault(type, file, 'address', 'missing', `/${file}`); continue; }
        if (!isPage) {
            const [a, b] = [oldDir, newDir].map((dir) => readFileSync(path.join(dir, file)));
            if (a.equals(b)) continue;
            const rule = (rules.files ?? []).find((r) => r.files.test(file));
            if (rule?.same(a.toString(), b.toString())) { row(type).text.wanted++; accepted.get(rule).add(type); } else fault(type, file, 'text', 'missing', `filen har ikke de samme bytes${rule ? ', heller ikke efter reglen i afvigelser.mjs' : ''}`);
            continue;
        }
        const after = parsePage(readFileSync(path.join(newDir, file), 'utf8'));
        const context = { type, lang: before.lang[0], file, before, after };
        for (const d of comparePage(before, after)) {
            const rule = deviations.find((r) => r.column === d.column && r.way === d.way && r.pages.includes(type) && r.match(d.value, context));
            if (rule) { row(type)[d.column].wanted++; accepted.get(rule).add(type); } else fault(type, file, d.column, d.way, d.value);
        }
    }
    for (const file of newFiles) if (!oldSet.has(file) && !rules.added.some((a) => a.files.test(file))) fault('fil', file, 'address', 'extra', `/${file}`);
    for (const a of rules.added) if (![...newFiles].some((f) => !oldSet.has(f) && a.files.test(f))) faults.push({ type: '-', file: 'afvigelser.mjs', column: 'address', way: 'stale', value: a.reason });
    for (const [rule, seen] of accepted) {
        for (const type of rule.pages ?? ['fil']) if (!seen.has(type)) faults.push({ type, file: 'afvigelser.mjs', column: rule.column ?? 'text', way: 'stale', value: rule.reason });
    }
    return { rows, faults, accepted, waiting };
}

const WAY = { missing: 'mangler', extra: 'er kommet til', moved: 'står i en anden rækkefølge', stale: 'forekommer ikke længere, så reglen skal slettes' };

export function report({ rows, faults, accepted, waiting }, { all = false } = {}) {
    const names = Object.values(COLUMNS);
    const lines = [['sidetype', 'antal', ...names], ...[...rows].sort(([a], [b]) => a.localeCompare(b)).map(([type, r]) => [
        type, String(r.pages), ...Object.keys(COLUMNS).map((c) => (type === 'fil' && c !== 'address' && c !== 'text' ? '' : r[c].faults ? `FEJL ${r[c].faults}` : r[c].wanted ? `ok (${r[c].wanted})` : 'ok')),
    ])];
    const width = lines[0].map((_, i) => Math.max(...lines.map((l) => l[i].length)));
    const out = lines.map((l) => l.map((c, i) => c.padEnd(width[i])).join('  ').trimEnd());
    out.push('', 'Tal i parentes er ønskede afvigelser. De er begrundet i scripts/afvigelser.mjs:');
    for (const [rule, seen] of accepted) if (seen.size) out.push(`- ${COLUMNS[rule.column ?? 'text']} (${[...seen].join(', ')}): ${rule.reason}`);
    if (waiting.size) out.push('', 'Bygges senere:', ...[...waiting].map(([step, n]) => `- ${step}: ${n} filer`));
    if (faults.length) {
        out.push('', `${faults.length} afvigelser, der ikke er ønskede:`);
        const groups = Map.groupBy(faults, (f) => `${f.type}, ${COLUMNS[f.column]}, ${WAY[f.way]}`);
        for (const [name, list] of groups) {
            out.push(`${name} (${list.length}):`);
            for (const f of all ? list : list.slice(0, 5)) out.push(`  ${f.file}: ${f.value.length > 300 && !all ? `${f.value.slice(0, 300)}…` : f.value}`);
            if (!all && list.length > 5) out.push(`  og ${list.length - 5} til (vis dem med --alle)`);
        }
    } else out.push('', 'Ingen andre afvigelser.');
    return out.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const option = (name) => { const i = process.argv.indexOf(name); return i > -1 ? path.resolve(process.argv[i + 1]) : null; };
    const newDir = option('--ny') ?? path.join(root, 'dist');
    if (!existsSync(newDir)) {
        console.error(`${newDir} findes ikke. Byg det nye site først med scripts/byg.sh`);
        process.exit(2);
    }
    const temporary = option('--gammel') ? null : mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-'));
    try {
        if (temporary) execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', temporary], { stdio: ['ignore', 'ignore', 'inherit'] });
        const result = compareSites(temporary ?? option('--gammel'), newDir, (await import('./afvigelser.mjs')).default);
        console.log(report(result, { all: process.argv.includes('--alle') }));
        if (result.faults.length) process.exitCode = 1;
    } finally {
        if (temporary) rmSync(temporary, { recursive: true, force: true });
    }
}
