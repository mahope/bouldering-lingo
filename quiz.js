// ===== Quiz: pick the right meaning out of four =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    var root = document.getElementById('quiz');
    if (!page || !root || !window.flashcardsData || !window.BLLearn) return;

    var QUESTIONS = 10;
    var data = window.flashcardsData;
    var store = window.BLLearn.store;
    var shuffle = window.BLLearn.shuffle;
    var s = page.strings;
    var lang = page.lang;
    var fmt = window.BL.format;
    var el = function (id) { return document.getElementById(id); };

    var category = 'all';
    var questions = [];
    var index = 0;
    var score = 0;
    var missed = [];
    var answered = false;

    el('quizStart').textContent = s.quizStart;
    el('quizAgain').textContent = s.quizAgain;

    function pool(cat) {
        return data.cards.filter(function (c) { return cat === 'all' || c.category === cat; });
    }

    // Distractors come from the same category when possible, so the options are plausible.
    function buildQuestion(card) {
        var same = data.cards.filter(function (c) { return c.id !== card.id && c.category === card.category; });
        var others = data.cards.filter(function (c) { return c.id !== card.id && c.category !== card.category; });
        var distractors = shuffle(same).slice(0, 3);
        if (distractors.length < 3) distractors = distractors.concat(shuffle(others).slice(0, 3 - distractors.length));
        return { card: card, options: shuffle([card].concat(distractors)) };
    }

    // Prefer terms that are due or new, then fill up with the rest.
    function pickCards(cat) {
        var cards = pool(cat);
        var ids = cards.map(function (c) { return c.id; });
        var q = store.queue(ids);
        var first = q.due.concat(q.fresh);
        var rest = shuffle(ids.filter(function (id) { return first.indexOf(id) === -1; }));
        var chosen = shuffle(first.slice(0, QUESTIONS)).concat(rest).slice(0, QUESTIONS);
        var byId = {};
        cards.forEach(function (c) { byId[c.id] = c; });
        return chosen.map(function (id) { return byId[id]; });
    }

    function scoreBand(pct) {
        if (pct === 100) return '100';
        if (pct >= 80) return '80-99';
        if (pct >= 50) return '50-79';
        return '0-49';
    }

    function show(section) {
        el('quizSetup').hidden = section !== 'setup';
        el('quizPlay').hidden = section !== 'play';
        el('quizResult').hidden = section !== 'result';
    }

    function start() {
        var cards = pickCards(category);
        if (pool(category).length < 4) {
            el('quizWarning').textContent = s.quizNotEnough;
            el('quizWarning').hidden = false;
            return;
        }
        questions = cards.map(buildQuestion);
        index = 0;
        score = 0;
        missed = [];
        show('play');
        window.BL.track('Quiz', { action: 'start', category: category, lang: lang });
        renderQuestion();
    }

    function renderQuestion() {
        var q = questions[index];
        answered = false;
        el('quizProgress').textContent = fmt(s.quizQuestion, { n: index + 1, total: questions.length });
        el('quizBar').style.width = ((index / questions.length) * 100) + '%';
        el('quizQuestion').textContent = fmt(s.quizWhatMeans, { term: q.card[lang].term });
        el('quizFeedback').textContent = '';
        el('quizFeedback').className = 'quiz-feedback';
        var next = el('quizNext');
        next.hidden = true;
        var list = el('quizOptions');
        list.innerHTML = '';
        q.options.forEach(function (option) {
            var li = document.createElement('li');
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'quiz-option';
            button.textContent = option[lang].definition;
            button.setAttribute('data-id', option.id);
            button.addEventListener('click', function () { choose(option.id, button); });
            li.appendChild(button);
            list.appendChild(li);
        });
        el('quizQuestion').focus();
    }

    function choose(id, button) {
        if (answered) return;
        answered = true;
        var q = questions[index];
        var correct = id === q.card.id;
        if (correct) score++;
        else missed.push(q.card);
        store.answer(q.card.id, correct);
        Array.prototype.forEach.call(el('quizOptions').querySelectorAll('button'), function (b) {
            var isRight = b.getAttribute('data-id') === q.card.id;
            b.disabled = true;
            if (isRight) b.classList.add('is-correct');
            if (b === button && !correct) b.classList.add('is-wrong');
            if (isRight || b === button) {
                var mark = document.createElement('span');
                mark.className = 'visually-hidden';
                mark.textContent = isRight ? ' (' + s.quizCorrect + ')' : '';
                b.appendChild(mark);
            }
        });
        var feedback = el('quizFeedback');
        feedback.textContent = correct ? s.quizCorrect : s.quizWrong;
        feedback.classList.add(correct ? 'is-correct' : 'is-wrong');
        var next = el('quizNext');
        next.textContent = index + 1 < questions.length ? s.quizNext : s.quizSeeResult;
        next.hidden = false;
        next.focus();
    }

    function nextQuestion() {
        index++;
        if (index < questions.length) {
            renderQuestion();
            return;
        }
        var pct = Math.round((score / questions.length) * 100);
        el('quizBar').style.width = '100%';
        el('quizScore').textContent = fmt(s.quizResult, { score: score, total: questions.length });
        el('quizMessage').textContent = pct === 100 ? s.quizResult100 : pct >= 80 ? s.quizResult80 : pct >= 50 ? s.quizResult50 : s.quizResult0;
        var list = el('quizMissedList');
        list.innerHTML = '';
        el('quizMissed').textContent = missed.length ? s.quizMissedNote : '';
        missed.forEach(function (c) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.href = page.urls.termDir + page.slugs[c.id] + '.html';
            a.textContent = c[lang].term;
            li.appendChild(a);
            list.appendChild(li);
        });
        show('result');
        window.BL.track('Quiz', { action: 'complete', category: category, lang: lang, score_band: scoreBand(pct) });
        el('quizScore').focus();
    }

    var chips = root.querySelectorAll('.chip[data-category]');
    function selectCategory(cat) {
        category = cat;
        el('quizWarning').hidden = true;
        Array.prototype.forEach.call(chips, function (chip) {
            chip.setAttribute('aria-pressed', chip.getAttribute('data-category') === cat ? 'true' : 'false');
        });
    }
    Array.prototype.forEach.call(chips, function (chip) {
        chip.addEventListener('click', function () { selectCategory(chip.getAttribute('data-category')); });
    });

    el('quizStart').addEventListener('click', start);
    el('quizNext').addEventListener('click', nextQuestion);
    el('quizAgain').addEventListener('click', function () {
        show('setup');
        el('quizStart').focus();
    });

    var wanted = new URLSearchParams(location.search).get('category');
    selectCategory(Object.prototype.hasOwnProperty.call(data.categories, wanted) ? wanted : 'all');
    show('setup');
})();
