'use strict';

const F = require('../model/fin-core.js');
const T = require('../model/tenaz-model.js');
const D = require('../model/tenaz-data.json');
const G = require('../model/tenaz-growth.js');
const S = require('../model/tenaz-growth-data.json');
const C = require('../model/coverage.json');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const base = T.buildDefaultInputs(D);
const R = T.evaluate(D, base);
assert('default bridge does not deduct leases already inside guided capex', base.scalars.deductLeases === 0);
assert('deducting the lease liability on top of guided capex is a double count', G.leaseDoubleCount(true, true) && !G.leaseDoubleCount(true, false));
const leaseLine = R.bridge.lines.filter(function (l) { return l.label === 'Lease liabilities'; })[0];
assert('lease line is marked as already in the forecast', leaseLine && leaseLine.inForecast && leaseLine.applied === 0);
assert('turning the old lease deduction back on lowers value', T.evaluate(D, F.applyOverrides(base, { 'scalars.deductLeases': 1 })).perShare < R.perShare);

const caps = G.remainingCaps(S);
assert('remaining 2P is below the 2025 booked total after 2026 production', caps.twoPRemaining < S.reserves.twoP && caps.twoPRemaining > 70000);
assert('contingent resources stay separate from remaining 2P', caps.contingent === S.reserves.c2);

const all = G.runAll(D, S, 46.72);
['shortfall', 'funded', 'successful', 'exceptional'].forEach(function (id) {
    const run = all.scenarios[id];
    assert(id + ' keeps production inside reserve caps', run.reserveOk);
    const y1 = run.horizons[1];
    const y5 = run.horizons[5];
    assert(id + ' future equity uses cash and debt at the horizon', y1 && isFinite(y1.cash) && isFinite(y1.debt) && isFinite(y1.remainingAssetPv));
    const rebuilt = y1.remainingAssetPv + y1.cash - y1.debt - S.opening.workingCapitalDeficit + S.opening.associate;
    assert(id + ' does not add accumulated cash twice', Math.abs(rebuilt - y1.equity) < 1e-6);
    assert(id + ' per-share value uses the opening share count', Math.abs(y1.perShare - y1.equity / S.opening.shares) < 1e-9);
    assert(id + ' 5-year equity is a later estimate than 1-year equity', y5 && y5.year === 2031 && y1.year === 2027);
    const cashPath = run.rows.map(function (r) { return r.cash; });
    assert(id + ' cash roll-forward stays finite', cashPath.every(function (v) { return isFinite(v); }));
    const ret = y1.returns;
    assert(id + ' total return uses the observed price', ret.ok && Math.abs(ret.total - (y1.perShare / 46.72 - 1)) < 1e-9);
});

assert('funded 2027 production is the guidance midpoint', all.scenarios.funded.outlook[0].productionBoeD === 28000);
assert('funded development excludes contingent volumes', all.scenarios.funded.outlook.every(function (r) { return r.layers.contingent === 0; }));
assert('successful development applies only a partial contingent slice', all.scenarios.successful.outlook.some(function (r) { return r.layers.contingent > 0; }) && all.scenarios.successful.reconcile.used.contingent < S.reserves.c2);
assert('missing price leaves returns uncalculated', G.runAll(D, S, null).missing.length > 0 && !all.scenarios.funded.horizons[1].returns.ok === false);
assert('missing price is handled', G.returns(10, 0, null, 1).ok === false);

assert('coverage lists six companies', C.companies.length === 6);
assert('Tenaz remains the full model', C.companies[0].id === 'TNZ' && C.companies[0].status === 'full-model');
assert('Suncor is now a full model', C.companies.filter(function (c) { return c.id === 'SU'; })[0].status === 'full-model');
assert('Canadian Natural is a full model without a target price', C.companies.filter(function (c) { return c.id === 'CNQ'; })[0].status === 'full-model' && !C.companies.filter(function (c) { return c.id === 'CNQ'; })[0].targetPrice);
assert('Cenovus is a full model without a target price', C.companies.filter(function (c) { return c.id === 'CVE'; })[0].status === 'full-model' && !C.companies.filter(function (c) { return c.id === 'CVE'; })[0].targetPrice);
assert('Cheniere and Cameco stay research profiles without target prices', C.companies.filter(function (c) { return ['LNG', 'CCO'].indexOf(c.id) >= 0; }).every(function (c) { return c.status === 'research-profile' && !c.targetPrice; }));
assert('Cheniere trades in USD on NYSE', C.companies.filter(function (c) { return c.id === 'LNG'; })[0].listings[0].currency === 'USD');

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
