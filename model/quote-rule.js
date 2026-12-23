/* Eligible market observation. A newer print is not used while its session is incomplete. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunQuote = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var HOLIDAYS = { '2026-12-25': true, '2026-12-28': true, '2027-01-01': true };
    var EARLY = { '2026-12-24': '13:00' };
    var CALENDAR = 'Weekends are closed. Encoded TSX closures: 2026-12-24 at 13:00, 2026-12-25, 2026-12-28, 2027-01-01. Other holidays are not in this list.';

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

    function closeAt(dateStr) { return EARLY[dateStr] || '16:00'; }

    function sessionDay(dateStr) {
        var day = weekday(dateStr);
        return day !== 0 && day !== 6 && !HOLIDAYS[dateStr];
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

    return { select: select, torontoParts: torontoParts, barEligible: barEligible, CALENDAR: CALENDAR };
});
