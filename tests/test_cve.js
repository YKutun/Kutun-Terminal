'use strict';

const M = require('../model/cve-model.js');
const D = require('../model/cve-data.json');
const Q = require('../model/quote-rule.js');
const Mk = require('../model/cve-market.json');
const C = require('../model/coverage.json');
const S = require('../model/dcf-schedule.js');
const Opp = require('../model/opportunity.js');
const Cmp = require('../model/cve-cnq-compare.js');
const Opt = require('../model/options-research.js');
const OQ = require('../model/cve-options-quotes.json');
const CNQ = require('../model/cnq-model.js');
const CD = require('../model/cnq-data.json');
const SU = require('../model/suncor-model.js');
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

const quote = Q.selectListing(Mk, { instrument: 'tsx:CVE', currency: 'CAD', providerSymbol: 'CVE.TO' }, null, null, '2026-12-30T16:00:00Z');
assert('eligible CVE quote is the 29 Dec 2026 CAD close', quote.ok && quote.value === 38.22 && quote.date === '2026-12-29' && quote.currency === 'CAD');

const rec = M.reconcile(D);
assert('Q3 upstream streams reconcile to 1,023,500 BOE/d', rec.q3StreamsOk && rec.q3Streams === 1023500);
assert('MEG cash is not deducted again', rec.megCashDeductedAgain === false && rec.megAlreadyInQ3 === true);
assert('Athabasca cash is applied once', rec.athabascaCashAppliedOnce === true);
assert('opening shares use the listed post-close count', rec.athabascaSharesInListedCount === true && rec.openingShares === 1838.933);
assert('leases, decommissioning and acquisition prices are not deducted again', rec.leasesDeductedAgain === false && rec.aroDeductedAgain === false && rec.acquisitionPriceDeductedAgain === false);
assert('opening net debt stays inside the company year-end guide of C$5.0-5.5 billion', rec.openingNetDebt > 5000 && rec.openingNetDebt < 5500);

const open = M.q4Roll(D);
assert('Athabasca cash and notes reduce opening cash once', Math.abs(open.cash - (5548 + 4800 - 1476 - 70 - 130 - 415 - 0.22 * 1816.557 - 4300 - 200)) < 1e-6);

const baseOps = M.yearOps(D, D.scenarios.base, 2027);
assert('2027 oil sands include Athabasca volumes', baseOps.oilSandsBblD === 875000);
assert('UFCF deducts capex and lease principal', Math.abs(baseOps.ufcf - (baseOps.affo - baseOps.capex - baseOps.leasePrincipal)) < 1e-9);
assert('unlevered cash earnings equal cash before tax minus tax', Math.abs(baseOps.affo - (baseOps.cashBeforeTax - baseOps.tax)) < 1e-9);
assert('2027 working capital is deducted once', baseOps.workingCapital === 400);
assert('sustaining and growth capital add back to total capex', Math.abs(baseOps.sustainingCapex + baseOps.growthCapex - baseOps.capex) < 1e-9);

const all = M.runAll(D, 38.22);
const stress = all.scenarios.stress;
const bear = all.scenarios.bear;
const base = all.scenarios.base;
const bull = all.scenarios.bull;
assert('Stress is below Bear, Bear below Base, and Bull above Base', stress.perShare < bear.perShare && bear.perShare < base.perShare && bull.perShare > base.perShare);
assert('independent WTI cases are 50, 65, 80 and 95', D.scenarios.stress.wtiUsd === 50 && D.scenarios.bear.wtiUsd === 65 && D.scenarios.base.wtiUsd === 80 && D.scenarios.bull.wtiUsd === 95);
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
assert('a lower refining margin reduces Base present value', all.sensitivities.refiningDown.present < base.perShare);
assert('a higher discount rate reduces Base present value', all.sensitivities.discountUp.present < base.perShare);
assert('higher capital spending reduces Base present value', all.sensitivities.capexUp.present < base.perShare);
assert('Base buybacks reduce the share count without changing present value', base.horizons[5].shares < base.shares);
assert('retained holder returns use dividends and not buyback cash', base.horizons[5].returns.dividendsPerShare > 0);
assert('shareholder stress return cannot lose more than 100 percent', stress.horizons[5].returns.total >= -1);
assert('missing price leaves returns uncalculated', M.runAll(D, null).missing.length > 0 && M.runScenario(D, 'base', null).presentReturn.ok === false);
assert('comparables and asset NAV stay unavailable', all.methods.comps.available === false && all.methods.nav.available === false);
assert('8, 10 and 12 percent values are stored beside WACC', all.rates.rows[2]['10'] < all.rates.rows[2].wacc && all.rates.rows[2]['12'] < all.rates.rows[2]['10']);
assert('terminal sensitivity changes Base value', all.terminalSensitivity[0].perShare !== all.terminalSensitivity[4].perShare);

['stress', 'bear', 'base', 'bull'].forEach(function (id) {
    var sched = S.cve(all.scenarios[id]);
    assert(id + ' CVE UFCF reconciles', sched.reconcile.ufcfOk);
    assert(id + ' CVE PV reconciles to enterprise value', sched.reconcile.pvOk);
    assert(id + ' CVE bridge reconciles to per share', sched.reconcile.bridgeOk);
});
assert('CVE Base schedule matches Overview present value', Math.abs(S.cve(base).bridge.perShare - all.methods.dcf.base) < 1e-9);

