#!/usr/bin/env node
// Builds every generated file from data.js, gyms.js, src/pages/* and scripts/config.mjs (SITE_URL).
//   node scripts/build.mjs          write the files
//   node scripts/build.mjs --check  fail (exit 1) if any generated file is missing, stale or orphaned
// No dependencies beyond Node itself. The generated HTML is committed, so serving the site needs no build step.
import fs from 'node:fs';
import path from 'node:path';
import { SITE_URL, SITE_HOST, SITE_NAME, AUTHOR, LANGS, THEME_COLORS } from './config.mjs';
import { UI, t } from './lib/i18n.mjs';
import { renderPage } from './lib/layout.mjs';
import { nginxConfig } from './lib/nginx.mjs';
import {
    ROOT, PAGES, TERM_DIR, loadData, loadGyms, pageUrl, termUrl, termSlug, abs, esc, asset, fileForUrl,
    hashContent, sortedCards, truncate, otherLang
} from './lib/site.mjs';

const data = loadData();
const gymsData = loadGyms();
const cards = data.cards;
const categoryIds = Object.keys(data.categories);
const byId = new Map(cards.map((c) => [c.id, c]));
const COUNT = cards.length;
const CATEGORY_COUNT = categoryIds.length;

const outputs = new Map(); // relative file path -> content

function out(urlOrFile, content) {
    const file = urlOrFile.startsWith('/') ? fileForUrl(urlOrFile) : urlOrFile;
    if (outputs.has(file)) throw new Error(`Generated twice: ${file}`);
    outputs.set(file, content);
}

function alternates(id) {
    return { en: pageUrl(id, 'en'), da: pageUrl(id, 'da') };
}

function categoryName(id, lang) {
    return data.categories[id][lang].name;
}

function quote(text, lang) {
    return lang === 'da' ? `»${text}«` : `“${text}”`;
}

// ---------- shared fragments ----------

function chips(lang, attr, extra = '') {
    const ui = UI[lang].client;
    const all = `<button type="button" class="chip" data-${attr}="all" aria-pressed="true">${esc(ui.all)} <span class="chip-count">${COUNT}</span></button>`;
    const items = categoryIds.map((id) => {
        const count = cards.filter((c) => c.category === id).length;
        return `<button type="button" class="chip" data-${attr}="${id}" aria-pressed="false">${esc(categoryName(id, lang))} <span class="chip-count">${count}</span></button>`;
    });
    return `<div class="chips" role="group" aria-label="${esc(ui.category)}"${extra}>${all}${items.join('')}</div>`;
}

function termCard(card, lang, { showExample = false, headingLevel = 3 } = {}) {
    const d = card[lang];
    const h = `h${headingLevel}`;
    return `<li class="term-card" data-category="${card.category}" data-search="${esc((d.term + ' ' + card[otherLang(lang)].term + ' ' + d.definition).toLowerCase())}">
        <${h} class="term-card-title"><a href="${termUrl(card, lang)}">${esc(d.term)}</a></${h}>
        <span class="badge">${esc(categoryName(card.category, lang))}</span>
        <p>${esc(d.definition)}</p>${showExample ? `\n        <p class="example">${esc(quote(d.example, lang))}</p>` : ''}
    </li>`;
}

function slugMap(lang) {
    return Object.fromEntries(cards.map((c) => [c.id, termSlug(c, lang)]));
}

function clientBase(lang) {
    return {
        lang,
        strings: UI[lang].client,
        urls: { home: pageUrl('home', lang), quiz: pageUrl('quiz', lang), terms: pageUrl('terms', lang), termDir: TERM_DIR[lang] }
    };
}

function websiteLd() {
    return { '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: SITE_NAME, inLanguage: ['en', 'da'] };
}

function breadcrumbLd(items) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: abs(item.url) }))
    };
}

// ---------- content fragments (src/pages/<id>.<lang>.html) ----------

function readFragment(id, lang) {
    const file = path.join(ROOT, 'src', 'pages', `${id}.${lang}.html`);
    const raw = fs.readFileSync(file, 'utf8');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) throw new Error(`${file}: missing front matter`);
    const meta = {};
    for (const line of m[1].split('\n')) {
        const i = line.indexOf(':');
        if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    if (!meta.title || !meta.description) throw new Error(`${file}: title and description are required`);
    const html = m[2].replace(/\{\{(\w+)(?::([\w-]+))?\}\}/g, (all, kind, arg) => {
        if (kind === 'url') return pageUrl(arg, lang);
        if (kind === 'term') {
            const card = byId.get(arg);
            if (!card) throw new Error(`${file}: unknown term ${arg}`);
            return termUrl(card, lang);
        }
        if (kind === 'count') return String(COUNT);
        if (kind === 'categories') return String(CATEGORY_COUNT);
        throw new Error(`${file}: unknown placeholder ${all}`);
    });
    return { meta, html };
}

