// ===== Categories: show learning progress per category =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    if (!page || !window.flashcardsData || !window.BLLearn) return;
    var data = window.flashcardsData;
    var store = window.BLLearn.store;

    Array.prototype.forEach.call(document.querySelectorAll('.category-card'), function (card) {
        var cat = card.getAttribute('data-category');
        var ids = data.cards.filter(function (c) { return c.category === cat; }).map(function (c) { return c.id; });
        var p = store.progress(ids);
        var box = card.querySelector('.category-progress');
        if (!box || p.seen === 0) return;
        box.querySelector('.progress-fill').style.width = p.pct + '%';
        box.querySelector('.category-progress-label').textContent =
            window.BL.format(page.strings.learned, { learned: p.learned, total: p.total });
        box.hidden = false;
    });
})();
