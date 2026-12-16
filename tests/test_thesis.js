// Stage 3A — production thesis.js (no copied business rules).
// Run: node tests/test_thesis.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'thesis.js'), 'utf8');
const sandbox = { console: console, URL: URL, crypto: crypto };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'thesis.js' });
const T = sandbox.KutunThesis;
if (!T || !T.commitSave) {
    console.error('Failed to load KutunThesis');
    process.exit(1);
}

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function section(name) { console.log('\n── ' + name + ' ──'); }

function memoryStorage(initial) {
    const box = { raw: initial == null ? null : initial };
    return {
        box: box,
        getItem: function () { return box.raw; },
        setItem: function (_k, v) { box.raw = v; }
    };
}

const ISO = '2026-10-02T16:00:00.000Z';
const ISO2 = '2026-10-02T17:00:00.000Z';

section('create, edit, save, reload');
{
    const storage = memoryStorage(null);
    const a = T.blankThesis(ISO, 'thesis-a');
    a.title = 'Canal transit';
    a.development = 'Anticipated policy note';
    a.links[0].effect = 'Freight rates';
    a.links[0].mechanism = 'Longer routes';
    const saved = T.commitSave([], a, storage, ISO2);
    assert('save succeeds', saved.ok === true);
    assert('id stable and createdAt kept', saved.open.id === 'thesis-a' && saved.open.createdAt === ISO && saved.open.updatedAt === ISO2);
    const loaded = T.readStored(storage);
    assert('reload returns the saved thesis', loaded.ok && loaded.theses.length === 1 && loaded.theses[0].title === 'Canal transit' && loaded.theses[0].links[0].mechanism === 'Longer routes');
}

section('independent records');
{
    const storage = memoryStorage(null);
    const a = T.blankThesis(ISO, 'thesis-a');
    const b = T.blankThesis(ISO, 'thesis-b');
    a.title = 'Alpha';
    b.title = 'Beta';
    b.evidence[0].text = 'Beta claim';
    const s1 = T.commitSave([], a, storage, ISO);
    const s2 = T.commitSave(s1.saved, b, storage, ISO2);
    s1.saved[0].title = 'mutated';
    s1.saved[0].links[0].effect = 'mutated';
    assert('second save keeps both ids', s2.saved.map(t => t.id).join() === 'thesis-a,thesis-b');
    assert('mutating the first result does not change the second collection', s2.saved[0].title === 'Alpha' && s2.saved[0].links[0].effect === '');
    assert('records do not share evidence text', s2.saved[1].evidence[0].text === 'Beta claim' && s2.saved[0].evidence[0].text === '');
    const loaded = T.readStored(storage);
    assert('storage has both independent titles', loaded.theses.map(t => t.title).join() === 'Alpha,Beta');
}

section('export / import round trip');
{
    const a = T.blankThesis(ISO, 'thesis-a');
    a.title = 'Round trip';
    a.status = 'monitoring';
    a.evidence[0].kind = 'sourced';
    a.evidence[0].text = 'A filing';
    a.evidence[0].sourceUrl = 'https://example.com/filing';
    a.evidence[0].sourceDate = '2026-01-15';
    a.evidence[0].note = 'page 2';
    const exp = T.exportDocument([a], ISO2);
    assert('export ok and versioned', exp.ok && exp.filename === 'kutun-theses-v1.json' && exp.text.includes('"schema": 1'));
    const applied = T.applyImport([], exp.text, 'skip');
    assert('import of export restores title, status, link count and source', applied.ok && applied.added === 1 && applied.theses[0].title === 'Round trip' && applied.theses[0].status === 'monitoring' && applied.theses[0].links.length === 3 && applied.theses[0].evidence[0].sourceUrl === 'https://example.com/filing');
}

