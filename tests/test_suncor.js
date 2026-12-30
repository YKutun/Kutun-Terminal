'use strict';

const S = require('../model/suncor-model.js');
const D = require('../model/suncor-data.json');
const Q = require('../model/quote-rule.js');
const M = require('../model/suncor-market.json');
const C = require('../model/coverage.json');
const T = require('../model/tenaz-model.js');
const F = require('../model/fin-core.js');
const TD = require('../model/tenaz-data.json');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const rec = S.reconcile(D);
assert('Q3 2026 segment AFFO reconciles to C$6,705 million', rec.q3AffoOk && rec.q3AffoSum === 6705);
assert('2027 Oil Sands guidance equals SCO plus non-upgraded bitumen', rec.guidanceOilSandsOk);
assert('lease cash is not treated as already inside guided capex', rec.leasesInCapex === false);
assert('decommissioning cash is in the forecast', rec.decommissioningInForecast === true);
assert('reported AFFO is identified as after interest', rec.reportedAffoAfterInterest === true);

const baseOps = S.yearOps(D, D.scenarios.base, 2027);
assert('segment cash sums Oil Sands, E&P, R&M and corporate', Math.abs(baseOps.segmentSum - (baseOps.oilSandsCash + baseOps.epCash + baseOps.rmCash + baseOps.corporate)) < 1e-9);
assert('unlevered cash earnings equal cash before tax minus unlevered tax', Math.abs(baseOps.affo - (baseOps.cashBeforeTax - baseOps.tax)) < 1e-9);
assert('UFCF deducts capex and lease principal after unlevered cash earnings', Math.abs(baseOps.ufcf - (baseOps.affo - baseOps.capex - baseOps.leasePrincipal)) < 1e-9);
assert('sustaining and growth capital add back to total capex', Math.abs(baseOps.sustainingCapex + baseOps.growthCapex - baseOps.capex) < 1e-9);
assert('Base levered cash tax uses the 2027 guidance midpoint', Math.abs(baseOps.taxLevered - 3250) < 1);
assert('unlevered tax adds the interest tax shield', Math.abs(baseOps.tax - (baseOps.taxLevered + D.assumptions.interestProxy * D.scenarios.base.taxRate)) < 1e-9);
assert('royalties are a share of Oil Sands revenue', baseOps.royalties > 0 && baseOps.royalties < baseOps.oilSandsRevenue);
assert('independent UFCF rebuild matches the model', Math.abs(baseOps.ufcf - (baseOps.cashBeforeTax - baseOps.tax - baseOps.capex - baseOps.leasePrincipal)) < 1e-9);

const quote = Q.selectListing(M, { instrument: 'tsx:SU', currency: 'CAD', providerSymbol: 'SU.TO' }, null, null, '2026-12-30T14:47:46Z');
assert('eligible SU price is the 29 Dec 2026 TSX raw close in CAD', quote.ok && quote.value === 99.65 && quote.date === '2026-12-29' && quote.currency === 'CAD');
assert('the incomplete 30 Dec session is not used', quote.date !== '2026-12-30');

const all = S.runAll(D, 99.65);
const bear = all.scenarios.bear, base = all.scenarios.base, bull = all.scenarios.bull;
assert('Bear equity value is below Base and Bull', bear.perShare < base.perShare && base.perShare < bull.perShare);
assert('present equity uses opening shares after the Q4 stub', Math.abs(base.perShare - base.equity / base.shares) < 1e-9);
assert('present equity subtracts debt and does not deduct leases again', Math.abs(base.equity - (base.enterprise + base.opening.cash + 1200 - base.opening.debt)) < 1e-6);
assert('horizon equity uses cash and debt at that date', isFinite(base.horizons[3].cash) && isFinite(base.horizons[3].debt));
const rebuilt = base.horizons[1].remainingAssetPv + base.horizons[1].cash - base.horizons[1].debt;
assert('one-year equity does not add accumulated cash twice', Math.abs(rebuilt - base.horizons[1].equity) < 1e-6);
assert('buybacks reduce the horizon share count', base.horizons[1].shares < base.shares);
assert('dividend-inclusive return exceeds price-only change', base.horizons[3].returns.ok && base.horizons[3].returns.total > base.horizons[3].perShare / 99.65 - 1);
assert('missing price leaves returns uncalculated', S.runAll(D, null).missing.length > 0 && S.returns(90, 0, 2, 3).ok === false);
assert('comparables stay unavailable without confirmed peers', all.methods.comps.available === false);
assert('asset NAV stays unavailable because downstream is outside GLJ reserves', all.methods.nav.available === false);
assert('lower WTI reduces Base-like cash flow', S.yearOps(D, Object.assign({}, D.scenarios.base, { wtiUsd: 60, synUsd: 60.5, wcsUsd: 45 }), 2027).affo < baseOps.affo);

