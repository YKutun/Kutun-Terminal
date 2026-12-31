'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const H = require('../holdings.js');
const X = require('../portfolio-exposure.js');
const Cve = require('../model/cve-model.js');
const CveData = require('../model/cve-data.json');
const Tenaz = require('../model/tenaz-model.js');
const TenazData = require('../model/tenaz-data.json');
const Quotes = require('../model/held-option-quotes.json');

const holdingsPath = path.join(__dirname, '..', 'data', 'private', 'holdings.json');
const holdings = JSON.parse(fs.readFileSync(holdingsPath, 'utf8'));
const checked = H.validatePrivate(holdings);
assert.strictEqual(checked.ok, true, checked.errors.join('; '));

const tenaz = holdings.holdings.filter(function (r) { return r.id === 'tnz-2026-12-14-me'; })[0];
assert.ok(tenaz, 'existing Tenaz lot is preserved');
assert.strictEqual(tenaz.quantity, 10);
assert.strictEqual(tenaz.entry_price, 42.17);
assert.strictEqual(tenaz.ticker, 'TNZ');

const shares = holdings.holdings.filter(function (r) { return r.id === 'cve-2026-12-31-me'; })[0];
assert.ok(shares, 'CVE share lot is stored');
assert.strictEqual(shares.quantity, 15);
assert.strictEqual(shares.entry_price, 38.62);
assert.strictEqual(H.costBeforeFees(shares.quantity, shares.entry_price), 579.30);
assert.strictEqual(shares.fees, null);

const call = holdings.holdings.filter(function (r) { return r.id === 'cve-call-20290119-45-me'; })[0];
assert.ok(call, 'CVE call lot is stored');
assert.strictEqual(call.instrument_type, 'call');
assert.strictEqual(call.quantity, 1);
assert.notStrictEqual(call.quantity, 100);
assert.strictEqual(call.multiplier, 100);
assert.strictEqual(call.strike, 45);
assert.strictEqual(call.expiry, '2029-01-19');
assert.strictEqual(H.optionConsideration(call), 560.04);
assert.ok(/inferred/.test(call.fee_note));

const lots = H.fileToLots(checked.rows);
assert.strictEqual(lots.length, 3);
assert.strictEqual(lots.filter(function (l) { return l.instrumentType === 'call'; }).length, 1);
assert.strictEqual(lots.filter(function (l) { return l.ticker === 'CVE' && l.instrumentType === 'equity'; })[0].quantity, 15);
assert.strictEqual(lots.filter(function (l) { return l.instrumentType === 'call'; })[0].quantity, 1);
assert.strictEqual(lots.filter(function (l) { return l.instrumentType === 'call'; })[0].consideration, 560.04);
assert.notStrictEqual(lots.filter(function (l) { return l.instrumentType === 'call'; })[0].instrumentId, 'tsx:CVE');

const markedCall = H.markLot(lots.filter(function (l) { return l.instrumentType === 'call'; })[0], { value: 5.375, date: '2026-12-31', currency: 'CAD' });
assert.strictEqual(markedCall.marketValue, 537.5);
assert.strictEqual(markedCall.multiplier, 100);

assert.ok(Math.abs(X.callBreakeven(45, 5.60) - 50.60) < 1e-9);
assert.strictEqual(X.optionCost(call), 560.04);
assert.strictEqual(X.callExpiryPayoff(40, 45, 1, 100, 560.04), -560.04);
assert.strictEqual(X.callExpiryPayoff(50.60, 45, 1, 100, 560.04), -0.04);
assert.ok(Math.abs(X.callExpiryPayoff(60, 45, 1, 100, 560.04) - 939.96) < 1e-9);
assert.strictEqual(X.callExpiryValue(40, 45, 1, 100), 0);

const missing = X.markPosition(lots[2], null);
assert.strictEqual(missing.marketValue, null);
assert.notStrictEqual(missing.marketValue, 0);

