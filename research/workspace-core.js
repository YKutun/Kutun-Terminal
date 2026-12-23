/* Research workspace helpers: list rows, filters, review counts, revision timeline. Pure functions. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunWorkspace = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var SECTIONS = [
        ['overview', 'Overview'],
        ['evidence', 'Evidence'],
        ['impact', 'Impact map'],
        ['review', 'Review'],
        ['history', 'History']
    ];
    var VALUATION_MODELS = { TNZ: 'Tenaz Energy model' };
    var DECISION_LABELS = { '': 'No decision', buy: 'Buy', pass: 'Pass', watch: 'Watch' };

    function latestEntry(journal) {
        var list = (journal || []).slice().sort(function (a, b) {
            return String(b.observationDate || '').localeCompare(String(a.observationDate || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
        return list[0] || null;
    }
    function valuationFor(ticker) {
        var t = String(ticker || '').trim().toUpperCase().replace(/\.(TO|TSX)$/, '').replace(/^TSX:/, '');
        return VALUATION_MODELS[t] || '';
    }

    // newCounts: { thesisId: number|null } from the review desk.
    function rowFor(t, opts) {
        opts = opts || {};
        var today = opts.today || '';
        var latest = latestEntry(t.journal);
        var review = (latest && latest.nextReviewDate) || t.nextReviewDate || '';
        var counts = opts.newCounts || {};
        return {
            id: t.id,
            title: t.title && t.title.trim() ? t.title : '(untitled)',
            company: t.company || ((t.aliases || []).filter(function (a) { return a && a.indexOf(':') < 0; })[0]) || t.ticker || '',
            ticker: t.ticker || '',
            status: t.status || 'draft',
            lastReview: opts.lastReview || '',
            nextCatalyst: t.catalysts || '',
            sector: t.industryExposure || '',
            horizon: t.timing || '',
            updated: String(t.updatedAt || '').slice(0, 10),
            nextReview: review,
            overdue: !!(review && today && review < today),
            dueToday: !!(review && today && review === today),
            decision: latest ? (DECISION_LABELS[latest.decision || ''] || latest.decision) : 'No decision',
            newEvidence: Object.prototype.hasOwnProperty.call(counts, t.id) ? counts[t.id] : null,
            valuation: valuationFor(t.ticker),
            example: !!t.example,
            revisions: (t.revisions || []).length
        };
    }

    function addDays(ymd, n) {
        var d = new Date(ymd + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    }

    // filter = { query, status, sector, review: ''|'overdue'|'week'|'unscheduled', today }
    function filterRows(rows, f) {
        f = f || {};
        var q = String(f.query || '').trim().toLowerCase();
        var week = f.today ? addDays(f.today, 7) : '';
        return rows.filter(function (r) {
            if (q && (r.title + ' ' + r.ticker + ' ' + r.sector).toLowerCase().indexOf(q) < 0) return false;
            if (f.status && r.status !== f.status) return false;
            if (f.sector && r.sector !== f.sector) return false;
            if (f.review === 'overdue' && !(r.overdue || r.dueToday)) return false;
            if (f.review === 'week' && !(r.nextReview && r.nextReview <= week)) return false;
            if (f.review === 'unscheduled' && r.nextReview) return false;
            return true;
        });
    }

    var SORTS = {
        review: function (a, b) {
            if (!a.nextReview !== !b.nextReview) return a.nextReview ? -1 : 1;
            return a.nextReview.localeCompare(b.nextReview) || a.title.localeCompare(b.title);
        },
        updated: function (a, b) { return b.updated.localeCompare(a.updated) || a.title.localeCompare(b.title); },
        name: function (a, b) { return a.title.localeCompare(b.title); },
        status: function (a, b) { return a.status.localeCompare(b.status) || a.title.localeCompare(b.title); },
        evidence: function (a, b) { return (b.newEvidence || 0) - (a.newEvidence || 0) || a.title.localeCompare(b.title); }
    };
    function sortRows(rows, key) {
        return rows.slice().sort(SORTS[key] || SORTS.review);
    }

    function sectors(rows) {
        var seen = {};
        rows.forEach(function (r) { if (r.sector) seen[r.sector] = true; });
        return Object.keys(seen).sort();
    }

    function reviewCounts(rows, today) {
        var week = addDays(today, 7);
        var c = { overdue: 0, today: 0, week: 0, unscheduled: 0 };
        rows.forEach(function (r) {
            if (!r.nextReview) c.unscheduled += 1;
            else if (r.nextReview < today) c.overdue += 1;
            else if (r.nextReview === today) c.today += 1;
            else if (r.nextReview <= week) c.week += 1;
        });
        return c;
    }

    function recentChanges(theses, n) {
        var out = [];
        (theses || []).forEach(function (t) {
            (t.revisions || []).forEach(function (rev) {
                out.push({ thesisId: t.id, title: t.title || '(untitled)', at: rev.savedAt, summary: rev.summary || 'Saved', kind: 'revision' });
            });
            (t.journal || []).forEach(function (j) {
                out.push({ thesisId: t.id, title: t.title || '(untitled)', at: j.createdAt || j.observationDate, summary: (DECISION_LABELS[j.decision || ''] || '') + (j.changed ? ': ' + j.changed : ''), kind: 'journal' });
            });
        });
        out.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
        return out.slice(0, n || 5);
    }

    // Revisions oldest first, plus the current record as the last entry.
    function timeline(t) {
        var revs = (t.revisions || []).slice().sort(function (a, b) { return String(a.savedAt || '').localeCompare(String(b.savedAt || '')); });
        return revs.map(function (r, i) { return { id: r.id, label: 'v' + (i + 1) + ' · ' + String(r.savedAt || '').slice(0, 16).replace('T', ' '), summary: r.summary || 'Saved', at: r.savedAt }; })
            .concat([{ id: 'current', label: 'Current', summary: 'The record as it is now', at: t.updatedAt }]);
    }

    // Compare any two versions. thesisApi supplies readRevision and compareThesis from thesis.js.
    function compareVersions(t, olderId, newerId, thesisApi) {
        function read(id) { return id === 'current' ? t : thesisApi.readRevision(t, id); }
        var a = read(olderId), b = read(newerId);
        if (!a || !b) return { ok: false, error: 'One of those versions is not on this thesis.' };
        return { ok: true, older: olderId, newer: newerId, changes: thesisApi.compareThesis(b, a) };
    }

    // Read-only worked example. It is never saved and never creates a position.
    function tenazExample(blank) {
        var q3 = 'https://www.tenazenergy.com/s/Q3-2026-Report.pdf';
        var dec = 'https://www.tenazenergy.com/s/Operational-Update-and-Increased-Credit-Facility-December-14-2026.pdf';
        var t = blank;
        t.id = 'example-tenaz-readonly';
        t.example = true;
        t.readOnly = true;
        t.title = 'Tenaz Energy: Dutch gas growth meets a high TTF (read-only example)';
        t.ticker = 'TNZ';
        t.status = 'monitoring';
        t.development = 'TTF averaged EUR 63.94/MWh in Q3 2026 and was about EUR 85/MWh at the November 4 report, which Tenaz attributes to the Middle East war and EU storage at 74% versus a 90% five-year average.';
        t.geography = 'Netherlands (TTF), Alberta (WTI, AECO)';
        t.industryExposure = 'Energy: European natural gas';
        t.links = [
            { effect: 'Higher realized gas price on unhedged volumes', mechanism: 'Netherlands gas sells at TTF-linked prices; 72% of Q4 2026 and 48% of 2027 TTF volumes are hedged at lower strikes.' },
            { effect: 'Production growth into 2027', mechanism: 'Guidance 26,000-30,000 boe/d for 2027; K17-FA-102B came on production in December 2026.' },
            { effect: 'Cash flow funds growth and deleveraging', mechanism: 'Net debt C$366.1M at Q3 2026, 0.7x annualized FFO; RBL raised to C$300M and undrawn.' }
        ];
        t.beneficiaries = 'Unhedged European gas producers.';
        t.adverselyAffected = 'European industrial gas users.';
        t.timing = '12-24 months';
        t.catalysts = 'Q4 2026 results and 2027 guidance; L09 and L13 wells in 2027; year-end 2026 reserve report; hedge additions.';
        t.evidence = [
            { kind: 'sourced', text: 'TTF averaged EUR 63.94/MWh in Q3 2026; EU storage 74% vs 90% five-year average.', sourceUrl: q3, sourceDate: '2026-11-04', note: 'Commodity Environment' },
            { kind: 'sourced', text: 'K17-FA-102B tested 34.6 MMcf/d gross, constrained by test equipment; on production at a restricted 24.7 MMcf/d gross.', sourceUrl: dec, sourceDate: '2026-12-14', note: 'Test rates are not long-term performance.' }
        ];
        t.counterevidence = [
            { kind: 'sourced', text: 'Hedges cap near-term upside: Q4 2026 72% at EUR 35.70/MWh; 2027 48% at EUR 39.50/MWh.', sourceUrl: q3, sourceDate: '2026-11-04', note: '' },
            { kind: 'assumption', text: 'LNG supply growth could pull TTF back toward the consultant deck (about EUR 31/MWh in 2029).', sourceUrl: '', sourceDate: '', note: 'Hypothesis.' }
        ];
        t.marketExpectations = 'No verified current share price is stored. Enter a sourced observation in Valuation & Credit.';
        t.supportConditions = '2027 production inside guidance while TTF stays above the model path.';
        t.invalidateConditions = '2027 production below 26,000 boe/d, or TTF back under EUR 35/MWh with the hedge book rolled off.';
        t.nextReviewDate = '';
        t.holding = null;
        return t;
    }

    return {
        tenazExample: tenazExample,
        SECTIONS: SECTIONS, rowFor: rowFor, filterRows: filterRows, sortRows: sortRows, sectors: sectors,
        reviewCounts: reviewCounts, recentChanges: recentChanges, timeline: timeline, compareVersions: compareVersions,
        valuationFor: valuationFor, addDays: addDays
    };
});
