// ===== Climbing gyms: map (Leaflet + OpenStreetMap tiles, no API key) and filters on the server-rendered list =====
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    if (!page) return;
    var s = page.strings;
    var gyms = page.gyms || [];
    var cards = Array.prototype.slice.call(document.querySelectorAll('.gym-card'));
    var regions = Array.prototype.slice.call(document.querySelectorAll('.gym-region'));
    var input = document.getElementById('gymSearch');
    var chips = document.querySelectorAll('.chip[data-discipline]');
    var countEl = document.getElementById('gymCount');
    var empty = document.getElementById('gymEmpty');
    var discipline = 'all';
    var map = null;
    var markers = {};
    var COLORS = { boulder: '#7c3aed', rope: '#1d4ed8', both: '#15803d' };

    function initMap() {
        var holder = document.getElementById('gymMap');
        if (!holder) return;
        if (!window.L) {
            holder.querySelector('.map-loading').textContent = s.mapUnavailable;
            return;
        }
        holder.innerHTML = '';
        map = window.L.map(holder, { scrollWheelZoom: false }).setView(page.center, page.zoom);
        window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        gyms.forEach(function (g) {
            var icon = window.L.divIcon({
                className: 'gym-marker',
                html: '<span style="background:' + COLORS[g.d] + '"></span>',
                iconSize: [22, 22],
                iconAnchor: [11, 11]
            });
            var popup = document.createElement('div');
            var title = document.createElement('strong');
            title.textContent = g.name;
            var meta = document.createElement('div');
            meta.textContent = g.city + ' · ' + page.labels[g.d];
            var link = document.createElement('a');
            link.href = g.url;
            link.rel = 'noopener';
            link.textContent = s.mapPopupWebsite;
            popup.appendChild(title);
            popup.appendChild(meta);
            popup.appendChild(link);
            markers[g.id] = window.L.marker([g.lat, g.lng], { icon: icon, title: g.name, alt: g.name }).bindPopup(popup).addTo(map);
        });
    }

    function normalize(text) {
        return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    }

    function render() {
        var q = normalize(input ? input.value.trim() : '');
        var shown = 0;
        cards.forEach(function (card) {
            var d = card.getAttribute('data-discipline');
            var match = (discipline === 'all' || d === discipline) && (!q || normalize(card.getAttribute('data-search')).indexOf(q) !== -1);
            card.hidden = !match;
            if (match) shown++;
            var marker = markers[card.getAttribute('data-id')];
            if (marker && map) {
                if (match && !map.hasLayer(marker)) marker.addTo(map);
                if (!match && map.hasLayer(marker)) map.removeLayer(marker);
            }
        });
        regions.forEach(function (region) {
            region.hidden = !region.querySelector('.gym-card:not([hidden])');
        });
        if (countEl) countEl.textContent = window.BL.format(page.countLabel, { n: shown });
        empty.hidden = shown !== 0;
        return shown;
    }

    Array.prototype.forEach.call(chips, function (chip) {
        chip.addEventListener('click', function () {
            discipline = chip.getAttribute('data-discipline');
            Array.prototype.forEach.call(chips, function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
            render();
            window.BL.track('Filter', { category: discipline, lang: page.lang, page: 'gyms' });
        });
    });

    var timer = null;
    if (input) {
        input.addEventListener('input', function () {
            var shown = render();
            clearTimeout(timer);
            if (input.value.trim().length >= 2) {
                timer = setTimeout(function () {
                    window.BL.track('Search', { page: 'gyms', lang: page.lang, results: shown > 0 ? 'some' : 'none' });
                }, 1200);
            }
        });
    }

    try {
        initMap();
    } catch (e) {
        var holder = document.getElementById('gymMap');
        if (holder) holder.textContent = s.mapUnavailable;
    }
    render();
})();