section('invalid imports and duplicate ids');
{
    const existing = [T.blankThesis(ISO, 'thesis-a')];
    existing[0].title = 'Kept';
    const storage = memoryStorage(JSON.stringify({ schema: 1, kind: 'kutun-theses', theses: existing }));
    const before = storage.getItem();
    const badJson = T.applyImport(existing, '{', 'skip');
    const badSchema = T.applyImport(existing, JSON.stringify({ schema: 2, theses: [] }), 'replace');
    const dupFile = T.blankThesis(ISO, 'thesis-x');
    const internal = T.applyImport(existing, JSON.stringify({ schema: 1, kind: 'kutun-theses', theses: [dupFile, dupFile] }), 'replace');
    assert('malformed JSON does not apply', badJson.ok === false && badJson.theses[0].title === 'Kept');
    assert('wrong schema does not apply', badSchema.ok === false);
    assert('duplicate ids inside the file are rejected', internal.ok === false);
    assert('rejected imports do not write storage', storage.getItem() === before);

    const incoming = T.blankThesis(ISO, 'thesis-a');
    incoming.title = 'Incoming';
    const text = JSON.stringify({ schema: 1, kind: 'kutun-theses', theses: [incoming] });
    const preview = T.previewImport(existing, text);
    assert('preview lists the duplicate and does not write', preview.ok && preview.duplicates.length === 1 && preview.duplicates[0].existingTitle === 'Kept' && storage.getItem() === before);
    const undecided = T.applyImport(existing, text);
    assert('duplicate without an explicit choice is refused', undecided.ok === false && undecided.theses[0].title === 'Kept');
    const skipped = T.applyImport(existing, text, 'skip');
    assert('skip keeps the saved thesis', skipped.ok && skipped.skipped === 1 && skipped.theses[0].title === 'Kept');
    const replaced = T.applyImport(existing, text, 'replace');
    assert('replace is explicit and swaps that id only', replaced.ok && replaced.replaced === 1 && replaced.theses.length === 1 && replaced.theses[0].title === 'Incoming');
    assert('skip and replace did not change the previous array', existing[0].title === 'Kept');
}

section('storage failure leaves the saved collection');
{
    const prior = [T.blankThesis(ISO, 'thesis-a')];
    prior[0].title = 'Stored';
    const raw = JSON.stringify({ schema: 1, kind: 'kutun-theses', theses: prior });
    const storage = {
        raw: raw,
        getItem: function () { return this.raw; },
        setItem: function () { throw new Error('quota'); }
    };
    const next = [T.blankThesis(ISO, 'thesis-b')];
    const failed = T.saveCollection(storage, next);
    assert('quota error is reported', failed.ok === false && /quota/.test(failed.error));
    assert('previous raw value is still stored', storage.getItem() === raw && JSON.parse(storage.getItem()).theses[0].title === 'Stored');

    const broken = memoryStorage('{not json');
    const refused = T.saveCollection(broken, prior);
    assert('unreadable storage is not overwritten', refused.ok === false && /not overwritten/.test(refused.error) && broken.getItem() === '{not json');
}

section('safe text and links');
{
    function mockEl() {
        const attrs = {};
        return {
            textContent: '',
            setAttribute: function (k, v) { attrs[k] = v; },
            removeAttribute: function (k) { delete attrs[k]; },
            getAttribute: function (k) { return attrs[k]; }
        };
    }
    const text = mockEl();
    const payload = '<img src=x onerror=alert(1)> <script>alert(1)</script>';
    T.fillText(text, payload);
    assert('entered text is stored as text, not markup', text.textContent === payload);
    const bad = mockEl();
    const href = T.fillLink(bad, 'javascript:alert(1)', 'click');
    assert('javascript URL is not linked', href === null && bad.getAttribute('href') === undefined && bad.textContent === 'click');
    const data = mockEl();
    T.fillLink(data, 'data:text/html,hi', 'data');
    assert('data URL is not linked', data.getAttribute('href') === undefined);
    const ok = mockEl();
    T.fillLink(ok, 'https://example.com/source', 'filing');
    assert('https URL is linked with rel=noopener', ok.getAttribute('href') === 'https://example.com/source' && ok.getAttribute('rel') === 'noopener noreferrer' && ok.textContent === 'filing');
    const claim = T.blankThesis(ISO, 'thesis-a');
    claim.evidence[0].sourceUrl = 'javascript:alert(1)';
    const v = T.validateThesis(claim);
    assert('unsafe source URL fails validation so it cannot be saved', v.ok === false);
    const assumption = T.blankThesis(ISO, 'thesis-a');
    assumption.evidence[0].kind = 'assumption';
    assumption.evidence[0].sourceUrl = 'https://example.com';
    assert('an assumption cannot carry a source URL', T.validateThesis(assumption).ok === false);
}

