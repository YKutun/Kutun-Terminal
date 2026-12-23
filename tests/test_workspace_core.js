// Stage 4A — research/workspace-core.js: list rows, filters, review counts, timeline, version comparison, Tenaz example.
// Run: node tests/test_workspace_core.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const W = require(path.join(__dirname, '..', 'research', 'workspace-core.js'));

const sandbox = { console: console, URL: URL, crypto: crypto };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'thesis.js'), 'utf8'), sandbox, { filename: 'thesis.js' });
const T = sandbox.KutunThesis;

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function section(name) { console.log('\n── ' + name + ' ──'); }
function memoryStorage() {
    const box = { raw: null };
    return { box: box, getItem: function () { return box.raw; }, setItem: function (_k, v) { box.raw = v; } };
}
const ISO = '2026-12-01T10:00:00.000Z', ISO2 = '2026-12-05T10:00:00.000Z', TODAY = '2026-12-15';

section('sections');
{
    assert('five workspace sections in order', W.SECTIONS.length === 5 && W.SECTIONS[0][0] === 'overview' && W.SECTIONS[4][0] === 'history');
    assert('list rows carry company, last review, and next catalyst', W.rowFor(T.blankThesis(ISO, 'row'), { lastReview: '2026-12-23' }).lastReview === '2026-12-23');
}

section('rows, filters and sorting');
{
    const a = T.blankThesis(ISO, 'a'); a.title = 'Alpha gas'; a.ticker = 'TNZ.TO'; a.status = 'active'; a.industryExposure = 'Energy'; a.nextReviewDate = '2026-12-10';
    const b = T.blankThesis(ISO, 'b'); b.title = 'Beta chips'; b.ticker = 'NVDA'; b.status = 'draft'; b.industryExposure = 'Semis'; b.nextReviewDate = '2026-12-18';
    const c = T.blankThesis(ISO, 'c'); c.title = ''; c.status = 'draft';
    const rows = [a, b, c].map(function (t) { return W.rowFor(t, { today: TODAY, newCounts: { a: 3 } }); });
    assert('overdue review is flagged', rows[0].overdue && !rows[1].overdue);
    assert('untitled theses get a placeholder', rows[2].title === '(untitled)');
    assert('TNZ.TO maps to the Tenaz model', rows[0].valuation === 'Tenaz Energy model' && rows[1].valuation === '');
    assert('new evidence count is carried, unknown stays null', rows[0].newEvidence === 3 && rows[1].newEvidence === null);
    assert('status filter', W.filterRows(rows, { status: 'draft' }).length === 2);
    assert('sector filter', W.filterRows(rows, { sector: 'Semis' }).map(function (r) { return r.id; }).join() === 'b');
    assert('search matches ticker', W.filterRows(rows, { query: 'nvda' }).length === 1);
    assert('overdue filter', W.filterRows(rows, { review: 'overdue', today: TODAY }).map(function (r) { return r.id; }).join() === 'a');
    assert('due within a week', W.filterRows(rows, { review: 'week', today: TODAY }).length === 2);
    assert('unscheduled filter', W.filterRows(rows, { review: 'unscheduled' }).map(function (r) { return r.id; }).join() === 'c');
    assert('review sort puts scheduled first, earliest first', W.sortRows(rows, 'review').map(function (r) { return r.id; }).join() === 'a,b,c');
    assert('evidence sort', W.sortRows(rows, 'evidence')[0].id === 'a');
    assert('sorting does not reorder the input', rows[0].id === 'a' && rows[2].id === 'c');
    assert('sector list', W.sectors(rows).join() === 'Energy,Semis');
    const counts = W.reviewCounts(rows, TODAY);
    assert('review counts', counts.overdue === 1 && counts.week === 1 && counts.unscheduled === 1);
}

section('timeline and version comparison (revisions preserved)');
{
    const storage = memoryStorage();
    const sample = T.sampleProducerThesis(ISO, 'thesis-sample');
    const first = T.commitSave([], sample, storage, ISO);
    const edited = JSON.parse(JSON.stringify(first.open));
    edited.drivers[0].assumption = 'Second version';
    const second = T.commitSave(first.saved, edited, storage, ISO2, 'Driver edit');
    const t = second.open;
    const before = JSON.stringify(t);
    const tl = W.timeline(t);
    assert('timeline lists revisions oldest first plus the current record', tl.length === 3 && tl[0].label.indexOf('v1') === 0 && tl[2].id === 'current');
    const cmp = W.compareVersions(t, tl[0].id, 'current', T);
    assert('comparing v1 with current shows the driver change', cmp.ok && cmp.changes.some(function (r) { return r.after === 'Second version'; }));
    const cmp2 = W.compareVersions(t, tl[0].id, tl[1].id, T);
    assert('any two stored versions can be compared', cmp2.ok);
    assert('an unknown version is reported', !W.compareVersions(t, 'nope', 'current', T).ok);
    assert('comparison does not change the thesis or its history', JSON.stringify(t) === before && t.revisions.length === 2);
    const recent = W.recentChanges([t], 5);
    assert('recent changes lists the newest first', recent.length >= 2 && recent[0].at >= recent[recent.length - 1].at);
}

section('Tenaz read-only example');
{
    const ex = W.tenazExample(T.blankThesis(ISO, 'x'));
    assert('example is read-only and marked as an example', ex.readOnly === true && ex.example === true);
    assert('example creates no position', ex.holding === null);
    assert('every sourced evidence item has a URL and date', ex.evidence.concat(ex.counterevidence).filter(function (e) { return e.kind === 'sourced'; }).every(function (e) { return /^https:\/\//.test(e.sourceUrl) && /^\d{4}-\d{2}-\d{2}$/.test(e.sourceDate); }));
    assert('example states no price target', !/target/i.test(ex.marketExpectations));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
