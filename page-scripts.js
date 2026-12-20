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

    // ===== Language: remember an explicit choice, suggest the other language once =====
    function initLanguage() {
        var lang = html.getAttribute('lang');
        var switches = document.querySelectorAll('a[hreflang]');
        Array.prototype.forEach.call(switches, function (a) {
            if (a.getAttribute('hreflang') !== lang) {
                a.addEventListener('click', function () { store(LANG_KEY, a.getAttribute('hreflang')); });
            }
        });
        var page = window.BL.page;
        var chosen = read(LANG_KEY);
        var switchLink = document.querySelector('.lang-switch');
        if (!page || !switchLink || chosen) return;
        var preferred = (navigator.languages && navigator.languages[0]) || navigator.language || '';
        var wantsDanish = /^(da|nb|nn|no)\b/i.test(preferred);
        var suggest = (lang === 'en' && wantsDanish) || (lang === 'da' && !wantsDanish && preferred !== '');
        if (!suggest) {
            store(LANG_KEY, lang);
            return;
        }
        var s = page.strings;
        var banner = document.createElement('div');
        banner.className = 'lang-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', s.langBannerText);
        banner.lang = switchLink.getAttribute('hreflang');
        banner.innerHTML = '<p></p><a class="btn btn-primary btn-small"></a><button type="button" class="btn btn-secondary btn-small"></button>';
        banner.querySelector('p').textContent = s.langBannerText;
        var go = banner.querySelector('a');
        go.textContent = s.langBannerSwitch;
        go.href = switchLink.getAttribute('href');
        go.addEventListener('click', function () { store(LANG_KEY, banner.lang); });
        var no = banner.querySelector('button');
        no.textContent = s.langBannerDismiss;
        no.addEventListener('click', function () {
            store(LANG_KEY, lang);
            banner.remove();
        });
        var header = document.querySelector('.site-header');
        header.parentNode.insertBefore(banner, header.nextSibling);
    }

    // ===== Elements that only make sense with JavaScript =====
    function revealJsOnly() {
        Array.prototype.forEach.call(document.querySelectorAll('.js-only[hidden]'), function (el) {
            if (!el.hasAttribute('data-keep-hidden')) el.hidden = false;
        });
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
        revealJsOnly();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
    registerServiceWorker();
})();