assert('external comparison uses 10 percent and does not overwrite independent values', all.external[1].discountRate === 0.10 && Math.abs(all.external[1].kutun - M.runScenario(D, 'base', 38.22, { discountRate: 0.10 }).perShare) < 1e-9);
assert('external Lukacs figures stay labelled as external', D.externalResearch.values['80'] === 90.56 && D.externalResearch.unknown.indexOf('WCS differential') >= 0);
assert('independent 10 percent Base is not fitted to the external C$90.56 figure', Math.abs(all.external[1].kutun - 90.56) > 1);

const cnqBefore = CNQ.runAll(CD, 67.25).scenarios.base.perShare;
const cmp = Cmp.compare({ cveData: D, cnqData: CD, cvePrice: 38.22, cnqPrice: 67.25 });
assert('identical-commodity comparison leaves the original CNQ Base unchanged', Math.abs(CNQ.runAll(CD, 67.25).scenarios.base.perShare - cnqBefore) < 1e-9 && CD.scenarios.base.wtiUsd === 70);
assert('original CNQ Base remains about C$62.48', Math.abs(cmp.originalCnqBase - 62.48414160143876) < 1e-6);
assert('identical comparison covers Stress, Bear, Base and Bull', cmp.identical.map(function (r) { return r.id; }).join(',') === 'stress,bear,base,bull');
assert('each identical case has a short risk/reward conclusion', cmp.identical.every(function (r) { return r.conclusion && r.conclusion.length > 20; }));
assert('shared commodity exposure is stated without a diversification claim', /does not create meaningful diversification/.test(cmp.shared));

const alloc = Cmp.allocations(cmp);
assert('five research allocations are produced', alloc.length === 5 && alloc[0].label === '100% CVE' && alloc[2].label.indexOf('50%') >= 0);

const fresh = Opt.compare(OQ, '2026-12-30T18:00:00Z');
assert('fresh timestamped CVE and CNQ quotes support options research', fresh.ok && fresh.CVE.length === 4 && fresh.CNQ.length === 4);
assert('long call breakeven equals strike plus ask', Math.abs(fresh.CVE[1].breakeven - (40 + 4.90)) < 1e-9);
assert('bull call spread max loss equals the debit', Math.abs(fresh.CVE[2].maxLoss - (7.45 - 2.99) * 100) < 1e-9);
assert('cash-secured put capital equals strike times 100', fresh.CVE[3].initialCapital === 3500);
assert('options research does not enable execution, naked selling or margin loans', fresh.execution === false && fresh.nakedSelling === false && fresh.marginLoans === false);
assert('delta stays unavailable when the exchange page has no greeks', fresh.deltaAvailable === false && fresh.CVE[1].delta == null);
const stale = Opt.compare(OQ, '2027-01-05T18:00:00Z');
assert('stale quotes make options analysis unavailable', stale.ok === false && /stale/.test(stale.reason));
const missing = Opt.compare({ quoteStatus: 'unavailable', reason: 'No chain', contracts: [] }, '2026-12-30T18:00:00Z');
assert('missing quotes make options analysis unavailable', missing.ok === false);
assert('contract counts require a portfolio value and premium budget', Opt.contractCount(null, 490).ok === false && Opt.contractCount(1000, 490).count === 2);

assert('CVE is a full model without a target price', C.companies.filter(function (c) { return c.id === 'CVE'; })[0].status === 'full-model' && !C.companies.filter(function (c) { return c.id === 'CVE'; })[0].targetPrice);
assert('Cheniere and Cameco stay research profiles', C.companies.filter(function (c) { return ['LNG', 'CCO'].indexOf(c.id) >= 0; }).every(function (c) { return c.status === 'research-profile' && !c.targetPrice; }));

const tenaz = T.evaluate(TD, T.buildDefaultInputs(TD));
assert('Tenaz Base DCF remains between C$7 and C$8', tenaz.commonPerShare > 7 && tenaz.commonPerShare < 8);
const suncor = SU.runAll(SD, 99.65);
assert('Suncor Base DCF remains available', suncor.methods.dcf.base > 80 && suncor.methods.dcf.base < 100);
assert('CNQ Base DCF remains about C$62.48', Math.abs(cnqBefore - 62.48) < 0.02);

const opp = Opp.build({
    tenazData: TD, tenazGrowth: GS, tenazPrice: 46.72, tenazDate: '2026-12-29',
    suncorData: SD, suncorPrice: 99.65, suncorDate: '2026-12-29',
    cnqData: CD, cnqPrice: 67.25, cnqDate: '2026-12-29',
    cveData: D, cvePrice: 38.22, cveDate: '2026-12-29'
});
assert('opportunity snapshots exist for Tenaz, Suncor, CNQ and CVE', opp.TNZ.companyId === 'TNZ' && opp.SU.companyId === 'SU' && opp.CNQ.companyId === 'CNQ' && opp.CVE.companyId === 'CVE');
assert('CVE snapshot has a present Base value and annualized returns', opp.CVE.present.base != null && opp.CVE.returns[5].base.annualized != null);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
