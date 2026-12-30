// Market volatility. Daily log returns, annualized with sqrt(252). Missing prices stay missing.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunVolatility = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var ANNUALIZATION = 252;

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function cleanSeries(labels, prices) {
        var outL = [], outP = [];
        (labels || []).forEach(function (d, i) {
            if (isNum(prices[i]) && prices[i] > 0) { outL.push(d); outP.push(prices[i]); }
        });
        return { labels: outL, prices: outP };
    }

    function logReturns(prices) {
        var rets = [];
        for (var i = 1; i < prices.length; i++) {
            if (!(prices[i] > 0) || !(prices[i - 1] > 0)) return { ok: false, reason: 'A price is missing or not positive.' };
            rets.push(Math.log(prices[i] / prices[i - 1]));
        }
        return { ok: true, values: rets };
    }

    function sessionReturn(labels, prices, sessions) {
        var s = cleanSeries(labels, prices);
        if (s.prices.length < sessions + 1) return { ok: false, reason: 'Need ' + (sessions + 1) + ' observations. This series has ' + s.prices.length + '.' };
        var end = s.prices.length - 1, start = end - sessions;
        return { ok: true, value: s.prices[end] / s.prices[start] - 1, startDate: s.labels[start], endDate: s.labels[end] };
    }

    function realizedVol(labels, prices, window) {
        var s = cleanSeries(labels, prices);
        if (s.prices.length < window + 1) return { ok: false, reason: 'Need ' + window + ' daily returns. This series has ' + Math.max(0, s.prices.length - 1) + '.' };
        var slice = s.prices.slice(s.prices.length - window - 1);
        var logs = logReturns(slice);
        if (!logs.ok) return logs;
        var mean = logs.values.reduce(function (a, b) { return a + b; }, 0) / logs.values.length;
        var varSum = logs.values.reduce(function (a, r) { return a + (r - mean) * (r - mean); }, 0) / (logs.values.length - 1);
        return { ok: true, value: Math.sqrt(varSum) * Math.sqrt(ANNUALIZATION), n: logs.values.length, endDate: s.labels[s.labels.length - 1] };
    }

    function volPercentile(labels, prices, window) {
        var s = cleanSeries(labels, prices);
        if (s.prices.length < window + 40) return { ok: false, reason: 'Need a longer history to rank the current ' + window + '-session volatility.' };
        var samples = [];
        for (var end = window; end < s.prices.length; end++) {
            var part = realizedVol(s.labels.slice(0, end + 1), s.prices.slice(0, end + 1), window);
            if (part.ok) samples.push(part.value);
        }
        if (samples.length < 40) return { ok: false, reason: 'Not enough historical volatility readings.' };
        var current = samples[samples.length - 1];
        var below = samples.filter(function (v) { return v <= current; }).length;
        return { ok: true, value: below / samples.length, current: current, n: samples.length };
    }

    function freshness(latest, today) {
        if (!latest) return { status: 'missing', label: 'No observation' };
        var age = (Date.parse(today + 'T00:00:00Z') - Date.parse(latest + 'T00:00:00Z')) / 86400000;
        if (!isFinite(age)) return { status: 'undated', label: 'Undated' };
        if (age > 7) return { status: 'stale', label: 'Stale · ' + latest };
        return { status: 'dated', label: latest };
    }

    function summarize(name, labels, prices, today, kind) {
        var s = cleanSeries(labels, prices);
        var latest = s.labels.length ? s.labels[s.labels.length - 1] : '';
        var row = {
            name: name,
            kind: kind || 'price',
            latestDate: latest,
            latest: s.prices.length ? s.prices[s.prices.length - 1] : null,
            freshness: freshness(latest, today),
            observations: s.prices.length
        };
        if (kind === 'implied') {
            row.r1 = sessionReturn(labels, prices, 1);
            row.r5 = sessionReturn(labels, prices, 5);
            row.r21 = sessionReturn(labels, prices, 21);
            row.vol20 = { ok: false, reason: 'VIX is an implied-volatility index, not a realized-volatility series.' };
            row.vol60 = { ok: false, reason: 'VIX is an implied-volatility index, not a realized-volatility series.' };
            row.percentile = { ok: false, reason: 'Percentile of realized volatility is not applied to VIX.' };
            return row;
        }
        row.r1 = sessionReturn(labels, prices, 1);
        row.r5 = sessionReturn(labels, prices, 5);
        row.r21 = sessionReturn(labels, prices, 21);
        row.vol20 = realizedVol(labels, prices, 20);
        row.vol60 = realizedVol(labels, prices, 60);
        row.percentile = volPercentile(labels, prices, 20);
        return row;
    }

    return {
        ANNUALIZATION: ANNUALIZATION,
        cleanSeries: cleanSeries,
        sessionReturn: sessionReturn,
        realizedVol: realizedVol,
        volPercentile: volPercentile,
        freshness: freshness,
        summarize: summarize
    };
});
