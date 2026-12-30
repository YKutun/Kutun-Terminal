'use strict';

const path = require('path');
const D = require(path.join(__dirname, '..', 'model', 'decision-core.js'));
const F = require(path.join(__dirname, '..', 'model', 'fin-core.js'));
const T = require(path.join(__dirname, '..', 'model', 'tenaz-model.js'));
const data = require(path.join(__dirname, '..', 'model', 'tenaz-data.json'));
const P = require(path.join(__dirname, '..', 'portfolio-core.js'));

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 1e-6 : tol); }

const base = T.buildDefaultInputs(data);
const baseCopy = JSON.stringify(base);

console.log('\n── reverse solver ──');
const linear = D.solveOne(function (x) { return 2 * x + 1; }, 11, 0, 10, { tol: 1e-6 });
assert('solver finds a linear root', linear.ok && near(linear.value, 5, 1e-4));
const none = D.solveOne(function (x) { return x; }, 50, 0, 10);
assert('solver reports no valid solution', !none.ok && /No solution/.test(none.reason));
const hump = D.solveOne(function (x) { return -Math.pow(x - 5, 2) + 10; }, 6, 0, 10, { samples: 11 });
assert('solver refuses a non-monotonic curve', !hump.ok && /not monotonic/.test(hump.reason));

const price = 46.72;
const implied = D.impliedCases(T, F, data, base, price);
const ttf = implied.find(function (r) { return r.id === 'ttf'; });
const decline = implied.find(function (r) { return r.id === 'decline'; });
const discount = implied.find(function (r) { return r.id === 'discount'; });
const contingent = implied.find(function (r) { return r.id === 'contingent'; });
assert('TTF shift can match the observed close', ttf.ok && ttf.implied > 20 && ttf.implied < 40);
assert('decline solve reports no solution or a bounded value', decline.ok || /No solution|not monotonic/.test(decline.reason));
assert('discount-rate solve does not invent a match', !discount.ok);
assert('full 2C conversion does not match the observed close', !contingent.ok);
assert('base inputs are unchanged after implied solves', JSON.stringify(base) === baseCopy);

console.log('\n── resources ──');
const book = D.resourceBook(data.reserves);
assert('reserve layers do not double count 1P inside 2P', book.ok && book.proved === 57389 && book.twoP === 91729);
assert('2C is not marked as booked', book.layers.find(function (l) { return l.id === 'c2'; }).booked === false);
const zero = D.conversionCase(38005, 0, { recoverableVolume: 38005, developmentTiming: 'missing-ok', developmentCapex: 1, operatingCosts: 1, taxAndRoyalties: 1, abandonment: 1, discountRate: 0.1 });
const full = D.conversionCase(38005, 1, { recoverableVolume: 38005, developmentTiming: 'x', developmentCapex: 1, operatingCosts: 1, taxAndRoyalties: 1, abandonment: 1, discountRate: 0.1 });
const over = D.conversionCase(38005, 1.2, {});
assert('zero conversion risked volume is zero', zero.riskedVolume === 0);
assert('full conversion keeps the disclosed 2C volume', full.riskedVolume === 38005);
assert('conversion above 100% is flagged', over.infeasible === true);
const zeroVal = D.tenazValue(T, F, data, base, [{ type: 'set', path: 'scalars.includeContingent', value: 1 }, { type: 'set', path: 'scalars.contingentChance', value: 0 }]);
const baseVal = T.evaluate(data, base).perShare;
const fullVal = D.tenazValue(T, F, data, base, [{ type: 'set', path: 'scalars.includeContingent', value: 1 }, { type: 'set', path: 'scalars.contingentChance', value: 1 }]);
assert('zero contingent chance matches the base DCF', near(zeroVal, baseVal, 1e-9));
assert('full contingent conversion raises value but stays below the market close', fullVal > baseVal && fullVal < price);