section('hypothetical example is labelled and not auto-loaded');
{
    const ex = T.hypotheticalExample(ISO, 'thesis-ex');
    assert('example flag and title label', ex.example === true && ex.title.indexOf('[Hypothetical example]') === 0);
    const storage = memoryStorage(null);
    assert('empty storage loads no thesis', T.readStored(storage).theses.length === 0);
}

section('journal persistence and older records');
{
    const legacy = {
        schema: 1,
        kind: 'kutun-theses',
        theses: [{
            id: 'thesis-old',
            createdAt: ISO,
            updatedAt: ISO,
            title: 'Older note',
            status: 'draft',
            development: '',
            geography: '',
            industryExposure: '',
            links: [{ effect: '', mechanism: '' }, { effect: '', mechanism: '' }, { effect: '', mechanism: '' }],
            beneficiaries: '',
            adverselyAffected: '',
            timing: '12 months',
            catalysts: '',
            evidence: [{ kind: 'assumption', text: 'Old assumption', sourceUrl: '', sourceDate: '', note: '' }],
            counterevidence: [{ kind: 'assumption', text: '', sourceUrl: '', sourceDate: '', note: '' }],
            marketExpectations: '',
            supportConditions: '',
            invalidateConditions: 'A dated filing',
            nextReviewDate: '2026-12-01',
            example: false
        }]
    };
    const storage = memoryStorage(JSON.stringify(legacy));
    const loaded = T.readStored(storage);
    assert('an older thesis without a journal still loads', loaded.ok && loaded.theses[0].title === 'Older note' && Array.isArray(loaded.theses[0].journal) && loaded.theses[0].journal.length === 0 && loaded.theses[0].holding == null);
    const open = loaded.theses[0];
    const first = T.emptyJournalEntry('2026-11-01T12:00:00.000Z', 'note-1');
    first.observationDate = '2026-11-02';
    first.changed = 'Later observation';
    first.source = 'Personal observation';
    first.implication = 'Watch the next filing';
    const earlier = T.emptyJournalEntry('2026-10-01T12:00:00.000Z', 'note-0');
    earlier.observationDate = '2026-10-15';
    earlier.changed = 'Earlier observation';
    open.journal = [first, earlier];
    open.holding = { label: 'Sample issuer', shares: '4', tradeDate: '', costBasis: '' };
    const saved = T.commitSave(loaded.theses.filter(function (t) { return t.id !== open.id; }), open, storage, ISO2);
    assert('journal save keeps both entries', saved.ok && saved.open.journal.length === 2);
    const again = T.readStored(storage);
    assert('journal history reloads in observation order', again.ok && again.theses[0].journal.map(function (e) { return e.observationDate; }).join() === '2026-10-15,2026-11-02');
    const quiet = T.thesisMarkdown(again.theses[0], { includePrivate: false });
    const spoken = T.thesisMarkdown(again.theses[0], { includePrivate: true });
    assert('private notes and the sample holding are omitted unless requested', quiet.indexOf('Sample issuer') < 0 && quiet.indexOf('Earlier observation') < 0 && quiet.indexOf('omitted') >= 0);
    assert('an explicit copy includes the journal and the sample holding', spoken.indexOf('Earlier observation') >= 0 && spoken.indexOf('Sample issuer') >= 0 && spoken.indexOf('4') >= 0);
    const round = T.exportDocument(again.theses, ISO2);
    const imported = T.applyImport([], round.text, 'skip');
    assert('exported journal imports without dropping earlier entries', imported.ok && imported.theses[0].journal.length === 2 && imported.theses[0].journal[0].changed === 'Earlier observation');
}

