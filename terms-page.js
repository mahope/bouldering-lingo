// ===== All terms: search and category filter on the server-rendered list =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    var grid = document.getElementById('termGrid');
    var input = document.getElementById('termSearch');
    if (!page || !grid || !input) return;

    var s = page.strings;
    var items = Array.prototype.slice.call(grid.querySelectorAll('.term-card'));
    var chips = document.querySelectorAll('.chip[data-category]');
    var countEl = document.getElementById('termCount');
    var empty = document.getElementById('termEmpty');
    var category = 'all';
    var trackTimer = null;

    function normalize(text) {
        return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    }
    var haystacks = items.map(function (li) { return normalize(li.getAttribute('data-search')); });

    function render() {
        var q = normalize(input.value.trim());
        var shown = 0;
        items.forEach(function (li, i) {
            var match = (category === 'all' || li.getAttribute('data-category') === category) && (!q || haystacks[i].indexOf(q) !== -1);
            li.hidden = !match;
            if (match) shown++;
        });
        countEl.textContent = shown === 1 ? s.searchResultsOne : window.BL.format(s.searchResults, { n: shown });
        empty.textContent = s.noResults;
        empty.hidden = shown !== 0;
        return shown;
    }

    function setCategory(cat) {
        category = cat;
        Array.prototype.forEach.call(chips, function (chip) {
            chip.setAttribute('aria-pressed', chip.getAttribute('data-category') === cat ? 'true' : 'false');
        });
        render();
    }

    Array.prototype.forEach.call(chips, function (chip) {
        chip.addEventListener('click', function () {
            setCategory(chip.getAttribute('data-category'));
            window.BL.track('Filter', { category: category, lang: page.lang, page: 'terms' });
        });
    });

    input.addEventListener('input', function () {
        var shown = render();
        clearTimeout(trackTimer);
        if (input.value.trim().length >= 2) {
            // Only whether the search found anything – never the search text itself.
            trackTimer = setTimeout(function () {
                window.BL.track('Search', { page: 'terms', lang: page.lang, results: shown > 0 ? 'some' : 'none' });
            }, 1200);
        }
    });

    var wanted = new URLSearchParams(location.search).get('category');
    var valid = Array.prototype.some.call(chips, function (c) { return c.getAttribute('data-category') === wanted; });
    setCategory(valid ? wanted : 'all');
})();