function faqLd(html, url) {
    const items = [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)];
    if (!items.length) return null;
    const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return {
        '@type': 'FAQPage',
        '@id': abs(url) + '#faq',
        mainEntity: items.map((m) => ({ '@type': 'Question', name: strip(m[1]), acceptedAnswer: { '@type': 'Answer', text: strip(m[2]) } }))
    };
}

function buildFragmentPage(id, lang, ogType = 'article') {
    const { meta, html } = readFragment(id, lang);
    const url = pageUrl(id, lang);
    const ld = [{ '@type': id === 'about' ? 'AboutPage' : 'Article', headline: meta.title, description: meta.description, inLanguage: lang, url: abs(url), author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }, isPartOf: { '@id': abs('/#website') } }];
    const faq = faqLd(html, url);
    if (faq) ld.push(faq);
    out(url, renderPage({
        id, lang, path: url, alternates: alternates(id), title: meta.title, description: meta.description,
        ogType, jsonLd: ld, active: id, main: `<div class="container">\n${html}</div>`
    }));
}

// ---------- generated pages ----------

// Progress rows are rendered with 0 learned, so the panel has its final size before JavaScript runs.
function progressRows(lang) {
    return categoryIds.map((id) => {
        const total = cards.filter((c) => c.category === id).length;
        const label = t(lang, "client.learned", { learned: 0, total });
        return `<li><span class="progress-name">${esc(categoryName(id, lang))}</span><span class="progress-track" role="img" aria-label="${esc(label)}"><span class="progress-fill"></span></span><span class="progress-value">0/${total}</span></li>`;
    }).join("");
}

function buildHome(lang) {
    const ui = UI[lang];
    const url = pageUrl('home', lang);
    const more = ['what', 'guide', 'beginners', 'grades', 'gyms'].map((id) => `<li><a href="${pageUrl(id, lang)}">${esc((ui.navLong && ui.navLong[id]) || ui.nav[id])}</a></li>`).join('');
    const main = `<div class="container">
    <section class="hero">
        <h1>${esc(ui.home.h1)}</h1>
        <p class="lead">${esc(t(lang, 'home.intro', { count: COUNT }))}</p>
    </section>
    <noscript><p class="notice">${esc(ui.home.noscript)} <a href="${pageUrl('terms', lang)}">${esc(ui.nav.terms)}</a></p></noscript>
    <section class="trainer js-only" id="trainer" aria-label="${esc(ui.nav.home)}">
        ${chips(lang, 'category')}
        <p class="trainer-status" id="trainerStatus" aria-live="polite">${esc(t(lang, "client.dueNew", { due: 0, new: COUNT }))}</p>
        <div class="flashcard" id="flashcard">
            <div class="flashcard-inner">
                <div class="flashcard-face flashcard-front">
                    <span class="badge" id="cardCategory"></span>
                    <p class="flashcard-term" id="cardTerm"></p>
                    <p class="flashcard-hint" id="cardHint"></p>
                </div>
                <div class="flashcard-face flashcard-back" id="cardBack" hidden>
                    <p class="flashcard-term-small" id="cardTermBack"></p>
                    <p class="flashcard-definition" id="cardDefinition"></p>
                    <p class="example" id="cardExample"></p>
                    <a class="flashcard-more" id="cardMore" href="#"></a>
                </div>
            </div>
        </div>
        <div class="trainer-actions" id="trainerActions">
            <button type="button" class="btn btn-primary btn-wide" id="flipBtn">${esc(ui.client.flipCard)}</button>
            <div class="answer-buttons" id="answerButtons" hidden>
                <button type="button" class="btn btn-secondary" id="againBtn"></button>
                <button type="button" class="btn btn-primary" id="knewBtn"></button>
            </div>
        </div>
        <div class="trainer-done" id="trainerDone" hidden>
            <h2 id="doneTitle" tabindex="-1"></h2>
            <p id="doneText"></p>
            <p class="cta-row"><button type="button" class="btn btn-primary" id="anywayBtn"></button> <a class="btn btn-secondary" href="${pageUrl('quiz', lang)}">${esc(ui.nav.quiz)}</a></p>
        </div>
        <p class="keyboard-hint" id="keyboardHint">${esc(ui.client.keyboardHint)}</p>
    </section>
    <section class="progress-panel js-only" id="progressPanel" aria-labelledby="progressHeading">
        <h2 id="progressHeading">${esc(ui.client.progressHeading)}</h2>
        <p class="muted" id="progressSummary">${esc(t(lang, "client.learned", { learned: 0, total: COUNT }))}</p>
        <ul class="progress-list" id="progressList">${progressRows(lang)}</ul>
        <p class="muted small" id="progressHelp">${esc(ui.client.boxHelp)}</p>
        <p class="small"><span id="storageNote">${esc(ui.client.storageNote)}</span> <button type="button" class="link-button" id="resetBtn">${esc(ui.client.resetProgress)}</button></p>
    </section>
    <section class="start-here">
        <h2>${esc(ui.home.moreHeading)}</h2>
        <p>${esc(ui.home.moreText)}</p>
        <ul class="link-grid">${more}</ul>
    </section>
</div>`;
    out(url, renderPage({
        id: 'home', lang, path: url, alternates: alternates('home'),
        title: ui.home.title, description: t(lang, 'home.description', { count: COUNT }), active: 'home',
        jsonLd: [websiteLd(), {
            '@type': 'WebApplication', name: SITE_NAME, url: abs(url), inLanguage: lang, applicationCategory: 'EducationalApplication',
            operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
            author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }
        }],
        main, scripts: ['/data.js', '/learn.js', '/app.js'],
        clientData: { ...clientBase(lang), slugs: slugMap(lang) }
    }));
}

