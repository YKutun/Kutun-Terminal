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

section('valuation notes stay unassigned');
{
    const notes = data.instruments.filter(function (ins) { return ins.valuationNote; });
    assert('only GEV and ETN carry valuation notes', notes.length === 2 && notes.map(function (ins) { return ins.ticker; }).sort().join(',') === 'ETN,GEV');
    notes.forEach(function (ins) {
        const note = ins.valuationNote;
        assert(ins.ticker + ' price is null and its metadata is empty', note.price == null && note.priceDate == null && note.priceSourceId == null && note.currency == null && note.retrieved == null);
        assert(ins.ticker + ' assumptions are unset', note.assumptions == null && note.statements.filter(function (st) { return st.kind === 'assumption'; }).every(function (st) { return st.value == null; }));
        assert(ins.ticker + ' status does not assign a valuation', note.status.indexOf('Not assigned') === 0);
    });
    const gev = data.instruments.filter(function (ins) { return ins.ticker === 'GEV'; })[0].valuationNote;
    const etn = data.instruments.filter(function (ins) { return ins.ticker === 'ETN'; })[0].valuationNote;
    assert('GEV separates company-reported figures, guidance and plans', ['company-reported', 'guidance', 'plan'].every(function (kind) { return gev.statements.some(function (st) { return st.kind === kind; }); }));
    assert('GEV scope stays company-wide and the horizon share is unverified', gev.statements.some(function (st) { return /Company-wide/.test(st.scope || ''); }) && gev.statements.some(function (st) { return st.kind === 'assumption' && /unverified/.test(st.text); }));
    assert('ETN records the GRID weight as a holding, not an operating input', etn.statements.some(function (st) { return st.kind === 'observed' && /not an Eaton operating metric/.test(st.text) && /not a valuation input/.test(st.text); }) && etn.statements.some(function (st) { return st.kind === 'unavailable' && /no company guidance/.test(st.text); }));
    assert('prices and market expectation stay unassigned', data.indicators.some(function (ind) { return ind.id === 'ind-prices' && ind.kind === 'unavailable' && ind.value == null; }) && data.scenario.market.expectation.indexOf('Not assigned') === 0 && data.scenario.market.assetReturn.indexOf('Not assigned') === 0 && data.cutoffUtc === '2026-10-04T17:30:00Z');
    function priced(patch) {
        const copy = JSON.parse(JSON.stringify(data));
        const note = copy.instruments.filter(function (ins) { return ins.ticker === 'GEV'; })[0].valuationNote;
        note.price = 100;
        note.priceDate = '2026-10-03';
        note.priceSourceId = 'src-gev';
        note.currency = 'USD';
        note.retrieved = '2026-10-04';
        Object.keys(patch).forEach(function (key) { note[key] = patch[key]; });
        return R.validateCase(copy);
    }
    assert('a priced note with source, observation date, currency and retrieval date validates', priced({}).ok);
    assert('a non-null price without a source fails', priced({ priceSourceId: null }).ok === false);
    assert('a non-null price with an unknown source fails', priced({ priceSourceId: 'src-missing' }).ok === false);
    assert('a non-null price without an observation date fails', priced({ priceDate: null }).ok === false);
    assert('a non-null price without a currency fails', priced({ currency: null }).ok === false);
    assert('a non-null price without a retrieval date fails', priced({ retrieved: null }).ok === false);
    const half = JSON.parse(JSON.stringify(data));
    half.instruments.filter(function (ins) { return ins.ticker === 'ETN'; })[0].valuationNote.priceDate = '2026-10-02';
    assert('a null price with metadata filled in fails', R.validateCase(half).ok === false);
    const text = R.exportMarkdown(data);
    assert('export includes both notes and does not assign a valuation', text.indexOf('### GEV valuation note') >= 0 && text.indexOf('### ETN valuation note') >= 0 && text.indexOf('Not assigned') >= 0 && text.indexOf('Price: Unavailable') >= 0);
    assert('export keeps the cutoff and does not claim a price is implied', text.indexOf(data.cutoffUtc) >= 0 && text.indexOf('priced in') < 0 && text.indexOf('target price') < 0);
    const src = fs.readFileSync(path.join(rootDir, 'world', 'research.js'), 'utf8');
    assert('valuation logic does not read saved price files', src.indexOf('equity_data') < 0 && src.indexOf('sector_historical') < 0);
    const brief = { outcome: data.scenario.outcomes[0], link: data.links[2] };
    const quiet = R.llmMarkdown(data, brief, { includePrivate: false, journal: [{ observationDate: '2026-10-05', decision: 'watch', changed: 'PRIVATE-NOTE', source: 'desk', implication: 'none' }] });
    const spoken = R.llmMarkdown(data, brief, { includePrivate: true, journal: [{ observationDate: '2026-10-05', decision: 'watch', changed: 'PRIVATE-NOTE', source: 'desk', implication: 'none', outcomeId: 'out-bind', linkId: 'rel-c-bind' }] });
    assert('llm copy names the selected outcome and omits private notes by default', quiet.indexOf(data.scenario.outcomes[0].label) >= 0 && quiet.indexOf('PRIVATE-NOTE') < 0 && quiet.indexOf('omitted') >= 0);
    assert('llm copy includes a private note only when asked', spoken.indexOf('PRIVATE-NOTE') >= 0 && spoken.indexOf('Unavailable') >= 0);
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
