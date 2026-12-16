// Descriptive windows around a historical date. Missing prices stay missing.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunAnalogues = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var HORIZONS = { '1D': 1, '1W': 7, '1M': 30, '3M': 91, '6M': 182, '1Y': 365, '2Y': 730 };

    function day(iso) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
        if (!m) return null;
        return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000;
    }
    function addDays(iso, n) {
        var d = day(iso);
        if (d == null) return '';
        var dt = new Date((d + n) * 86400000);
        return dt.toISOString().slice(0, 10);
    }

    // series: [{date, price}] ascending. Baseline is the last finite price strictly before the event date.
    // The end observation is the last finite price on or before the calendar horizon. That is a trading print
    // inside a calendar window, not a promise that every session exists.
    function windowReturn(series, eventDate, horizon) {
        var days = HORIZONS[horizon];
        if (!days) return { ok: false, reason: 'unknown horizon' };
        var eventDay = day(eventDate);
        if (eventDay == null) return { ok: false, reason: 'invalid event date' };
        var rows = (series || []).filter(function (r) { return r && typeof r.price === 'number' && isFinite(r.price) && r.price !== 0 && day(r.date) != null; });
        var base = null;
        rows.forEach(function (r) { if (day(r.date) < eventDay) base = r; });
        if (!base) return { ok: false, reason: 'no pre-event observation', end: null };
        var limit = eventDay + days;
        var end = null;
        rows.forEach(function (r) { if (day(r.date) <= limit && day(r.date) >= eventDay) end = r; });
        if (!end) return { ok: false, reason: 'no observation in the window', baseline: base };
        var sample = rows.filter(function (r) { return day(r.date) >= day(base.date) && day(r.date) <= day(end.date); });
        var rets = [];
        for (var i = 1; i < sample.length; i++) rets.push(sample[i].price / sample[i - 1].price - 1);
        var vol = null;
        if (rets.length >= 20) {
            var mean = rets.reduce(function (s, x) { return s + x; }, 0) / rets.length;
            var variance = rets.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / (rets.length - 1);
            vol = Math.sqrt(variance);
        }
        return {
            ok: true,
            baseline: base,
            end: end,
            rawReturn: end.price / base.price - 1,
            observations: sample.length,
            volatility: vol,
            volatilityNote: vol == null ? 'Not computed. Fewer than 20 return observations.' : 'Standard deviation of simple close-to-close changes in the window. Not annualized.',
            convention: 'Baseline is the last finite price strictly before the event date. The end price is the last finite price on or before the calendar horizon. Missing sessions are omitted, not filled with zero.'
        };
    }

    function relative(asset, benchmark) {
        if (!asset || !asset.ok || !benchmark || !benchmark.ok) return { ok: false, reason: 'both windows need a price' };
        return { ok: true, excess: asset.rawReturn - benchmark.rawReturn, note: 'Simple subtraction of raw returns. Not a fully specified causal event study.' };
    }

    return { HORIZONS: HORIZONS, windowReturn: windowReturn, relative: relative, addDays: addDays };
});