function buildQuiz(lang) {
    const ui = UI[lang];
    const url = pageUrl('quiz', lang);
    const main = `<div class="container narrow">
    <section class="hero">
        <h1>${esc(ui.quiz.h1)}</h1>
        <p class="lead">${esc(ui.quiz.intro)}</p>
    </section>
    <noscript><p class="notice">${esc(ui.quiz.noscript)} <a href="${pageUrl('terms', lang)}">${esc(ui.nav.terms)}</a></p></noscript>
    <section class="quiz js-only" id="quiz" aria-label="${esc(ui.nav.quiz)}">
        <div id="quizSetup">
            ${chips(lang, 'category')}
            <p><button type="button" class="btn btn-primary btn-wide" id="quizStart"></button></p>
            <p class="notice" id="quizWarning" hidden></p>
        </div>
        <div id="quizPlay" hidden>
            <p class="quiz-progress" id="quizProgress"></p>
            <div class="progress-track" aria-hidden="true"><div class="progress-fill" id="quizBar"></div></div>
            <h2 class="quiz-question" id="quizQuestion" tabindex="-1"></h2>
            <ul class="quiz-options" id="quizOptions"></ul>
            <p class="quiz-feedback" id="quizFeedback" aria-live="polite"></p>
            <p><button type="button" class="btn btn-primary btn-wide" id="quizNext" hidden></button></p>
        </div>
        <div id="quizResult" hidden>
            <h2 id="quizScore" tabindex="-1"></h2>
            <p class="lead" id="quizMessage"></p>
            <p class="muted" id="quizMissed"></p>
            <ul class="missed-list" id="quizMissedList"></ul>
            <p class="cta-row"><button type="button" class="btn btn-primary" id="quizAgain"></button> <a class="btn btn-secondary" href="${pageUrl('home', lang)}">${esc(ui.nav.home)}</a></p>
        </div>
    </section>
</div>`;
    out(url, renderPage({
        id: 'quiz', lang, path: url, alternates: alternates('quiz'),
        title: ui.quiz.title, description: t(lang, 'quiz.description', { count: COUNT }), active: 'quiz',
        jsonLd: [{ '@type': 'Quiz', name: ui.quiz.h1, description: t(lang, 'quiz.description', { count: COUNT }), inLanguage: lang, url: abs(url), educationalLevel: 'beginner', isPartOf: { '@id': abs('/#website') } }],
        main, scripts: ['/data.js', '/learn.js', '/quiz.js'],
        clientData: { ...clientBase(lang), slugs: slugMap(lang) }
    }));
}

