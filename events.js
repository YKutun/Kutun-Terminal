// Historical event study for the Macro page. Uses the baseline rules in app.js; adds benchmark-relative
// return, prior volatility and drawdown. Offsets count the sessions present in each series.
(function (root, factory) {
    var api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunEvents = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    var OFFSETS = [1, 5, 21, 63];
    var VOL_SESSIONS = 63;
    var BENCHMARK = 'S&P 500';
    // Yields and volatility indices are levels: a percentage change of a level is not a return.
    var LEVELS = { 'US 10Y Yield': { unit: 'bp', scale: 100 }, 'VIX': { unit: 'pts', scale: 1 } };

    function valid(v) { return typeof v === 'number' && isFinite(v); }

    // Last benchmark price on or before `day`, at most four days old.
    function priceOn(view, day) {
        var found = null;
        for (var i = 0; i < view.length && view.days[i] <= day; i++) if (valid(view.prices[i])) found = i;
        return found != null && day - view.days[found] <= 4 ? view.prices[found] : null;
    }

    function volatility(view, idx) {
        var logs = [];
        for (var i = Math.max(1, idx - VOL_SESSIONS + 1); i <= idx; i++) {
            if (view.prices[i] > 0 && view.prices[i - 1] > 0) logs.push(Math.log(view.prices[i] / view.prices[i - 1]));
        }
        if (logs.length < 40) return null;
        var mean = logs.reduce(function (s, x) { return s + x; }, 0) / logs.length;
        return Math.sqrt(logs.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / (logs.length - 1)) * Math.sqrt(252) * 100;
    }

    // Largest fall from a running high between the baseline and `sessions` later, or the data end.
    function drawdown(view, idx, sessions) {
        var end = Math.min(view.length - 1, idx + sessions);
        if (end <= idx) return null;
        var peak = view.prices[idx], worst = 0;
        for (var i = idx; i <= end; i++) {
            var p = view.prices[i];
            if (!valid(p)) continue;
            if (p > peak) peak = p;
            if (peak > 0) worst = Math.min(worst, p / peak - 1);
        }
        return { pct: worst * 100, sessions: end - idx, complete: end - idx === sessions };
    }

    /* view: app.js series view. idx: baseline position. bench: view of the benchmark or null.
       Each cell is {status:'ok', value, date, relative} or {status:'pending'|'missing'}. */
    function study(view, idx, bench, level) {
        var base = view.prices[idx];
        var benchBase = bench ? priceOn(bench, view.days[idx]) : null;
        var cells = OFFSETS.map(function (n) {
            var j = idx + n;
            if (j >= view.length) return { status: 'pending', sessions: n };
            var p = view.prices[j];
            if (!valid(p) || (!level && !(base > 0))) return { status: 'missing', sessions: n, date: view.labels[j] };
            var value = level ? (p - base) * level.scale : (p / base - 1) * 100;
            var end = benchBase ? priceOn(bench, view.days[j]) : null;
            return { status: 'ok', sessions: n, value: value, date: view.labels[j], relative: level || end == null ? null : value - (end / benchBase - 1) * 100 };
        });
        return { cells: cells, volatility: level ? null : volatility(view, idx), drawdown: level || !(base > 0) ? null : drawdown(view, idx, 63) };
    }

    // ---------------------------------------------------------------- view --

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function signed(v, digits, unit) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(digits) + unit; }

    function groups(ctx) {
        var line = function (name, ds) { return { name: name, labels: ds.labels, prices: ds.prices }; };
        var pick = function (data) { return Object.keys(data).filter(function (k) { return data[k] && data[k].labels; }).map(function (k) { return line(k, data[k]); }); };
        return [
            { title: 'Commodities', rows: pick(ctx.commodities), open: true },
            { title: 'Sector ETFs', relative: true, rows: Object.keys(ctx.sectorNames).filter(function (k) { return Array.isArray(ctx.sectors[k]); }).map(function (k) {
                return { name: ctx.sectorNames[k], labels: ctx.sectors[k].map(function (p) { return p && p.x; }), prices: ctx.sectors[k].map(function (p) { return p && p.y; }) };
            }) },
            { title: 'Indices, rates and FX', rows: pick(ctx.reference) }
        ];
    }

    function cellNode(cell, level) {
        var td = el('td', 'num');
        if (cell.status !== 'ok') {
            td.className = 'num muted';
            td.textContent = cell.status === 'pending' ? 'Not yet' : 'No price';
            td.title = cell.status === 'pending' ? cell.sessions + ' sessions have not elapsed in the saved data' : 'Price missing on ' + cell.date;
            return td;
        }
        td.className = 'num ' + (cell.value > 0 ? 'pos' : cell.value < 0 ? 'neg' : '');
        td.textContent = level ? signed(cell.value, 1, ' ' + level.unit) : signed(cell.value, 2, '%');
        td.title = 'Close of ' + cell.date;
        return td;
    }

    function table(group, ctx, bench) {
        var t = el('table', 'k-table ev-table');
        var head = el('tr');
        [group.title, 'Baseline'].concat(OFFSETS.map(function (n) { return n + (n === 1 ? ' session' : ' sessions'); }), ['63 vs S&P 500', 'Prior volatility', 'Max drawdown']).forEach(function (h, i) { head.appendChild(el('th', i > 1 ? 'num' : '', h)); });
        t.appendChild(head);
        group.rows.forEach(function (s) {
            var tr = el('tr');
            tr.appendChild(el('td', '', s.name));
            t.appendChild(tr);
            var view = ctx.buildView(s.labels, s.prices);
            var sel = view.ok ? ctx.baseline(view, ctx.reference_date) : null;
            if (!sel || !sel.ok) {
                var why = el('td', 'muted', !view.ok ? 'Series unusable: ' + view.reason : sel.code === 'no-pre-event' ? 'No history before this event' : sel.short);
                why.colSpan = OFFSETS.length + 4;
                tr.appendChild(why);
                return;
            }
            var level = LEVELS[s.name] || null;
            var out = study(view, sel.idx, s.name === BENCHMARK ? null : bench, level);
            tr.appendChild(el('td', 'muted', sel.date));
            out.cells.forEach(function (c) { tr.appendChild(cellNode(c, level)); });
            var last = out.cells[OFFSETS.length - 1];
            tr.appendChild(last.status === 'ok' && last.relative != null
                ? el('td', 'num ' + (last.relative > 0 ? 'pos' : 'neg'), signed(last.relative, 2, ' pp')) : el('td', 'num muted', '—'));
            tr.appendChild(el('td', 'num' + (out.volatility == null ? ' muted' : ''), out.volatility == null ? '—' : out.volatility.toFixed(1) + '%'));
            var dd = el('td', 'num' + (out.drawdown ? '' : ' muted'), out.drawdown ? signed(out.drawdown.pct, 2, '%') + (out.drawdown.complete ? '' : '*') : '—');
            if (out.drawdown && !out.drawdown.complete) dd.title = 'Only ' + out.drawdown.sessions + ' sessions so far';
            tr.appendChild(dd);
        });
        return t;
    }

    var openChart = null;

    function render(ctx) {
        var list = document.getElementById('macro-archive-container');
        var host = document.getElementById('macro-event-study');
        if (!list || !host) return;
        while (list.firstChild) list.removeChild(list.firstChild);
        if (!ctx.events.length) list.appendChild(el('p', 'k-note', 'Event archive unavailable.'));
        ctx.events.forEach(function (ev, i) {
            var b = el('button', 'ev-pick' + (i === ctx.index ? ' on' : ''));
            b.type = 'button';
            b.setAttribute('aria-pressed', i === ctx.index ? 'true' : 'false');
            b.appendChild(el('span', 'ev-date', ev.date));
            b.appendChild(el('span', 'ev-name', ev.name));
            b.addEventListener('click', function () { ctx.select(i); });
            list.appendChild(b);
        });

        if (openChart) { openChart.destroy(); openChart = null; }
        while (host.firstChild) host.removeChild(host.firstChild);
        var ev = ctx.events[ctx.index];
        if (!ev) {
            host.appendChild(el('p', 'k-note', 'Select an event to see what commodities, sectors, indices and currencies did afterwards.'));
            return;
        }
        host.appendChild(el('h2', 'k-title', ev.name));
        if (ev.description) host.appendChild(el('p', 'ev-text', ev.description));
        var timing = el('p', 'ev-timing', ctx.timing);
        host.appendChild(timing);
        var tools = el('div', 'nw-bar');
        var pick = el('select', 'k-select');
        pick.setAttribute('aria-label', 'Commodity chart');
        Object.keys(ctx.commodities).forEach(function (name) { var o = el('option', '', name); o.value = name; pick.appendChild(o); });
        pick.value = ctx.commodity || '';
        pick.addEventListener('change', function () { ctx.pickCommodity(pick.value); });
        tools.appendChild(pick);
        var go = el('button', 'thesis-btn', 'Compare series in FX & Commodities');
        go.type = 'button';
        go.addEventListener('click', function () { root.switchTab('fx'); });
        tools.appendChild(go);
        var clear = el('button', 'thesis-btn', 'Clear event');
        clear.type = 'button';
        clear.addEventListener('click', function () { ctx.clear(); });
        tools.appendChild(clear);
        host.appendChild(tools);

        var wrap = el('div', 'ev-chart');
        var canvas = el('canvas');
        wrap.appendChild(canvas);
        host.appendChild(wrap);
        var bench = ctx.reference[BENCHMARK] ? ctx.buildView(ctx.reference[BENCHMARK].labels, ctx.reference[BENCHMARK].prices) : null;
        if (bench && !bench.ok) bench = null;
        drawChart(canvas, wrap, ctx, bench);

        var all = groups(ctx);
        all.forEach(function (g) {
            var box = el('div', 'ev-block');
            if (g.rows.length) box.appendChild(table(g, ctx, bench));
            else box.appendChild(el('p', 'k-note', g.title + ': ' + (ctx.loading ? 'loading…' : 'data unavailable. Run py refresh_daily.py.')));
            host.appendChild(box);
        });
        host.appendChild(el('p', 'k-note', 'Price returns from the baseline close, excluding distributions. 63 vs S&P 500 is the series return minus the index return over the same dates. Prior volatility is annualised from the 63 sessions before the event. Max drawdown covers the 63 sessions after it. Other news in the window is not removed.'));
    }

    function drawChart(canvas, wrap, ctx, bench) {
        var ds = ctx.commodities[ctx.commodity];
        if (!ds || !root.Chart) { wrap.textContent = 'No commodity series is available.'; return; }
        var rows = [{ name: ctx.commodity, view: ctx.buildView(ds.labels, ds.prices), color: '#00d1ff' }];
        if (bench) rows.push({ name: BENCHMARK, view: bench, color: '#9aa3ad' });
        var dates = {}, base = '';
        rows.forEach(function (r) {
            var sel = r.view.ok ? ctx.baseline(r.view, ctx.reference_date) : null;
            r.points = [];
            if (!sel || !sel.ok || !(sel.price > 0)) return;
            base = base || sel.date;
            for (var i = Math.max(0, sel.idx - 21); i <= Math.min(r.view.length - 1, sel.idx + 63); i++) {
                dates[r.view.labels[i]] = true;
                r.points.push({ x: r.view.labels[i], y: valid(r.view.prices[i]) ? (r.view.prices[i] / sel.price - 1) * 100 : null });
            }
        });
        if (!rows[0].points.length) { wrap.textContent = ctx.commodity + ' has no usable price before this event.'; return; }
        var labels = Object.keys(dates).sort();
        openChart = new root.Chart(canvas.getContext('2d'), {
            type: 'line',
            data: { labels: labels, datasets: rows.filter(function (r) { return r.points.length; }).map(function (r) {
                return { label: r.name, data: r.points, borderColor: r.color, borderWidth: 1.6, tension: 0, spanGaps: false,
                    pointRadius: r.points.map(function (p) { return p.x === base ? 4 : 0; }), pointBackgroundColor: '#ffb800' };
            }) },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'nearest', axis: 'x', intersect: false },
                plugins: { legend: { labels: { color: '#b9b9b9', boxWidth: 12 } }, tooltip: { callbacks: {
                    title: function (items) { var d = items[0] ? items[0].raw.x : ''; return d === base ? d + ' (baseline)' : d; },
                    label: function (c) { return c.dataset.label + ': ' + signed(c.parsed.y, 2, '%'); } } } },
                scales: { x: { type: 'category', ticks: { color: '#8f8f8f', maxTicksLimit: 8 }, grid: { color: '#16181b' } },
                    y: { ticks: { color: '#8f8f8f', callback: function (v) { return signed(v, 0, '%'); } }, grid: { color: '#1d2024' } } }
            }
        });
    }

    return { OFFSETS: OFFSETS, study: study, volatility: volatility, drawdown: drawdown, priceOn: priceOn, render: render };
});
