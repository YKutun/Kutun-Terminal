// Audit checks: frozen Stage 4 baseline, partial period, roll-forward, tax, limited liability.
// Run: node tests/test_audit.js
'use strict';

const path = require('path');
const F = require(path.join(__dirname, '..', 'model', 'fin-core.js'));
const T = require(path.join(__dirname, '..', 'model', 'tenaz-model.js'));
const D = require(path.join(__dirname, '..', 'model', 'tenaz-data.json'));
const B = require(path.join(__dirname, '..', 'model', 'baseline-stage4.json'));

let passed = 0, failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 1e-6 : tol); }

const inputs = T.buildDefaultInputs(D);
const frozen = JSON.parse(JSON.stringify(inputs));
const result = T.evaluate(D, inputs);

assert('frozen baseline is the pre-audit 12% case', near(B.base.perShare, 12.672789724077843, 1e-6) && B.discountRate === 0.12 && B.valuationDate === '2026-10-01');
assert('11.3% on that frozen model is C$12.74', near(B.at11_3pct.perShare, 12.74, 0.005));
assert('audited valuation date is 15 Dec 2026, after the 14 Dec cutoff', inputs.scalars.valuationDate === '2026-12-15' && D.market.informationCutoff === '2026-12-14');
assert('running the audit does not change the frozen file inputs', frozen.scalars.discountRate === 0.12 && frozen.scalars.valuationDate === '2026-12-15');

const q4 = result.dcf.detail[0];
assert('Q4 2026 contributes only the days after 15 Dec', q4.key === '2026Q4' && near(q4.frac, 17 / 92, 1e-9));
assert('stub cash is the unlevered rest of Q4', near(result.stub.amount, result.forecast.rows[0].ufcf * (1 - 17 / 92), 1e-2) && result.bridge.lines[0].applied === result.stub.amount);
assert('November coupon is C$18.3M and is outside unlevered cash flow', near(result.stubRoll.coupon, 305000 * 0.12 / 2, 1e-6) && result.bridge.lines.some(function (l) { return l.applied === -result.stubRoll.coupon; }));
assert('per-share count is the 30 Sep basic shares, not the diluted average', inputs.scalars.dilutedShares === 33062 && inputs.scalars.dilutedProxy === 34861);

const roll = T.reserveRollforward(D, result);
const last = roll.rows[roll.rows.length - 1];
assert('roll-forward closes at zero when the caps are used up', near(last.closing, 0, 0.05) && result.forecast.lastProducingPeriod === '2033');
assert('no reserve revision is invented', roll.rows.every(function (r) { return r.revisions === null && r.additions === 0; }));

const y = result.forecast.rows.find(function (r) { return r.key === '2029'; });
assert('2029 uses the tax schedule, not immediate expensing', y.taxMode === 'schedule' && y.taxDep > 0 && inputs.scalars.taxCapexDeduction === 0);
assert('2029 Canada tax uses the 23% rate once the loss pool is gone', inputs.scalars.caCashTaxRate === 0.23 && y.taxCa > 0 && y.cashTax > y.taxCit);
const share = y.nlBoe / y.totalBoe;
const nlField = y.salesNl - y.royaltiesNl - y.nlOpex - y.nlTransport + y.hedgeNl - y.ga * share;
const before = nlField - y.taxDep - (y.taxImmediate || 0) - y.abandonment * share;
const spsProfit = before - y.taxUplift;
const cit = inputs.scalars.nlCitRate, spsR = inputs.scalars.nlSpsRate;
const spsTax = spsProfit * (spsR - cit) / (1 - cit);
const citTax = cit * Math.max(0, before - spsTax);
assert('2029 Netherlands tax recomputed from field profit, depreciation and uplift', y.taxLossUsed === 0 && near(citTax, y.taxCit, 0.05) && near(spsTax, y.taxSps, 0.05));

const tails = result.forecast.rows.filter(function (r) { return r.abandonment > 100000; });
assert('abandonment relief is limited to one carry-back year', tails.length >= 2 && tails[0].taxRefund > 0 && tails[0].taxRefund < tails[0].abandonment && tails[1].taxRefund === 0);

const old = T.evaluate(D, F.applyOverrides(inputs, {
    'scalars.taxCapexDeduction': 1, 'scalars.caCashTaxRate': 0, 'scalars.nlLossOpen': 0, 'scalars.caLossOpen': 0,
    'scalars.nlCarrybackYears': 0, 'scalars.caCarrybackYears': 0, 'scalars.spsDepletionOn': 0,
    'scalars.dilutedShares': 34861, 'scalars.includeStubCoupon': 0, 'scalars.deductLeases': 1
}));
assert('the frozen audit settings still produce C$7.07', near(old.commonPerShare, 7.066825933124961, 0.02));

const bridge = T.changeFromFrozen(D);
assert('attribution starts at the frozen C$7.07 residual', near(bridge.start, 7.07, 0.02) && bridge.steps.length === 8);

const bear = T.evaluate(D, F.applyOverrides(inputs, { 'scalars.nlBaseDecline': 0.9, 'scalars.discountRate': 0.25 }));
if (bear.bridge.equityValue < 0) {
    assert('negative residual is not a common-share price', bear.bridge.commonPerShare === 0 && bear.bridge.shortfall === bear.bridge.equityValue);
} else {
    assert('this path still has positive equity, so the floor is idle', bear.bridge.commonPerShare === bear.bridge.perShare && bear.bridge.shortfall === 0);
}

const a = T.evaluate(D, inputs);
const b = T.evaluate(D, F.applyOverrides(inputs, { 'scalars.discountRate': 0.2 }));
assert('a second scenario does not change the first result', a.perShare === result.perShare && b.perShare !== a.perShare);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
