// ===== Grade converter (grades page) =====
// The tables are in the HTML; this adds the picker: choose a grade, read the rough equivalents, and the matching
// rows in the table are highlighted. BL.convertGrade is pure and tested in tests/page-extras.test.js.
(function () {
    'use strict';

    window.BL = window.BL || {};

    // table: { scales: [...], rows: [[...], ...] }; col: index of the chosen scale; value: the chosen grade.
    // Returns the matching row indexes and, per other scale, the distinct grades they span (easy to hard).
    window.BL.convertGrade = function (table, col, value) {
        var rows = [];
        table.rows.forEach(function (r, i) { if (r[col] === value) rows.push(i); });
        var out = {};
        table.scales.forEach(function (scale, j) {
            if (j === col) return;
            var seen = [];
            rows.forEach(function (i) {
                var v = table.rows[i][j];
                if (v && seen.indexOf(v) === -1) seen.push(v);
            });
            if (seen.length) out[scale] = seen.length > 1 ? seen[0] + '–' + seen[seen.length - 1] : seen[0];
        });
        return { rows: rows, equivalents: out };
    };

    var page = window.BL.page;
    var select = document.getElementById('gradePick');
    var result = document.getElementById('gradeResult');
    if (!page || !page.grades || !select || !result) return;

    select.addEventListener('change', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.grade-table tr.is-match'), function (tr) { tr.classList.remove('is-match'); });
        result.textContent = '';
        if (!select.value) return;
        var parts = select.value.split(':');
        var kind = parts[0];
        var col = Number(parts[1]);
        var value = parts.slice(2).join(':');
        var table = page.grades[kind];
        var converted = window.BL.convertGrade(table, col, value);
        var list = Object.keys(converted.equivalents).map(function (scale) {
            return converted.equivalents[scale] + ' (' + page.scaleNames[scale] + ')';
        }).join(', ');
        result.textContent = window.BL.format(page.result, { grade: value, scale: page.scaleNames[table.scales[col]], list: list });
        converted.rows.forEach(function (i) {
            var tr = document.querySelector('tr[data-row="' + kind + '-' + i + '"]');
            if (tr) tr.classList.add('is-match');
        });
        window.BL.track('Grade', { category: kind, lang: page.lang });
    });
})();
