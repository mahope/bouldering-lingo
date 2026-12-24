// Every page in dist/ through the Nu HTML checker, the one behind validator.w3.org.
//
//   node tests/drift/html.mjs [directory]     default: dist/
//
// Needs Docker. The checker has no network, and only reads.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../../dist'));
const IMAGE = 'ghcr.io/validator/validator@sha256:4bf1a4d1f44dc2cd5efc1ac7c411c701e7dc60f44d6bb36f2e05162128cddc3a';
const pages = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.html')).map((e) => path.relative(dist, path.join(e.parentPath, e.name)));

const kinds = new Set(pages.map((f) => {
    const html = readFileSync(path.join(dist, f), 'utf8');
    return `${html.match(/<html lang="(\w+)"/)[1]} ${html.match(/data-page="([\w-]+)"/)[1]}`;
}));
// A page with a mistake goes along, so an answer without mistakes means that the checker really looked.
const control = mkdtempSync(path.join(os.tmpdir(), 'bouldering-lingo-html-'));
chmodSync(control, 0o755);
writeFileSync(path.join(control, 'kontrol.html'), '<!DOCTYPE html><html lang="en"><title>x</title><p>a</div>');
// Copied in and not mounted, so it also works where Docker runs on another machine than this script.
const name = `bouldering-lingo-html-${process.pid}-${Date.now()}`;
const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
docker('create', '--name', name, '--network', 'none', '--memory', '3g', IMAGE, 'vnu', '--skip-non-html', '--format', 'json', '/dist', '/kontrol');
for (const [from, to] of [[dist, '/dist'], [control, '/kontrol']]) docker('cp', from, `${name}:${to}`);
const run = docker('start', '-a', name);
docker('rm', '-f', '-v', name);
rmSync(control, { recursive: true });
const start = run.stderr.indexOf('{"');
if (start < 0) {
    console.error(`The checker did not answer (exit ${run.status}): ${run.stderr.slice(0, 2000)}`);
    process.exit(2);
}
const all = JSON.parse(run.stderr.slice(start)).messages;
const messages = all.filter((m) => !m.url?.includes('kontrol.html'));
if (messages.length === all.length) {
    console.error('The checker did not find the mistake in the control page');
    process.exit(2);
}
const seen = new Map();
for (const m of messages) {
    const key = `${m.subType ?? m.type}: ${m.message}`;
    if (!seen.has(key)) seen.set(key, { files: new Set(), m });
    seen.get(key).files.add(m.url?.replace('file:/dist/', ''));
}
for (const [key, { files, m }] of [...seen].sort((a, b) => b[1].files.size - a[1].files.size)) console.log(`${files.size} sider: ${key}\n    ${[...files][0]}:${m.lastLine}  ${(m.extract ?? '').replace(/\s+/g, ' ').slice(0, 160)}`);
const wrong = messages.filter((m) => m.type !== 'info' || m.subType === 'warning').length;
console.log(`${pages.length} sider, ${kinds.size} typer og sprog, ${wrong} fejl og advarsler`);
process.exit(wrong ? 1 : 0);
