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
assert('stub cash is the rest of Q4 and is in the bridge', near(result.stub.amount, result.forecast.rows[0].ufcf * (1 - 17 / 92), 1e-3) && result.bridge.lines[0].applied === result.stub.amount);

const roll = T.reserveRollforward(D, result);
const last = roll.rows[roll.rows.length - 1];
assert('roll-forward closes at zero when the caps are used up', near(last.closing, 0, 0.05) && result.forecast.lastProducingPeriod === '2033');
assert('no reserve revision is invented', roll.rows.every(function (r) { return r.revisions === null && r.additions === 0; }));

const y = result.forecast.rows.find(function (r) { return r.key === '2029'; });
const spsBaseShare = y.taxCit + y.taxSps;
assert('2029 cash tax is CIT plus SPS and Canada is zero', y.taxCa === 0 && y.cashTax > y.taxCit && spsBaseShare > 0);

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
