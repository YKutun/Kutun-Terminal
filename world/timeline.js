// Timeline view inside World Monitor. Forecasts are editable. Official dates are not.
(function (root) {
    'use strict';
    var Core = root.KutunTimelineCore;
    var Analogues = root.KutunAnalogues;
    if (!Core) return;

    var LANE_NAMES = { 'monetary-policy': 'Monetary policy', 'elections-policy': 'Elections and policy', geopolitical: 'Geopolitics', 'supply-demand': 'Supply and demand', 'company-catalyst': 'Company catalysts' };
    var catalog = [];
    var filterInstrument = '';
    var horizonMonths = 24;
    var query = '';
    var selected = '';

    function el(doc, tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function show(instrumentId) {
        filterInstrument = instrumentId || '';
        var button = document.getElementById('world-mode-timeline');
        if (button) button.click();
    }

    function mount(doc) {
        var host = doc.getElementById('world-timeline');
        if (!host || !Core) return;
        var storage = root.localStorage;

        function paint() {
            var loaded = Core.readBook(storage);
            while (host.firstChild) host.removeChild(host.firstChild);
            host.appendChild(el(doc, 'h2', '', 'Future events'));
            host.appendChild(el(doc, 'p', 'thesis-note', 'Time runs left to right. The date control changes only your expected timing and keeps the previous window as a revision. Official dates and sources stay. A missing market-consensus date stays "not established". This is not a forecast of a return.'));
            var bar = el(doc, 'div', 'thesis-actions');
            var search = doc.createElement('input');
            search.className = 'thesis-field';
            search.placeholder = 'Search';
            search.value = query;
            search.setAttribute('aria-label', 'Search events');
            search.addEventListener('input', function () { query = search.value; paint(); });
            var horizon = doc.createElement('select');
            horizon.className = 'thesis-field';
            horizon.setAttribute('aria-label', 'Horizon months');
            [12, 24, 36].forEach(function (m) {
                var o = doc.createElement('option');
                o.value = String(m);
                o.textContent = m + ' months';
                horizon.appendChild(o);
            });
            horizon.value = String(horizonMonths);
            horizon.addEventListener('change', function () { horizonMonths = parseInt(horizon.value, 10); paint(); });
            var add = el(doc, 'button', 'thesis-btn primary', 'Add Tenaz research catalysts');
            add.type = 'button';
            add.addEventListener('click', function () {
                var again = Core.readBook(storage);
                if (!again.ok) return;
                var step = Core.addEvents(again.book, catalog);
                var written = Core.writeBook(storage, step.book);
                host.setAttribute('data-status', written.ok ? ('Added ' + step.added + '. Repeating does not duplicate.') : written.error);
                paint();
            });
            bar.appendChild(search);
            bar.appendChild(horizon);
            bar.appendChild(add);
            host.appendChild(bar);

            var events = (loaded.ok ? loaded.book.events : []).filter(function (ev) {
                if (filterInstrument && (ev.instruments || []).indexOf(filterInstrument) < 0) return false;
                if (query && (ev.title + ' ' + ev.rationale).toLowerCase().indexOf(query.toLowerCase()) < 0) return false;
                return true;
            });
            var origin = Date.UTC(2026, 11, 16);
            var span = horizonMonths * 30 * 86400000;
            Core.LANES.forEach(function (lane) {
                var laneEvents = events.filter(function (ev) { return ev.lane === lane; });
                var row = el(doc, 'div', 'tl-lane');
                row.appendChild(el(doc, 'h3', '', LANE_NAMES[lane] || lane));
                var track = el(doc, 'div', 'tl-track');
                laneEvents.forEach(function (ev) {
                    var when = ev.expectedStart || ev.officialDate;
                    var card = el(doc, 'button', 'tl-card' + (ev.id === selected ? ' on' : ''), ev.title);
                    card.type = 'button';
                    if (when) {
                        var t = Date.parse(when + 'T00:00:00Z');
                        var x = Math.max(0, Math.min(1, (t - origin) / span));
                        card.style.left = (x * 70) + '%';
                    }
                    card.addEventListener('click', function () { selected = ev.id; paint(); });
                    track.appendChild(card);
                });
                if (!laneEvents.length) track.appendChild(el(doc, 'p', 'thesis-note', 'None in this filter.'));
                row.appendChild(track);
                host.appendChild(row);
            });

            host.appendChild(el(doc, 'h3', '', 'List'));
            var list = el(doc, 'ul', 'tl-list');
            events.forEach(function (ev) {
                var item = el(doc, 'li', '', ev.title + ' · ' + ev.type + ' · official ' + (ev.officialDate || 'not established') + ' · expected ' + (ev.expectedStart || 'not set'));
                list.appendChild(item);
            });
            host.appendChild(list);

            var current = events.filter(function (ev) { return ev.id === selected; })[0];
            if (!current) return;
            var detail = el(doc, 'section', 'tl-detail');
            detail.appendChild(el(doc, 'h3', '', current.title));
            detail.appendChild(el(doc, 'p', '', current.rationale));
            detail.appendChild(el(doc, 'p', 'thesis-note', 'Market-consensus date: ' + (current.marketDate || 'not established') + '. Evidence cutoff ' + (current.evidenceCutoff || 'not recorded') + '. Revisions kept: ' + (current.revisions || []).length + '.'));
            (current.links || []).forEach(function (link) {
                detail.appendChild(el(doc, 'p', '', link.mechanism + ' Metric: ' + link.metric + '. Lag: ' + link.lag + '. Invalidation: ' + link.invalidation + '. ' + link.modeled + '.'));
            });
            if (current.type !== 'observed') {
                var date = doc.createElement('input');
                date.type = 'date';
                date.value = current.expectedStart || '';
                date.setAttribute('aria-label', 'Expected date');
                var save = el(doc, 'button', 'thesis-btn', 'Save expected date');
                save.type = 'button';
                save.addEventListener('click', function () {
                    var again = Core.readBook(storage);
                    var idx = again.book.events.findIndex(function (ev) { return ev.id === current.id; });
                    var moved = Core.moveForecast(again.book.events[idx], date.value, date.value, 'Expected timing updated from the timeline.', new Date().toISOString());
                    if (!moved.ok) return;
                    again.book.events[idx] = moved.event;
                    Core.writeBook(storage, again.book);
                    paint();
                });
                detail.appendChild(date);
                detail.appendChild(save);
            }
            if (current.modelOps && current.modelOps.length) {
                detail.appendChild(el(doc, 'p', 'thesis-note', 'Proposed model change, not applied to Base: ' + current.modelOps.map(function (op) { return op.label; }).join(' ')));
                var copy = el(doc, 'button', 'thesis-btn', 'Save as a new scenario copy');
                copy.type = 'button';
                copy.addEventListener('click', function () {
                    var raw = storage.getItem('kutun.valuation.v1');
                    if (!raw) { detail.appendChild(el(doc, 'p', 'thesis-bad', 'No valuation store to copy. Base was not changed.')); return; }
                    var docu;
                    try { docu = JSON.parse(raw); } catch (e) { return; }
                    var result = Core.scenarioCopy(docu, { id: current.scenarioId, label: current.title, ops: current.modelOps, note: 'Timeline preview. Base was not edited.' });
                    if (!result.ok) return;
                    storage.setItem('kutun.valuation.v1', JSON.stringify(result.doc));
                    detail.appendChild(el(doc, 'p', 'thesis-ok', result.already ? 'That scenario copy already exists. Base was not edited.' : 'Scenario copy saved. Base was not edited. Reload Valuation to see it.'));
                });
                detail.appendChild(copy);
            }
            var impact = el(doc, 'button', 'thesis-btn', 'Open impact map');
            impact.type = 'button';
            impact.addEventListener('click', function () {
                var button = doc.getElementById('world-mode-impact');
                if (button) button.click();
            });
            detail.appendChild(impact);
            var thesis = el(doc, 'button', 'thesis-btn', 'Open thesis');
            thesis.type = 'button';
            thesis.addEventListener('click', function () {
                var id = (current.thesisIds || [])[0];
                if (id && root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved(id);
                if (typeof root.switchTab === 'function') root.switchTab('research');
            });
            detail.appendChild(thesis);
            detail.appendChild(el(doc, 'h3', '', 'Historical analogues'));
            detail.appendChild(el(doc, 'p', 'thesis-note', 'Pick a past date in the macro archive and a series you already have. The result is a description of that window, not a forecast. Other events in the same window are not removed.'));
            var past = doc.createElement('input');
            past.type = 'date';
            past.value = '2022-02-24';
            past.setAttribute('aria-label', 'Analogue date');
            var run = el(doc, 'button', 'thesis-btn', 'Describe analogue window');
            run.type = 'button';
            run.addEventListener('click', function () {
                var series = [];
                var eq = root.KutunSavedEquities && root.KutunSavedEquities['TNZ.TO'];
                var prices = eq && eq.historical_prices;
                if (prices) Object.keys(prices).sort().forEach(function (d) { if (typeof prices[d] === 'number') series.push({ date: d, price: prices[d] }); });
                var result = Analogues.windowReturn(series, past.value, '1M');
                detail.appendChild(el(doc, 'p', '', result.ok ? ('TNZ.TO raw 1M window ' + (result.rawReturn * 100).toFixed(2) + '% from ' + result.baseline.date + ' to ' + result.end.date + '. ' + result.volatilityNote + ' ' + result.convention) : ('TNZ.TO 1M window unavailable: ' + result.reason + '. Missing prices are not shown as zero.')));
            });
            detail.appendChild(past);
            detail.appendChild(run);
            var packet = el(doc, 'button', 'thesis-btn', 'Copy research packet');
            packet.type = 'button';
            packet.addEventListener('click', function () {
                var text = Core.researchPacket({ question: current.title, events: [current], analogues: ['See the analogue control. Descriptive only.'], includePrivate: false });
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
                detail.appendChild(el(doc, 'textarea', 'thesis-field', text));
            });
            detail.appendChild(packet);
            host.appendChild(detail);
        }

        fetch('world/tenaz-catalysts.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : { events: [] }; }).then(function (data) {
            catalog = data.events || [];
            paint();
        }).catch(function () { paint(); });

        var button = doc.getElementById('world-mode-timeline');
        if (button) button.addEventListener('click', function () {
            doc.getElementById('world-timeline').hidden = false;
            var body = doc.querySelector('#world .world-body');
            if (body) body.hidden = true;
            paint();
        });
        ['world-mode-geo', 'world-mode-impact'].forEach(function (id) {
            var b = doc.getElementById(id);
            if (!b) return;
            b.addEventListener('click', function () {
                host.hidden = true;
                var body = doc.querySelector('#world .world-body');
                if (body) body.hidden = false;
            });
        });
    }

    root.KutunTimeline = { show: show, mount: mount };
    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', function () { mount(document); });
})(typeof window !== 'undefined' ? window : globalThis);