section('case notes stay separate from thesis storage');
{
    const storage = memoryStorage(null);
    storage.getItem = function (key) { return key === 'kutun.caseJournal.v1' ? this.caseRaw : this.raw; };
    storage.setItem = function (key, value) { if (key === 'kutun.caseJournal.v1') this.caseRaw = value; else this.raw = value; };
    const entry = T.emptyJournalEntry(ISO, 'case-note-1');
    entry.caseId = 'case-ai-na-2026';
    entry.observationDate = '2026-10-04';
    entry.changed = 'Queue commentary';
    entry.outcomeId = 'out-bind';
    entry.linkId = 'rel-c-bind';
    const stored = T.appendCaseJournal(storage, entry);
    assert('a case note appends without a thesis record', stored.ok && stored.entries.length === 1 && storage.raw == null);
    const second = T.emptyJournalEntry(ISO2, 'case-note-2');
    second.caseId = 'case-ai-na-2026';
    second.observationDate = '2026-10-06';
    second.changed = 'Follow-up';
    const both = T.appendCaseJournal(storage, second);
    assert('a later case note keeps the earlier one', both.ok && both.entries.length === 2 && both.entries[0].id === 'case-note-1');
}

section('version history and older backups');
{
    const storage = memoryStorage(null);
    const sample = T.sampleProducerThesis(ISO, 'thesis-sample');
    const first = T.commitSave([], sample, storage, ISO);
    assert('first save records one baseline', first.ok && first.open.revisions.length === 1 && first.open.revisions[0].summary === 'Baseline');
    const edited = JSON.parse(JSON.stringify(first.open));
    edited.drivers[0].assumption = 'Commodity move is larger';
    const second = T.commitSave(first.saved, edited, storage, ISO2, 'Driver edit');
    assert('a driver edit records a second revision', second.ok && second.open.revisions.length === 2 && second.open.revisions[0].id !== second.open.revisions[1].id);
    const prior = T.readRevision(second.open, second.open.revisions[0].id);
    const changes = T.compareThesis(second.open, prior);
    assert('compare names the changed driver', changes.some(row => row.field.indexOf('assumption') >= 0 && row.after === 'Commodity move is larger'));
    const journaled = JSON.parse(JSON.stringify(second.open));
    journaled.journal.push(Object.assign(T.emptyJournalEntry('2026-10-03T00:00:00.000Z', 'j-1'), { observationDate: '2026-10-03', changed: 'Journal only' }));
    const third = T.commitSave(second.saved, journaled, storage, '2026-10-03T00:00:00.000Z');
    assert('a journal-only save does not add a revision', third.ok && third.open.revisions.length === 2 && third.open.journal.length === 1);
    const legacyBody = JSON.parse(JSON.stringify(third.open));
    delete legacyBody.aliases;
    legacyBody.journal.push(Object.assign(T.emptyJournalEntry('2026-10-04T00:00:00.000Z', 'j-2'), { observationDate: '2026-10-04', changed: 'After reload' }));
    const reloaded = T.commitSave([legacyBody], legacyBody, storage, '2026-10-04T00:00:00.000Z');
    assert('a journal note after alias normalization does not add a revision', reloaded.ok && reloaded.open.revisions.length === 2 && reloaded.open.journal.length === 2);
    const viewed = T.readRevision(third.open, third.open.revisions[0].id);
    viewed.drivers[0].assumption = 'mutated history';
    assert('reading history does not change the current thesis', third.open.drivers[0].assumption === 'Commodity move is larger');
    const legacy = {
        schema: 1,
        kind: 'kutun-theses',
        theses: [{
            id: 'thesis-old',
            createdAt: ISO,
            updatedAt: ISO,
            title: 'Older backup',
            status: 'draft',
            development: '', geography: '', industryExposure: '', beneficiaries: '', adverselyAffected: '',
            timing: '', catalysts: '', marketExpectations: '', supportConditions: '', invalidateConditions: '',
            nextReviewDate: '',
            links: [{ effect: 'Old effect', mechanism: 'Old mechanism' }],
            evidence: [{ kind: 'assumption', text: 'Old assumption', sourceUrl: '', sourceDate: '', note: '' }],
            counterevidence: [{ kind: 'assumption', text: '', sourceUrl: '', sourceDate: '', note: '' }],
            example: false
        }]
    };
    const parsed = T.parseDocument(JSON.stringify(legacy));
    assert('an older backup without revisions still loads', parsed.ok && parsed.theses[0].revisions.length === 0 && parsed.theses[0].title === 'Older backup');
    const migrated = T.commitSave([], parsed.theses[0], memoryStorage(null), ISO2);
    assert('the first save of an older record is a baseline, not a fabricated past', migrated.ok && migrated.open.revisions.length === 1 && migrated.open.revisions[0].savedAt === ISO2);
    const packed = T.exportDocument(third.saved, ISO2);
    const restored = T.applyImport([], packed.text, 'skip');
    assert('backup keeps both revisions', restored.ok && restored.theses[0].revisions.length === 2);
    const quiet = T.thesisMarkdown(third.open, {});
    assert('public markdown omits revision text and the journal line', quiet.indexOf('Revision text is omitted') >= 0 && quiet.indexOf('Journal only') < 0);
}

