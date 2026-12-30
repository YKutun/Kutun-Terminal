'use strict';

const M = require('../model/cnq-model.js');
const D = require('../model/cnq-data.json');
const Q = require('../model/quote-rule.js');
const Mk = require('../model/cnq-market.json');
const C = require('../model/coverage.json');
const Out = require('../model/company-output.js');
const Opp = require('../model/opportunity.js');
const S = require('../model/suncor-model.js');
const SD = require('../model/suncor-data.json');
const T = require('../model/tenaz-model.js');
const TD = require('../model/tenaz-data.json');
const GS = require('../model/tenaz-growth-data.json');
const Ql = require('../model/valuation-quality.js');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const quote = Q.selectListing(Mk, { instrument: 'tsx:CNQ', currency: 'CAD', providerSymbol: 'CNQ.TO' }, null, null, '2026-12-30T16:00:00Z');
assert('eligible CNQ quote is the 29 Dec 2026 CAD close', quote.ok && quote.value === 67.25 && quote.date === '2026-12-29' && quote.currency === 'CAD');

const rec = M.reconcile(D);
assert('Q3 liquids streams reconcile to 1,217,178 bbl/d', rec.q3LiquidsOk && rec.q3Liquids === 1217178);
assert('Q3 gas streams reconcile to 2,607 MMcf/d', rec.q3GasOk);
assert('Q3 BOE reconciles within rounding', rec.q3BoeOk);
assert('North America stream operating costs reconcile to the disclosed C$12.22/bbl', rec.naOpexOk);
assert('Base conventional liquids sit inside 2026 guidance', rec.conventionalInGuidance);
assert('Base gas sits inside 2026 guidance', rec.gasInGuidance);
assert('leases and ARO are not deducted again', rec.leasesDeductedAgain === false && rec.aroDeductedAgain === false);

const baseOps = M.yearOps(D, D.scenarios.base, 2027);
const streamSum = Object.keys(baseOps.streams).reduce(function (s, k) { return s + baseOps.streams[k].cash; }, 0);
assert('segment cash sums the seven product streams', Math.abs(streamSum - baseOps.segmentCash) < 1e-6);
assert('SCO cash exceeds gas cash on a much smaller volume', baseOps.streams.sco.cash > baseOps.streams.gas.cash * 5);
assert('unlevered cash earnings equal cash before tax minus tax', Math.abs(baseOps.affo - (baseOps.cashBeforeTax - baseOps.tax)) < 1e-9);
assert('UFCF deducts capex and lease principal', Math.abs(baseOps.ufcf - (baseOps.affo - baseOps.capex - baseOps.leasePrincipal)) < 1e-9);
assert('sustaining and growth capital add back to total capex', Math.abs(baseOps.sustainingCapex + baseOps.growthCapex - baseOps.capex) < 1e-9);
assert('royalties are positive and below revenue', baseOps.royalties > 0 && baseOps.royalties < streamSum + baseOps.royalties);
assert('2029 SCO volume is reduced for the disclosed Horizon turnaround', M.yearOps(D, D.scenarios.base, 2029).scoBblD < baseOps.scoBblD);

