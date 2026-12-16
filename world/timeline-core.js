// Future-event records. Official dates stay put. A forecast move keeps the previous belief.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunTimelineCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var STORE = 'kutun.timeline.v1';
    var LANES = ['monetary-policy', 'elections-policy', 'geopolitical', 'supply-demand', 'company-catalyst'];

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }

    function emptyBook() {
        return { schema: 1, kind: 'kutun-timeline', events: [] };
    }

    function blankEvent(id, iso) {
        return {
            id: id,
            title: '',
            type: 'user-forecast',
            geography: '',
            industries: [],
            officialDate: '',
            expectedStart: '',
            expectedEnd: '',
            impactStart: '',
            impactEnd: '',
            probability: null,
            probabilityEvent: '',
            probabilityHorizon: '',
            source: '',
            evidenceCutoff: '',
            rationale: '',
            alternatives: '',
            reviewDate: '',
            instruments: [],
            thesisIds: [],
            scenarioId: '',
            modelOps: [],
            links: [],
            createdAt: iso,
            updatedAt: iso,
            revisions: []
        };
    }

    function validateEvent(ev, errors) {
        if (!ev || typeof ev.id !== 'string' || !ev.id) errors.push('id is required');
        if (['scheduled', 'user-forecast', 'ongoing-risk', 'observed'].indexOf(ev.type) < 0) errors.push(ev.id + ' type is invalid');
        ['officialDate', 'expectedStart', 'expectedEnd', 'impactStart', 'impactEnd', 'reviewDate', 'evidenceCutoff'].forEach(function (k) {
            if (ev[k] && !isDate(ev[k])) errors.push(ev.id + ' ' + k + ' must be empty or YYYY-MM-DD');
        });
        if (ev.probability != null && (typeof ev.probability !== 'number' || ev.probability < 0 || ev.probability > 1)) errors.push(ev.id + ' probability must be empty or between 0 and 1');
        if (ev.probability != null && (!ev.probabilityEvent || !ev.probabilityHorizon)) errors.push(ev.id + ' probability needs an event and a horizon');
        if (LANES.indexOf(ev.lane) < 0 && ev.lane) errors.push(ev.id + ' lane is invalid');
    }

    function readBook(storage) {
        try {
            var raw = storage.getItem(STORE);
            if (!raw) return { ok: true, book: emptyBook(), empty: true };
            var doc = JSON.parse(raw);
            if (!doc || doc.kind !== 'kutun-timeline' || doc.schema !== 1 || !Array.isArray(doc.events)) return { ok: false, error: 'timeline store is unreadable', book: emptyBook() };
            return { ok: true, book: doc, empty: false };
        } catch (e) {
            return { ok: false, error: 'timeline store is unreadable', book: emptyBook() };
        }
    }

    function writeBook(storage, book) {
        var errors = [];
        (book.events || []).forEach(function (ev) { validateEvent(ev, errors); });
        if (errors.length) return { ok: false, error: errors[0] };
        var payload = JSON.stringify(book);
        try { storage.setItem(STORE, payload); } catch (e) { return { ok: false, error: 'storage write failed' }; }
        if (storage.getItem(STORE) !== payload) return { ok: false, error: 'storage readback mismatch' };
        return { ok: true, book: JSON.parse(payload) };
    }

    function addEvents(book, events) {
        var next = clone(book);
        var added = 0;
        events.forEach(function (ev) {
            if (next.events.some(function (e) { return e.id === ev.id; })) return;
            var errors = [];
            validateEvent(ev, errors);
            if (errors.length) return;
            next.events.push(clone(ev));
            added += 1;
        });
        return { book: next, added: added };
    }

    // Moves only the user's expected window. Official date, source, and past revisions stay.
    function moveForecast(event, start, end, reason, iso) {
        if (!event || event.type === 'observed') return { ok: false, error: 'an observed event date is not moved' };
        if (!isDate(start)) return { ok: false, error: 'expected start must be YYYY-MM-DD' };
        var next = clone(event);
        next.revisions = next.revisions || [];
        next.revisions.push({
            at: iso,
            reason: reason || '',
            previousExpectedStart: event.expectedStart || '',
            previousExpectedEnd: event.expectedEnd || '',
            officialDate: event.officialDate || ''
        });
        next.expectedStart = start;
        next.expectedEnd = end && isDate(end) ? end : start;
        next.updatedAt = iso;
        next.officialDate = event.officialDate || '';
        return { ok: true, event: next };
    }

    function scenarioCopy(valuation, spec) {
        if (!valuation || valuation.kind !== 'kutun-valuation' || valuation.schema !== 1) return { ok: false, error: 'valuation store was not changed' };
        var next = clone(valuation);
        next.scenarios = next.scenarios || {};
        if (next.scenarios[spec.id]) return { ok: true, already: true, doc: next };
        if (spec.id === 'base' || spec.id === 'bear' || spec.id === 'bull' || spec.id === 'custom' || spec.id === 'forwards') return { ok: false, error: 'built-in scenarios are not replaced' };
        next.scenarios[spec.id] = { id: spec.id, label: spec.label, builtIn: false, ops: spec.ops || [], note: spec.note || 'Copied from a timeline preview. Base was not edited.' };
        return { ok: true, already: false, doc: next };
    }

    function researchPacket(opts) {
        var lines = [];
        lines.push('# Research packet');
        lines.push('');
        lines.push('Question: ' + (opts.question || ''));
        lines.push('');
        (opts.events || []).forEach(function (ev) {
            lines.push('## ' + ev.title);
            lines.push('Type: ' + ev.type);
            lines.push('Official date: ' + (ev.officialDate || 'not established'));
            lines.push('User expected window: ' + (ev.expectedStart || 'not set') + ' to ' + (ev.expectedEnd || 'not set'));
            lines.push('Market-consensus date: ' + (ev.marketDate || 'not established'));
            lines.push('Evidence cutoff: ' + (ev.evidenceCutoff || 'not recorded'));
            lines.push('Rationale: ' + (ev.rationale || ''));
            lines.push('Revisions: ' + ((ev.revisions || []).length));
            lines.push('');
        });
        lines.push('Analogues are descriptive. They are not a forecast.');
        (opts.analogues || []).forEach(function (a) { lines.push('- ' + a); });
        lines.push('');
            lines.push('Contradictions and missing data: ' + (opts.missing || 'See the event cards. Private holdings are omitted unless a private export is chosen.'));
        if (opts.includePrivate) {
            lines.push('');
            lines.push('Private notes were included by an explicit choice.');
            lines.push(opts.privateText || '');
        }
        return lines.join('\n');
    }

    return {
        STORE: STORE, LANES: LANES, emptyBook: emptyBook, blankEvent: blankEvent,
        readBook: readBook, writeBook: writeBook, addEvents: addEvents, moveForecast: moveForecast,
        scenarioCopy: scenarioCopy, researchPacket: researchPacket, validateEvent: validateEvent
    };
});
