// Stage 3B1 — production world/model.js. No copied rules.
// Run: node tests/test_world_monitor.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(rootDir, 'world', 'model.js'), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'world/model.js' });
const M = sandbox.KutunWorldModel;
if (!M || !M.selectScenario) {
    console.error('Failed to load KutunWorldModel');
    process.exit(1);
}

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function section(name) { console.log('\n── ' + name + ' ──'); }
function ids(list) { return list.map(function (x) { return x.id; }); }

section('selection and filters stay together');
{
    let state = M.createState();
    state = M.setLayer(state, 'fuel', false);
    state = M.selectScenario(state, 'sc-grid');
    assert('scenario change keeps the fuel layer off', state.scenarioId === 'sc-grid' && state.layers.indexOf('fuel') < 0 && state.layers.indexOf('power') >= 0);
    assert('grid scenario starts on its binding outcome', state.outcomeId === 'out-grid-binds');
    const nodes = ids(M.visibleNodes(state));
    assert('visible nodes are the scenario nodes whose layers are on', nodes.indexOf('node-ercot') >= 0 && nodes.indexOf('node-gulf') < 0);
}

section('outcomes change connections');
{
    let state = M.createState();
    const proceeding = ids(M.activeLinks(state));
    assert('demand-proceeds includes the load path and the structural placement', proceeding.indexOf('rel-c-ai-load') >= 0 && proceeding.indexOf('rel-s-dfw-ercot') >= 0 && proceeding.indexOf('rel-c-ai-pause') < 0);
    state = M.setOutcome(state, 'out-ai-deferred');
    const deferred = ids(M.activeLinks(state));
    assert('deferred outcome drops the load path and adds the pause path', deferred.indexOf('rel-c-ai-load') < 0 && deferred.indexOf('rel-c-ai-pause') >= 0);
    assert('structural placement stays', deferred.indexOf('rel-s-dfw-ercot') >= 0);
    state = M.selectLink(state, 'rel-c-ai-pause');
    assert('the active connection can be inspected', M.selectedBrief(state).link && M.selectedBrief(state).link.mechanism.length > 0 && M.selectedBrief(state).link.kind === 'causal');
}

section('follow a shared dependency');
{
    let state = M.selectScenario(M.createState(), 'sc-grid');
    state = M.setLayer(state, 'fuel', false);
    state.projection = 'mercator';
    const jumped = M.followLink(state, 'rel-f-grid-ai');
    assert('feedback link opens the demand scenario', jumped.ok && jumped.state.scenarioId === 'sc-ai');
    assert('layers and projection are kept', jumped.state.layers.indexOf('fuel') < 0 && jumped.state.projection === 'mercator');
    const dead = M.followLink(state, 'rel-s-dfw-ercot');
    assert('a link without another scenario does not navigate', dead.ok === false && dead.state.scenarioId === 'sc-grid');
}

section('missing evidence is explicit');
{
    M.SCENARIOS.forEach(function (sc) {
        const state = M.selectScenario(M.createState(), sc.id);
        const market = M.marketView(state);
        assert(sc.id + ' evidence is not assessed', market.evidenceStatus === 'Not assessed' && market.expectation === 'Not assessed');
        assert(sc.id + ' does not label an asset', market.assetReturn.indexOf('Not assessed') >= 0 && market.assetReturn.toLowerCase().indexOf('undervalued') < 0);
    });
    const shared = M.sharedExposure('sc-ai');
    const blob = JSON.stringify(shared);
    assert('shared exposure names other scenarios and has no weight', shared.length > 0 && blob.indexOf('sc-grid') >= 0 && !/weight|probability|confidence/.test(blob));
}

section('empty filters recover');
{
    let state = M.createState();
    M.LAYERS.forEach(function (layer) { state = M.setLayer(state, layer.id, false); });
    assert('all layers off yields no nodes and an empty-filter flag', M.filtersEmpty(state) && M.visibleNodes(state).length === 0 && M.activeLinks(state).length === 0);
    state = M.resetLayers(state);
    assert('reset brings demo nodes back', !M.filtersEmpty(state) && M.visibleNodes(state).length >= 4);
}

section('demo model does not touch thesis storage');
{
    const model = fs.readFileSync(path.join(rootDir, 'world', 'model.js'), 'utf8');
    const view = fs.readFileSync(path.join(rootDir, 'world', 'monitor.js'), 'utf8');
    assert('model has no thesis storage or localStorage', model.indexOf('kutun.theses') < 0 && model.indexOf('localStorage') < 0);
    assert('monitor has no thesis storage or localStorage', view.indexOf('kutun.theses') < 0 && view.indexOf('localStorage') < 0);
    assert('three fictional scenarios and at least eight nodes', M.SCENARIOS.length === 3 && M.NODES.length >= 8 && M.NODES.length <= 12);
    assert('every node says it is not a facility', M.NODES.every(function (n) { return /not a/i.test(n.note); }));
}

console.log('\n' + '─'.repeat(50));
console.log('Results: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
console.log('All tests passed.');
