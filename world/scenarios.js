// Macro scenarios view. Case files are edited in the project, not from this screen.
(function (root) {
    'use strict';

    var state = { cases: [], current: null, branch: null, versionId: null };
    var BRANCH_LABEL = {
        deescalation: 'De-escalation',
        prolonged: 'Prolonged tensions',
        escalation: 'Further escalation'
    };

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
        world.classList.remove('mode-impact');
        panel.hidden = false;
        var stage = document.getElementById('world-stage');
        var impact = document.getElementById('world-impact');
        if (stage) stage.hidden = true;
        if (impact) impact.hidden = true;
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

    function shortName(branch) {
        return BRANCH_LABEL[branch.id] || branch.name;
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
        if (!state.branch && version.branches && version.branches[1]) state.branch = version.branches[1].id;

        var head = el('header', 'sc-head');
        head.appendChild(el('h2', '', 'US–Cuba escalation'));
        head.appendChild(el('p', 'sc-kicker', version.eventDate + ' · reviewed ' + version.lastReviewed + ' · probabilities are subjective estimates'));
        host.appendChild(head);
        if (!kept.ok) host.appendChild(el('p', 'pf-alert', kept.reason));
        var probs = S.validateProbabilities(version.branches);
        if (!probs.ok) host.appendChild(el('p', 'pf-alert', probs.reason));

        var tree = el('div', 'sc-board');
        var rootNode = el('div', 'sc-root-card');
        rootNode.appendChild(el('div', 'sc-root-label', 'Root'));
        rootNode.appendChild(el('strong', '', 'US–Cuba escalation'));
        tree.appendChild(rootNode);
        var branches = el('div', 'sc-branches');
        (version.branches || []).forEach(function (b) {
            var btn = el('button', 'sc-branch' + (state.branch === b.id ? ' on' : ''));
            btn.type = 'button';
            btn.dataset.branch = b.id;
            btn.appendChild(el('span', 'sc-prob', pct(b.probability)));
            btn.appendChild(el('strong', '', shortName(b)));
            btn.appendChild(el('span', 'sc-outcome', b.assumptions));
            btn.appendChild(el('span', 'sc-effect', b.mechanism));
            btn.appendChild(el('span', 'sc-assets', (b.assets || []).slice(0, 4).join(' · ')));
            btn.addEventListener('click', function () { state.branch = b.id; paint(); });
            branches.appendChild(btn);
        });
        tree.appendChild(branches);
        host.appendChild(tree);
        host.appendChild(el('p', 'sc-kicker', version.probabilityNote));

        var branch = (version.branches || []).filter(function (b) { return b.id === state.branch; })[0];
        var detail = el('section', 'sc-detail');
        detail.id = 'sc-branch-detail';
        if (!branch) {
            detail.appendChild(el('p', '', 'Select a branch.'));
        } else {
            detail.appendChild(el('h3', '', shortName(branch)));
            detail.appendChild(row('What would happen', branch.assumptions));
            detail.appendChild(row('Evidence', branch.evidence));
            detail.appendChild(row('Invalidation', branch.invalidateIf));
            detail.appendChild(row('Markets', (branch.assets || []).join(', ')));
            detail.appendChild(row('Companies', companyLine(version)));
        }
        host.appendChild(detail);

        host.appendChild(marketBlock(version, true));

        var more = el('details', 'pf-details');
        more.appendChild(el('summary', '', 'Sources, history and full market data'));
        more.appendChild(marketBlock(version, false));
        (version.verified || []).forEach(function (t) { more.appendChild(el('p', '', t)); });
        (version.sources || []).forEach(function (s) {
            var a = el('a', '', s.title);
            a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            more.appendChild(a);
            more.appendChild(el('span', 'world-note', ' · ' + s.published));
            more.appendChild(el('br'));
        });
        (version.historical || []).forEach(function (h) {
            more.appendChild(el('p', '', h.name + ' · ' + h.date + '. ' + h.why + ' ' + h.differences));
        });
        more.appendChild(el('p', 'world-note', 'Versions kept: ' + (doc.versions || []).map(function (v) { return v.id + ' (' + v.savedAt + ')'; }).join(', ')));
        var open = el('button', 'world-btn', 'Open historical events');
        open.type = 'button';
        open.addEventListener('click', function () { if (typeof root.showMacroView === 'function') root.showMacroView('events'); });
        more.appendChild(open);
        host.appendChild(more);
    }

    function companyLine(version) {
        var rows = (version.exposure || []).filter(function (r) { return r.kind !== 'not-modelled'; });
        if (!rows.length) return 'No company has documented exposure in this case.';
        return 'TNZ has documented TTF and WTI price exposure. No Cuba sensitivity is in the valuation model. Company impact is not modelled.';
    }

    function row(label, text) {
        var p = el('p', 'sc-line');
        p.appendChild(el('b', '', label + ': '));
        p.appendChild(document.createTextNode(text || 'Not recorded.'));
        return p;
    }

    function marketBlock(version, compact) {
        var box = el('section', 'sc-block');
        box.appendChild(el('h3', '', compact ? 'Observed moves since the event' : 'Full saved market moves'));
        var names = compact ? ['WTI Crude', 'TTF Gas (EUR/MWh)', 'S&P 500', 'VIX'] : (version.assets || []);
        var table = el('table', 'k-table');
        var hr = el('tr');
        ['Instrument', 'Change'].forEach(function (h, i) { hr.appendChild(el('th', i ? 'num' : '', h)); });
        table.appendChild(hr);
        names.forEach(function (name) {
            var series = seriesNamed(name);
            var tr = el('tr');
            tr.appendChild(el('td', '', name));
            if (!series) {
                tr.appendChild(el('td', 'num', 'Not available'));
                table.appendChild(tr);
                return;
            }
            var align = root.KutunScenario.eventAlignment(version.eventDate, version.firstMarketSession, series.labels);
            var last = lastPoint(series);
            var base = align.ok ? priceOn(series, align.baselineDate) : null;
            var change = base && last && base > 0 ? last.price / base - 1 : null;
            tr.appendChild(el('td', 'num', change == null ? '—' : ((change > 0 ? '+' : change < 0 ? '−' : '') + Math.abs(change * 100).toFixed(2) + '%')));
            table.appendChild(tr);
        });
        box.appendChild(table);
        if (compact) box.appendChild(el('p', 'sc-kicker', 'Saved closes only. Not a scenario forecast.'));
        return box;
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

    function mount() {
        ['world-mode-geo', 'world-mode-impact'].forEach(function (id) {
            var b = document.getElementById(id);
            if (b) b.addEventListener('click', hide);
        });
        read('model/tnz-market.json').then(function () {
            if (!document.getElementById('world-scenarios').hidden) paint();
        });
    }

    root.KutunScenarios = { mount: mount, show: show, hide: hide };
})(typeof window !== 'undefined' ? window : globalThis);
