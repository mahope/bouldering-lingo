#!/usr/bin/env node
// Checks the translation files for one language against the English source:
//   node scripts/check-translation.mjs de
// - indhold/ord/<lang>.json: every category and every term id, non-empty term/definition/example,
//   no two terms with the same URL slug, no leftover English-only placeholders
// - indhold/artikler/<id>.<lang>.html: front matter with title + description, the same {{placeholders}} as English,
//   and the same sequence of HTML tags (so layout and links stay intact)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, slugify } from './lib/site.mjs';
import { contentFile, readContent } from './lib/indhold.mjs';

const lang = process.argv[2];
if (!lang) {
    console.error('usage: node scripts/check-translation.mjs <lang>');
    process.exit(2);
}
const problems = [];
const { categories, terms } = readContent('ord', 'ord.json');
const file = contentFile('ord', `${lang}.json`);
if (!fs.existsSync(file)) problems.push(`missing ${path.relative(ROOT, file)}`);
else {
    let tr;
    try {
        tr = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
        problems.push(`invalid JSON in ${file}: ${err.message}`);
    }
    if (tr) {
        for (const { id } of categories) {
            const c = tr.categories?.[id];
            if (!c?.name?.trim() || !c?.description?.trim()) problems.push(`category ${id}: name and description required`);
        }
        for (const id of Object.keys(tr.categories || {})) if (!categories.some((c) => c.id === id)) problems.push(`unknown category ${id}`);
        const slugs = new Map();
        const ids = new Set(terms.map((c) => c.id));
        for (const card of terms) {
            const t = tr.terms?.[card.id];
            if (!t) {
                problems.push(`term ${card.id}: missing`);
                continue;
            }
            for (const field of ['term', 'definition', 'example']) {
                if (typeof t[field] !== 'string' || !t[field].trim()) problems.push(`term ${card.id}: ${field} missing`);
            }
            if (typeof t.term === 'string') {
                const slug = slugify(t.term, lang);
                if (!slug) problems.push(`term ${card.id}: term gives an empty URL slug`);
                if (slugs.has(slug)) problems.push(`term ${card.id}: same URL slug "${slug}" as ${slugs.get(slug)} – make the names differ`);
                slugs.set(slug, card.id);
            }
            if (/^\s*["“„«»”]/.test(t.example || '')) problems.push(`term ${card.id}: example must be written without surrounding quotes`);
            if (t.mark !== undefined && (t.mark === '' || String(t.example).split(t.mark).length !== 2)) problems.push(`term ${card.id}: mark must be in the example exactly once`);
            for (const k of Object.keys(t)) if (!['term', 'definition', 'example', 'mark'].includes(k)) problems.push(`term ${card.id}: unknown field ${k}`);
        }
        for (const id of Object.keys(tr.terms || {})) if (!ids.has(id)) problems.push(`unknown term id ${id}`);
    }
}

const tagSeq = (html) => [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => m[0].toLowerCase()).join(' ');
const placeholders = (html) => [...html.matchAll(/\{\{[^}]+\}\}/g)].map((m) => m[0]).sort().join(' ');
const pagesDir = contentFile('artikler');
for (const en of fs.readdirSync(pagesDir).filter((f) => f.endsWith('.en.html'))) {
    const id = en.replace(/\.en\.html$/, '');
    const target = path.join(pagesDir, `${id}.${lang}.html`);
    if (!fs.existsSync(target)) {
        problems.push(`missing indhold/artikler/${id}.${lang}.html`);
        continue;
    }
    const raw = fs.readFileSync(target, 'utf8');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) {
        problems.push(`${id}.${lang}.html: front matter missing`);
        continue;
    }
    if (!/^title: .+/m.test(m[1]) || !/^description: .+/m.test(m[1])) problems.push(`${id}.${lang}.html: title and description required`);
    const source = fs.readFileSync(path.join(pagesDir, en), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
    if (placeholders(source) !== placeholders(m[2])) problems.push(`${id}.${lang}.html: placeholders differ from English (${placeholders(m[2])} vs ${placeholders(source)})`);
    if (tagSeq(source) !== tagSeq(m[2])) {
        const a = tagSeq(source).split(' ');
        const b = tagSeq(m[2]).split(' ');
        const i = a.findIndex((x, n) => x !== b[n]);
        problems.push(`${id}.${lang}.html: HTML tag sequence differs from English at tag #${i} (${a.slice(Math.max(0, i - 3), i + 3).join(' ')} vs ${b.slice(Math.max(0, i - 3), i + 3).join(' ')})`);
    }
}

if (problems.length) {
    console.error(`${lang}: ${problems.length} problem(s)\n  ${problems.slice(0, 60).join('\n  ')}`);
    process.exit(1);
}
console.log(`${lang}: OK (${terms.length} terms, ${categories.length} categories, articles complete)`);
