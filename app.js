// ===== Flashcards with spaced repetition, a daily round and "meaning first" =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    var root = document.getElementById('trainer');
    if (!page || !root || !window.flashcardsData || !window.BLLearn || !window.BLPractice) return;

    var data = window.flashcardsData;
    var store = window.BLLearn.store;
    var practice = window.BLPractice;
    var daily = practice.daily;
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

    var mode = 'practice'; // practice | daily
    var category = 'all';
    var level = 'all';
    var meaningFirst = false;
    var session = [];   // ids left in this session
    var requeued = {};  // id -> times sent back in this session
    var flipped = false;
    var practiceAnyway = false;
    var round = null; // { total, answered } while a daily round is being played

    // Static texts
    againBtn.textContent = s.again;
    knewBtn.textContent = s.knew;
    el('anywayBtn').textContent = s.practiceAnyway;
    el('doneTitle').textContent = s.doneTitle;
    el('doneText').textContent = s.doneText;
    var flipHint = window.matchMedia('(hover: hover)').matches ? s.flipHintKeys : s.flipHint;
    back.hidden = false;
    back.setAttribute('aria-hidden', 'true');
    more.tabIndex = -1;

    function idsFor(cat, lvl) {
        return practice.filterCards(data.cards, cat, lvl || 'all').map(function (c) { return c.id; });
    }

    function categoryName(id) {
        return data.categories[id][lang].name;
    }

    function startSession(anyway) {
        practiceAnyway = !!anyway;
        requeued = {};
        round = null;
        var ids = idsFor(category, level);
        session = practiceAnyway ? window.BLLearn.shuffle(ids) : store.queue(ids, { maxNew: 20 }).items;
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
        if (round) {
            statusEl.textContent = fmt(s.dailyProgress, { n: round.answered + 1, total: round.total });
            el('roundBar').style.width = (round.answered / round.total) * 100 + '%';
            return;
        }
        var q = store.queue(idsFor(category, level), { shuffleNew: false });
        statusEl.textContent = fmt(s.dueNew, { due: q.due.length, new: q.fresh.length });
    }

    // Exactly one of these is on screen: a card, "all caught up" (practice) or the panel of the daily round.
    function showView(view) {
        card.hidden = view !== 'card';
        actions.hidden = view !== 'card';
        el('cardHelp').hidden = view !== 'card';
        done.hidden = view !== 'done';
        el('roundPanel').hidden = view !== 'round';
        el('trainerBar').hidden = view === 'round';
        el('roundTrack').hidden = !(view === 'card' && round);
        el('practiceFilters').hidden = mode !== 'practice';
    }

    function show() {
        var id = session[0];
        if (!id) {
            if (mode === 'practice') updateStatus();
            showView('done');
            return;
        }
        updateStatus();
        var c = byId[id];
        var d = c[lang];
        // Turn back without the flip animation: the back already holds the next answer, which would show halfway round.
        card.classList.remove('is-new');
        card.classList.add('no-flip');
        setFlipped(false);
        flipBtn.textContent = meaningFirst ? s.showTerm : s.flipCard;
        el('cardCategory').textContent = categoryName(c.category);
        el('cardTerm').textContent = meaningFirst ? practice.maskTerm(d.definition, d.term) : d.term;
        el('cardTerm').classList.toggle('is-meaning', meaningFirst);
        el('cardHint').textContent = meaningFirst ? s.whichTerm : flipHint;
        el('cardTermBack').textContent = d.term;
        el('cardDefinition').textContent = d.definition;
        el('cardExample').textContent = (page.quote ? page.quote[0] : '“') + d.example + (page.quote ? page.quote[1] : '”');
        more.textContent = fmt(s.readMore, { term: d.term });
        more.href = page.urls.termDir + page.slugs[id] + '.html';
        showView('card');
        void card.offsetWidth;
        card.classList.remove('no-flip');
        card.classList.add('is-new');
    }

    function flip() {
        if (flipped || card.hidden) return;
        setFlipped(true);
        var d = byId[session[0]][lang];
        announce.textContent = meaningFirst ? s.termLabel + ': ' + d.term : s.meaningLabel + ': ' + d.definition;
        knewBtn.focus({ preventScroll: true });
    }

    function answer(knew) {
        var id = session[0];
        if (!id || !flipped || card.hidden) return;
        var result = round ? daily.answer(id, knew) : null;
        if (result && result.state === 'stale') { // the round was played on or reset in another tab
            openDaily();
            el('roundTitle').focus();
            return;
        }
        var box = store.answer(id, knew);
        session.shift();
        if (!round && !knew && (requeued[id] || 0) < 2) {
            requeued[id] = (requeued[id] || 0) + 1;
            session.splice(Math.min(3, session.length), 0, id);
        }
        var name = round ? 'daily' : practiceAnyway ? 'practice' : 'review';
        var direction = meaningFirst ? 'meaning' : 'term';
        // A daily round is never filtered; the filters chosen for free practice are kept.
        var cat = round ? 'all' : category;
        var lvl = round ? 'all' : level;
        window.BL.track('Flashcard', { action: knew ? 'knew' : 'again', box: String(box), category: cat, level: lvl, direction: direction, lang: lang, mode: name });
        if (!session.length) {
            window.BL.track('Flashcards Done', { category: cat, level: lvl, direction: direction, lang: lang, mode: name });
        }
        renderProgress();
        if (result && result.state === 'done') {
            openDaily(result);
            el('roundTitle').focus();
            return;
        }
        if (round) round.answered++;
        show();
        if (session.length) flipBtn.focus({ preventScroll: true });
        else el('doneTitle').focus();
    }

    // ===== Daily round =====
    function streakText(n) {
        return n === 0 ? s.streakNone : n === 1 ? s.streakOne : fmt(s.streakMany, { n: n });
    }

    // The panel before, in the middle of and after a round. finished: the result of the round just played.
    function openDaily(finished) {
        var st = daily.status();
        round = null;
        session = [];
        var isDone = !!finished || st.state === 'done';
        var underway = st.state === 'started' && st.answered > 0; // opened without an answer reads as not started
        var score = finished || st;
        el('roundTitle').textContent = isDone ? s.dailyDone : s.dailyTitle;
        el('roundText').textContent = isDone
            ? fmt(s.dailyScore, { knew: score.knew, total: score.total }) + (st.state === 'new' ? '' : ' ' + s.dailyTomorrow)
            : fmt(underway ? s.dailyContinueText : s.dailyIntro, { answered: st.answered, total: st.total });
        el('roundStreak').textContent = streakText(st.streak);
        el('roundBest').textContent = st.best > 1 && st.best > st.streak ? fmt(s.streakBest, { n: st.best }) : '';
        el('roundPanel').classList.toggle('is-done', isDone);
        // A round finished after midnight leaves today's round open.
        el('roundBtn').textContent = st.state === 'done' ? s.dailyKeepGoing : underway ? s.dailyContinue : s.dailyStart;
        showView('round');
    }

    function playDaily() {
        var r = daily.start(function (size) { return practice.pickRound(data.cards, store, size); }, function (id) { return !!byId[id]; });
        session = r.ids.slice(r.answers.length);
        if (!session.length) return openDaily(); // finished in another tab
        round = { total: r.ids.length, answered: r.answers.length };
        show();
        flipBtn.focus({ preventScroll: true });
    }

    el('roundBtn').addEventListener('click', function () {
        if (daily.status().state !== 'done') return playDaily();
        selectMode('practice');
        if (card.hidden) el('doneTitle').focus();
        else flipBtn.focus({ preventScroll: true });
    });
    // A tab left open overnight: show today's round when the visitor comes back.
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden && !el('roundPanel').hidden) openDaily();
    });

    // ===== Mode, category, difficulty and direction =====
    function press(attr, value) {
        Array.prototype.forEach.call(root.querySelectorAll('[data-' + attr + ']'), function (b) {
            b.setAttribute('aria-pressed', b.getAttribute('data-' + attr) === value ? 'true' : 'false');
        });
    }
    function onChoice(attr, handler) {
        Array.prototype.forEach.call(root.querySelectorAll('[data-' + attr + ']'), function (b) {
            b.addEventListener('click', function () { handler(b.getAttribute('data-' + attr)); });
        });
    }
    function selectFilter(cat, lvl) {
        category = cat;
        level = lvl;
        press('category', cat);
        press('level', lvl);
        startSession(false);
    }
    function selectMode(value) {
        mode = value;
        press('mode', value);
        if (value === 'daily') openDaily();
        else selectFilter(category, level);
    }
    onChoice('mode', selectMode);
    onChoice('category', function (value) {
        selectFilter(value, level);
        window.BL.track('Category', { category: value, lang: lang, page: 'flashcards' });
    });
    onChoice('level', function (value) { selectFilter(category, value); });
    el('meaningFirst').addEventListener('click', function () {
        meaningFirst = !meaningFirst;
        el('meaningFirst').setAttribute('aria-pressed', meaningFirst ? 'true' : 'false');
        if (session.length) show();
    });

    // ===== Progress per category =====
    var progressPanel = el('progressPanel');
    function renderProgress() {
        el('resetStatus').textContent = '';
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
        daily.reset();
        window.BL.track('Progress Reset', { lang: lang });
        renderProgress();
        selectMode(mode);
        el('resetStatus').textContent = s.resetDone;
    });

    // ===== Events =====
    flipBtn.addEventListener('click', flip);
    card.addEventListener('click', function (e) {
        if (swiped || e.target.closest('a')) return;
        flip();
    });
    againBtn.addEventListener('click', function () { answer(false); });
    knewBtn.addEventListener('click', function () { answer(true); });
    el('anywayBtn').addEventListener('click', function () {
        startSession(true);
        flipBtn.focus();
    });
    // Space and Enter work natively on the focused button; here they also flip the card when nothing is focused.
    // 1 and 2 only work while focus is in the trainer (WCAG 2.1.4, character key shortcuts).
    document.addEventListener('keydown', function (e) {
        if (e.altKey || e.ctrlKey || e.metaKey || card.hidden) return;
        var inActions = actions.contains(e.target);
        if (e.repeat) { // a key held down must not run through the cards
            if (inActions && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
            return;
        }
        var free = !e.target.closest('a, button, input, select, textarea, summary');
        if ((e.key === ' ' || e.key === 'Enter') && !flipped && free) {
            e.preventDefault();
            flip();
        } else if (flipped && (((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (free || inActions || card.contains(e.target))) || ((e.key === '1' || e.key === '2') && root.contains(e.target)))) {
            e.preventDefault();
            answer(e.key === 'ArrowRight' || e.key === '2');
        }
    });

    // ===== Swipe (touch and pen; the buttons do the same) =====
    var drag = null;
    var swiped = false;
    function endDrag() {
        drag = null;
        card.classList.remove('is-dragging');
        card.style.transform = '';
        againBtn.classList.remove('is-target');
        knewBtn.classList.remove('is-target');
    }
    card.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' || !e.isPrimary) return;
        swiped = false;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    document.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dx = e.clientX - drag.x;
        var direction = practice.swipeDirection(dx, e.clientY - drag.y);
        if (!window.BL.reducedMotion()) {
            card.classList.add('is-dragging');
            card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 40 + 'deg)';
        }
        againBtn.classList.toggle('is-target', flipped && direction === 'left');
        knewBtn.classList.toggle('is-target', flipped && direction === 'right');
    });
    document.addEventListener('pointerup', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        var direction = practice.swipeDirection(e.clientX - drag.x, e.clientY - drag.y);
        endDrag();
        if (!direction) return;
        swiped = true; // the click that may follow must not flip the next card or open the link
        setTimeout(function () { swiped = false; }, 50);
        if (flipped) answer(direction === 'right');
        else flip();
    });
    document.addEventListener('pointercancel', endDrag);
    more.addEventListener('click', function (e) { if (swiped) e.preventDefault(); });

    // ===== Start =====
    var params = new URLSearchParams(location.search);
    var wantedCategory = params.get('category');
    var wantedLevel = params.get('level');
    progressPanel.hidden = false;
    renderProgress();
    selectFilter(Object.prototype.hasOwnProperty.call(data.categories, wantedCategory) ? wantedCategory : 'all', /^[123]$/.test(wantedLevel) ? wantedLevel : 'all');
    if (params.get('mode') === 'daily') selectMode('daily');
})();