function buildTerms(lang) {
    const ui = UI[lang];
    const url = pageUrl('terms', lang);
    const list = sortedCards(data, lang).map((c) => termCard(c, lang, { headingLevel: 2 })).join('\n');
    const main = `<div class="container">
    <section class="hero">
        <h1>${esc(ui.terms.h1)}</h1>
        <p class="lead">${esc(t(lang, 'terms.intro', { count: COUNT, categories: CATEGORY_COUNT }))}</p>
    </section>
    <div class="term-tools js-only">
        <label class="search-field"><span class="visually-hidden">${esc(ui.terms.searchLabel)}</span>
            <input type="search" id="termSearch" placeholder="${esc(ui.terms.searchPlaceholder)}" autocomplete="off" spellcheck="false">
        </label>
        ${chips(lang, 'category')}
        <p class="muted small" id="termCount" aria-live="polite">${esc(t(lang, "client.searchResults", { n: COUNT }))}</p>
    </div>
    <ul class="term-grid" id="termGrid">
${list}
    </ul>
    <p class="notice" id="termEmpty" hidden></p>
</div>`;
    out(url, renderPage({
        id: 'terms', lang, path: url, alternates: alternates('terms'),
        title: t(lang, 'terms.title', { count: COUNT }), description: t(lang, 'terms.description', { count: COUNT }), active: 'terms',
        jsonLd: [{
            '@type': 'DefinedTermSet', '@id': abs(url) + '#set', name: ui.terms.h1, inLanguage: lang, url: abs(url),
            hasDefinedTerm: sortedCards(data, lang).map((c) => ({ '@type': 'DefinedTerm', name: c[lang].term, url: abs(termUrl(c, lang)) }))
        }],
        main, scripts: ['/terms-page.js'], clientData: clientBase(lang)
    }));
}

function buildCategories(lang) {
    const ui = UI[lang];
    const url = pageUrl('categories', lang);
    const items = categoryIds.map((id) => {
        const cat = data.categories[id];
        const inCat = sortedCards(data, lang).filter((c) => c.category === id);
        const sample = inCat.slice(0, 6).map((c) => `<li><a href="${termUrl(c, lang)}">${esc(c[lang].term)}</a></li>`).join('');
        return `<li class="category-card" data-category="${id}">
        <h2><span aria-hidden="true">${cat.icon}</span> ${esc(cat[lang].name)}</h2>
        <p class="muted">${esc(t(lang, 'client.searchResults', { n: inCat.length }))}</p>
        <p>${esc(cat[lang].description)}</p>
        <ul class="inline-list">${sample}</ul>
        <div class="category-progress" hidden><div class="progress-track" aria-hidden="true"><div class="progress-fill"></div></div><p class="small muted category-progress-label"></p></div>
        <p class="cta-row">
            <a class="btn btn-secondary btn-small" href="${pageUrl('terms', lang)}?category=${id}">${esc(ui.categories.seeTerms)}</a>
            <a class="btn btn-secondary btn-small" href="${pageUrl('home', lang)}?category=${id}">${esc(ui.nav.home)}</a>
            <a class="btn btn-secondary btn-small" href="${pageUrl('quiz', lang)}?category=${id}">${esc(ui.nav.quiz)}</a>
        </p>
    </li>`;
    }).join('\n');
    const main = `<div class="container">
    <section class="hero">
        <h1>${esc(ui.categories.h1)}</h1>
        <p class="lead">${esc(ui.categories.intro)}</p>
    </section>
    <ul class="category-grid">
${items}
    </ul>
</div>`;
    out(url, renderPage({
        id: 'categories', lang, path: url, alternates: alternates('categories'),
        title: ui.categories.title, description: t(lang, 'categories.description', { categories: CATEGORY_COUNT }), active: 'categories',
        jsonLd: [{ '@type': 'CollectionPage', name: ui.categories.h1, inLanguage: lang, url: abs(url), isPartOf: { '@id': abs('/#website') } }],
        main, scripts: ['/data.js', '/learn.js', '/categories-page.js'], clientData: clientBase(lang)
    }));
}

