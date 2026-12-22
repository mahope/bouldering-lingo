// ===== Climbing gyms: world overview, country and city pages =====
// Map: Leaflet + markercluster (vendored, loaded with SRI after the page), OpenStreetMap tiles, no API key.
// The gym list itself is server-rendered; this script filters it, draws the map and finds gyms near you.
// "Near me" uses the browser's geolocation and computes distances locally: the position is never stored or sent,
// and analytics only get a fixed result value (found, none, failed, denied).
(function () {
    'use strict';

    var page = window.BL && window.BL.page;
    if (!page || !page.mode) return;
    var s = page.strings;
    var words = page.words;
    var map = null;
    var cluster = null;
    var markers = {};

    // ---------- helpers ----------

    function normalize(text) {
        return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    }

    function each(list, fn) {
        Array.prototype.forEach.call(list, fn);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function link(href, text, rel) {
        var a = el('a', null, text);
        a.href = href;
        a.rel = rel || 'noopener';
        return a;
    }

    function distanceKm(a, b) {
        var R = 6371;
        var toRad = Math.PI / 180;
        var dLat = (b.lat - a.lat) * toRad;
        var dLng = (b.lng - a.lng) * toRad;
        var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.pow(Math.sin(dLng / 2), 2);
        return 2 * R * Math.asin(Math.sqrt(h));
    }

    function directionsUrl(g) {
        return 'https://www.openstreetmap.org/directions?to=' + g.lat + '%2C' + g.lng;
    }

    function reportUrl(g) {
        return 'https://www.openstreetmap.org/note/new?lat=' + g.lat + '&lon=' + g.lng + '#map=19/' + g.lat + '/' + g.lng;
    }

    function featureToGym(f) {
        var p = f.properties;
        return { id: f.id, name: p.name, city: p.city, type: p.type, website: p.website, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
    }

    function countText(n) {
        return n === 1 ? window.BL.format(words.countLabelOne, { n: n }) : window.BL.format(words.countLabel, { n: n });
    }

    function matchesDiscipline(type, discipline) {
        if (discipline === 'all') return true;
        return type === discipline || type === 'both';
    }

    // ---------- map loading ----------

    function addCss(asset) {
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = asset.url;
        css.integrity = asset.sri;
        document.head.appendChild(css);
    }

    function addScript(asset, done, failed) {
        var js = document.createElement('script');
        js.src = asset.url;
        js.integrity = asset.sri;
        js.onload = done;
        js.onerror = failed;
        document.head.appendChild(js);
    }

    function mapFailed() {
        var holder = document.getElementById('gymMap');
        if (!holder) return;
        holder.textContent = '';
        holder.appendChild(el('p', 'map-loading', s.mapUnavailable));
    }

    function loadLeaflet(withCluster, done) {
        if (!document.getElementById('gymMap')) return;
        addCss(page.map.css);
        if (withCluster) addCss(page.map.clusterCss);
        addScript(page.map.js, function () {
            if (!withCluster) return safely(done);
            addScript(page.map.clusterJs, function () { safely(done); }, mapFailed);
        }, mapFailed);
    }

    function safely(fn) {
        try {
            fn();
        } catch (e) {
            mapFailed();
        }
    }

    function createMap() {
        var holder = document.getElementById('gymMap');
        holder.textContent = '';
        map = window.L.map(holder, { scrollWheelZoom: false, worldCopyJump: true });
        window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            detectRetina: true,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        return map;
    }

    function gymPopup(g) {
        var box = el('div');
        box.appendChild(el('strong', null, g.name));
        box.appendChild(el('div', null, (g.city ? g.city + ' · ' : '') + page.labels[g.type]));
        var links = el('div', 'popup-links');
        links.appendChild(link(g.website, words.website));
        links.appendChild(link(directionsUrl(g), words.directions));
        links.appendChild(link(reportUrl(g), words.reportError, 'noopener nofollow'));
        box.appendChild(links);
        return box;
    }

    function gymMarker(g) {
        var icon = window.L.divIcon({ className: 'gym-marker gym-marker-' + g.type, html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 13] });
        // The popup is built when it opens: a country can have hundreds of gyms.
        // Markers stay out of the tab order: the list on the page has the same links and is easier to use.
        return window.L.marker([g.lat, g.lng], { icon: icon, title: g.name, alt: g.name, keyboard: false }).bindPopup(function () { return gymPopup(g); });
    }

    function clusterIcon(group) {
        var n = group.getChildCount();
        var size = n < 10 ? 34 : n < 100 ? 42 : 50;
        return window.L.divIcon({ className: 'gym-cluster', html: '<span>' + n + '</span>', iconSize: [size, size] });
    }

    // ---------- country and city pages ----------

    function initGymList() {
        var cards = document.querySelectorAll('.gym-card');
        var regions = document.querySelectorAll('#gymList .gym-region');
        var input = document.getElementById('gymSearch');
        var chips = document.querySelectorAll('.chip[data-discipline]');
        var countEl = document.getElementById('gymCount');
        var empty = document.getElementById('gymEmpty');
        var discipline = 'all';

        function render() {
            var q = normalize(input ? input.value.trim() : '');
            var shown = 0;
            var visible = [];
            each(cards, function (card) {
                var match = matchesDiscipline(card.getAttribute('data-discipline'), discipline) && (!q || normalize(card.getAttribute('data-search')).indexOf(q) !== -1);
                card.hidden = !match;
                if (match) {
                    shown++;
                    if (markers[card.getAttribute('data-id')]) visible.push(markers[card.getAttribute('data-id')]);
                }
            });
            each(regions, function (region) {
                region.hidden = !region.querySelector('.gym-card:not([hidden])');
            });
            if (cluster) {
                cluster.clearLayers();
                cluster.addLayers(visible);
            }
            if (countEl) countEl.textContent = countText(shown);
            if (empty) empty.hidden = shown !== 0;
            return shown;
        }

        each(chips, function (chip) {
            chip.addEventListener('click', function () {
                discipline = chip.getAttribute('data-discipline');
                each(chips, function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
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

        function startMap() {
            loadLeaflet(true, function () {
                fetch(page.geo).then(function (r) {
                    if (!r.ok) throw new Error('geojson ' + r.status);
                    return r.json();
                }).then(function (data) {
                    var only = page.ids ? new Set(page.ids) : null;
                    var gyms = data.features.map(featureToGym).filter(function (g) { return !only || only.has(g.id); });
                    createMap();
                    cluster = window.L.markerClusterGroup({ showCoverageOnHover: false, chunkedLoading: true, maxClusterRadius: 70, iconCreateFunction: clusterIcon });
                    gyms.forEach(function (g) { markers[g.id] = gymMarker(g); });
                    map.addLayer(cluster);
                    if (page.bbox) map.fitBounds([[page.bbox[1], page.bbox[0]], [page.bbox[3], page.bbox[2]]], { padding: [20, 20], maxZoom: 12 });
                    else map.fitBounds(gyms.map(function (g) { return [g.lat, g.lng]; }), { padding: [30, 30], maxZoom: 14 });
                    render();
                }).catch(mapFailed);
            });
        }

        render();
        if (document.readyState === 'complete') startMap();
        else window.addEventListener('load', startMap);
    }

    // ---------- world page ----------

    function initWorld() {
        var input = document.getElementById('placeSearch');
        var items = document.querySelectorAll('#placeList .place-item');
        var sections = document.querySelectorAll('#placeList .gym-region');
        var empty = document.getElementById('placeEmpty');
        var timer = null;

        function renderSearch() {
            var q = normalize(input.value.trim());
            var shown = 0;
            each(items, function (item) {
                var match = !q || normalize(item.getAttribute('data-search')).indexOf(q) !== -1;
                item.hidden = !match;
                if (match) shown++;
            });
            each(sections, function (section) {
                section.hidden = !section.querySelector('.place-item:not([hidden])');
            });
            empty.hidden = shown !== 0;
            return shown;
        }

        if (input) {
            input.addEventListener('input', function () {
                var shown = renderSearch();
                clearTimeout(timer);
                if (input.value.trim().length >= 2) {
                    timer = setTimeout(function () {
                        window.BL.track('Search', { page: 'gyms', lang: page.lang, results: shown > 0 ? 'some' : 'none' });
                    }, 1200);
                }
            });
        }

        function countryMarker(c) {
            var size = c.n < 10 ? 34 : c.n < 100 ? 42 : 50;
            var icon = window.L.divIcon({ className: 'gym-cluster', html: '<span>' + c.n + '</span>', iconSize: [size, size] });
            var box = el('div');
            box.appendChild(el('strong', null, c.name));
            box.appendChild(el('div', null, countText(c.n)));
            box.appendChild(link(c.url, c.name, 'noopener'));
            return window.L.marker([c.lat, c.lng], { icon: icon, title: c.name, alt: c.name, keyboard: false, gyms: c.n }).bindPopup(box);
        }

        // Neighbouring countries overlap at world zoom: cluster them and show the sum of their gyms.
        function countryClusterIcon(group) {
            var n = group.getAllChildMarkers().reduce(function (sum, m) { return sum + (m.options.gyms || 0); }, 0);
            var size = n < 100 ? 42 : 50;
            return window.L.divIcon({ className: 'gym-cluster', html: '<span>' + n + '</span>', iconSize: [size, size] });
        }

        function startMap() {
            loadLeaflet(true, function () {
                createMap().setView([30, 10], 2);
                var group = window.L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 40, iconCreateFunction: countryClusterIcon });
                group.addLayers(page.countries.map(countryMarker));
                map.addLayer(group);
            });
        }

        // ----- near me -----
        var button = document.getElementById('nearMe');
        var status = document.getElementById('nearStatus');
        var results = document.getElementById('nearResults');
        var list = document.getElementById('nearList');
        var nearLayer = null;

        // Shortest distance from a position to a country's bounding box [west, south, east, north].
        function distanceToBox(pos, box) {
            var toRad = Math.PI / 180;
            function clamp(lat) { return Math.min(box[3], Math.max(box[1], lat)); }
            if (pos.lng >= box[0] && pos.lng <= box[2]) return distanceKm(pos, { lat: clamp(pos.lat), lng: pos.lng });
            // Outside: the nearest point is on the west or east edge. On a meridian it lies at tan(lat) = tan(pos.lat) / cos(dLng),
            // a little further from the equator than the position itself.
            return Math.min.apply(null, [box[0], box[2]].map(function (lng) {
                var cos = Math.cos((lng - pos.lng) * toRad);
                var nearest = cos > 0 ? Math.atan(Math.tan(pos.lat * toRad) / cos) / toRad : (pos.lat < 0 ? -90 : 90);
                return distanceKm(pos, { lat: clamp(nearest), lng: lng });
            }));
        }

        // The countries that can have a gym within page.nearKm.
        function candidates(pos) {
            return page.countries.filter(function (c) { return distanceToBox(pos, c.bbox) <= page.nearKm; });
        }

        function resetNear() {
            list.textContent = '';
            results.hidden = true;
            if (nearLayer) map.removeLayer(nearLayer);
            nearLayer = null;
        }

        function showNear(pos, gyms) {
            var near = gyms.map(function (g) { return { g: g, d: distanceKm(pos, g) }; })
                .filter(function (x) { return x.d <= page.nearKm; })
                .sort(function (a, b) { return a.d - b.d; })
                .slice(0, 10);
            if (!near.length) {
                status.textContent = window.BL.format(words.nearMeNone, { km: page.nearKm });
                window.BL.track('NearMe', { result: 'none', lang: page.lang });
                return;
            }
            var nf = new Intl.NumberFormat(page.lang, { maximumFractionDigits: 1 });
            near.forEach(function (x) {
                var li = el('li', 'gym-card');
                var h = el('h3');
                h.appendChild(link(x.g.website, x.g.name));
                li.appendChild(h);
                li.appendChild(el('p', 'muted small', [x.g.city, window.BL.format(words.km, { km: nf.format(x.d) })].filter(Boolean).join(' · ')));
                var tags = el('p', 'gym-tags');
                tags.appendChild(el('span', 'badge badge-' + x.g.type, page.labels[x.g.type]));
                li.appendChild(tags);
                var links = el('p', 'gym-links small');
                links.appendChild(link(directionsUrl(x.g), words.directions));
                links.appendChild(document.createTextNode(' '));
                links.appendChild(link(reportUrl(x.g), words.reportError, 'noopener nofollow'));
                li.appendChild(links);
                list.appendChild(li);
            });
            status.textContent = '';
            results.hidden = false;
            if (map) {
                // Fits the gyms only, not the position: the tile requests must not be centred on where the visitor is.
                nearLayer = window.L.layerGroup(near.map(function (x) { return gymMarker(x.g); })).addTo(map);
                map.fitBounds(near.map(function (x) { return [x.g.lat, x.g.lng]; }), { padding: [30, 30], maxZoom: 13 });
            }
            window.BL.track('NearMe', { result: 'found', lang: page.lang });
        }

        if (button) {
            if (!('geolocation' in navigator)) button.hidden = true;
            var search = 0; // only the newest click may write to the page
            button.addEventListener('click', function () {
                var current = ++search;
                resetNear();
                status.textContent = words.nearMeLoading;
                navigator.geolocation.getCurrentPosition(function (p) {
                    var pos = { lat: p.coords.latitude, lng: p.coords.longitude };
                    Promise.all(candidates(pos).map(function (c) {
                        return fetch(c.geo).then(function (r) {
                            if (!r.ok) throw new Error('geojson ' + r.status);
                            return r.json();
                        });
                    })).then(function (files) {
                        if (current !== search) return;
                        var gyms = [];
                        files.forEach(function (f) { gyms = gyms.concat(f.features.map(featureToGym)); });
                        showNear(pos, gyms);
                    }).catch(function () {
                        if (current !== search) return;
                        resetNear();
                        status.textContent = words.nearMeFailed;
                        window.BL.track('NearMe', { result: 'failed', lang: page.lang });
                    });
                }, function () {
                    if (current !== search) return;
                    status.textContent = words.nearMeDenied;
                    window.BL.track('NearMe', { result: 'denied', lang: page.lang });
                }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
            });
        }

        if (document.readyState === 'complete') startMap();
        else window.addEventListener('load', startMap);
    }

    if (page.mode === 'world') initWorld();
    else initGymList();
})();
