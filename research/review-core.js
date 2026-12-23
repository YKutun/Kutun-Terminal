/* Daily review calculations. Snapshots are copies. A later refresh does not rewrite them. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunReview = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var SCHEMA = 'kutun_reviews_v1';

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function round2(n) { return Math.round((n + 1e-9) * 100) / 100; }

    function emptyDoc() {
        return {
            schema: SCHEMA,
            updated: '',
            preferences: {
                investableCapital: null,
                cash: null,
                maxPosition: null,
                maxSector: null,
                liquidityReserve: null,
                reviewHorizon: null,
                scenarioLossTolerance: null
            },
            reviews: [],
            attribution: { notes: '', explanations: '', evidenceNeeded: '', manual: [] },
            catalystDates: {}
        };
    }

    function holdingMath(lot, quote) {
        if (!lot || !quote || !isNum(quote.value)) return null;
        var cost = round2(lot.quantity * lot.entry_price);
        var value = round2(lot.quantity * quote.value);
        var pnl = round2(value - cost);
        return {
            quantity: lot.quantity,
            entry: lot.entry_price,
            cost: cost,
            price: quote.value,
            date: quote.date,
            value: value,
            pnl: pnl,
            pct: lot.entry_price ? (quote.value / lot.entry_price - 1) : null,
            fees: lot.fees,
            feesNote: lot.fees == null ? 'Fees are unknown and are not treated as zero.' : ''
        };
    }

    function lastReview(doc) {
        var rows = (doc && doc.reviews) || [];
        return rows.length ? rows[rows.length - 1] : null;
    }

    function sinceReview(quote, review) {
        if (!review || !review.observation || !isNum(review.observation.value) || !quote || !isNum(quote.value)) {
            return { baseline: false, note: 'No saved review is a baseline. A historical review was not invented.' };
        }
        return {
            baseline: true,
            from: review.observation.value,
            fromDate: review.observation.date,
            change: round2(quote.value - review.observation.value),
            pct: quote.value / review.observation.value - 1
        };
    }

    function newsKey(item) {
        return String(item.url || '') + '|' + String(item.title || item.headline || '').toLowerCase();
    }

    function matchNews(item, aliases) {
        var text = ((item.title || item.headline || '') + ' ' + (item.summary || '')).toLowerCase();
        var hits = (aliases || []).filter(function (alias) { return text.indexOf(String(alias).toLowerCase()) >= 0; });
        return hits;
    }

    function classifyNews(items, aliases, lastReviewAt, retrievedAt) {
        var seen = {};
        var out = [];
        (items || []).forEach(function (item) {
            var key = newsKey(item);
            if (seen[key]) return;
            seen[key] = true;
            var hits = matchNews(item, aliases);
            if (!hits.length) return;
            var published = item.published || item.published_at || item.sourceDate || '';
            var retrieved = item.retrievedAt || retrievedAt || '';
            var publishedDay = String(published).slice(0, 10);
            var reviewDay = lastReviewAt ? String(lastReviewAt).slice(0, 10) : '';
            out.push({
                title: item.title || item.headline,
                url: item.url || item.link || '',
                published: published,
                retrievedAt: retrieved,
                newlyPublished: !!(reviewDay && publishedDay && publishedDay > reviewDay),
                newlyRetrieved: !!(reviewDay && retrieved && String(retrieved).slice(0, 10) >= reviewDay && !(publishedDay && publishedDay > reviewDay)),
                match: hits.join(', '),
                why: 'Matched ' + hits.join(', ')
            });
        });
        return out;
    }

    function weights(holdings, cash) {
        var invested = 0;
        (holdings || []).forEach(function (row) { if (isNum(row.value)) invested += row.value; });
        var knownCash = isNum(cash);
        var denom = knownCash ? invested + cash : invested;
        return {
            invested: round2(invested),
            cash: knownCash ? cash : null,
            denominator: denom ? round2(denom) : null,
            label: knownCash ? 'share of recorded invested holdings plus entered cash' : 'share of recorded invested holdings',
            completeAllocation: false,
            note: knownCash
                ? 'Cash was entered by the user. This is still not a statement of total savings.'
                : 'Cash and account balances are unknown. Weights are the share of recorded invested holdings, not a complete portfolio allocation.'
        };
    }

    function exposures() {
        return [{
            instrument: 'tsx:TNZ',
            listingCurrency: 'CAD',
            sector: 'Energy, natural gas and oil',
            geography: 'Netherlands gas and Alberta oil',
            commodity: 'TTF / European gas on unhedged Netherlands volumes; AECO and oil on the Canadian assets',
            economicCurrency: 'EUR revenue on Netherlands gas, CAD reporting and listing, USD-linked oil',
            rates: '12% senior notes to 2029; RBL undrawn after the 14 Dec 2026 increase to C$300 million',
            execution: 'Development wells, facility throughput, and hedge roll-off',
            source: 'Company filings and the 14 Dec 2026 operational update',
            confidence: 'medium: operating geography is disclosed; hedge volumes and realized differentials still move the cash result'
        }];
    }

    function scenarioCases() {
        return [
            { id: 'review-gas-stress', label: 'Sustained gas-price stress', ops: [{ type: 'scale', key: 'ttf', factor: 0.75, label: 'TTF -25% in every period' }], channel: 'TTF only. Hedges, tax, and the discount rate are not shocked again.' },
            { id: 'review-normalize', label: 'Normalization / de-escalation', ops: [{ type: 'scale', key: 'ttf', factor: 0.9, label: 'TTF -10% in every period' }], channel: 'TTF only. This is a lower price path, not a second copy of the stress case.' },
            { id: 'review-delay', label: 'Development-scope reduction', ops: [{ type: 'set', path: 'scalars.probableDevPct', value: 0.5, label: 'Half of probable reserves developed' }], channel: 'This lowers the share of probable reserves developed. It does not delay production timing. TTF is unchanged.' },
            { id: 'review-funding', label: 'Higher discount rate', ops: [{ type: 'set', path: 'scalars.discountRate', value: 0.14, label: 'Discount rate 14%' }], channel: 'Discount rate only. The 12% note coupon is contractual and is not rewritten. A higher discount rate can raise modeled value when late cash flows are negative, because those abandonment outflows are discounted more heavily. A floored zero is a financing diagnostic, not a stock price.' }
        ];
    }

    function scenarioHolding(marketValue, perShare, quantity) {
        if (!isNum(perShare) || !isNum(quantity)) return null;
        var modeled = round2(perShare * quantity);
        return {
            marketValue: marketValue,
            intrinsicPerShare: perShare,
            modeledValue: modeled,
            difference: isNum(marketValue) ? round2(modeled - marketValue) : null
        };
    }

    function appendReview(doc, snapshot) {
        var next = clone(doc || emptyDoc());
        if (!snapshot || !snapshot.id) return { ok: false, error: 'review id is required', doc: next };
        if ((next.reviews || []).some(function (row) { return row.id === snapshot.id; })) {
            return { ok: false, error: 'that review id is already saved and was not rewritten', doc: next };
        }
        var frozen = clone(snapshot);
        frozen.immutable = true;
        next.reviews = (next.reviews || []).concat([frozen]);
        next.updated = snapshot.savedAt || '';
        return { ok: true, doc: next, review: frozen };
    }

    function rewriteBlocked(doc, id, observation) {
        var row = ((doc && doc.reviews) || []).filter(function (item) { return item.id === id; })[0];
        if (!row) return { ok: false, error: 'missing review' };
        if (observation && row.observation && observation.value !== row.observation.value) {
            return { ok: true, unchanged: true, value: row.observation.value };
        }
        return { ok: true, unchanged: true, value: row.observation && row.observation.value };
    }

    function packet(opts) {
        var o = opts || {};
        var lines = [];
        lines.push('# Tenaz review packet');
        lines.push('Changes, contradictions, questions, and scenario tests. This is not a trade instruction.');
        lines.push('');
        lines.push('## Investment question');
        lines.push(o.question || 'Do the recorded Tenaz hypotheses still hold after the latest eligible observation and evidence?');
        lines.push('');
        lines.push('## Observation');
        if (o.quote) lines.push(o.quote.currency + ' ' + o.quote.value + ' on ' + o.quote.date + '. ' + o.quote.basis + '. ' + o.quote.source);
        lines.push('Price change since entry: ' + (o.sinceEntry || 'unavailable'));
        lines.push('Price change since last saved review: ' + (o.sinceReview || 'no saved review baseline'));
        lines.push('');
        lines.push('## What changed');
        (o.changes || []).forEach(function (line) { lines.push('- ' + line); });
        lines.push('');
        lines.push('## Evidence references');
        (o.evidence || o.changes || []).forEach(function (line) { lines.push('- ' + line); });
        lines.push('');
        lines.push('## Assumptions');
        (o.assumptions || ['User beliefs remain hypotheses under investigation.', 'Model values are assumption-dependent and are not the market price.']).forEach(function (line) { lines.push('- ' + line); });
        lines.push('');
        lines.push('## Contradictions and missing data');
        (o.gaps || []).forEach(function (line) { lines.push('- ' + line); });
        lines.push('');
        lines.push('## Research tasks');
        (o.questions || []).forEach(function (line) { lines.push('- ' + line); });
        lines.push('');
        lines.push('## Scenario tests');
        (o.scenarios || []).forEach(function (line) { lines.push('- ' + line); });
        if (o.includePrivate) {
            lines.push('');
            lines.push('## Private holding');
            lines.push(o.privateHolding || '');
            lines.push('## Journal');
            lines.push(o.journal || '(empty)');
        } else {
            lines.push('');
            lines.push('Private holdings and journal text are omitted.');
        }
        return lines.join('\n');
    }

    function compareReviews(current, prior) {
        if (!current || !prior) return [];
        var fields = [
            ['decision', 'Decision'],
            ['rationale', 'Rationale'],
            ['findings', 'Findings'],
            ['nextReviewDate', 'Next review'],
            ['scenario', 'Scenario']
        ];
        var changes = [];
        fields.forEach(function (pair) {
            var before = prior[pair[0]] || '';
            var after = current[pair[0]] || '';
            if (String(before) !== String(after)) changes.push({ field: pair[1], before: before, after: after });
        });
        var priorObs = prior.observation || {};
        var currentObs = current.observation || {};
        if (priorObs.value !== currentObs.value || priorObs.date !== currentObs.date) {
            changes.push({
                field: 'Observation',
                before: (priorObs.currency || '') + ' ' + (priorObs.value == null ? '' : priorObs.value) + ' on ' + (priorObs.date || ''),
                after: (currentObs.currency || '') + ' ' + (currentObs.value == null ? '' : currentObs.value) + ' on ' + (currentObs.date || '')
            });
        }
        return changes;
    }

    function publicExport(doc) {
        var next = clone(doc || emptyDoc());
        (next.reviews || []).forEach(function (row) {
            delete row.privateHolding;
            delete row.journal;
            delete row.portfolioContext;
            if (row.holding) row.holding = { instrument: row.holding.instrument || 'tsx:TNZ' };
        });
        return next;
    }

    return {
        SCHEMA: SCHEMA,
        emptyDoc: emptyDoc,
        holdingMath: holdingMath,
        lastReview: lastReview,
        sinceReview: sinceReview,
        classifyNews: classifyNews,
        weights: weights,
        exposures: exposures,
        scenarioCases: scenarioCases,
        scenarioHolding: scenarioHolding,
        appendReview: appendReview,
        rewriteBlocked: rewriteBlocked,
        packet: packet,
        compareReviews: compareReviews,
        publicExport: publicExport
    };
});