function buildBeginners(lang) {
    const ui = UI[lang];
    const url = pageUrl('beginners', lang);
    const beginnerCards = cards.filter((c) => c.beginner);
    const n = beginnerCards.length;
    const sections = categoryIds.map((id) => {
        const inCat = beginnerCards.filter((c) => c.category === id);
        if (!inCat.length) return '';
        return `<section>
        <h2><span aria-hidden="true">${data.categories[id].icon}</span> ${esc(categoryName(id, lang))}</h2>
        <ul class="term-grid">
${inCat.map((c) => termCard(c, lang, { showExample: true })).join('\n')}
        </ul>
    </section>`;
    }).filter(Boolean).join('\n');
    const main = `<div class="container">
    <section class="hero">
        <h1>${esc(t(lang, 'beginners.h1', { count: n }))}</h1>
        <p class="lead">${esc(ui.beginners.intro)}</p>
    </section>
    ${sections}
    <section class="cta-panel">
        <h2>${esc(ui.beginners.ctaHeading)}</h2>
        <p>${esc(t(lang, 'beginners.ctaText', { total: COUNT }))}</p>
        <p class="cta-row"><a class="btn btn-primary" href="${pageUrl('home', lang)}">${esc(ui.term.practice)}</a> <a class="btn btn-secondary" href="${pageUrl('terms', lang)}">${esc(ui.term.allTerms)}</a></p>
    </section>
</div>`;
    out(url, renderPage({
        id: 'beginners', lang, path: url, alternates: alternates('beginners'),
        title: t(lang, 'beginners.title', { count: n }), description: t(lang, 'beginners.description', { count: n }), ogType: 'article', active: 'beginners',
        jsonLd: [{ '@type': 'Article', headline: t(lang, 'beginners.h1', { count: n }), inLanguage: lang, url: abs(url), author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }, isPartOf: { '@id': abs('/#website') } }],
        main
    }));
}

function buildTermPages(lang) {
    const ui = UI[lang];
    const other = otherLang(lang);
    const sorted = sortedCards(data, lang);
    sorted.forEach((card, i) => {
        const d = card[lang];
        const url = termUrl(card, lang);
        const prev = sorted[(i - 1 + sorted.length) % sorted.length];
        const next = sorted[(i + 1) % sorted.length];
        const related = (card.related || []).map((id) => byId.get(id));
        const relatedHtml = related.length
            ? `<section class="related" aria-labelledby="related-heading">
            <h2 id="related-heading">${esc(ui.term.related)}</h2>
            <ul class="term-grid compact">
${related.map((r) => `                <li class="term-card"><h3 class="term-card-title"><a href="${termUrl(r, lang)}">${esc(r[lang].term)}</a></h3><p>${esc(truncate(r[lang].definition, 110))}</p></li>`).join('\n')}
            </ul>
        </section>`
            : '';
        const main = `<div class="container narrow">
    <nav class="breadcrumb" aria-label="${esc(ui.term.breadcrumb)}"><ol><li><a href="${pageUrl('home', lang)}">${SITE_NAME}</a></li><li><a href="${pageUrl('terms', lang)}">${esc(ui.nav.terms)}</a></li><li aria-current="page">${esc(d.term)}</li></ol></nav>
    <article class="term-article">
        <header>
            <h1>${esc(d.term)}</h1>
            <p class="term-meta"><a class="badge" href="${pageUrl('terms', lang)}?category=${card.category}">${esc(categoryName(card.category, lang))}</a> <span class="muted">${esc(ui.term.otherLang)}: <a href="${termUrl(card, other)}" hreflang="${other}" lang="${other}">${esc(card[other].term)}</a></span></p>
        </header>
        <p class="lead">${esc(d.definition)}</p>
        <figure class="in-the-gym">
            <figcaption>${esc(ui.term.inTheGym)}</figcaption>
            <blockquote><p>${esc(d.example)}</p></blockquote>
        </figure>
        <p class="cta-row"><a class="btn btn-primary" href="${pageUrl('home', lang)}?category=${card.category}">${esc(ui.term.practice)}</a> <a class="btn btn-secondary" href="${pageUrl('quiz', lang)}?category=${card.category}">${esc(ui.term.quiz)}</a></p>
        ${relatedHtml}
    </article>
    <nav class="pager" aria-label="${esc(ui.nav.terms)}">
        <a href="${termUrl(prev, lang)}" rel="prev"><span class="muted small">${esc(ui.term.prev)}</span><br>${esc(prev[lang].term)}</a>
        <a href="${termUrl(next, lang)}" rel="next" class="pager-next"><span class="muted small">${esc(ui.term.next)}</span><br>${esc(next[lang].term)}</a>
    </nav>
</div>`;
        out(url, renderPage({
            id: 'term', lang, path: url, alternates: { en: termUrl(card, 'en'), da: termUrl(card, 'da') },
            title: t(lang, 'term.title', { term: d.term }),
            description: truncate(t(lang, 'term.description', { term: d.term, definition: d.definition })),
            ogType: 'article', active: 'terms',
            jsonLd: [
                {
                    '@type': 'DefinedTerm', '@id': abs(url) + '#term', name: d.term, description: d.definition, url: abs(url), inLanguage: lang,
                    inDefinedTermSet: { '@type': 'DefinedTermSet', '@id': abs(pageUrl('terms', lang)) + '#set', name: ui.terms.h1, url: abs(pageUrl('terms', lang)) }
                },
                breadcrumbLd([{ name: SITE_NAME, url: pageUrl('home', lang) }, { name: ui.nav.terms, url: pageUrl('terms', lang) }, { name: d.term, url }])
            ],
            main
        }));
    });
}

