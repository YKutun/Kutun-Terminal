// News map for Macro & Geopolitics. Reads the same live_news.json snapshot as the news lists.
// Markers use locations written by news_places.py during py refresh_daily.py. This view does not invent places.
(function (root) {
    'use strict';

    var WINDOWS = [{ id: '8h', label: '8 hours', hours: 8 }, { id: '24h', label: '24 hours', hours: 24 }, { id: '7d', label: '7 days', hours: 168 }];
    var state = { window: '24h', doc: null, error: '', selected: '' };
    var map = null;
    var mapReady = false;
    var docRef = null;

    function el(tag, cls, text) {
        var n = docRef.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }
    function safeUrl(value) {
        try {
            var u = new URL(String(value));
            return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
        } catch (e) { return ''; }
    }
    function hours() {
        return (WINDOWS.filter(function (w) { return w.id === state.window; })[0] || WINDOWS[1]).hours;
    }
    function inWindow(item, now) {
        var t = Date.parse(item.published_at);
        return isFinite(t) && t >= now - hours() * 3600000 && t <= now + 600000;
    }
    function stories(now) {
        return ((state.doc && state.doc.items) || []).filter(function (item) { return inWindow(item, now); });
    }
    function located(item) {
        var loc = item.location || {};
        return loc.status === 'located' && loc.country && isFinite(loc.lon) && isFinite(loc.lat);
    }

    function statusText(now) {
        var doc = state.doc;
        if (state.error || !doc) return { tone: 'bad', text: 'News snapshot unavailable' + (state.error ? ' (' + state.error + ')' : '') + '. Run py refresh_daily.py.' };
        var when = doc.lastSuccess || doc.fetchedAt || '';
        var label = 'Refreshed news snapshot';
        if (when) label += ' · last successful refresh ' + when.replace('T', ' ').replace('Z', ' UTC');
        label += '. Not a live stream.';
        if (doc.status === 'failed') return { tone: 'bad', text: 'Last news refresh failed. Showing the saved snapshot. ' + label };
        if (when && now - Date.parse(when) > 36 * 3600000) return { tone: 'warn', text: 'Snapshot is stale. ' + label };
        var failed = (doc.providers || []).filter(function (p) { return p.status === 'failed'; }).length;
        if (failed) return { tone: 'warn', text: failed + ' source' + (failed === 1 ? '' : 's') + ' failed. ' + label };
        return { tone: 'ok', text: label };
    }

    function groups(now) {
        var by = {};
        stories(now).forEach(function (item) {
            if (!located(item)) return;
            var key = item.location.country;
            if (!by[key]) by[key] = { country: key, lon: item.location.lon, lat: item.location.lat, items: [] };
            by[key].items.push(item);
        });
        return Object.keys(by).map(function (k) { return by[k]; });
    }

    function featureCollection(now) {
        return {
            type: 'FeatureCollection',
            features: groups(now).map(function (g) {
                return { type: 'Feature', properties: { country: g.country, count: g.items.length }, geometry: { type: 'Point', coordinates: [g.lon, g.lat] } };
            })
        };
    }

    function storyNode(item) {
        var box = el('article', 'nw-item');
        var imp = item.importance || { tier: 'Low', score: 0, reasons: [] };
        var tag = el('span', 'nw-tier ' + String(imp.tier || 'low').toLowerCase(), imp.tier || 'Low');
        tag.title = 'Score ' + (imp.score || 0);
        box.appendChild(tag);
        var main = el('div', 'nw-main');
        var url = safeUrl(item.link);
        var title = el(url ? 'a' : 'span', 'nw-title', item.headline);
        if (url) { title.href = url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
        main.appendChild(title);
        var loc = item.location || {};
        var place = loc.status === 'located' ? (loc.places || []).join(', ') : (loc.reason || loc.status || 'unlocated');
        main.appendChild(el('div', 'nw-meta', item.publisher + ' · ' + String(item.published_at || '').replace('T', ' ').replace('Z', ' UTC') + ' · ' + place));
        box.appendChild(main);
        return box;
    }

    function paintSide(now) {
        var list = docRef.getElementById('world-scenario-list');
        var brief = docRef.getElementById('world-brief');
        if (!list || !brief) return;
        clear(list);
        clear(brief);
        var rows = stories(now);
        var off = rows.filter(function (item) { return !located(item); });
        list.appendChild(el('p', 'world-note', rows.length + ' stories in this window. ' + (rows.length - off.length) + ' have one event location.'));
        var side = el('div', 'nm-off');
        [['ambiguous', 'Ambiguous location'], ['mentioned', 'Country mentioned, not the event site'], ['unlocated', 'No place named']].forEach(function (pair) {
            var items = off.filter(function (item) { return ((item.location || {}).status || 'unlocated') === pair[0]; });
            var fold = el('details', 'world-fold');
            fold.open = pair[0] !== 'unlocated';
            fold.appendChild(el('summary', '', pair[1] + ' · ' + items.length));
            var body = el('div', 'world-fold-body');
            if (!items.length) body.appendChild(el('p', 'world-note', 'None in this window.'));
            items.forEach(function (item) { body.appendChild(storyNode(item)); });
            fold.appendChild(body);
            side.appendChild(fold);
        });
        list.appendChild(side);

        if (!state.selected) {
            brief.appendChild(el('p', 'world-note', 'Select a marker or a country to see its stories.'));
            return;
        }
        var group = groups(now).filter(function (g) { return g.country === state.selected; })[0];
        brief.appendChild(el('h2', '', state.selected));
        if (!group) {
            brief.appendChild(el('p', 'world-note', 'No located story for this country in the selected window.'));
            return;
        }
        brief.appendChild(el('p', 'world-note', group.items.length + ' stor' + (group.items.length === 1 ? 'y' : 'ies') + '. Marker is the country centroid, not a street address.'));
        group.items.forEach(function (item) { brief.appendChild(storyNode(item)); });
    }

    function paint(now) {
        now = now || Date.now();
        var bar = docRef.getElementById('world-news-bar');
        if (bar) {
            clear(bar);
            WINDOWS.forEach(function (w) {
                var b = el('button', 'world-btn' + (w.id === state.window ? ' on' : ''), w.label);
                b.type = 'button';
                b.addEventListener('click', function () { state.window = w.id; paint(); });
                bar.appendChild(b);
            });
            var line = statusText(now);
            bar.appendChild(el('span', 'nw-status ' + line.tone, line.text));
        }
        paintSide(now);
        if (map && mapReady && map.getSource('news-places')) map.getSource('news-places').setData(featureCollection(now));
    }

    function selectCountry(name) {
        state.selected = name || '';
        paint();
    }

    function initMap() {
        if (map || !docRef || !root.maplibregl) return;
        map = new root.maplibregl.Map({
            container: 'world-map',
            style: { version: 8, sources: {}, layers: [{ id: 'ocean', type: 'background', paint: { 'background-color': '#070b10' } }] },
            center: [20, 24],
            zoom: 1.3,
            attributionControl: true
        });
        map.addControl(new root.maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        map.on('load', function () {
            fetch('world/ne_110m_admin_0_countries.geojson').then(function (res) { return res.json(); }).then(function (geo) {
                map.addSource('countries', { type: 'geojson', data: geo });
                map.addLayer({ id: 'countries-fill', type: 'fill', source: 'countries', paint: { 'fill-color': '#2c3138', 'fill-opacity': 0.95 } });
                map.addLayer({ id: 'countries-line', type: 'line', source: 'countries', paint: { 'line-color': '#3d4650', 'line-width': 0.6 } });
                map.addSource('news-places', { type: 'geojson', data: featureCollection(Date.now()) });
                map.addLayer({
                    id: 'news-places', type: 'circle', source: 'news-places',
                    paint: {
                        'circle-radius': ['min', 16, ['+', 5, ['*', 1.4, ['get', 'count']]]],
                        'circle-color': '#ffb800',
                        'circle-stroke-width': 1,
                        'circle-stroke-color': '#071016'
                    }
                });
                map.on('click', 'news-places', function (ev) {
                    var f = ev.features && ev.features[0];
                    if (f) selectCountry(f.properties.country);
                });
                map.on('click', 'countries-fill', function (ev) {
                    var f = ev.features && ev.features[0];
                    if (f) selectCountry(f.properties.ADMIN || f.properties.NAME);
                });
                mapReady = true;
                paint();
            }).catch(function () {
                var status = docRef.getElementById('world-map-status');
                if (status) status.textContent = 'Country shapes failed to load. The story lists still work.';
            });
        });
    }

    function load() {
        return fetch('live_news.json', { cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(function (doc) {
            state.doc = doc && !Array.isArray(doc) ? doc : null;
            state.error = state.doc ? '' : 'unexpected news file';
            paint();
        }).catch(function (err) {
            state.error = err.message || 'could not be read';
            paint();
        });
    }

    function destroy() {
        if (map) { map.remove(); map = null; mapReady = false; }
    }

    function mount(documentRef) {
        docRef = documentRef;
        if (!docRef.getElementById('world-news-bar')) return;
        ['world-proj-globe', 'world-proj-flat'].forEach(function (id) {
            var b = docRef.getElementById(id);
            if (!b) return;
            b.addEventListener('click', function () {
                if (!map || docRef.getElementById('world').classList.contains('mode-research')) return;
                try { map.setProjection({ type: id === 'world-proj-flat' ? 'mercator' : 'globe' }); } catch (e) { /* older builds accept a string */ try { map.setProjection(id === 'world-proj-flat' ? 'mercator' : 'globe'); } catch (e2) { /* leave the current projection */ } }
            });
        });
        var research = docRef.getElementById('world-open-research');
        if (research) research.addEventListener('click', function () {
            if (docRef.getElementById('world').classList.contains('mode-research')) destroy();
        });
        load();
    }

    function onTabShown() {
        if (!docRef) return;
        initMap();
        if (map) map.resize();
        load();
    }

    root.KutunNewsMap = { mount: mount, onTabShown: onTabShown, state: state, selectCountry: selectCountry };
})(typeof window !== 'undefined' ? window : globalThis);
