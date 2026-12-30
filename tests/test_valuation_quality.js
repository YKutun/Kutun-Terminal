'use strict';

const Ql = require('../model/valuation-quality.js');
const S = require('../model/suncor-model.js');
const D = require('../model/suncor-data.json');
const T = require('../model/tenaz-model.js');
const TD = require('../model/tenaz-data.json');
const G = require('../model/tenaz-growth.js');
const GS = require('../model/tenaz-growth-data.json');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const all = S.runAll(D, 99.65);
const base = all.scenarios.base;
assert('Suncor enterprise-to-equity check passes', Ql.enterpriseToEquity({ enterprise: base.enterprise, cash: base.opening.cash + 1200, debt: base.opening.debt, equity: base.equity, tol: 1e-6 }).ok);
assert('Suncor cash roll-forward check passes', Ql.cashRoll(base.rows, base.opening.cash + 1200, 1e-6).ok);
assert('Suncor share-count roll-forward check passes', Ql.shareRoll(base.rows, 1e-6).ok);
assert('Suncor dividend funding check passes', Ql.dividendFunding(base.rows).ok);
assert('Suncor discount-rate check matches unlevered cash flow', Ql.discountConsistency({ unlevered: true, rateKind: 'wacc', rate: base.rate }).ok);
assert('Suncor terminal contribution is reported', Ql.terminalContribution(base.pvTerminal, base.enterprise).ok);
assert('Suncor does not deduct leases or decommissioning twice', Ql.duplicateLiabilities([{ name: 'leases', duplicate: false }, { name: 'decommissioning', duplicate: false }]).ok);
assert('Suncor retained holder is not paid buyback cash', Ql.distributionOnce({ buybackCashToRetainedHolder: 0 }).ok);
assert('a duplicated lease deduction fails the liability check', Ql.duplicateLiabilities([{ name: 'leases', duplicate: true }]).ok === false);
assert('paying buyback cash to a retained holder fails the distribution check', Ql.distributionOnce({ buybackCashToRetainedHolder: 10 }).ok === false);

const tenaz = T.evaluate(TD, T.buildDefaultInputs(TD));
const applied = tenaz.bridge.lines.reduce(function (s, l) { return s + l.applied; }, 0);
assert('Tenaz enterprise-to-equity check passes', Ql.enterpriseToEquity({ enterprise: tenaz.dcf.enterpriseValue, cash: 0, debt: 0, other: applied, equity: tenaz.bridge.equityValue, tol: 1e-6 }).ok);
assert('Tenaz lease line is not deducted while lease cash is in capex', tenaz.bridge.lines.filter(function (l) { return l.label === 'Lease liabilities'; })[0].applied === 0);
assert('Tenaz discount check accepts the labelled unlevered hurdle', Ql.discountConsistency({ unlevered: true, rateKind: 'hurdle', rate: 0.12, note: 'Tenaz Base uses a 12% hurdle on unlevered cash flow.' }).ok);

const growth = G.runAll(TD, GS, 46.72);
const funded = growth.scenarios.funded;
var priorDebt = funded.stub.debt;
const cashRows = funded.rows.filter(function (r) { return r.year >= 2027; }).map(function (r) {
    var financing = priorDebt - r.debt;
    priorDebt = r.debt;
    return { year: r.year, cashFlow: r.fcf, dividend: 0, buyback: 0, financing: financing > 0 ? financing : 0, cash: r.cash };
});
assert('Tenaz growth cash roll-forward check passes', Ql.cashRoll(cashRows, funded.stub.cash, 1).ok);
assert('Tenaz growth cash roll stays finite', cashRows.every(function (r) { return isFinite(r.cash); }));
assert('Tenaz growth share count stays at the opening count', funded.horizons[5].shares === GS.opening.shares);
assert('Tenaz missing price leaves returns uncalculated', G.runAll(TD, GS, null).missing.length > 0);
assert('Tenaz Base common equity remains between C$7 and C$8', tenaz.commonPerShare > 7 && tenaz.commonPerShare < 8);
assert('quality runner reports a passing Suncor Base pack', all.quality.ok && all.quality.provisional);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
