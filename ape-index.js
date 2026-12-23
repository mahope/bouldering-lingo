// ===== Ape index: the arithmetic behind the calculator =====
// Pure functions, no DOM and no network, tested in tests/ape-index.test.js. ape-index-page.js draws the calculator, and
// the build script uses the same functions for the table of averages.
// Lengths are kept in centimetres and never rounded here, so switching units back and forth cannot add up errors.
(function (root) {
    'use strict';

    var CM_PER_INCH = 2.54;
    var INCHES_PER_FOOT = 12;
    // What a climber can plausibly enter, in centimetres, and how far apart the two numbers may be.
    var MIN_CM = 80;
    var MAX_CM = 250;
    var MIN_RATIO = 0.8;
    var MAX_RATIO = 1.25;

    // Rounds half away from zero, on the decimal value a person would read (1.005 is 1.01, not 1).
    function round(value, decimals) {
        var sign = value < 0 ? -1 : 1;
        var scaled = Number(Math.abs(value).toFixed(9) + 'e' + decimals);
        return sign * Number(Math.round(scaled) + 'e-' + decimals) || 0;
    }

    // "180", "180.5" and "180,5" are numbers; everything else (also "1.800,5" and "180cm") is NaN. Empty is null.
    function parseNumber(text) {
        var s = String(text == null ? '' : text).trim();
        if (!s) return null;
        return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
    }

    function cmToInches(cm) { return cm / CM_PER_INCH; }
    function inchesToCm(inches) { return inches * CM_PER_INCH; }

    // Whole feet plus inches rounded to one decimal, for the input fields. 182.8 cm is 6 ft 0 in, never 5 ft 12 in.
    function cmToFeetInches(cm) {
        var total = round(cmToInches(cm), 1);
        var feet = Math.floor(total / INCHES_PER_FOOT);
        return { feet: feet, inches: round(total - feet * INCHES_PER_FOOT, 1) };
    }

    function checkLength(cm) {
        if (cm === null) return { error: 'empty' };
        if (isNaN(cm)) return { error: 'number' };
        // The tolerance lets the exact limits through after a conversion from inches.
        if (cm < MIN_CM - 1e-9 || cm > MAX_CM + 1e-9) return { error: 'range' };
        return { cm: cm };
    }

    // Both return { cm } or { error: 'empty' | 'number' | 'range' }.
    function readCm(text) {
        return checkLength(parseNumber(text));
    }

    // Inches may be left out (6 ft), and feet may be left out if everything is written in inches (72 in).
    function readFeetInches(feetText, inchesText) {
        var feet = parseNumber(feetText);
        var inches = parseNumber(inchesText);
        if (feet === null && inches === null) return { error: 'empty' };
        if (feet !== null && (isNaN(feet) || feet % 1 !== 0)) return { error: 'number' };
        if (inches !== null && isNaN(inches)) return { error: 'number' };
        if (feet && inches >= INCHES_PER_FOOT) return { error: 'range' };
        return checkLength(inchesToCm((feet || 0) * INCHES_PER_FOOT + (inches || 0)));
    }

    // unit: 'cm' or 'in'. Returns { difference, ratio, sign } rounded for display (one and two decimals), or
    // { error: 'apart' } when the numbers are so far apart that one of them must be a typing error.
    // `sign` follows the difference that is shown, so "0 cm" is never called longer or shorter.
    function calculate(heightCm, spanCm, unit) {
        var ratio = spanCm / heightCm;
        if (!(ratio >= MIN_RATIO && ratio <= MAX_RATIO)) return { error: 'apart' };
        var difference = round(unit === 'in' ? cmToInches(spanCm - heightCm) : spanCm - heightCm, 1);
        return { difference: difference, ratio: round(ratio, 2), sign: difference > 0 ? 1 : difference < 0 ? -1 : 0 };
    }

    // The shared numbers live in the fragment (#h=180&s=185&u=cm). A browser never sends the fragment to any server.
    function toFragment(heightCm, spanCm, unit) {
        return '#h=' + round(heightCm, 4) + '&s=' + round(spanCm, 4) + '&u=' + unit;
    }

    function fromFragment(hash) {
        var m = /^#h=(\d+(?:\.\d+)?)&s=(\d+(?:\.\d+)?)&u=(cm|in)$/.exec(String(hash || ''));
        if (!m) return null;
        var height = checkLength(Number(m[1]));
        var span = checkLength(Number(m[2]));
        if (height.error || span.error || calculate(height.cm, span.cm, m[3]).error) return null;
        return { height: height.cm, span: span.cm, unit: m[3] };
    }

    var api = {
        MIN_CM: MIN_CM, MAX_CM: MAX_CM, round: round, parseNumber: parseNumber, cmToInches: cmToInches,
        inchesToCm: inchesToCm, cmToFeetInches: cmToFeetInches, readCm: readCm, readFeetInches: readFeetInches,
        calculate: calculate, toFragment: toFragment, fromFragment: fromFragment
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.BLApeIndex = api;
})(typeof window !== 'undefined' ? window : globalThis);
