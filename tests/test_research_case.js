// Stage 3B2.1 — research case integrity. Run: node tests/test_research_case.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const researchCode = fs.readFileSync(path.join(rootDir, 'world', 'research.js'), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(researchCode, sandbox, { filename: 'world/research.js' });
const R = sandbox.KutunResearch;
const data = JSON.parse(fs.readFileSync(path.join(rootDir, 'world', 'ai-infra-case.json'), 'utf8'));

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function section(name) { console.log('\n── ' + name + ' ──'); }

section('schema and references');
{
    const check = R.validateCase(data);
    if (!check.ok) console.error(check.errors.join('\n'));
    assert('research document validates', check.ok);
    const broken = JSON.parse(JSON.stringify(data));
    broken.links[0].sourceIds = ['src-missing'];
    assert('a broken source reference fails validation', R.validateCase(broken).ok === false);
}

section('labels and unavailable evidence');
{
    const unavailable = data.indicators.filter(function (i) { return i.kind === 'unavailable'; });
    assert('missing prices and fuel costs stay unavailable and valueless', unavailable.length >= 2 && unavailable.every(function (i) { return i.value == null; }));
    const forecast = data.indicators.filter(function (i) { return i.kind === 'forecast'; });
    const observed = data.indicators.filter(function (i) { return i.kind === 'observed'; });
    assert('forecast and observed indicators are both present and distinct', forecast.length > 0 && observed.length > 0 && forecast.every(function (i) { return i.kind !== 'observed'; }));
    assert('research label is not the fictional demo label', data.label.indexOf('Demo data — not current research') < 0 && data.label.indexOf('Research case') >= 0);
    assert('regional markers are labelled regional', data.nodes.filter(function (n) { return n.lat != null; }).every(function (n) { return n.marker === 'regional' && /not a/i.test(n.note); }));
}

section('outcomes and navigation');
{
    const api = R.createApi(data);
    let state = api.createState();
    assert('default outcome is the constraint case', state.outcomeId === 'out-bind');
    assert('binding outcome shows the equipment link and not the proceed link', api.activeLinks(state).some(function (l) { return l.id === 'rel-c-bind'; }) && !api.activeLinks(state).some(function (l) { return l.id === 'rel-c-proceed'; }));
    state = api.setOutcome(state, 'out-proceed');
    assert('proceed outcome changes the active connection', api.activeLinks(state).some(function (l) { return l.id === 'rel-c-proceed'; }) && !api.activeLinks(state).some(function (l) { return l.id === 'rel-c-bind'; }));
    const layers = state.layers.slice();
    const jumped = api.followLink(state, 'rel-c-shift');
    assert('a shift link is not active in the proceed outcome, so follow refuses it', jumped.ok === false);
    state = api.setOutcome(api.createState(), 'out-bind');
    state = api.setLayer(state, 'fuel', false);
    const followed = api.followLink(state, 'rel-c-bind');
    assert('following the equipment link opens the shift outcome and keeps layers', followed.ok && followed.state.outcomeId === 'out-shift' && followed.state.layers.indexOf('fuel') < 0);
    api.LAYERS.forEach(function (layer) { state = api.setLayer(state, layer.id, false); });
    assert('empty filters clear markers and reset restores them', api.filtersEmpty(state) && api.visibleNodes(state).length === 0 && api.visibleNodes(api.resetLayers(state)).length >= 3);
}

section('export matches the case');
{
    const text = R.exportMarkdown(data);
    assert('export includes the cutoff', text.indexOf(data.cutoffUtc) >= 0);
    assert('export includes a retrieved source url', text.indexOf('https://www.ercot.com/files/docs/2026/07/29/ERCOT-Senate-July-29-Panel-1-Assessing-The-Grid.pdf') >= 0);
    assert('export includes the question and a draft-forecast warning', text.indexOf(data.question) >= 0 && text.indexOf('not adopted by the user') >= 0);
    assert('export does not assign a return', text.indexOf('Not assigned') >= 0);
    const nasty = JSON.parse(JSON.stringify(data));
    nasty.title = '<script>alert(1)</script>';
    const dumped = R.exportMarkdown(nasty);
    assert('export keeps source text as text', dumped.indexOf('<script>alert(1)</script>') >= 0 && dumped.indexOf('innerHTML') < 0);
}

section('thesis storage is untouched by the research module');
{
    const src = fs.readFileSync(path.join(rootDir, 'world', 'research.js'), 'utf8');
    assert('research module does not reference thesis storage', src.indexOf('localStorage') < 0 && src.indexOf('kutun.theses') < 0);
}

console.log('\n' + '─'.repeat(50));
console.log('Results: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
console.log('All tests passed.');
