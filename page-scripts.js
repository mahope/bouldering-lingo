// ===== Shared scripts for every page: theme, mobile menu, language suggestion, service worker =====
(function () {
    'use strict';

    var THEME_KEY = 'bouldering-lingo-theme';
    var LANG_KEY = 'bouldering-lingo-lang';
    var html = document.documentElement;
    var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function store(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* private mode: fine */ }
    }
    function read(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    window.BL = window.BL || {};
    // Page data embedded by the build script (strings, urls, slugs).
    window.BL.page = (function () {
        var el = document.getElementById('page-data');
        if (!el) return null;
        try { return JSON.parse(el.textContent); } catch (e) { return null; }
    })();
    window.BL.format = function (text, vars) {
        return String(text).replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
    };
    window.BL.track = function (name, props) {
        if (window.trackEvent) window.trackEvent(name, props || {});
    };
    window.BL.reducedMotion = function () {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    };

    // ===== Theme =====
    function currentTheme() {
        var set = html.getAttribute('data-theme');
        if (set) return set;
        return darkQuery && darkQuery.matches ? 'dark' : 'light';
    }

    function initTheme() {
        var button = document.querySelector('.theme-toggle');
        if (!button) return;
        button.hidden = false;
        var sync = function () { button.setAttribute('aria-pressed', currentTheme() === 'dark' ? 'true' : 'false'); };
        sync();
        button.addEventListener('click', function () {
            var next = currentTheme() === 'dark' ? 'light' : 'dark';
            html.setAttribute('data-theme', next);
            store(THEME_KEY, next);
            sync();
        });
        if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', sync);
    }

    // ===== Mobile menu (without JS the links are simply shown) =====
    function initNav() {
        var toggle = document.querySelector('.nav-toggle');
        var links = document.getElementById('nav-links');
        if (!toggle || !links) return;
        toggle.hidden = false;
        function setOpen(open) {
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            links.classList.toggle('open', open);
        }
        toggle.addEventListener('click', function () {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true');
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                setOpen(false);
                toggle.focus();
            }
        });
        document.addEventListener('click', function (e) {
            if (!toggle.contains(e.target) && !links.contains(e.target)) setOpen(false);
        });
    }

    // ===== Language: remember an explicit choice, suggest a better language once =====
    // Norwegian readers get Danish (closest of the site's languages). Pure function, tested in tests/page-extras.test.js.
    var LANG_ALIASES = { nb: 'da', nn: 'da', no: 'da' };
    window.BL.pickLanguage = function (preferences, pageLang, available) {
        for (var i = 0; i < preferences.length; i++) {
            var base = String(preferences[i] || '').toLowerCase().split('-')[0];
            if (!base) continue;
            base = LANG_ALIASES[base] || base;
            if (base === pageLang) return null; // the visitor already reads a language they prefer
            if (available.indexOf(base) > -1) return base;
        }
        return null;
    };

    function initLanguage() {
        var lang = html.getAttribute('lang');
        Array.prototype.forEach.call(document.querySelectorAll('a[hreflang]'), function (a) {
            a.addEventListener('click', function () { store(LANG_KEY, a.getAttribute('hreflang')); });
        });
        if (read(LANG_KEY)) return;
        var dataEl = document.getElementById('lang-data');
        var strings;
        try { strings = dataEl ? JSON.parse(dataEl.textContent) : null; } catch (e) { strings = null; }
        if (!strings) return;
        var links = {};
        Array.prototype.forEach.call(document.querySelectorAll('link[rel="alternate"][hreflang]'), function (l) {
            var code = l.getAttribute('hreflang');
            if (code !== 'x-default' && strings[code]) links[code] = new URL(l.getAttribute('href'), location.href).pathname;
        });
        var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
        var target = window.BL.pickLanguage(prefs, lang, Object.keys(links));
        if (!target) {
            store(LANG_KEY, lang);
            return;
        }
        var s = strings[target];
        var banner = document.createElement('div');
        banner.className = 'lang-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', s.suggest);
        banner.lang = target;
        banner.innerHTML = '<p></p><a class="btn btn-primary btn-small"></a><button type="button" class="btn btn-secondary btn-small"></button>';
        banner.querySelector('p').textContent = s.suggest;
        var go = banner.querySelector('a');
        go.textContent = s.switchTo;
        go.href = links[target];
        go.hreflang = target;
        go.addEventListener('click', function () { store(LANG_KEY, target); });
        var no = banner.querySelector('button');
        no.textContent = s.dismiss;
        no.addEventListener('click', function () {
            store(LANG_KEY, lang);
            banner.remove();
        });
        var header = document.querySelector('.site-header');
        header.parentNode.insertBefore(banner, header.nextSibling);
    }

    // ===== Offline support =====
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js').catch(function () { /* offline support is a bonus */ });
        });
    }

    function init() {
        initTheme();
        initNav();
        initLanguage();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
    registerServiceWorker();
})();
