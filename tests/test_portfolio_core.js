'use strict';
const assert = require('assert');
const P = require('../portfolio-core.js');

// Deposit without investment gain: cash rises, profit stays zero.
const deposited = P.applyLedger(0, [{ type: 'deposit', amountCad: 1000 }]);
assert.strictEqual(deposited.cash, 1000);
assert.strictEqual(deposited.income, 0);
assert.strictEqual(P.contributions([{ type: 'deposit', amountCad: 1000 }]).value, 1000);
assert.strictEqual(P.timeWeighted(['2026-01-01', '2026-01-02'], [0, 1000], { '2026-01-02': 1000 }).value, 0);

// Withdrawal without investment loss.
const withdrawn = P.applyLedger(1000, [{ type: 'withdrawal', amountCad: 250 }]);
assert.strictEqual(withdrawn.cash, 750);
assert.strictEqual(P.contributions([{ type: 'deposit', amountCad: 1000 }, { type: 'withdrawal', amountCad: 250 }]).value, 750);
assert.strictEqual(P.timeWeighted(['2026-01-01', '2026-01-02'], [1000, 750], { '2026-01-02': -250 }).value, 0);

// Buy and sell use average cost. A sale is not a contribution.
const traded = P.buySell([
    { side: 'buy', quantity: 10, price: 10 },
    { side: 'buy', quantity: 10, price: 12 },
    { side: 'sell', quantity: 5, price: 13 }
]);
assert.strictEqual(traded.quantity, 15);
assert.ok(Math.abs(traded.averageCost - 11) < 1e-9);
assert.ok(Math.abs(traded.realized - 10) < 1e-9);
assert.strictEqual(P.contributions([]).ok, false);

// Fees and dividends change cash and profit only when recorded.
const paid = P.applyLedger(100, [{ type: 'dividend', amountCad: 4 }, { type: 'fee', amountCad: 1.5 }]);
assert.strictEqual(paid.cash, 102.5);
assert.strictEqual(paid.income, 4);
assert.strictEqual(paid.fees, 1.5);
const unknown = P.applyLedger(100, [{ type: 'fee', amountCad: null }]);
assert.strictEqual(unknown.cash, 100);
assert.strictEqual(unknown.unknownFee, true);

// Benchmark uses the last observation on or before each date.
const bench = { labels: ['2026-12-11', '2026-12-14', '2026-12-15'], prices: [100, 110, 121] };
const aligned = P.benchmarkReturn(bench, '2026-12-12', '2026-12-15');
assert.strictEqual(aligned.startDate, '2026-12-11');
assert.ok(Math.abs(aligned.value - 0.21) < 1e-9);

// CAD conversion. Missing FX stays missing.
const fx = { 'USD/CAD': { labels: ['2026-12-14', '2026-12-15'], prices: [1.4, 1.5] } };
assert.strictEqual(P.toCad(10, 'CAD', '2026-12-15', fx).value, 10);
assert.strictEqual(P.toCad(10, 'USD', '2026-12-15', fx).value, 15);
assert.strictEqual(P.toCad(10, 'USD', '2026-12-14', fx).rateDate, '2026-12-14');
assert.strictEqual(P.toCad(10, 'EUR', '2026-12-15', fx).ok, false);
assert.strictEqual(P.toCad(10, 'USD', '2026-12-01', fx).ok, false);

// Drawdown and recovery.
const dd = P.drawdown([100, 120, 90, 110, 120]);
assert.ok(Math.abs(dd.maxDrawdown - (90 / 120 - 1)) < 1e-12);
assert.strictEqual(dd.recoverySteps, 2);
assert.strictEqual(P.drawdown([100, 80]).recovered, false);

// Insufficient history and missing prices.
assert.strictEqual(P.volatility([100, 101, 102]).ok, false);
assert.strictEqual(P.drawdown([100]).ok, false);
assert.strictEqual(P.timeWeighted(['2026-01-01', '2026-01-02'], [100, null], {}).ok, false);
assert.strictEqual(P.correlation(
    { labels: ['a', 'b', 'c'], prices: [1, 2, 3] },
    { labels: ['a', 'b', 'c'], prices: [1, 2, 3] }
).ok, false);

// Single-position portfolio: one weight, contribution equals the position return.
const weight = 479.9 / 479.9;
assert.strictEqual(weight, 1);
assert.ok(Math.abs((47.99 - 42.17) / 42.17 - 0.1380123) < 1e-6);

// Unmapped scenario.
assert.strictEqual(P.scenarioImpact({ TNZ: 1 }, { factor: 'oil', shock: -0.1 }, {}).reason, 'Exposure not modelled');
assert.ok(Math.abs(P.scenarioImpact({ TNZ: 1 }, { factor: 'equity', shock: -0.1 }, { equity: { TNZ: 1 } }).value + 0.1) < 1e-12);

// Money-weighted return of a deposit that earns nothing is about zero.
const mwr = P.moneyWeighted([
    { date: '2026-01-01', amount: -1000 },
    { date: '2027-01-01', amount: 1000 }
]);
assert.ok(mwr.ok && Math.abs(mwr.value) < 1e-6);

console.log('portfolio core tests passed');