const all = M.runAll(D, 67.25);
const base = all.scenarios.base;
const bear = all.scenarios.bear;
const bull = all.scenarios.bull;
assert('Bear present value is below Base and Bull is above', bear.perShare < base.perShare && bull.perShare > base.perShare);
assert('Bear 2027 UFCF stays positive and below Base', bear.rows[0].ufcf > 0 && bear.rows[0].ufcf < base.rows[0].ufcf);
assert('Bear volumes are below Base', bear.rows[0].boeD < base.rows[0].boeD);
assert('quality checks pass on the Base case', all.quality && all.quality.ok);
assert('enterprise-to-equity check passes', Ql.enterpriseToEquity({ enterprise: base.enterprise, cash: base.opening.cash, debt: base.opening.debt, equity: base.equity, tol: 1e-6 }).ok);
assert('cash roll-forward check passes', Ql.cashRoll(base.rows, base.opening.cash, 1e-6).ok);
assert('share-count roll-forward check passes', Ql.shareRoll(base.rows, 1e-6).ok);
assert('dividend funding check passes', Ql.dividendFunding(base.rows).ok);
assert('unlevered cash flow is discounted at WACC', base.discount.kind === 'wacc' && base.rate > 0.06 && base.rate < 0.09);
assert('the valuation remains provisional', all.provisional === true && all.confidence.label === 'Provisional');
assert('present value is independent of the repurchase price', all.sensitivities.buybackPrices.every(function (r) { return Math.abs(r.present - base.perShare) < 1e-9; }));
assert('lower WTI reduces Base present value', all.sensitivities.wtiDown.present < base.perShare);
assert('a wider WCS discount reduces Base present value', all.sensitivities.wcsWider.present < base.perShare);
assert('lower AECO reduces Base present value', all.sensitivities.gasDown.present < base.perShare);
assert('a higher discount rate reduces Base present value', all.sensitivities.discountUp.present < base.perShare);
assert('higher capital spending reduces Base present value', all.sensitivities.capexUp.present < base.perShare);
assert('five-year Base value is a future estimate, not the present DCF', Math.abs(base.horizons[5].perShare - base.perShare) > 0.5);
assert('retained holder returns use dividends and not buyback cash', base.horizons[5].returns.dividendsPerShare > 0);
assert('missing price leaves returns uncalculated', M.runAll(D, null).missing.length > 0 && M.runScenario(D, 'base', null).presentReturn.ok === false);
assert('comparables and asset NAV stay unavailable', all.methods.comps.available === false && all.methods.nav.available === false);
assert('CNQ is a full model without a target price', C.companies.filter(function (c) { return c.id === 'CNQ'; })[0].status === 'full-model' && !C.companies.filter(function (c) { return c.id === 'CNQ'; })[0].targetPrice);
assert('Cheniere and Cameco stay research profiles', C.companies.filter(function (c) { return ['LNG', 'CCO'].indexOf(c.id) >= 0; }).every(function (c) { return c.status === 'research-profile' && !c.targetPrice; }));

const tenaz = T.evaluate(TD, T.buildDefaultInputs(TD));
assert('Tenaz Base DCF remains between C$7 and C$8', tenaz.commonPerShare > 7 && tenaz.commonPerShare < 8);
const suncor = S.runAll(SD, 99.65);
assert('Suncor Base DCF remains available', suncor.methods.dcf.base > 80 && suncor.methods.dcf.base < 100);

const snap = Out.snapshot({ companyId: 'CNQ', currency: 'CAD', present: { base: base.perShare } });
assert('company-output snapshot keeps currency and horizon explicit', snap.currency === 'CAD' && snap.horizonUnit === 'years');
const opp = Opp.build({
    tenazData: TD, tenazGrowth: GS, tenazPrice: 46.72, tenazDate: '2026-12-29',
    suncorData: SD, suncorPrice: 99.65, suncorDate: '2026-12-29',
    cnqData: D, cnqPrice: 67.25, cnqDate: '2026-12-29'
});
assert('opportunity snapshots exist for Tenaz, Suncor and CNQ', opp.TNZ.companyId === 'TNZ' && opp.SU.companyId === 'SU' && opp.CNQ.companyId === 'CNQ');
assert('Suncor and CNQ snapshots have present values and annualized returns', ['SU', 'CNQ'].every(function (id) {
    return opp[id].present.base != null && opp[id].returns[3].base.total != null && opp[id].returns[5].base.annualized != null && opp[id].currency === 'CAD' && opp[id].returnsComplete === true;
}));
assert('Tenaz total return stays incomplete while dividends are unknown', opp.TNZ.present.base != null && opp.TNZ.returnsComplete === false && opp.TNZ.returns[5].base.total == null);
assert('Tenaz Base present value in the snapshot matches the DCF', Math.abs(opp.TNZ.present.base - tenaz.commonPerShare) < 1e-9);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
