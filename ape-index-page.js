// ===== Ape index calculator (ape index page) =====
// Draws the calculator in the page. The arithmetic is in ape-index.js. Nothing is stored or sent: the numbers stay in the
// form, and a shared link carries them in the fragment, which browsers never send to a server. The inputs have no
// `name`, so even a form sent without this script would not put them in the address.
(function () {
    'use strict';

    var ape = window.BLApeIndex;
    var page = window.BL && window.BL.page;
    var form = document.getElementById('apeForm');
    if (!ape || !page || !form) return;

    var s = page.strings;
    var byId = function (id) { return document.getElementById(id); };
    var resultValue = byId('apeValue');
    var resultMeaning = byId('apeMeaning');
    var share = byId('apeShare');
    var shareButton = byId('apeShareBtn');
    var shareStatus = byId('apeShareStatus');
    var shareLink = byId('apeShareLink');
    var unitButtons = Array.prototype.slice.call(form.querySelectorAll('button[data-unit]'));

    // cm: the exact length, or null. edited: the visible fields hold something newer than `cm`.
    function createLength(name) {
        var length = {
            cm: null, edited: true, errorCode: null,
            cmInput: byId(name + 'Cm'), feetInput: byId(name + 'Ft'), inchesInput: byId(name + 'In'), error: byId(name + 'Error')
        };
        length.inputs = [length.cmInput, length.feetInput, length.inchesInput];
        return length;
    }
    var height = createLength('height');
    var span = createLength('span');
    var lengths = [height, span];
    var unit = 'cm';
    var current = null; // the text of the result on screen, or null

    function format(value, decimals) {
        return new Intl.NumberFormat(page.lang, { useGrouping: false, maximumFractionDigits: decimals }).format(value);
    }

    function read(length) {
        if (!length.edited) return { cm: length.cm };
        return unit === 'cm' ? ape.readCm(length.cmInput.value) : ape.readFeetInches(length.feetInput.value, length.inchesInput.value);
    }

    function write(length) {
        var parts = length.cm === null ? null : ape.cmToFeetInches(length.cm);
        length.cmInput.value = parts ? format(length.cm, 2) : '';
        length.feetInput.value = parts ? format(parts.feet, 0) : '';
        length.inchesInput.value = parts ? format(parts.inches, 1) : '';
        length.edited = length.cm === null;
    }

    function setError(length, code) {
        var key = code === 'range' ? (unit === 'cm' ? 'errorRangeCm' : 'errorRangeIn') : { empty: 'errorEmpty', number: 'errorNumber', apart: 'errorApart' }[code];
        length.errorCode = code || null;
        length.error.textContent = code ? s[key] : '';
        length.error.hidden = !code;
        length.inputs.forEach(function (input) {
            if (code) input.setAttribute('aria-invalid', 'true');
            else input.removeAttribute('aria-invalid');
        });
    }

    function clearResult() {
        current = null;
        resultValue.textContent = '';
        resultMeaning.textContent = '';
        shareStatus.textContent = '';
        shareLink.hidden = true;
        share.hidden = true;
    }

    function showUnit(next) {
        unit = next;
        unitButtons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-unit') === unit)); });
        Array.prototype.forEach.call(form.querySelectorAll('[data-unit-fields]'), function (el) {
            el.hidden = el.getAttribute('data-unit-fields') !== unit;
        });
    }

    // Shows the result, or the errors. Returns the first field that needs correcting, or null.
    function calculate() {
        clearResult();
        var firstWrong = null;
        lengths.forEach(function (length) {
            var value = read(length);
            setError(length, value.error);
            if (value.error) {
                firstWrong = firstWrong || length;
                return;
            }
            length.cm = value.cm;
            length.edited = false;
        });
        if (firstWrong) return firstWrong;
        var result = ape.calculate(height.cm, span.cm, unit);
        if (result.error) {
            setError(span, result.error);
            return span;
        }
        // U+2212 is the real minus sign; screen readers read it as "minus".
        var sign = result.sign > 0 ? '+' : result.sign < 0 ? '\u2212' : '';
        current = window.BL.format(s.result, {
            difference: sign + format(Math.abs(result.difference), 1) + '\u00a0' + (unit === 'cm' ? s.unitCm : s.inchesShort),
            ratio: new Intl.NumberFormat(page.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(result.ratio)
        });
        resultValue.textContent = current;
        resultMeaning.textContent = result.sign > 0 ? s.longer : result.sign < 0 ? s.shorter : s.equal;
        share.hidden = false;
        return null;
    }

    unitButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            var next = button.getAttribute('data-unit');
            if (next === unit) return;
            var hadResult = current !== null;
            var values = lengths.map(read);
            showUnit(next);
            // A number that cannot be converted leaves an empty field, so its error stays, in the new unit.
            lengths.forEach(function (length, i) {
                var error = values[i].error;
                length.cm = error ? null : values[i].cm;
                write(length);
                setError(length, error === 'empty' ? length.errorCode : error);
            });
            if (hadResult) calculate();
        });
    });

    lengths.forEach(function (length) {
        length.inputs.forEach(function (input) {
            input.addEventListener('input', function () {
                length.edited = true;
                setError(length, null);
                if (current !== null) clearResult();
            });
        });
    });

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        var wrong = calculate();
        if (wrong) {
            (unit === 'cm' ? wrong.cmInput : wrong.feetInput).focus();
            return;
        }
        // Only the unit: never the numbers, the result or whether it is above or below zero.
        window.BL.track('ApeIndex', { action: 'calculate', unit: unit, lang: page.lang });
    });

    // ===== Share: the system's share sheet, else copy the link, else show it =====
    var canShare = typeof navigator.share === 'function';
    shareButton.textContent = canShare ? s.share : s.copyLink;

    function copyLink(url) {
        var showLink = function () {
            shareLink.value = url;
            shareLink.hidden = false;
            shareLink.focus();
            shareLink.select();
            shareStatus.textContent = s.copyFailed;
        };
        if (!navigator.clipboard) return showLink();
        navigator.clipboard.writeText(url).then(function () { shareStatus.textContent = s.copied; }, showLink);
    }

    shareButton.addEventListener('click', function () {
        if (current === null) return;
        var url = location.origin + location.pathname + ape.toFragment(height.cm, span.cm, unit);
        shareStatus.textContent = '';
        window.BL.track('ApeIndex', { action: 'share', unit: unit, lang: page.lang });
        if (!canShare) return copyLink(url);
        navigator.share({ title: document.title, text: window.BL.format(s.shareText, { result: current }), url: url }).catch(function (err) {
            if (!err || err.name !== 'AbortError') copyLink(url); // AbortError: the visitor closed the share sheet
        });
    });

    // ===== Start: a shared link, or the unit the browser's language suggests =====
    function openShared() {
        var shared = ape.fromFragment(location.hash);
        if (!shared) return false;
        height.cm = shared.height;
        span.cm = shared.span;
        lengths.forEach(write);
        showUnit(shared.unit);
        calculate();
        return true;
    }
    window.addEventListener('hashchange', openShared);
    if (!openShared()) showUnit(/^en-US$/i.test(navigator.language || '') ? 'in' : 'cm');
})();
