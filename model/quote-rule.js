/* Eligible market observation. A newer print is not used while its session is incomplete. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunQuote = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function select(doc, filed, today) {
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
            instrument: 'tsx:TNZ'
        } : { ok: false, eligible: false, status: 'unavailable', value: null };

        if (!doc || doc.instrument !== 'tsx:TNZ' || doc.currency !== 'CAD' || doc.providerSymbol !== 'TNZ.TO') {
            fallback.reason = 'The retrieved observation is not TSX:TNZ in CAD.';
            return fallback;
        }
        var rows = (doc.sessions || []).filter(function (row) {
            return row && row.complete === true && isNum(row.rawClose) && row.date;
        });
        if (!rows.length) {
            fallback.reason = 'No completed session is in the observation file.';
            return fallback;
        }
        var last = rows[rows.length - 1];
        var same = !isNum(last.adjustedClose) || Math.abs(last.adjustedClose - last.rawClose) < 0.001;
        if (!same) {
            fallback.reason = 'Raw and adjusted closes differ and no basis has been chosen.';
            return fallback;
        }
        var age = today ? (Date.parse(today + 'T00:00:00Z') - Date.parse(last.date + 'T00:00:00Z')) / 86400000 : 0;
        return {
            ok: true,
            eligible: true,
            fallback: false,
            value: last.rawClose,
            date: last.date,
            currency: 'CAD',
            source: 'Yahoo Finance TNZ.TO raw close. No dividend or split in the retrieved year, so the adjusted close is the same.',
            basis: 'raw close',
            exchange: doc.exchange,
            timezone: doc.timezone,
            retrievedAt: doc.retrievedAt,
            instrument: 'tsx:TNZ',
            providerSymbol: 'TNZ.TO',
            status: age > 7 ? 'stale' : 'completed session, not a live quote',
            rejectedIncomplete: doc.incomplete || null
        };
    }

    return { select: select };
});
