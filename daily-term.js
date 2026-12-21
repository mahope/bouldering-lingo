// ===== Term of the day (home page) =====
// Picked in the browser from today's local date, so the static page needs no rebuild and no server: everyone gets
// the same term on the same day, and every term comes round once before any term repeats (the stride is coprime
// with the number of terms). BL.dailyTermIndex is pure and tested in tests/page-extras.test.js.
(function () {
    'use strict';

    window.BL = window.BL || {};

    function gcd(a, b) {
        return b ? gcd(b, a % b) : a;
    }

    // date: 'YYYY-MM-DD'; count: number of terms. Returns an index in [0, count).
    window.BL.dailyTermIndex = function (date, count) {
        var day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
        var stride = 37;
        while (gcd(stride, count) !== 1) stride++;
        return (((day * stride) % count) + count) % count;
    };

    var page = window.BL.page;
    var data = window.flashcardsData;
    var box = document.getElementById('dailyTerm');
    if (!page || !data || !box) return;

    var now = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    var cards = data.cards.slice().sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    var card = cards[window.BL.dailyTermIndex(today, cards.length)];
    var text = card && card[page.lang];
    if (!text || !page.slugs || !page.slugs[card.id]) return;

    document.getElementById('dailyName').textContent = text.term;
    document.getElementById('dailyDefinition').textContent = text.definition;
    var more = document.getElementById('dailyLink');
    more.href = page.urls.termDir + page.slugs[card.id] + '.html';
    // A link text that names the term ("Read more about Crimp"), not a bare "Read more".
    if (page.strings && page.strings.readMore && window.BL.format) more.textContent = window.BL.format(page.strings.readMore, { term: text.term });
    box.hidden = false;
})();