section('explicit downloads');
{
    const button = { getAttribute: function (name) { return name === 'data-explicit-download' ? 'markdown' : ''; } };
    assert('an untrusted click does not start a markdown download', T.mayStartDownload({ type: 'click', isTrusted: false, currentTarget: button }, 'markdown') === false);
    assert('a trusted click on Download Markdown can start a download', T.mayStartDownload({ type: 'click', isTrusted: true, currentTarget: button }, 'markdown') === true);
    assert('a navigation event cannot start a download', T.mayStartDownload({ type: 'load', isTrusted: true, currentTarget: button }, 'markdown') === false);
}

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'material.js'), 'utf8'), sandbox, { filename: 'material.js' });

section('review desk dates');
{
    const news = [
        { headline: 'ACME raises guidance', url: 'https://example.com/n1', time: '2026-12-14T15:00:00Z', tickers: ['ACME'], categories: ['guidance'] },
        { headline: 'ACME files', url: 'https://example.com/n2', time: '2026-12-10T15:00:00Z', tickers: ['ACME'], categories: ['earnings'] }
    ];
    const thesis = T.blankThesis(ISO, 't-desk');
    thesis.title = 'ACME thesis';
    thesis.ticker = 'ACME';
    thesis.nextReviewDate = '2026-11-01';
    thesis.holding = { shares: '10' };
    thesis.journal = [Object.assign(T.emptyJournalEntry(ISO, 'j1'), {
        observationDate: '2026-12-12', nextReviewDate: '2026-12-15', changed: 'Still watching', decision: 'watch'
    })];
    const rows = T.buildReviewDesk({ today: '2026-12-15', news: news, theses: [thesis], cases: [] });
    assert('one thesis produces one desk row', rows.length === 1 && rows[0].id === 't-desk');
    assert('the newest journal review date wins over the thesis date', rows[0].reviewDate === '2026-12-15' && rows[0].bucket === 'today');
    assert('the row shows the journal summary and decision', rows[0].journalSummary === 'Still watching' && rows[0].decision === 'watch');
    assert('new evidence counts items after the journal observation', rows[0].newCount === 1);
    assert('the desk row does not carry a holding', rows[0].holding == null && JSON.stringify(rows[0]).indexOf('shares') < 0);
    thesis.journal.push(Object.assign(T.emptyJournalEntry(ISO2, 'j2'), {
        observationDate: '2026-12-15', nextReviewDate: '2027-01-20', changed: 'Rescheduled', decision: 'pass'
    }));
    const moved = T.buildReviewDesk({ today: '2026-12-15', news: news, theses: [thesis], cases: [] });
    assert('a future review date moves the same row to upcoming', moved.length === 1 && moved[0].bucket === 'upcoming' && moved[0].reviewDate === '2027-01-20' && moved[0].decision === 'pass');
    const caseRow = {
        id: 'case-ai-na-2026', title: 'AI infrastructure', keys: ['GEV'],
        journal: [{ observationDate: '2026-12-01', nextReviewDate: '2026-12-14', changed: 'Case note', decision: 'watch', outcomeId: 'out-bind', linkId: 'rel-c-bind' }]
    };
    const both = T.buildReviewDesk({ today: '2026-12-15', news: [], theses: [thesis], cases: [caseRow] });
    const opened = both.find(function (row) { return row.kind === 'case'; });
    assert('a due research case is a separate overdue row', opened && opened.bucket === 'overdue' && opened.outcomeId === 'out-bind' && opened.linkId === 'rel-c-bind');
    const blank = T.blankThesis(ISO, 't-none');
    blank.title = 'No date';
    const uns = T.buildReviewDesk({ today: '2026-12-15', news: news, theses: [blank], cases: [] });
    assert('a missing review date is unscheduled and has no new-count baseline', uns[0].bucket === 'unscheduled' && uns[0].baselineMissing === true && uns[0].newCount == null);
}

