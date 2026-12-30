'use strict';

const fs = require('fs');
const path = require('path');
const T = require('../model/tenaz-model.js');
const F = require('../model/fin-core.js');
const D = require('../model/tenaz-data.json');
const G = require('../world/impact-graph.js');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const val = fs.readFileSync(path.join(__dirname, '..', 'model', 'valuation-ui.js'), 'utf8');
const scenarios = fs.readFileSync(path.join(__dirname, '..', 'world', 'scenarios.js'), 'utf8');

assert('Timeline is removed from Macro navigation', !/macro-nav-timeline/.test(html) && !/world-mode-timeline/.test(html));
assert('Timeline research files remain in the repository', fs.existsSync(path.join(__dirname, '..', 'world', 'timeline.js')) && fs.existsSync(path.join(__dirname, '..', 'world', 'timeline-core.js')));
assert('Macro navigation has no Volatility tab', !/macro-nav-volatility/.test(html));
assert('FX Volatility remains the single volatility destination', /id="fx-show-vol"/.test(html) && /function showFxVolatility/.test(app));
assert('old volatility links redirect to FX volatility', /view === 'volatility'/.test(app) && /showFxVolatility/.test(app));
assert('Valuation navigation is Overview and Model details', /\[\['overview', 'Overview'\], \['details', 'Model details'\]\]/.test(val));
assert('standalone Decision and Options navigation is gone', !/\['decision', 'Decision'\]/.test(val) && !/\['options', 'Options'\]/.test(val));
assert('scenario branches are clickable buttons', /sc-branch/.test(scenarios) && /state\.branch = b\.id/.test(scenarios));

const base = T.buildDefaultInputs(D);
const R = T.evaluate(D, base);
assert('Base model assumptions are unchanged: discount rate 12%', base.scalars.discountRate === 0.12);
assert('Base common equity is positive after the lease double-count fix', R.commonPerShare > 7 && R.commonPerShare < 8);
assert('derivative, decommissioning and earn-out liabilities stay out of the bridge because they are in the forecast', R.bridge.lines.filter(function (l) { return l.inForecast && l.label !== 'Lease liabilities'; }).every(function (l) { return l.applied === 0; }));
assert('lease liability is not deducted while guided capex includes net lease cash', base.scalars.deductLeases === 0);
const withLease = T.evaluate(D, F.applyOverrides(base, { 'scalars.deductLeases': 1 }));
assert('deducting leases again remains available as a sensitivity and lowers value', withLease.perShare < R.perShare);

const graph = G.fromImpactCase(require('../world/tenaz-gas-case.json'));
const chain = ['e-imports', 'c-ttf', 'i-hedges', 'co-tenaz', 'f-ffo', 'v-ttf'];
const vis = G.visibleGraph(graph, { collapsed: [], expanded: [] });
const ids = vis.nodes.filter(function (n) { return chain.indexOf(n.id) >= 0; }).map(function (n) { return n.id; });
assert('Tenaz impact main chain nodes exist', chain.every(function (id) { return ids.indexOf(id) >= 0; }));
assert('Tenaz impact source keeps secondary nodes for expansion', vis.nodes.some(function (n) { return n.id === 'c-ttf-shock'; }) && vis.nodes.some(function (n) { return n.id === 'o-bear'; }));
const impactUi = fs.readFileSync(path.join(__dirname, '..', 'world', 'impact-map.js'), 'utf8');
assert('Tenaz impact default is the main chain', /mainOnly: true/.test(impactUi) && /Show secondary effects/.test(impactUi));
assert('scenario company impact is stated once', (scenarios.match(/Company impact is not modelled/g) || []).length === 1);

const holdings = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'private', 'holdings.json'), 'utf8'));
assert('private holdings file is unchanged', holdings.holdings[0].quantity === 10 && holdings.holdings[0].entry_price === 42.17);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