console.log('\n── bridge and hedges ──');
const afterTtf = D.tenazValue(T, F, data, base, [{ type: 'scale', key: 'ttf', factor: 1.2 }]);
const afterBoth = D.tenazValue(T, F, data, base, [{ type: 'scale', key: 'ttf', factor: 1.2 }, { type: 'fill', key: 'capitalEfficiency', value: 16 }]);
const bridge = D.sequentialBridge(baseVal, [
    { id: 'ttf', label: 'TTF', value: afterTtf },
    { id: 'capital', label: 'Capital', value: afterBoth }
]);
assert('valuation bridge reconciles to the alternative', bridge.reconciled && near(bridge.alternative, afterBoth, 1e-9));
const bare = JSON.parse(JSON.stringify(data));
bare.hedges.contracts = [];
const hedgedUp = (function () {
    var x = D.applyOps(F, base, [{ type: 'scale', key: 'ttf', factor: 1.2 }]);
    return T.evaluate(data, x).perShare;
})();
const unhedgedUp = (function () {
    var x = D.applyOps(F, base, [{ type: 'scale', key: 'ttf', factor: 1.2 }]);
    return T.evaluate(bare, x).perShare;
})();
assert('removing hedges increases value when TTF is above the strikes', unhedgedUp > hedgedUp);
assert('base value is unchanged after the hedge diagnostic', near(T.evaluate(data, base).perShare, baseVal, 1e-12));

console.log('\n── options ──');
assert('call payoff is zero below the strike', D.optionPayoff('call', 40, 50) === 0);
assert('put payoff is intrinsic above the strike', D.optionPayoff('put', 40, 50) === 10);
const call = { kind: 'call', strike: 50, bid: 1.75, ask: 2.15, multiplier: 100, quoteTime: '2026-12-29T16:00:00-05:00' };
const long = D.longOption(call, 1);
assert('long call uses the ask and the multiplier', near(long.initialCapital, 215, 1e-9) && near(long.maxLoss, 215, 1e-9));
assert('long call breakeven is strike plus ask', near(long.breakeven, 52.15, 1e-9));
assert('bid/ask cost uses the quoted spread and multiplier', near(long.bidAskCost, 40, 1e-9));
assert('expiry P&L uses the multiplier', near(D.expiryPnl({ type: 'long', kind: 'call', strike: 50, entry: 2.15, multiplier: 100, contracts: 1 }, 55), 285, 1e-9));
const short = { kind: 'call', strike: 56, bid: 0.31, ask: 0.70, multiplier: 100 };
const spread = D.debitSpread(call, short, 1);
assert('debit spread pays long ask and receives short bid', near(spread.debit, 1.84, 1e-9));
assert('missing quote is rejected', !D.quoteUsable({ kind: 'call', strike: 50, multiplier: 100 }, '2026-12-29').ok);
assert('stale quote is rejected', !D.quoteUsable(Object.assign({}, call, { quoteTime: '2026-12-22T16:00:00-05:00' }), '2026-12-29T20:00:00-05:00', 1).ok);
assert('fresh quote is accepted', D.quoteUsable(call, '2026-12-29T20:00:00-05:00', 1).ok);

console.log('\n── forecasts and portfolio ──');
const first = D.appendForecastVersion(null, { id: 'demo', probability: 0.4, horizon: '2027' });
const second = D.appendForecastVersion(first, { id: 'demo', probability: 0.5, horizon: '2027' });
assert('forecast versions are preserved', second.versions.length === 2 && second.versions[0].probability === 0.4 && second.currentVersion === 'v2');
const scores = D.brierScore([
    { id: 'a', resolved: true, probability: 0.7, outcome: 1, outcomeDefinition: 'yes/no', horizon: '2027' },
    { id: 'b', resolved: false, probability: 0.7, outcome: 1, outcomeDefinition: 'yes/no', horizon: '2027' },
    { id: 'c', resolved: true, ambiguous: true, probability: 0.2, outcome: 0, outcomeDefinition: 'yes/no', horizon: '2028' }
]);
assert('Brier scores only a resolved unambiguous forecast', scores.scored.length === 1 && near(scores.scored[0].score, 0.09, 1e-12));
assert('different horizons are not mixed into one score', scores.meanByHorizon['2028'] == null);
const deposited = P.applyLedger(0, [{ type: 'deposit', amountCad: 1000 }]);
assert('existing portfolio cash calculation still holds', deposited.cash === 1000 && deposited.income === 0);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
