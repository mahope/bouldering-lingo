// ===== Flashcards with spaced repetition =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    var root = document.getElementById('trainer');
    if (!page || !root || !window.flashcardsData || !window.BLLearn) return;

    var data = window.flashcardsData;
    var store = window.BLLearn.store;
    var s = page.strings;
    var lang = page.lang;
    var fmt = window.BL.format;
    var byId = {};
    data.cards.forEach(function (c) { byId[c.id] = c; });

    var el = function (id) { return document.getElementById(id); };
    var card = el('flashcard');
    var front = card.querySelector('.flashcard-front');
    var back = el('cardBack');
    var statusEl = el('trainerStatus');
    var flipBtn = el('flipBtn');
    var againBtn = el('againBtn');
    var knewBtn = el('knewBtn');
    var answerButtons = el('answerButtons');
    var actions = el('trainerActions');
    var done = el('trainerDone');
    var more = el('cardMore');
    var announce = document.createElement('p');
    announce.className = 'visually-hidden';
    announce.setAttribute('aria-live', 'polite');
    root.appendChild(announce);

    var category = 'all';
    var session = [];   // ids left in this session
    var requeued = {};  // id -> times sent back in this session
    var flipped = false;
    var practiceMode = false;

    // Static texts
    flipBtn.textContent = s.flipCard;
    againBtn.textContent = s.again;
    knewBtn.textContent = s.knew;
    el('anywayBtn').textContent = s.practiceAnyway;
    el('doneTitle').textContent = s.doneTitle;
    el('doneText').textContent = s.doneText;
    el('keyboardHint').textContent = s.keyboardHint;
    el('cardHint').textContent = window.matchMedia('(hover: hover)').matches ? s.flipHintKeys : s.flipHint;
    back.hidden = false;
    back.setAttribute('aria-hidden', 'true');
    more.tabIndex = -1;

    function idsFor(cat) {
        return data.cards.filter(function (c) { return cat === 'all' || c.category === cat; }).map(function (c) { return c.id; });
    }

    function categoryName(id) {
        return data.categories[id][lang].name;
    }

    function startSession(practice) {
        practiceMode = !!practice;
        requeued = {};
        if (practiceMode) {
            session = window.BLLearn.shuffle(idsFor(category));
        } else {
            session = store.queue(idsFor(category), { maxNew: 20 }).items;
        }
        show();
    }

    function setFlipped(value) {
        flipped = value;
        card.classList.toggle('is-flipped', value);
        front.setAttribute('aria-hidden', value ? 'true' : 'false');
        back.setAttribute('aria-hidden', value ? 'false' : 'true');
        more.tabIndex = value ? 0 : -1;
        flipBtn.hidden = value;
        answerButtons.hidden = !value;
    }

    function updateStatus() {
        var q = store.queue(idsFor(category), { shuffleNew: false });
        statusEl.textContent = fmt(s.dueNew, { due: q.due.length, new: q.fresh.length });
    }

    function show() {
        updateStatus();
        var id = session[0];
        if (!id) {
            card.hidden = true;
            actions.hidden = true;
            done.hidden = false;
            return;
        }
        done.hidden = true;
        card.hidden = false;
        actions.hidden = false;
        var c = byId[id];
        var d = c[lang];
        setFlipped(false);
        el('cardCategory').textContent = categoryName(c.category);
        el('cardTerm').textContent = d.term;
        el('cardTermBack').textContent = d.term;
        el('cardDefinition').textContent = d.definition;
        el('cardExample').textContent = (page.quote ? page.quote[0] : '“') + d.example + (page.quote ? page.quote[1] : '”');
        more.textContent = fmt(s.readMore, { term: d.term });
        more.href = page.urls.termDir + page.slugs[id] + '.html';
    }

    function flip() {
        if (flipped || !session.length) return;
        setFlipped(true);
        var d = byId[session[0]][lang];
        announce.textContent = s.meaningLabel + ': ' + d.definition;
        knewBtn.focus();
    }

    function answer(knew) {
        var id = session[0];
        if (!id || !flipped) return;
        var box = store.answer(id, knew);
        session.shift();
        if (!knew && (requeued[id] || 0) < 2) {
            requeued[id] = (requeued[id] || 0) + 1;
            session.splice(Math.min(3, session.length), 0, id);
        }
        window.BL.track('Flashcard', { action: knew ? 'knew' : 'again', box: String(box), category: category, lang: lang, mode: practiceMode ? 'practice' : 'review' });
        if (!session.length) {
            window.BL.track('Flashcards Done', { category: category, lang: lang, mode: practiceMode ? 'practice' : 'review' });
        }
        show();
        renderProgress();
        if (session.length) flipBtn.focus();
        else el('doneTitle').focus();
    }

    // ===== Category chips =====
    var chips = root.querySelectorAll('.chip[data-category]');
    function selectCategory(cat, track) {
        category = cat;
        Array.prototype.forEach.call(chips, function (chip) {
            chip.setAttribute('aria-pressed', chip.getAttribute('data-category') === cat ? 'true' : 'false');
        });
        startSession(false);
        if (track) window.BL.track('Category', { category: cat, lang: lang, page: 'flashcards' });
    }
    Array.prototype.forEach.call(chips, function (chip) {
        chip.addEventListener('click', function () { selectCategory(chip.getAttribute('data-category'), true); });
    });

    // ===== Progress per category =====
    var progressPanel = el('progressPanel');
    function renderProgress() {
        el('progressHeading').textContent = s.progressHeading;
        var all = store.progress(idsFor('all'));
        el('progressSummary').textContent = fmt(s.learned, { learned: all.learned, total: all.total });
        el('progressHelp').textContent = s.boxHelp;
        el('storageNote').textContent = s.storageNote;
        var list = el('progressList');
        list.innerHTML = '';
        Object.keys(data.categories).forEach(function (cat) {
            var p = store.progress(idsFor(cat));
            var li = document.createElement('li');
            li.innerHTML = '<span class="progress-name"></span><span class="progress-track" role="img"><span class="progress-fill"></span></span><span class="progress-value"></span>';
            li.querySelector('.progress-name').textContent = categoryName(cat);
            li.querySelector('.progress-track').setAttribute('aria-label', fmt(s.learned, { learned: p.learned, total: p.total }));
            li.querySelector('.progress-fill').style.width = p.pct + '%';
            li.querySelector('.progress-value').textContent = p.learned + '/' + p.total;
            list.appendChild(li);
        });
    }
    var resetBtn = el('resetBtn');
    resetBtn.textContent = s.resetProgress;
    resetBtn.addEventListener('click', function () {
        if (!window.confirm(s.confirmReset)) return;
        store.reset();
        window.BL.track('Progress Reset', { lang: lang });
        renderProgress();
        startSession(false);
    });

    // ===== Events =====
    flipBtn.addEventListener('click', flip);
    card.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        flip();
    });
    againBtn.addEventListener('click', function () { answer(false); });
    knewBtn.addEventListener('click', function () { answer(true); });
    el('anywayBtn').addEventListener('click', function () {
        startSession(true);
        flipBtn.focus();
    });
    document.addEventListener('keydown', function (e) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        var tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.key === ' ' && !flipped && session.length && tag !== 'BUTTON' && tag !== 'A') {
            e.preventDefault();
            flip();
        } else if (e.key === '1' && flipped) {
            answer(false);
        } else if (e.key === '2' && flipped) {
            answer(true);
        }
    });

    // ===== Start =====
    var wanted = new URLSearchParams(location.search).get('category');
    progressPanel.hidden = false;
    renderProgress();
    selectCategory(wanted && data.categories[wanted] ? wanted : 'all', false);
})();
