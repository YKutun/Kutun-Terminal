// Macro scenarios view. Case files are edited in the project, not from this screen.
(function (root) {
    'use strict';

    var state = { cases: [], current: null, branch: null, versionId: null };

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function read(url) {
        return fetch(url, { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; });
    }

    function pct(x) { return Math.round(x * 100) + '%'; }

    function show() {
        var world = document.getElementById('world');
        var panel = document.getElementById('world-scenarios');
        if (!world || !panel) return;
        world.classList.add('mode-scenarios');
        world.classList.remove('mode-impact', 'mode-timeline');
        panel.hidden = false;
        var stage = document.getElementById('world-stage');
        var impact = document.getElementById('world-impact');
        var timeline = document.getElementById('world-timeline');
        if (stage) stage.hidden = true;
        if (impact) impact.hidden = true;
        if (timeline) timeline.hidden = true;
        if (typeof root.ensureReferenceData === 'function') root.ensureReferenceData();
        load();
        var tries = 0;
        var wait = setInterval(function () {
            tries += 1;
            if ((typeof referenceData !== 'undefined' && referenceData['S&P 500']) || tries > 40) {
                clearInterval(wait);
                paint();
            }
        }, 100);
    }

    function hide() {
        var world = document.getElementById('world');
        var panel = document.getElementById('world-scenarios');
        if (world) world.classList.remove('mode-scenarios');
        if (panel) panel.hidden = true;
        var stage = document.getElementById('world-stage');
        if (stage) stage.hidden = false;
    }

    function load() {
        read('world/cases/index.json').then(function (index) {
            var files = index && index.cases || [];
            return Promise.all(files.map(function (c) { return read(c.file); })).then(function (docs) {
                state.cases = docs.filter(Boolean);
                if (!state.current && state.cases[0]) state.current = state.cases[0].id;
                paint();
            });
        });
    }

    function paint() {
        var host = document.getElementById('world-scenarios');
        if (!host) return;
        host.textContent = '';
        var doc = state.cases.filter(function (c) { return c.id === state.current; })[0] || state.cases[0];
        if (!doc) { host.appendChild(el('p', 'world-note', 'No scenario case file is available.')); return; }
        var S = root.KutunScenario;
        var kept = S.preserveVersions(doc);
        var version = (doc.versions || []).filter(function (v) { return v.id === (state.versionId || doc.currentVersion); })[0] || S.currentVersion(doc);
        var head = el('header', 'sc-head');
        head.appendChild(el('h2', '', version.eventName));
        head.appendChild(el('p', 'world-note', version.eventDate + (version.eventTime ? ' · ' + version.eventTime : '') + ' · reviewed ' + version.lastReviewed));
        host.appendChild(head);
        if (!kept.ok) host.appendChild(el('p', 'pf-alert', kept.reason));
        var probs = S.validateProbabilities(version.branches);
        if (!probs.ok) host.appendChild(el('p', 'pf-alert', probs.reason));

        var tree = el('div', 'sc-tree');
        var rootNode = el('button', 'sc-node sc-root', 'Event');
        rootNode.type = 'button';
        tree.appendChild(rootNode);
        (version.branches || []).forEach(function (b) {
            var btn = el('button', 'sc-node' + (state.branch === b.id ? ' on' : ''), b.name + ' · ' + pct(b.probability));
            btn.type = 'button';
            btn.addEventListener('click', function () { state.branch = b.id; paint(); });
            tree.appendChild(btn);
        });
        host.appendChild(tree);
        host.appendChild(el('p', 'world-note', version.probabilityNote));

        var branch = (version.branches || []).filter(function (b) { return b.id === state.branch; })[0];
        var detail = el('section', 'sc-detail');
        if (!branch) {
            detail.appendChild(el('p', '', 'Select a branch to read its assumptions, evidence, mechanism and assets.'));
        } else {
            detail.appendChild(el('h3', '', branch.name));
            detail.appendChild(el('p', '', branch.assumptions));
            detail.appendChild(el('p', '', 'Evidence: ' + branch.evidence));
            detail.appendChild(el('p', '', 'Mechanism: ' + branch.mechanism));
            detail.appendChild(el('p', '', 'Assets: ' + (branch.assets || []).join(', ')));
            detail.appendChild(el('p', 'world-note', 'Raises the estimate if: ' + branch.increaseIf));
            detail.appendChild(el('p', 'world-note', 'Lowers the estimate if: ' + branch.decreaseIf));
        }
        host.appendChild(detail);

        var facts = el('details', 'pf-details');
        facts.appendChild(el('summary', '', 'Observations, sources and versions'));
        (version.verified || []).forEach(function (t) { facts.appendChild(el('p', '', t)); });
        (version.disputed || []).forEach(function (t) { facts.appendChild(el('p', 'world-note', 'Disputed: ' + t)); });
        (version.sources || []).forEach(function (s) {
            var a = el('a', '', s.title);
            a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            facts.appendChild(a);
            facts.appendChild(el('span', 'world-note', ' · ' + s.published));
            facts.appendChild(el('br'));
        });
        facts.appendChild(el('p', 'world-note', 'Versions kept: ' + (doc.versions || []).map(function (v) { return v.id + ' (' + v.savedAt + ')'; }).join(', ')));
        host.appendChild(facts);

        host.appendChild(marketBlock(version));
        host.appendChild(historyBlock(version));
        host.appendChild(exposureBlock(version));
        host.appendChild(allocationBlock(version));
        host.appendChild(catalystBlock(version));
    }

    function marketBlock(version) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', 'Observed market moves'));
        box.appendChild(el('p', 'world-note', 'Saved closes only. These are observations, not scenario forecasts.'));
        var table = el('table', 'k-table');
        var hr = el('tr');
        ['Instrument', 'Baseline', 'Latest', 'Change'].forEach(function (h, i) { hr.appendChild(el('th', i ? 'num' : '', h)); });
        table.appendChild(hr);
        (version.assets || []).forEach(function (name) {
            var series = seriesNamed(name);
            var tr = el('tr');
            tr.appendChild(el('td', '', name));
            if (!series) {
                var miss = el('td', 'muted', 'Not available');
                miss.colSpan = 3;
                tr.appendChild(miss);
                table.appendChild(tr);
                return;
            }
            var align = root.KutunScenario.eventAlignment(version.eventDate, version.firstMarketSession, series.labels);
            var last = lastPoint(series);
            var base = align.ok ? priceOn(series, align.baselineDate) : null;
            tr.appendChild(el('td', 'num', align.ok ? align.baselineDate : '—'));
            tr.appendChild(el('td', 'num', last ? last.date + ' · ' + last.price : '—'));
            var change = base && last && base > 0 ? last.price / base - 1 : null;
            tr.appendChild(el('td', 'num', change == null ? '—' : ((change > 0 ? '+' : change < 0 ? '−' : '') + Math.abs(change * 100).toFixed(2) + '%')));
            table.appendChild(tr);
        });
        box.appendChild(table);
        return box;
    }

    function historyBlock(version) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', 'Historical comparison'));
        box.appendChild(el('p', 'world-note', 'Comparable events from the curated archive. Similar returns would not establish causation.'));
        (version.historical || []).forEach(function (h) {
            var row = el('div', 'sc-hist');
            row.appendChild(el('b', '', h.name + ' · ' + h.date));
            row.appendChild(el('p', '', h.why));
            row.appendChild(el('p', 'world-note', h.differences));
            var ev = (typeof macroEvents !== 'undefined' ? macroEvents : []).filter(function (e) { return e.name === h.name; })[0];
            if (ev) row.appendChild(eventReturns(ev));
            box.appendChild(row);
        });
        var open = el('button', 'world-btn', 'Open historical events');
        open.type = 'button';
        open.addEventListener('click', function () { if (typeof root.showMacroView === 'function') root.showMacroView('events'); });
        box.appendChild(open);
        return box;
    }

    function exposureBlock(version) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', 'Company and portfolio exposure'));
        (version.exposure || []).forEach(function (x) {
            box.appendChild(el('p', '', x.holding + ' · ' + x.kind + ' · ' + x.text));
        });
        var link = el('button', 'world-btn', 'Open portfolio risk');
        link.type = 'button';
        link.addEventListener('click', function () { if (typeof root.switchTab === 'function') root.switchTab('portfolio'); });
        box.appendChild(link);
        return box;
    }

    function allocationBlock(version) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', 'Capital allocation research'));
        var price = latestTenaz();
        box.appendChild(el('p', '', 'Observed TNZ price: ' + (price ? 'CAD ' + price.value.toFixed(2) + ' on ' + price.date : 'not available')));
        var branches = (version.branches || []).map(function (b) { return { id: b.id, name: b.name, probability: b.probability, scenarioReturn: b.scenarioReturn }; });
        var er = root.KutunScenario.expectedReturn(branches);
        box.appendChild(el('p', '', 'Probability-weighted expected return: ' + (er.ok ? (er.value * 100).toFixed(2) + '%' : er.reason)));
        box.appendChild(el('p', 'world-note', 'Expected return is a hypothetical weighted estimate, not a guaranteed result. No trade is recommended.'));
        ((version.allocation && version.allocation.missing) || []).forEach(function (m) { box.appendChild(el('p', 'world-note', m)); });
        return box;
    }

    function catalystBlock(version) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', 'Catalysts'));
        var table = el('table', 'k-table');
        var hr = el('tr');
        ['Event', 'Date', 'Status', 'Supports', 'Weakens'].forEach(function (h) { hr.appendChild(el('th', '', h)); });
        table.appendChild(hr);
        (version.catalysts || []).forEach(function (c) {
            var tr = el('tr');
            tr.appendChild(el('td', '', c.event));
            tr.appendChild(el('td', '', c.date || 'Date not confirmed'));
            tr.appendChild(el('td', '', c.status));
            tr.appendChild(el('td', '', c.supports));
            tr.appendChild(el('td', '', c.weakens));
            table.appendChild(tr);
        });
        box.appendChild(table);
        return box;
    }

    function eventReturns(ev) {
        var wrap = el('div');
        var table = el('table', 'k-table');
        var hr = el('tr');
        ['Instrument', '1', '5', '21', '63', 'Vol before', 'Vol after'].forEach(function (h, i) { hr.appendChild(el('th', i ? 'num' : '', h)); });
        table.appendChild(hr);
        ['WTI Crude', 'Brent Crude', 'Gold', 'S&P 500'].forEach(function (name) {
            var series = seriesNamed(name);
            var tr = el('tr');
            tr.appendChild(el('td', '', name));
            if (!series) {
                var miss = el('td', 'muted', 'Not available');
                miss.colSpan = 6;
                tr.appendChild(miss);
                table.appendChild(tr);
                return;
            }
            var align = root.KutunScenario.eventAlignment(ev.date, ev.first_market_session || ev.date, series.labels);
            var idx = align.ok ? series.labels.indexOf(align.baselineDate) : -1;
            [1, 5, 21, 63].forEach(function (n) {
                var cell = '—';
                if (idx >= 0 && idx + n < series.prices.length && series.prices[idx] > 0 && typeof series.prices[idx + n] === 'number') {
                    var ch = series.prices[idx + n] / series.prices[idx] - 1;
                    cell = (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch * 100).toFixed(2) + '%';
                } else if (idx >= 0) cell = 'Not yet';
                tr.appendChild(el('td', 'num', cell));
            });
            var before = idx >= 20 && root.KutunVolatility ? root.KutunVolatility.realizedVol(series.labels.slice(0, idx + 1), series.prices.slice(0, idx + 1), 20) : { ok: false };
            var afterEnd = idx >= 0 ? Math.min(series.prices.length, idx + 21) : 0;
            var after = idx >= 0 && afterEnd - idx > 20 && root.KutunVolatility ? root.KutunVolatility.realizedVol(series.labels.slice(idx, afterEnd), series.prices.slice(idx, afterEnd), 20) : { ok: false };
            tr.appendChild(el('td', 'num', before.ok ? (before.value * 100).toFixed(1) + '%' : '—'));
            tr.appendChild(el('td', 'num', after.ok ? (after.value * 100).toFixed(1) + '%' : '—'));
            table.appendChild(tr);
        });
        wrap.appendChild(table);
        wrap.appendChild(el('p', 'world-note', 'Baseline is the last saved close before the first session that could react. Sessions are counted on each series’ own calendar.'));
        return wrap;
    }

    function seriesNamed(name) {
        if (typeof commodityData !== 'undefined' && commodityData[name]) return commodityData[name];
        if (typeof referenceData !== 'undefined' && referenceData[name]) return referenceData[name];
        if (name === 'XLE' && typeof sectorData !== 'undefined' && Array.isArray(sectorData.XLE)) {
            var rows = sectorData.XLE;
            return { labels: rows.map(function (p) { return p.x; }), prices: rows.map(function (p) { return p.y; }) };
        }
        return null;
    }

    function priceOn(series, date) {
        var found = null;
        (series.labels || []).forEach(function (d, i) { if (d === date && typeof series.prices[i] === 'number') found = series.prices[i]; });
        return found;
    }

    function lastPoint(series) {
        for (var i = (series.labels || []).length - 1; i >= 0; i--) {
            if (typeof series.prices[i] === 'number') return { date: series.labels[i], price: series.prices[i] };
        }
        return null;
    }

    function latestTenaz() {
        var sessions = root.tnzSessions;
        return null;
    }

    function mount() {
        ['world-mode-geo', 'world-mode-impact', 'world-mode-timeline'].forEach(function (id) {
            var b = document.getElementById(id);
            if (b) b.addEventListener('click', hide);
        });
        read('model/tnz-market.json').then(function (doc) {
            var sessions = doc && doc.sessions || [];
            var last = sessions[sessions.length - 1];
            root.tnzSessions = last ? { date: last.date, value: last.rawClose } : null;
            if (!document.getElementById('world-scenarios').hidden) paint();
        });
    }

    // Replace the stub once the saved Tenaz file has been read.
    latestTenaz = function () { return root.tnzSessions || null; };

    root.KutunScenarios = { mount: mount, show: show, hide: hide };
})(typeof window !== 'undefined' ? window : globalThis);