function disciplineKey(g) {
    return g.disciplines.length > 1 ? 'both' : g.disciplines[0];
}

function buildGyms(lang) {
    const ui = UI[lang];
    const g = ui.gyms;
    const url = pageUrl('gyms', lang);
    const gyms = gymsData.gyms;
    const regions = Object.entries(gymsData.regions).sort((a, b) => a[1].order - b[1].order);
    const label = (key) => g[key];
    const groups = regions.map(([rid, region]) => {
        const inRegion = gyms.filter((x) => x.region === rid).sort((a, b) => a.name.localeCompare(b.name, lang));
        if (!inRegion.length) return '';
        const items = inRegion.map((x) => {
            const disc = disciplineKey(x);
            return `<li class="gym-card" data-id="${x.id}" data-discipline="${disc}" data-search="${esc((x.name + ' ' + x.city + ' ' + region[lang]).toLowerCase())}">
                <h3><a href="${esc(x.website)}" rel="noopener">${esc(x.name)}</a></h3>
                <p class="muted small">${esc(x.city)}${x.address && x.address !== x.city ? ` · ${esc(x.address.replace(/, Danmark$/, ''))}` : ''}</p>
                <p class="gym-tags"><span class="badge badge-${disc}">${esc(label(disc))}</span> <span class="badge badge-plain">${esc(label(x.operator))}</span></p>
            </li>`;
        }).join('\n');
        return `<section class="gym-region" data-region="${rid}">
            <h2>${esc(region[lang])} <span class="muted small">(${inRegion.length})</span></h2>
            <ul class="gym-grid">
${items}
            </ul>
        </section>`;
    }).filter(Boolean).join('\n');
    const filters = ['all', 'boulder', 'rope', 'both'].map((k, i) => `<button type="button" class="chip" data-discipline="${k}" aria-pressed="${i === 0}">${esc(label(k))}</button>`).join('');
    const sources = [...new Set(gyms.map((x) => x.source))].map((s) => gymsData.sources[s].note[lang]).join(' ');
    const main = `<div class="container">
    <section class="hero">
        <h1>${esc(g.h1)}</h1>
        <p class="lead">${esc(t(lang, 'gyms.intro', { count: gyms.length }))}</p>
    </section>
    <div class="map js-only" id="gymMap" role="region" aria-label="${esc(g.mapLabel)}"><p class="map-loading">${esc(g.mapLoading)}</p></div>
    <ul class="map-legend js-only">${['boulder', 'rope', 'both'].map((k) => `<li><span class="legend-dot legend-${k}" aria-hidden="true"></span>${esc(label(k))}</li>`).join('')}</ul>
    <div class="term-tools js-only">
        <label class="search-field"><span class="visually-hidden">${esc(g.searchLabel)}</span>
            <input type="search" id="gymSearch" placeholder="${esc(g.searchPlaceholder)}" autocomplete="off" spellcheck="false">
        </label>
        <div class="chips" role="group" aria-label="${esc(g.filterLabel)}">${filters}</div>
        <p class="muted small" id="gymCount" aria-live="polite">${esc(t(lang, "gyms.countLabel", { n: gyms.length }))}</p>
    </div>
    <div id="gymList">
${groups}
    </div>
    <p class="notice" id="gymEmpty" hidden>${esc(g.noResults)}</p>
    <p class="muted small">${esc(t(lang, 'gyms.sourceNote', { note: sources }))} ${esc(g.mapAttribution)}</p>
    <section class="cta-panel">
        <h2>${esc(g.missingHeading)}</h2>
        <p>${g.missingText}</p>
    </section>
</div>`;
    const gymData = gyms.map((x) => ({ id: x.id, name: x.name, lat: x.lat, lng: x.lng, url: x.website, d: disciplineKey(x), city: x.city }));
    out(url, renderPage({
        id: 'gyms', lang, path: url, alternates: alternates('gyms'),
        title: g.title, description: t(lang, 'gyms.description', { count: gyms.length }), active: 'gyms',
        jsonLd: [{
            '@type': 'ItemList', name: g.h1, url: abs(url), numberOfItems: gyms.length,
            itemListElement: gyms.map((x, i) => ({
                '@type': 'ListItem', position: i + 1,
                item: { '@type': 'SportsActivityLocation', name: x.name, url: x.website, address: { '@type': 'PostalAddress', addressLocality: x.city, addressCountry: x.country, ...(x.address ? { streetAddress: x.address.replace(/, Danmark$/, '') } : {}) }, geo: { '@type': 'GeoCoordinates', latitude: x.lat, longitude: x.lng } }
            }))
        }],
        main,
        scripts: ['/gyms-page.js'],
        clientData: { ...clientBase(lang), gyms: gymData, labels: { boulder: g.boulder, rope: g.rope, both: g.both }, countLabel: g.countLabel, leaflet: { css: asset('/vendor/leaflet-1.9.4/leaflet.css'), js: asset('/vendor/leaflet-1.9.4/leaflet.js') }, center: gymsData.countries.DK.center, zoom: gymsData.countries.DK.zoom }
    }));
}

