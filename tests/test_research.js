'use strict';

const fs = require('fs');
const path = require('path');
const Opp = require('../model/opportunity.js');
const Q = require('../model/research-queue.js');
const C = require('../model/coverage.json');
const TD = require('../model/tenaz-data.json');
const GS = require('../model/tenaz-growth-data.json');
const SD = require('../model/suncor-data.json');
const CD = require('../model/cnq-data.json');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const val = fs.readFileSync(path.join(__dirname, '..', 'model', 'valuation-ui.js'), 'utf8');

assert('Valuation tab opens the comparison landing', /onclick="openValuationTab\(\)"/.test(html) && /function openValuationTab/.test(app) && /showLanding/.test(app));
assert('no sixth top-level tab was added', (html.match(/id="nav-/g) || []).length === 5);
assert('company pages keep Overview and Model details', /\[\['overview', 'Overview'\], \['details', 'Model details'\]\]/.test(val));
assert('comparison is rendered from the landing page only', (function () {
    function body(name, next) {
        var a = val.indexOf('function ' + name);
        var b = val.indexOf('function ' + next);
        return a >= 0 && b > a ? val.slice(a, b) : '';
    }
    return /opportunityComparison\(pane\)/.test(body('landingPage', 'tenazChecks'))
        && !/opportunityComparison/.test(body('sectionOverview', 'justifyPrice'))
        && !/opportunityComparison/.test(body('suncorOverview', 'suncorGrowth'))
        && !/opportunityComparison/.test(body('cnqOverview', 'cnqGrowth'))
        && !/opportunityComparison/.test(body('cveOverview', 'cveGrowth'))
        && !/cveCnqLanding/.test(body('cveOverview', 'cveGrowth'))
        && !/cveCnqLanding/.test(body('cnqOverview', 'cnqGrowth'));
})());
assert('company pages have an All valuations return', /All valuations/.test(val) && /showLanding/.test(val));
assert('direct company routes and back navigation are wired', /#valuation\//.test(val) && /popstate/.test(app) && /applyRoute/.test(val));
assert('Tenaz reverse calculations stay in Model details', /Market-implied calculations/.test(val) && /justifyPrice\(body/.test(val));
assert('saved Tenaz scenarios remain in Model details DCF', /st\.order\.map/.test(val) && /TTF forwards 15 Dec 2026/.test(val));

const opp = Opp.build({
    tenazData: TD, tenazGrowth: GS, tenazPrice: 46.72, tenazDate: '2026-12-29',
    suncorData: SD, suncorPrice: 99.65, suncorDate: '2026-12-29',
    cnqData: CD, cnqPrice: 67.25, cnqDate: '2026-12-29'
});
assert('Tenaz total return stays incomplete', opp.TNZ.returnsComplete === false && opp.TNZ.returns[5].base.annualized == null);
assert('Tenaz price-only return is labelled separately from total return', opp.TNZ.priceOnly && opp.TNZ.priceOnly[5].base.annualized != null);
assert('Suncor and CNQ five-year total returns remain available', opp.SU.returnsComplete && opp.CNQ.returnsComplete && opp.SU.returns[5].base.annualized != null && opp.CNQ.returns[5].base.annualized != null);
assert('missing Tenaz price leaves price-only return uncalculated', Opp.build({ tenazData: TD, tenazGrowth: GS, suncorData: SD, cnqData: CD }).TNZ.priceOnly[5].base.annualized == null);

assert('research queue covers the six current companies', Q.items.map(function (i) { return i.id; }).join(',') === 'TNZ,SU,CNQ,CVE,LNG,CCO');
assert('queue dates distinguish estimated windows from confirmed dates', Q.items.every(function (i) { return i.catalyst && (i.catalyst.kind === 'estimated' || i.catalyst.kind === 'confirmed' || i.catalyst.kind === 'unknown'); }));
assert('queue text is not a buy or sell recommendation', Q.items.every(function (i) { return !/buy|sell/i.test(i.action + i.question); }) && !/buy or sell recommendation/.test(Q.screen.recommendation));
const noted = Q.setItem(Q.emptyDoc(), 'TNZ', { reviewed: true, note: 'Wait for the reserve report.' }, '2026-12-30T16:00:00.000Z');
assert('research notes persist in the queue document', noted.items.TNZ.reviewed === true && noted.items.TNZ.note === 'Wait for the reserve report.');
assert('Cameco and Cheniere stay research profiles', C.companies.filter(function (c) { return c.id === 'LNG' || c.id === 'CCO'; }).every(function (c) { return c.status === 'research-profile'; }));
assert('Cheniere is the recommended next full model', Q.screen.recommendedNext === 'LNG' && /Cheniere/.test(Q.screen.recommendation));
assert('Cameco screen separates production, purchases, contracts and Westinghouse', /production/.test(Q.screen.candidates.CCO.difference) && /purchases/.test(Q.screen.candidates.CCO.facts.join(' ')) && /Westinghouse/.test(Q.screen.candidates.CCO.facts.join(' ')));
assert('Cheniere screen separates contracted fees, merchant sales, expansion and debt', /fixed fee/.test(Q.screen.candidates.LNG.facts.join(' ')) && /Marketing/.test(Q.screen.candidates.LNG.facts.join(' ')) && /growth capital/.test(Q.screen.candidates.LNG.facts.join(' ')) && /total debt/.test(Q.screen.candidates.LNG.valuationSupport));

const holdings = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'private', 'holdings.json'), 'utf8'));
assert('private holdings file is unchanged', holdings.holdings[0].quantity === 10 && holdings.holdings[0].entry_price === 42.17);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
