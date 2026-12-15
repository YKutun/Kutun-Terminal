// Material news filtering and saved-quote display.
// Live items come from cache/material_feed.json, written by material_feed.py.
// This file does not invent headlines or prices.
(function (root) {
    'use strict';

    var MATERIAL = ['earnings', 'guidance', 'financing', 'm&a', 'regulation', 'operations', 'macro'];

    function calendarDate(iso, timeZone) {
        var d = new Date(iso);
        if (!iso || isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    }

    function addDays(ymd, days) {
        var p = String(ymd || '').split('-').map(Number);
        if (p.length !== 3 || p.some(function (n) { return !n && n !== 0; })) return '';
        var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
        dt.setUTCDate(dt.getUTCDate() + days);
        return dt.toISOString().slice(0, 10);
    }

    function bounds(range, today, customStart) {
        if (range === 'today') return { start: today, end: today };
        if (range === '7d') return { start: addDays(today, -6), end: today };
        if (range === '30d') return { start: addDays(today, -29), end: today };
        if (range === 'ytd') return { start: String(today).slice(0, 4) + '-01-01', end: today };
        return { start: customStart || today, end: today };
    }

    function dedupeItems(items) {
        var seen = {};
        var out = [];
        (items || []).forEach(function (item) {
            var key = String(item.url || '').trim().toLowerCase() + '|' + String(item.headline || '').trim().toLowerCase();
            if (seen[key]) return;
            seen[key] = true;
            out.push(item);
        });
        return out;
    }

    function filterItems(items, options) {
        var opt = options || {};
        var zone = opt.timeZone || 'UTC';
        var today = opt.today;
        var range = bounds(opt.range || '7d', today, opt.customStart);
        var ticker = String(opt.ticker || '').trim().toUpperCase();
        var category = opt.category || '';
        var materialOnly = !!opt.materialOnly;
        var selected = dedupeItems(items).filter(function (item) {
            var day = calendarDate(item.time, zone);
            if (!day || day < range.start || day > range.end) return false;
            if (ticker) {
                var tickers = (item.tickers || []).map(function (t) { return String(t).toUpperCase(); });
                if (tickers.indexOf(ticker) < 0 && String(item.headline || '').toUpperCase().indexOf(ticker) < 0) return false;
            }
            if (category && (item.categories || []).indexOf(category) < 0) return false;
            if (materialOnly && !(item.categories || []).some(function (c) { return MATERIAL.indexOf(c) >= 0; })) return false;
            return true;
        });
        selected.sort(function (a, b) { return String(b.time || '').localeCompare(String(a.time || '')); });
        return { items: selected, start: range.start, end: range.end, timeZone: zone };
    }

    function relatedEvidence(items, options) {
        var opt = options || {};
        var zone = opt.timeZone || 'America/Toronto';
        var keys = (opt.keys || []).map(function (k) { return String(k || '').trim().toUpperCase(); }).filter(Boolean);
        var baseline = opt.baseline || '';
        var matched = [];
        (items || []).forEach(function (item) {
            var reason = '';
            var tickers = (item.tickers || []).map(function (t) { return String(t).toUpperCase(); });
            var headline = String(item.headline || '').toUpperCase();
            keys.forEach(function (key) {
                if (reason) return;
                if (tickers.indexOf(key) >= 0) reason = 'Ticker ' + key;
                else if (key.length >= 3 && headline.indexOf(key) >= 0) reason = 'Headline contains ' + key;
            });
            if (!reason) return;
            var day = calendarDate(item.time, zone);
            matched.push({ item: item, reason: reason, day: day, isNew: !!(baseline && day && day > baseline) });
        });
        return {
            matched: matched,
            newCount: baseline ? matched.filter(function (row) { return row.isNew; }).length : null,
            baselineMissing: !baseline
        };
    }

    function quoteFromSaved(dataset, symbol) {
        var key = String(symbol || '').trim().toUpperCase();
        if (!key) return { status: 'unavailable', reason: 'No symbol was entered.' };
        if (!dataset || typeof dataset !== 'object') return { status: 'unavailable', reason: 'The saved equity file is not loaded.' };
        var row = dataset[key];
        if (!row || !row.historical_prices || typeof row.historical_prices !== 'object') {
            return { status: 'unavailable', symbol: key, reason: 'No saved end-of-day series for this symbol.' };
        }
        var dates = Object.keys(row.historical_prices).filter(function (d) {
            return /^\d{4}-\d{2}-\d{2}$/.test(d) && row.historical_prices[d] != null && isFinite(Number(row.historical_prices[d]));
        }).sort();
        if (!dates.length) return { status: 'unavailable', symbol: key, reason: 'The saved series has no dated price.' };
        var date = dates[dates.length - 1];
        return {
            status: 'ok',
            symbol: key,
            price: Number(row.historical_prices[date]),
            currency: 'not recorded in equity_data.json',
            source: 'equity_data.json saved snapshot',
            timestamp: date,
            timing: 'end-of-day',
            note: 'Latest dated close in the saved file. Not a live quote. Separate from the October 4, 2026 research-case valuation inputs.'
        };
    }

    root.KutunMaterial = {
        MATERIAL: MATERIAL,
        calendarDate: calendarDate,
        bounds: bounds,
        dedupeItems: dedupeItems,
        filterItems: filterItems,
        relatedEvidence: relatedEvidence,
        quoteFromSaved: quoteFromSaved
    };
})(typeof window !== 'undefined' ? window : globalThis);