const incomplete = X.bookTotals([
    { marketValue: 467.20, cost: 421.70, valuationComplete: true },
    { marketValue: 573.30, cost: 579.30, valuationComplete: true },
    { marketValue: null, cost: 560.04, valuationComplete: false }
]);
assert.strictEqual(incomplete.complete, false);
assert.strictEqual(incomplete.marketValue, null);
assert.ok(incomplete.pricedOnly > 0);
assert.ok(/not treated as zero/.test(incomplete.incompleteReason));

const first = H.appendHoldings(holdings, [shares, call, tenaz]);
assert.strictEqual(first.ok, true);
assert.strictEqual(first.added.length, 0);
assert.strictEqual(first.doc.holdings.length, holdings.holdings.length);
const second = H.appendHoldings(first.doc, [shares, call]);
assert.strictEqual(second.doc.holdings.length, holdings.holdings.length);

const quoteAsOf = new Date(Date.parse(Quotes.quoteTime) + 3600000).toISOString();
const quote = X.optionQuote(Quotes, { underlying: 'CVE', kind: 'call', expiry: '2029-01-19', strike: 45 }, quoteAsOf);
assert.strictEqual(quote.ok, true);
assert.ok(quote.value > 5 && quote.value < 6);
const stale = X.optionQuote(Quotes, { underlying: 'CVE', kind: 'call', expiry: '2029-01-19', strike: 45 }, new Date(Date.parse(Quotes.quoteTime) + 48 * 3600000).toISOString());
assert.strictEqual(stale.ok, false);
assert.strictEqual(stale.stale, true);

const model = X.validateCallModel();
assert.strictEqual(model.ok, true);
assert.ok(model.higherSpot > model.base);
assert.ok(model.higherVol > model.base);
assert.ok(model.lessTime < model.base);
assert.strictEqual(model.expiry, 5);

const iv = X.impliedVol('call', quote.value, 38.37, 45, X.yearsBetween('2026-12-31', '2029-01-19'), 0.0356, 0.88 / 38.22);
assert.strictEqual(iv.ok, true, iv.reason);

const rows = H.aggregate(lots, function (lot) {
    if (lot.instrumentType === 'call') return quote;
    if (lot.ticker === 'CVE') return { value: 38.22, date: '2026-12-29', currency: 'CAD', source: 'test' };
    return { value: 46.72, date: '2026-12-29', currency: 'CAD', source: 'test' };
});
assert.strictEqual(rows.length, 3);
const ctx = {
    Cve: Cve,
    Tenaz: Tenaz,
    cveData: CveData,
    tenazData: TenazData,
    tenazInputs: Tenaz.buildDefaultInputs(TenazData),
    cvePrice: 38.22,
    optionSpot: 38.37,
    optionQuote: quote,
    impliedVol: iv,
    asOfDate: '2026-12-31',
    rate: 0.0356,
    dividendYield: 0.88 / 38.22
};
const wti = X.runScenario(rows, X.defaultScenarios().filter(function (s) { return s.id === 'wti-down'; })[0], ctx);
assert.ok(wti.positions.some(function (p) { return p.ticker === 'CVE' && p.ok; }));
assert.ok(wti.positions.some(function (p) { return p.instrumentType === 'call' && p.ok; }));
const equity = X.runScenario(rows, X.defaultScenarios().filter(function (s) { return s.id === 'equity-down'; })[0], ctx);
assert.ok(equity.positions.every(function (p) { return p.ok === false; }));
const noQuote = X.runScenario(rows, X.defaultScenarios().filter(function (s) { return s.id === 'iv-up'; })[0], Object.assign({}, ctx, { optionQuote: null }));
assert.ok(noQuote.positions.filter(function (p) { return p.instrumentType === 'call'; })[0].ok === false);

const summary = X.decisionSummary(rows, [wti, equity], { CVE: 38.22, TNZ: 46.72 });
assert.strictEqual(summary.premiumAtRisk, 560.04);
assert.ok(summary.unmodelled.length >= 3);

console.log('portfolio exposure tests passed');
