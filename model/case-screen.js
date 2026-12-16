/* Tenaz decision figures: peer coverage, reverse bounds, and the research packet. No downloads. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunCase = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function eligibleQuote(market) {
        var price = market && market.price;
        if (!price || !isNum(price.value) || !price.date) {
            return { status: 'unavailable', value: null, note: 'No dated market observation is filed.' };
        }
        return {
            status: 'dated observation, not a live quote',
            value: price.value,
            date: price.date,
            currency: price.currency || 'CAD',
            source: price.source || '',
            url: price.url || '',
            adjustment: 'Republished exchange close. Not a total return and not the DCF value.',
            stale: false
        };
    }

    function peerCoverage(o) {
        var name = o.name || 'Unnamed';
        var ev = null;
        var exclusions = [];
        var eligible = [];
        if (o.confirmed && o.currency === 'CAD' && isNum(o.marketCap) && isNum(o.netDebt)) {
            ev = o.marketCap + o.netDebt;
            eligible.push('Enterprise value = market cap + reported net debt, in CAD millions. Leases and decommissioning are not added again.');
        } else {
            exclusions.push('Enterprise value is not calculated. A price and a share count are not paired, or the figures are not in one currency.');
        }
        function add(label, value, period, definition) {
            if (!isNum(value) || !(value > 0)) {
                exclusions.push(label + ' is absent. It is not filled from another metric.');
                return;
            }
            if (ev == null) {
                exclusions.push(label + ' is on file (' + period + ', ' + definition + ') but has no enterprise value to divide.');
                return;
            }
            eligible.push(label + ' ' + period + ' (' + definition + ')');
        }
        add('EV/FFO', o.ffo, 'LTM', 'funds from operations');
        add('EV/FCF', o.fcf, 'LTM', 'free cash flow');
        if (o.ebitda == null) exclusions.push('EBITDA is not reported. EBITDAX, FFO, cash from operations, and free cash flow are not used in its place.');
        else add('EV/EBITDA', o.ebitda, o.ebitdaPeriod || 'stated period', 'EBITDA');
        if (o.ebitdax != null) exclusions.push('EBITDAX is recorded separately and is not renamed EBITDA.');
        if (o.productionPeriod && /nine|six|Q1|year-to-date|H1/i.test(o.productionPeriod)) {
            exclusions.push('Production (' + o.productionPeriod + ') is not labelled LTM.');
        }
        return {
            name: name,
            listing: o.listing || '',
            currency: o.currency || '',
            confirmed: !!o.confirmed,
            enterpriseValue: ev,
            eligible: eligible,
            exclusions: exclusions,
            source: o.source || '',
            missing: o.missing || ''
        };
    }

    function median(values) {
        var xs = values.filter(isNum).slice().sort(function (a, b) { return a - b; });
        if (!xs.length) return null;
        var mid = Math.floor(xs.length / 2);
        return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
    }

    function oneVariable(solve, target, lo, hi) {
        if (typeof solve !== 'function' || !isNum(target) || !(hi > lo)) {
            return { ok: false, reason: 'A target and a bound are required.' };
        }
        var flo = solve(lo), fhi = solve(hi);
        if (!isNum(flo) || !isNum(fhi)) return { ok: false, reason: 'The model did not return a number at the bounds.' };
        if ((flo - target) * (fhi - target) > 0) {
            return { ok: false, reason: 'No solution between ' + lo + ' and ' + hi + '. The price is outside this one-variable search.', atLow: flo, atHigh: fhi };
        }
        var a = lo, b = hi, fa = flo;
        for (var i = 0; i < 50; i++) {
            var m = (a + b) / 2;
            var fm = solve(m);
            if (!isNum(fm)) return { ok: false, reason: 'The model failed inside the search.' };
            if (Math.abs(fm - target) < 0.01 || Math.abs(b - a) < 1e-4) return { ok: true, value: m, residual: fm };
            if ((fa - target) * (fm - target) <= 0) { b = m; } else { a = m; fa = fm; }
        }
        return { ok: true, value: (a + b) / 2 };
    }

    function investigation(thesis) {
        var t = thesis || {};
        var sourced = (t.evidence || []).filter(function (c) { return c.kind === 'sourced'; }).map(function (c) { return c.text; });
        var beliefs = (t.evidence || []).filter(function (c) { return c.kind !== 'sourced'; }).map(function (c) { return c.text; });
        return [
            ['What I believe', beliefs.concat([t.development || '']).filter(Boolean).join(' ')],
            ['What the evidence supports', sourced.join(' ') || 'No sourced claim is stored on this thesis.'],
            ['What may already be in the price', t.marketExpectations || 'The market price and the model are separate. This thesis does not say what the price contains.'],
            ['Strongest counterargument', ((t.counterevidence || [])[0] || {}).text || 'Not recorded.'],
            ['What must happen in about two years', [t.timing, t.catalysts, t.supportConditions].filter(Boolean).join(' ')],
            ['What would invalidate it', t.invalidateConditions || 'Not recorded.'],
            ['Open questions', 'Netherlands opening tax base, Canada pool continuity, peer enterprise-value bridges outside Vermilion, and a measured equity beta.']
        ];
    }

    var REVIEW_HEADINGS = ['Findings', 'Evidence references', 'Alternative explanations', 'Suggested scenario tests', 'Research tasks'];

    function previewReview(text) {
        var raw = String(text || '').trim();
        if (!raw) return { ok: false, error: 'The review is empty. Nothing was saved.' };
        var sections = {};
        REVIEW_HEADINGS.forEach(function (h) { sections[h] = ''; });
        var current = 'Findings';
        raw.split(/\r?\n/).forEach(function (line) {
            var hit = REVIEW_HEADINGS.filter(function (h) { return line.trim().toLowerCase() === h.toLowerCase(); })[0];
            if (hit) current = hit;
            else sections[current] += (sections[current] ? '\n' : '') + line;
        });
        return {
            ok: true,
            sections: sections,
            appliesToModel: false,
            note: 'Accepting this stores a dated draft on the thesis. It does not change sourced facts or model assumptions.'
        };
    }

    function acceptReviewDraft(thesis, draft, iso) {
        var copy = JSON.parse(JSON.stringify(thesis || {}));
        if (!Array.isArray(copy.reviews)) copy.reviews = [];
        copy.reviews.push({ id: 'review-' + String(iso || ''), at: iso, status: 'draft', sections: draft.sections });
        return copy;
    }

    function researchPacket(parts) {
        var p = parts || {};
        var lines = ['# Tenaz research review packet', ''];
        lines.push('Question: ' + (p.question || 'Not selected.'));
        lines.push('Evidence cutoff: ' + (p.cutoff || 'Not recorded.'));
        lines.push('Scenario: ' + (p.scenario || 'Base'));
        lines.push('');
        lines.push('## Market observation');
        var q = p.quote || {};
        lines.push(q.value == null ? 'Unavailable.' : (q.currency + ' ' + q.value + ' on ' + q.date + '. ' + (q.source || '') + '. ' + (q.adjustment || '')));
        if (p.entry) lines.push('Entry comparison, separate from the market observation: ' + p.entry);
        lines.push('');
        lines.push('## Thesis');
        (p.investigation || []).forEach(function (row) { lines.push('### ' + row[0]); lines.push(row[1] || 'Not recorded.'); lines.push(''); });
        lines.push('## Valuation');
        lines.push(p.valuation || 'Not attached.');
        lines.push('');
        lines.push('## WACC');
        lines.push(p.wacc || 'Not attached.');
        lines.push('');
        lines.push('## Peers');
        lines.push(p.peers || 'Not attached.');
        lines.push('');
        lines.push('## What the price requires');
        lines.push(p.implied || 'Not attached.');
        lines.push('');
        lines.push('## Since the previous review');
        lines.push(p.since || 'No previous accepted review is stored.');
        if (!p.includePrivate) {
            lines.push('');
            lines.push('Private holdings and journal text are omitted.');
        } else if (p.privateText) {
            lines.push('');
            lines.push('## Private, included by choice');
            lines.push(p.privateText);
        }
        return lines.join('\n');
    }

    return {
        eligibleQuote: eligibleQuote,
        peerCoverage: peerCoverage,
        median: median,
        oneVariable: oneVariable,
        investigation: investigation,
        previewReview: previewReview,
        acceptReviewDraft: acceptReviewDraft,
        researchPacket: researchPacket,
        REVIEW_HEADINGS: REVIEW_HEADINGS
    };
});