section('attached quote stays with the journal');
{
    assert('Friday remains available through the weekend', T.quoteFreshness('2026-12-18', '2026-12-19') === 'available' && T.quoteFreshness('2026-12-18', '2026-12-20') === 'available');
    assert('a close older than the previous weekday is stale', T.quoteFreshness('2026-12-17', '2026-12-20') === 'stale');
    const storage = memoryStorage(null);
    const thesis = T.blankThesis(ISO, 't-quote');
    thesis.title = 'Quote check';
    thesis.ticker = 'TNZ';
    const first = T.commitSave([], thesis, storage, ISO);
    const noted = JSON.parse(JSON.stringify(first.open));
    noted.journal.push(Object.assign(T.emptyJournalEntry(ISO2, 'j-quote'), {
        observationDate: '2026-12-15',
        changed: 'Attached a disposable quote',
        quote: {
            price: 1.23,
            currency: 'CAD',
            observedDate: '2026-12-15',
            observedTime: '',
            exchange: 'Toronto Stock Exchange',
            instrument: 'Tenaz Energy Corp.',
            listingTicker: 'TNZ',
            providerSymbol: '',
            source: 'Disposable manual check',
            sourceUrl: 'https://example.com/quote-check',
            timing: 'manual sourced observation',
            retrievedAt: ISO2,
            adjustmentLabel: 'adjustment not verified',
            origin: 'manual',
            adjusted: null
        }
    }));
    const second = T.commitSave(first.saved, noted, storage, ISO2);
    assert('attaching a quote in a journal note does not add a revision', second.ok && second.open.revisions.length === 1 && second.open.journal[0].quote.price === 1.23);
    const current = JSON.parse(JSON.stringify(second.open.journal[0].quote));
    current.price = 9.99;
    assert('replacing the current quote object does not change the saved note', second.open.journal[0].quote.price === 1.23);
    const packed = T.exportDocument(second.saved, ISO2);
    const restored = T.parseDocument(packed.text);
    assert('backup and import keep the attached quote', restored.ok && restored.theses[0].journal[0].quote.price === 1.23 && restored.theses[0].journal[0].quote.observedTime === '');
    const quiet = T.thesisMarkdown(second.open, {});
    const loud = T.thesisMarkdown(second.open, { includePrivate: true });
    assert('the public packet omits the attached quote and the private packet includes it', quiet.indexOf('1.23') < 0 && loud.indexOf('1.23') >= 0 && loud.indexOf('Disposable manual check') >= 0);
}

console.log('\n' + '─'.repeat(50));
console.log('Results: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
console.log('All tests passed.');