assert('2027 Base buyback uses the company plan only if cash remains after the dividend and minimum cash', base.rows[0].plannedBuyback === 12000 && base.rows[0].buyback <= 12000);
assert('later Base buybacks do not extrapolate the C$12 billion 2027 plan', base.rows.slice(1).every(function (r) { return r.plannedBuyback === 3000 && r.buyback <= 3000; }));
assert('repurchase price is the scenario assumption, not the observed close', base.rows[0].repurchasePrice === 100 && base.rows[0].repurchasePrice !== 99.65);
assert('buybacks do not draw cash below the minimum while a repurchase is made', base.rows.every(function (r) { return r.buyback === 0 || r.cash + 1e-6 >= D.assumptions.minimumCash; }));
assert('dividends are funded from available cash', base.rows.every(function (r) { return r.dividend <= r.available + 1e-6; }));
assert('share roll equals buyback spending divided by the repurchase price', Math.abs(base.rows[0].shares - (base.rows[0].sharesStart - base.rows[0].buyback / 100)) < 1e-9);
assert('present value does not change with the repurchase price', Math.abs(S.runScenario(D, 'base', 99.65, { repurchasePrice: 80 }).perShare - base.perShare) < 1e-9);
assert('a lower repurchase price raises five-year per-share value', S.runScenario(D, 'base', 99.65, { repurchasePrice: 80 }).horizons[5].perShare > S.runScenario(D, 'base', 99.65, { repurchasePrice: 120 }).horizons[5].perShare);
assert('five-year Bull value is no longer produced by residual-cash buybacks at the market price', bull.horizons[5].perShare < 300 && bull.horizons[5].shares > 700);
assert('terminal value uses sustaining cash flow and a finite life', Math.abs(base.terminal - S.annuityPv(base.terminalCash, base.rate, 14)) < 1e-6 && base.terminalCash > base.rows[4].ufcf);
assert('unlevered cash flow is discounted at WACC', base.discount.kind === 'wacc' && base.rate > 0.07 && base.rate < 0.09);
assert('quality checks pass on the Base case', all.quality && all.quality.ok);
assert('the valuation remains provisional while material items are unresolved', all.provisional === true && all.confidence.label === 'Provisional');
assert('buyback-price sensitivity leaves present value unchanged', all.sensitivities.buybackPrices.every(function (r) { return Math.abs(r.present - base.perShare) < 1e-9; }));
assert('lower oil prices reduce Base present value', all.sensitivities.wtiDown.present < base.perShare);
assert('a lower crack reduces Base present value', all.sensitivities.crackDown.present < base.perShare);
assert('a higher discount rate reduces Base present value', all.sensitivities.discountUp.present < base.perShare);
assert('higher capital spending reduces Base present value', all.sensitivities.capexUp.present < base.perShare);

const tenaz = T.evaluate(TD, T.buildDefaultInputs(TD));
assert('Tenaz Base DCF remains available after the Suncor model is added', tenaz.commonPerShare > 7 && tenaz.commonPerShare < 8);
assert('Suncor, Canadian Natural and Cenovus are full models and Cheniere and Cameco stay research profiles', C.companies.filter(function (c) { return c.id === 'SU' || c.id === 'CNQ' || c.id === 'CVE'; }).every(function (c) { return c.status === 'full-model' && !c.targetPrice; }) && C.companies.filter(function (c) { return ['LNG', 'CCO'].indexOf(c.id) >= 0; }).every(function (c) { return c.status === 'research-profile' && !c.targetPrice; }));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