function buildNotFound(lang) {
    const ui = UI[lang];
    const url = pageUrl('notFound', lang);
    const links = ['home', 'terms', 'quiz', 'gyms', 'guide'].map((id) => `<li><a href="${pageUrl(id, lang)}">${esc((ui.navLong && ui.navLong[id]) || ui.nav[id])}</a></li>`).join('');
    out(url, renderPage({
        id: 'notFound', lang, path: url, alternates: alternates('notFound'), noindex: true,
        title: ui.notFound.title, description: ui.notFound.description,
        main: `<div class="container narrow"><section class="hero"><h1>${esc(ui.notFound.h1)}</h1><p class="lead">${esc(ui.notFound.text)}</p></section><ul class="link-grid">${links}</ul></div>`
    }));
}

// ---------- site files ----------

function buildSitemap() {
    const entries = [];
    const indexable = Object.keys(PAGES).filter((id) => id !== 'notFound');
    for (const id of indexable) entries.push({ en: pageUrl(id, 'en'), da: pageUrl(id, 'da') });
    for (const c of cards) entries.push({ en: termUrl(c, 'en'), da: termUrl(c, 'da') });
    const urls = [];
    for (const e of entries) {
        for (const lang of LANGS) {
            urls.push(`  <url>
    <loc>${abs(e[lang])}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${abs(e.en)}"/>
    <xhtml:link rel="alternate" hreflang="da" href="${abs(e.da)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(e.en)}"/>
  </url>`);
        }
    }
    out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/build.mjs from SITE_URL. Do not edit by hand. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);
    out('robots.txt', `# Generated by scripts/build.mjs from SITE_URL.
User-agent: *
Allow: /

Sitemap: ${abs('/sitemap.xml')}
`);
    out('CNAME', `${SITE_HOST}\n`);
}

