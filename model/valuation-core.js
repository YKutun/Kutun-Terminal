// Pure helpers for the Valuation page: comparable points, method weights, blend, football-field scale and
// annual roll-up of forecast periods. Nothing here changes a model input or an existing calculation.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunValuationCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var METHODS = ['dcf', 'nav', 'comps'];
    function num(v) { return typeof v === 'number' && isFinite(v); }

    // One value per share for each eligible CAD peer: EV/FFO x Tenaz LTM FFO, less net debt. C$ millions.
    function comparables(peers, tenaz) {
        var points = (peers || []).filter(function (p) {
            return p && p.confirmed && (p.currency == null || p.currency === 'CAD') && num(p.marketCap) && num(p.netDebt) && num(p.ffo) && p.ffo > 0;
        }).map(function (p) {
            var multiple = (p.marketCap + p.netDebt) / p.ffo;
            return { name: p.name, date: p.date || '', multiple: multiple, perShare: (multiple * tenaz.ltmFfo - tenaz.netDebt) / tenaz.shares };
        }).filter(function (p) { return num(p.perShare); });
        return { points: points, range: range(points.map(function (p) { return p.perShare; }), null) };
    }

    // low/high only when at least two values support them. base defaults to the median.
    function range(values, base) {
        var v = values.filter(num).sort(function (a, b) { return a - b; });
        if (!v.length) return { low: null, base: num(base) ? base : null, high: null, count: 0 };
        var mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
        var many = v.length > 1;
        return { low: many ? v[0] : null, base: num(base) ? base : mid, high: many ? v[v.length - 1] : null, count: v.length };
    }

    // Weights are stored as fractions. A blank weight leaves the method out; nothing is redistributed.
    function blend(weights, values) {
        var used = [], sum = 0, bad = '';
        METHODS.forEach(function (k) {
            var raw = weights ? weights[k] : null;
            if (raw === '' || raw == null) return;
            var w = Number(raw);
            if (!num(w) || w < 0 || w > 1) { bad = 'Each weight must be between 0% and 100%.'; return; }
            sum += w;
            if (w > 0) used.push([k, w]);
        });
        if (bad) return { ok: false, value: null, sum: sum, reason: bad };
        if (!used.length) return { ok: false, value: null, sum: 0, reason: 'Enter weights that total 100%.' };
        if (Math.abs(sum - 1) > 0.0005) return { ok: false, value: null, sum: sum, reason: 'Weights total ' + Math.round(sum * 1000) / 10 + '%, not 100%.' };
        var missing = used.filter(function (u) { return !num(values[u[0]]); });
        if (missing.length) return { ok: false, value: null, sum: sum, reason: 'A weighted method has no value.' };
        return { ok: true, value: used.reduce(function (s, u) { return s + u[1] * values[u[0]]; }, 0), sum: sum, reason: '' };
    }

    function gap(value, price) { return num(value) && num(price) && price > 0 ? value / price - 1 : null; }

    // Axis from zero (or the lowest negative value) to a round number above everything drawn.
    function axis(values) {
        var v = values.filter(num);
        if (!v.length) return null;
        var hi = Math.max.apply(null, v.concat([0])), lo = Math.min.apply(null, v.concat([0]));
        var raw = (hi - lo || 1) / 6, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
        var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).filter(function (s) { return s >= raw; })[0];
        var min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step + 1e-9) * step;
        if (max - hi < step * 0.2) max += step;
        var ticks = [];
        for (var i = 0; min + i * step <= max + step / 1e6; i++) ticks.push(min + i * step);
        return { min: min, max: max, step: step, ticks: ticks, at: function (x) { return (x - min) / (max - min) * 100; } };
    }

    // Groups forecast rows by calendar year. The first year may hold a single quarter, and says so.
    function years(rows) {
        var out = [];
        rows.forEach(function (r) {
            var y = String(r.key).slice(0, 4), last = out[out.length - 1];
            if (last && last.year === y) last.parts.push(r);
            else out.push({ year: y, parts: [r] });
        });
        out.forEach(function (g) {
            var quarters = g.parts.filter(function (r) { return /Q\d$/.test(r.key); }).length;
            g.label = quarters && quarters < 4 ? g.parts.map(function (r) { return r.key.slice(4); }).join('+') + ' ' + g.year : g.year;
        });
        return out;
    }

    // how: 'sum' for flows, 'avg' for day-weighted rates and prices, 'end' for balances.
    function rollup(parts, fn, how) {
        var vals = parts.map(fn);
        if (vals.length === 1) return vals[0];
        if (how === 'end') return vals[vals.length - 1];
        if (!vals.every(num)) return null;
        if (how === 'avg') {
            var days = parts.reduce(function (s, p) { return s + p.days; }, 0);
            return parts.reduce(function (s, p, i) { return s + vals[i] * p.days; }, 0) / days;
        }
        return vals.reduce(function (s, x) { return s + x; }, 0);
    }

    return { METHODS: METHODS, comparables: comparables, range: range, blend: blend, gap: gap, axis: axis, years: years, rollup: rollup };
});
