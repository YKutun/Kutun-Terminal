'use strict';
const assert = require('assert');
const Q = require('../model/quote-rule.js');
const R = require('../research/review-core.js');

const filed = { value: 42.11, date: '2026-12-15', currency: 'CAD', source: 'filed' };
const doc = {
    instrument: 'tsx:TNZ',
    currency: 'CAD',
    providerSymbol: 'TNZ.TO',
    timezone: 'America/Toronto',
    retrievedAt: '2026-12-23T17:20:00Z',
    sessions: [
        { date: '2026-12-21', rawClose: 47.47, adjustedClose: 47.47, complete: true },
        { date: '2026-12-23', rawClose: 48.51, adjustedClose: 48.51, complete: false }
    ],
    corroborated: { date: '2026-12-22', rawClose: 48.54, adjustedClose: 48.54, currency: 'CAD', source: 'secondary close', basis: 'raw close, secondary page' },
    incomplete: { date: '2026-12-23', rawClose: 48.51 },
    refresh: { ok: true }
};

const during = Q.select(doc, filed, null, '2026-12-23T17:20:00Z');
assert.strictEqual(during.value, 48.54);
assert.strictEqual(during.date, '2026-12-22');
assert.strictEqual(during.basis, 'raw close');
assert.ok(during.rejectedIncomplete);
assert.strictEqual(during.rejectedIncomplete.date, '2026-12-23');
assert.notStrictEqual(during.value, 48.51);

const afterCloseSameRetrieval = Q.select(doc, filed, null, '2026-12-23T21:30:00Z');
assert.strictEqual(afterCloseSameRetrieval.date, '2026-12-22');
assert.notStrictEqual(afterCloseSameRetrieval.value, 48.51);

const closed = JSON.parse(JSON.stringify(doc));
closed.retrievedAt = '2026-12-23T21:30:00Z';
closed.sessions[1].rawClose = 48.4;
closed.sessions[1].adjustedClose = 48.4;
const after = Q.select(closed, filed, null, '2026-12-23T21:30:00Z');
assert.strictEqual(after.date, '2026-12-23');
assert.strictEqual(after.value, 48.4);

const failed = JSON.parse(JSON.stringify(doc));
failed.refresh = { ok: false, error: 'provider down', preserved: true };
const kept = Q.select(failed, filed, null, '2026-12-23T17:20:00Z');
assert.strictEqual(kept.value, 48.54);
assert.strictEqual(kept.refreshFailed, true);
assert.ok(kept.status.indexOf('last-good') >= 0);

const staleDoc = JSON.parse(JSON.stringify(doc));
staleDoc.corroborated = null;
staleDoc.sessions = [{ date: '2026-12-01', rawClose: 45, adjustedClose: 45 }];
staleDoc.retrievedAt = '2026-12-02T22:00:00Z';
const stale = Q.select(staleDoc, filed, null, '2026-12-23T17:20:00Z');
assert.strictEqual(stale.status, 'stale');

const lot = { quantity: 10, entry_price: 42.17, fees: null };
const math = R.holdingMath(lot, during);
assert.strictEqual(math.cost, 421.7);
assert.strictEqual(math.value, 485.4);
assert.strictEqual(math.pnl, 63.7);
assert.ok(Math.abs(math.pct - (48.54 / 42.17 - 1)) < 1e-12);

const empty = R.emptyDoc();
assert.strictEqual(R.sinceReview(during, null).baseline, false);
const saved = R.appendReview(empty, { id: 'review-1', savedAt: '2026-12-23T18:00:00Z', observation: { value: 48.54, date: '2026-12-22' } });
assert.strictEqual(saved.ok, true);
const again = R.appendReview(saved.doc, { id: 'review-1', observation: { value: 99, date: '2026-12-23' } });
assert.strictEqual(again.ok, false);
assert.strictEqual(saved.doc.reviews[0].observation.value, 48.54);
const later = R.sinceReview({ value: 49 }, saved.doc.reviews[0]);
assert.strictEqual(later.baseline, true);

const news = R.classifyNews([
    { title: 'Tenaz operational update', url: 'https://example.test/a', published: '2026-12-14', retrievedAt: '2026-12-23' },
    { title: 'Tenaz operational update', url: 'https://example.test/a', published: '2026-12-14', retrievedAt: '2026-12-23' },
    { title: 'Unrelated bank headline', url: 'https://example.test/b', published: '2026-12-22', retrievedAt: '2026-12-23' }
], ['tenaz'], '2026-12-16T00:00:00Z', '2026-12-23');
assert.strictEqual(news.length, 1);
assert.strictEqual(news[0].newlyPublished, false);
assert.strictEqual(news[0].newlyRetrieved, true);
assert.ok(news[0].why.indexOf('tenaz') >= 0);

const w = R.weights([{ value: 485.4 }], null);
assert.strictEqual(w.label, 'share of recorded invested holdings');
assert.strictEqual(w.completeAllocation, false);
assert.strictEqual(R.exposures()[0].listingCurrency, 'CAD');
assert.ok(R.exposures()[0].economicCurrency.indexOf('EUR') >= 0);

const cases = R.scenarioCases();
assert.strictEqual(cases.length, 4);
assert.strictEqual(cases[0].ops.length, 1);
assert.strictEqual(cases[2].ops[0].key || cases[2].ops[0].path, 'scalars.probableDevPct');
assert.ok(cases[2].label.indexOf('Development-scope') >= 0);
assert.ok(cases[2].channel.indexOf('does not delay') >= 0);
assert.ok(cases[3].label.indexOf('Higher discount rate') >= 0);
assert.ok(cases[3].channel.indexOf('late cash flows are negative') >= 0);
const linked = R.scenarioHolding(485.4, 10, 10);
assert.strictEqual(linked.modeledValue, 100);
assert.strictEqual(linked.marketValue, 485.4);

const packet = R.packet({ quote: during, includePrivate: false, privateHolding: '10 shares' });
assert.ok(packet.indexOf('10 shares') < 0);
assert.ok(packet.indexOf('Private holdings') >= 0);
assert.ok(packet.indexOf('Investment question') >= 0);
const privateSnap = R.appendReview(empty, {
    id: 'review-private',
    savedAt: '2026-12-23T19:00:00Z',
    observation: { value: 48.54, date: '2026-12-22', currency: 'CAD' },
    holding: { instrument: 'tsx:TNZ', quantity: 10, entry: 42.17 },
    portfolioContext: { quantity: 10, cost: 421.7, value: 485.4, pnl: 63.7 },
    decision: 'Hold'
});
assert.strictEqual(privateSnap.review.holding.quantity, 10);
assert.strictEqual(privateSnap.review.portfolioContext.pnl, 63.7);
const exported = R.publicExport(privateSnap.doc);
assert.ok(!exported.reviews[0].portfolioContext);
assert.strictEqual(exported.reviews[0].holding.quantity, undefined);
assert.strictEqual(privateSnap.doc.reviews[0].holding.quantity, 10);
const compared = R.compareReviews(
    { decision: 'Hold', observation: { value: 48.54, date: '2026-12-22', currency: 'CAD' } },
    { decision: 'Watch', observation: { value: 47.47, date: '2026-12-21', currency: 'CAD' } }
);
assert.ok(compared.some(function (row) { return row.field === 'Decision'; }));

console.log('review workspace tests passed');