function buildManifests() {
    for (const lang of LANGS) {
        const home = pageUrl('home', lang);
        const manifest = {
            id: home,
            name: SITE_NAME,
            short_name: 'Lingo',
            description: t(lang, 'home.description', { count: COUNT }),
            lang,
            dir: 'ltr',
            start_url: home,
            scope: '/',
            display: 'standalone',
            background_color: THEME_COLORS.dark,
            theme_color: THEME_COLORS.dark,
            categories: ['education', 'sports'],
            icons: [
                { src: '/images/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: '/images/icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: '/images/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
            ],
            shortcuts: [
                { name: UI[lang].nav.quiz, url: pageUrl('quiz', lang) },
                { name: UI[lang].nav.terms, url: pageUrl('terms', lang) }
            ]
        };
        out(lang === 'da' ? 'da/manifest.webmanifest' : 'manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n');
    }
}

// Service worker: precaches every page and asset. The cache version is a hash of everything it caches,
// so any change to a page, script, style or data file automatically gives a new cache version.
function buildServiceWorker() {
    const staticAssets = [
        '/styles.css', '/page-scripts.js', '/page-extras.js', '/data.js', '/learn.js', '/app.js', '/quiz.js',
        '/terms-page.js', '/categories-page.js', '/gyms-page.js',
        '/vendor/leaflet-1.9.4/leaflet.css', '/vendor/leaflet-1.9.4/leaflet.js'
    ].map(asset);
    const images = ['/images/favicon.svg', '/images/favicon-32x32.png', '/images/apple-touch-icon.png', '/images/icon-192.png', '/images/icon-512.png', '/images/mads-profile.webp'];
    const htmlFiles = [...outputs.keys()].filter((f) => f.endsWith('.html'));
    const toUrl = (f) => '/' + f.replace(/(^|\/)index\.html$/, '$1');
    const termPrefix = TERM_DIR.en.slice(1);
    const daTermPrefix = TERM_DIR.da.slice(1);
    const corePages = htmlFiles.filter((f) => !f.startsWith(termPrefix) && !f.startsWith(daTermPrefix)).map(toUrl).sort();
    const termPages = htmlFiles.filter((f) => f.startsWith(termPrefix) || f.startsWith(daTermPrefix)).map(toUrl).sort();
    const core = [...corePages, ...staticAssets, ...images, '/manifest.webmanifest', '/da/manifest.webmanifest'];

    const versionInput = [
        fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8'),
        ...htmlFiles.sort().map((f) => outputs.get(f)),
        ...images.map((p) => hashContent(fs.readFileSync(path.join(ROOT, p.slice(1))))),
        ...staticAssets
    ].join('\n');
    const version = hashContent(versionInput, 12);
    const template = fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8');
    const sw = template
        .replace('__CACHE_VERSION__', version)
        .replace('__CORE__', JSON.stringify(core, null, 4))
        .replace('__PAGES__', JSON.stringify(termPages));
    out('sw.js', `// Generated by scripts/build.mjs from src/sw.js. Do not edit by hand.\n${sw}`);
    return version;
}

// ---------- run ----------

for (const lang of LANGS) {
    buildHome(lang);
    buildQuiz(lang);
    buildTerms(lang);
    buildCategories(lang);
    buildBeginners(lang);
    buildGyms(lang);
    buildFragmentPage('what', lang);
    buildFragmentPage('guide', lang);
    buildFragmentPage('grades', lang);
    buildFragmentPage('about', lang, 'website');
    buildNotFound(lang);
    buildTermPages(lang);
}
buildSitemap();
buildManifests();
out('nginx.conf', nginxConfig());
const swVersion = buildServiceWorker();

// Directories fully owned by the generator: files there that we did not generate are stale.
const OWNED_DIRS = [TERM_DIR.en.slice(1), TERM_DIR.da.slice(1)];
function ownedFiles() {
    const found = [];
    for (const dir of OWNED_DIRS) {
        const abs = path.join(OUT, dir);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs)) found.push(dir + f);
    }
    return found;
}

const check = process.argv.includes('--check');
const outIndex = process.argv.indexOf('--out');
// --out <dir> writes somewhere else (used by the tests to build with another SITE_URL).
const OUT = outIndex > -1 ? path.resolve(process.argv[outIndex + 1]) : ROOT;
const problems = [];
for (const [file, content] of outputs) {
    const target = path.join(OUT, file);
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current === content) continue;
    if (check) problems.push(`${current === null ? 'missing' : 'stale'}: ${file}`);
    else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
    }
}
for (const file of ownedFiles()) {
    if (outputs.has(file)) continue;
    if (check) problems.push(`orphaned: ${file}`);
    else fs.unlinkSync(path.join(OUT, file));
}

if (check) {
    if (problems.length) {
        console.error(`Generated files are out of date (run node scripts/build.mjs):\n  ${problems.slice(0, 30).join('\n  ')}${problems.length > 30 ? `\n  … and ${problems.length - 30} more` : ''}`);
        process.exit(1);
    }
    console.log(`OK: ${outputs.size} generated files are up to date (SITE_URL ${SITE_URL}, cache ${swVersion}).`);
} else {
    console.log(`Wrote ${outputs.size} files for ${SITE_URL} (${COUNT} terms, service worker cache ${swVersion}).`);
}
