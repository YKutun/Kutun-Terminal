/* Eligible market observation. A newer print is not used while its session is incomplete. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunQuote = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var CALENDAR = 'Weekends and TSX holidays are closed; 24 December closes at 13:00. Unscheduled closures are not known.';

    // TSX rules, kept in step with market_calendar.py (tests/test_calendar_parity.js compares the two).
    function utc(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
    function iso(d) { return d.toISOString().slice(0, 10); }
    function plus(d, n) { return new Date(d.getTime() + n * 86400000); }
    function monday(y, m, n) { var first = utc(y, m, 1); return plus(first, (8 - first.getUTCDay()) % 7 + 7 * (n - 1)); }
    function easter(y) {
        var f = Math.floor, a = y % 19, b = f(y / 100), c = y % 100, h = (19 * a + b - f(b / 4) - f((8 * b + 13) / 25) + 15) % 30;
        var m = (32 + 2 * (b % 4) + 2 * f(c / 4) - h - c % 4) % 7, n = f((a + 11 * h + 22 * m) / 451), x = h + m - 7 * n + 114;
        return utc(y, f(x / 31), x % 31 + 1);
    }
    var years = {};
    function holidays(y) {
        if (years[y]) return years[y];
        var out = {}, may = utc(y, 5, 24);
        [plus(easter(y), -2), monday(y, 2, 3), plus(may, -((may.getUTCDay() + 6) % 7)), monday(y, 8, 1), monday(y, 9, 1), monday(y, 10, 2)].forEach(function (d) { out[iso(d)] = true; });
        [[1, 1], [7, 1], [12, 25], [12, 26]].forEach(function (md) {
            var d = utc(y, md[0], md[1]);
            while (d.getUTCDay() % 6 === 0 || out[iso(d)]) d = plus(d, 1);
            out[iso(d)] = true;
        });
        return (years[y] = out);
    }

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function torontoParts(iso) {
        var stamp = iso ? new Date(iso) : new Date();
        if (isNaN(stamp.getTime())) stamp = new Date();
        var fmt = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Toronto',
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
        });
        var parts = {};
        fmt.formatToParts(stamp).forEach(function (p) { parts[p.type] = p.value; });
        return {
            date: parts.year + '-' + parts.month + '-' + parts.day,
            time: parts.hour + ':' + parts.minute,
            weekday: parts.weekday
        };
    }

    function weekday(dateStr) {
        var p = dateStr.split('-');
        return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
    }

    function closeAt(dateStr) { return dateStr.slice(5) === '12-24' ? '13:00' : '16:00'; }

    function sessionDay(dateStr) {
        var day = weekday(dateStr);
        return day !== 0 && day !== 6 && !holidays(+dateStr.slice(0, 4))[dateStr];
    }

    function retrievedBeforeClose(retrievedAt, dateStr) {
        if (!retrievedAt) return false;
        var got = torontoParts(retrievedAt);
        if (got.date < dateStr) return true;
        if (got.date > dateStr) return false;
        return got.time < closeAt(dateStr);
    }

    function barEligible(row, retrievedAt, nowIso) {
        if (!row || !row.date || !isNum(row.rawClose) || !sessionDay(row.date)) return false;
        var now = torontoParts(nowIso);
        if (row.date > now.date) return false;
        if (row.date === now.date && now.time < closeAt(row.date)) return false;
        if (retrievedBeforeClose(retrievedAt, row.date)) return false;
        return true;
    }

    function select(doc, filed, today, nowIso) {
        var clock = nowIso || (today && today.indexOf('T') >= 0 ? today : null) || new Date().toISOString();
        var now = torontoParts(clock);
        var fallback = filed && isNum(filed.value) && filed.date ? {
            ok: true,
            eligible: true,
            fallback: true,
            value: filed.value,
            date: filed.date,
            currency: filed.currency || 'CAD',
            source: filed.source || 'filed observation',
            url: filed.url || '',
            basis: filed.basis || 'filed close',
            status: 'last-good filed observation',
            instrument: 'tsx:TNZ',
            timezone: 'America/Toronto',
            calendarNote: CALENDAR,
            sessionDate: now.date
        } : { ok: false, eligible: false, status: 'unavailable', value: null, calendarNote: CALENDAR };

        if (!doc || doc.instrument !== 'tsx:TNZ' || doc.currency !== 'CAD' || doc.providerSymbol !== 'TNZ.TO') {
            fallback.reason = 'The retrieved observation is not TSX:TNZ in CAD.';
            return fallback;
        }

        var candidates = [];
        (doc.sessions || []).forEach(function (row) {
            if (barEligible(row, doc.retrievedAt, clock)) {
                candidates.push({
                    date: row.date,
                    rawClose: row.rawClose,
                    adjustedClose: row.adjustedClose,
                    source: 'Yahoo Finance TNZ.TO raw close',
                    basis: 'raw close',
                    secondary: false
                });
            }
        });
        var corr = doc.corroborated;
        if (corr && corr.currency === 'CAD' && isNum(corr.rawClose) && barEligible({ date: corr.date, rawClose: corr.rawClose }, null, clock)) {
            var yahooHas = candidates.some(function (row) { return row.date === corr.date; });
            if (!yahooHas) {
                candidates.push({
                    date: corr.date,
                    rawClose: corr.rawClose,
                    adjustedClose: corr.adjustedClose,
                    source: corr.source,
                    basis: corr.basis || 'raw close, secondary page',
                    secondary: true,
                    url: corr.url || ''
                });
            }
        }
        candidates.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
        if (!candidates.length) {
            fallback.reason = 'No completed session is eligible at ' + now.date + ' ' + now.time + ' America/Toronto.';
            fallback.refresh = doc.refresh || null;
            return fallback;
        }
        var last = candidates[candidates.length - 1];
        var same = !isNum(last.adjustedClose) || Math.abs(last.adjustedClose - last.rawClose) < 0.001;
        if (!same && !last.secondary) {
            fallback.reason = 'Raw and adjusted closes differ and no basis has been chosen.';
            return fallback;
        }
        var age = (Date.parse(now.date + 'T00:00:00Z') - Date.parse(last.date + 'T00:00:00Z')) / 86400000;
        var incomplete = null;
        (doc.sessions || []).forEach(function (row) {
            if (row && row.date && !barEligible(row, doc.retrievedAt, clock)) incomplete = {
                date: row.date,
                rawClose: row.rawClose,
                reason: row.date === now.date && torontoParts(clock).time < closeAt(row.date)
                    ? 'The current Toronto session has not closed.'
                    : (retrievedBeforeClose(doc.retrievedAt, row.date)
                        ? 'This bar was retrieved before the session close and is not a completed close.'
                        : 'The bar is not an eligible completed session.')
            };
        });
        var refreshFailed = doc.refresh && doc.refresh.ok === false;
        var status = age > 7 ? 'stale' : 'completed session, not a live quote';
        if (refreshFailed) status = 'last-good observation kept after a failed refresh';
        return {
            ok: true,
            eligible: true,
            fallback: false,
            value: last.rawClose,
            date: last.date,
            currency: 'CAD',
            source: last.source + (same ? (/\.$/.test(last.source) ? '' : '.') + ' No dividend or split in the retrieved year, so the adjusted close is the same.' : ''),
            url: last.url || '',
            basis: 'raw close',
            adjustedClose: last.adjustedClose,
            adjustedHistory: doc.adjustedHistory || (doc.sessions || []).map(function (row) { return { date: row.date, adjustedClose: row.adjustedClose }; }),
            exchange: doc.exchange,
            timezone: doc.timezone || 'America/Toronto',
            retrievedAt: doc.retrievedAt,
            instrument: 'tsx:TNZ',
            providerSymbol: 'TNZ.TO',
            status: status,
            freshness: age > 7 ? 'stale' : 'current completed session',
            complete: true,
            rejectedIncomplete: incomplete,
            calendarNote: doc.calendarNote || CALENDAR,
            yahooGap: corr && !((doc.sessions || []).some(function (row) { return row.date === corr.date; })) ? ('Yahoo omitted ' + corr.date + '.') : '',
            refresh: doc.refresh || null,
            refreshFailed: !!refreshFailed,
            sessionClock: now.date + ' ' + now.time + ' America/Toronto'
        };
    }

    function selectListing(doc, expect, filed, today, nowIso) {
        expect = expect || {};
        var clock = nowIso || (today && today.indexOf('T') >= 0 ? today : null) || new Date().toISOString();
        var now = torontoParts(clock);
        var fallback = filed && isNum(filed.value) && filed.date ? {
            ok: true, eligible: true, fallback: true, value: filed.value, date: filed.date,
            currency: filed.currency || expect.currency || 'CAD', source: filed.source || 'filed observation',
            status: 'last-good filed observation', instrument: expect.instrument, calendarNote: CALENDAR
        } : { ok: false, eligible: false, status: 'unavailable', value: null, calendarNote: CALENDAR };
        if (!doc || doc.instrument !== expect.instrument || doc.currency !== expect.currency || doc.providerSymbol !== expect.providerSymbol) {
            fallback.reason = 'The retrieved observation is not ' + (expect.instrument || 'the requested listing') + '.';
            return fallback;
        }
        var candidates = [];
        (doc.sessions || []).forEach(function (row) {
            if (barEligible(row, doc.retrievedAt, clock)) {
                candidates.push({ date: row.date, rawClose: row.rawClose, adjustedClose: row.adjustedClose, source: 'Yahoo Finance ' + expect.providerSymbol + ' raw close' });
            }
        });
        var corr = doc.corroborated;
        if (corr && corr.currency === expect.currency && isNum(corr.rawClose) && barEligible({ date: corr.date, rawClose: corr.rawClose }, null, clock)) {
            if (!candidates.some(function (row) { return row.date === corr.date; })) {
                candidates.push({ date: corr.date, rawClose: corr.rawClose, source: corr.source, url: corr.url || '' });
            }
        }
        candidates.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
        if (!candidates.length) {
            fallback.reason = 'No completed session is eligible at ' + now.date + ' ' + now.time + ' America/Toronto.';
            return fallback;
        }
        var last = candidates[candidates.length - 1];
        return {
            ok: true, eligible: true, fallback: false, value: last.rawClose, date: last.date,
            currency: expect.currency, source: last.source, url: last.url || '', basis: 'raw close',
            instrument: expect.instrument, providerSymbol: expect.providerSymbol,
            status: 'completed session, not a live quote', retrievedAt: doc.retrievedAt,
            calendarNote: doc.calendarNote || CALENDAR
        };
    }

    return { select: select, selectListing: selectListing, torontoParts: torontoParts, barEligible: barEligible, holidays: function (y) { return Object.keys(holidays(y)).sort(); }, CALENDAR: CALENDAR };
});
