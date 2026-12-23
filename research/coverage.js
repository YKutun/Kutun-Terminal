/* Coverage intake and portfolio-fit screens. Research states only. */
(function (root) {
    'use strict';
    var C = root.KutunCoverage;
    if (!C || typeof document === 'undefined') return;

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function mount() {
        var research = document.getElementById('research');
        var head = research && research.querySelector('.rs-head');
        if (!research || !head) return;
        var host = el('section', 'cv-root');
        host.id = 'coverage-root';
        host.hidden = true;
        research.appendChild(host);
        var state = { doc: C.emptyDoc(), view: 'list', openId: '', message: '', capital: '', weight: '', packOpen: false, hedgeOpen: false };

        var coverageBtn = el('button', 'thesis-btn', 'Coverage');
        coverageBtn.type = 'button';
        coverageBtn.id = 'research-coverage-open';
        var compareBtn = el('button', 'thesis-btn', 'Compare with portfolio');
        compareBtn.type = 'button';
        compareBtn.id = 'research-compare-open';
        head.appendChild(coverageBtn);
        head.appendChild(compareBtn);

        function closeMenus() {
            Array.prototype.forEach.call(document.querySelectorAll('#research details[open]'), function (node) { node.open = false; });
        }
        function showCoverage(view) {
            closeMenus();
            if (typeof root.switchTab === 'function') root.switchTab('research');
            research.classList.add('coverage-open');
            research.classList.remove('ws-open');
            state.view = view || 'list';
            host.hidden = false;
            paint();
        }
        function hideCoverage() {
            research.classList.remove('coverage-open');
            host.hidden = true;
        }
        coverageBtn.addEventListener('click', function () { showCoverage('list'); });
        compareBtn.addEventListener('click', function () { showCoverage('compare'); });

        function saveDoc(next, done) {
            fetch('/save-private-coverage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) })
                .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
                .then(function (res) {
                    state.message = res.ok ? 'Coverage saved to data/private/coverage.json.' : ((res.body.errors || [res.body.error]).join('; '));
                    if (res.ok) state.doc = next;
                    if (done) done(res.ok);
                    paint();
                })
                .catch(function () { state.message = 'The private coverage file was not saved.'; paint(); });
        }

        function load() {
            fetch('data/private/coverage.json', { cache: 'no-store' }).then(function (res) {
                if (res.status === 404) return null;
                return res.ok ? res.json() : null;
            }).then(function (doc) {
                if (doc && doc.schema === C.SCHEMA) {
                    state.doc = doc;
                    paint();
                    return;
                }
                var seeded = C.upsertCandidate(C.emptyDoc(), C.nutrienCandidate(new Date().toISOString()), new Date().toISOString());
                saveDoc(seeded.doc);
            }).catch(function () {
                state.message = 'Coverage file could not be read.';
                paint();
            });
        }

        function paint() {
            while (host.firstChild) host.removeChild(host.firstChild);
            var bar = el('div', 'thesis-actions');
            function nav(label, view) {
                var b = el('button', 'thesis-btn' + (state.view === view ? ' primary' : ''), label);
                b.type = 'button';
                b.addEventListener('click', function () { state.view = view; paint(); });
                bar.appendChild(b);
            }
            nav('Candidates', 'list');
            nav('Intake', 'intake');
            nav('Compare with portfolio', 'compare');
            var back = el('button', 'thesis-btn', 'Back to theses');
            back.type = 'button';
            back.addEventListener('click', hideCoverage);
            bar.appendChild(back);
            host.appendChild(bar);
            if (state.message) host.appendChild(el('p', 'thesis-ok', state.message));
            if (state.view === 'intake') paintIntake();
            else if (state.view === 'compare') paintCompare();
            else if (state.view === 'candidate') paintCandidate();
            else paintList();
        }

        function paintList() {
            host.appendChild(el('h2', '', 'Coverage'));
            host.appendChild(el('p', 'rs-lead', 'Research states only. A stage is not a buy recommendation. Nutrien is a candidate, not a holding.'));
            C.STAGES.forEach(function (stage) {
                var rows = (state.doc.candidates || []).filter(function (row) { return row.stage === stage; });
                if (!rows.length) return;
                host.appendChild(el('h3', '', stage));
                rows.forEach(function (row) {
                    var card = el('button', 'cv-card');
                    card.type = 'button';
                    card.appendChild(el('strong', '', row.name + ' · ' + row.primaryListing));
                    card.appendChild(el('span', '', row.opportunity || 'No opportunity sentence yet.'));
                    card.appendChild(el('span', 'thesis-note', C.completeness(row).label + ' · next review ' + (row.reviewDate || 'unscheduled')));
                    card.addEventListener('click', function () { state.openId = row.id; state.view = 'candidate'; paint(); });
                    host.appendChild(card);
                });
            });
            if (!(state.doc.candidates || []).length) host.appendChild(el('p', '', 'No coverage candidate is saved.'));
        }

        function paintIntake() {
            host.appendChild(el('h2', '', 'Intake'));
            host.appendChild(el('p', 'rs-lead', 'Paste a pitch or add a source link. Lines stay third-party claims until checked. Nothing here is extracted by an inference service.'));
            host.appendChild(el('p', 'thesis-note', 'Editable template: issuer name, primary listing, source link, source date, and one claim per line. Opportunity, variant perception, catalyst, valuation approach, risks, questions, next action, and review date can be filled after the candidate is saved. This template does not call an inference service.'));
            var text = el('textarea', 'thesis-field');
            text.rows = 6;
            text.placeholder = 'Paste claims, one per line';
            var url = el('input', 'thesis-field');
            url.placeholder = 'Source link';
            var date = el('input', 'thesis-field');
            date.type = 'date';
            var name = el('input', 'thesis-field');
            name.placeholder = 'Issuer name';
            var listing = el('input', 'thesis-field');
            listing.placeholder = 'Primary listing, for example TSX:NTR';
            [text, url, date, name, listing].forEach(function (node) { host.appendChild(node); });
            var save = el('button', 'thesis-btn primary', 'Save intake as Inbox');
            save.type = 'button';
            save.addEventListener('click', function () {
                var parsed = C.parseIntake(text.value, url.value, date.value);
                var listingId = listing.value.trim();
                if (!listingId) { state.message = 'A primary listing is required so the candidate can be stored.'; paint(); return; }
                var issuer = 'issuer:' + (name.value.trim() || listingId || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                var candidate = {
                    id: 'coverage-' + issuer.replace('issuer:', ''),
                    issuerId: issuer,
                    name: name.value.trim() || listingId || 'Untitled candidate',
                    stage: 'inbox',
                    primaryListing: listingId,
                    listings: listingId ? [{ id: listingId.toLowerCase(), exchange: listingId.split(':')[0] || '', ticker: listingId.split(':')[1] || listingId, quoteCurrency: '', role: 'primary coverage listing' }] : [],
                    reportingCurrency: '',
                    sourceOfIdea: parsed.sourceUrl || 'Pasted text',
                    sourceDate: parsed.sourceDate,
                    opportunity: parsed.claims[0] ? parsed.claims[0].text : '',
                    claims: parsed.claims,
                    pastedText: parsed.pastedText,
                    holding: false,
                    revisions: []
                };
                var added = C.upsertCandidate(state.doc, candidate, new Date().toISOString());
                if (!added.ok) { state.message = added.error; paint(); return; }
                saveDoc(added.doc);
            });
            host.appendChild(save);
        }

        function paintCandidate() {
            var row = (state.doc.candidates || []).filter(function (item) { return item.id === state.openId; })[0];
            if (!row) { state.view = 'list'; paintList(); return; }
            host.appendChild(el('h2', '', row.name));
            host.appendChild(el('p', 'rs-lead', row.opportunity || ''));
            host.appendChild(el('p', '', 'Issuer ' + row.issuerId + '. Stage: ' + row.stage + '. Primary listing ' + row.primaryListing + '. Reporting currency ' + (row.reportingCurrency || 'unset') + '. Holding: ' + (row.holding ? 'yes' : 'no') + '.'));
            host.appendChild(el('p', 'thesis-note', (row.listings || []).map(function (item) { return item.exchange + ':' + item.ticker + ' quotes in ' + item.quoteCurrency; }).join(' · ')));
            host.appendChild(el('p', '', 'Source of idea: ' + (row.sourceOfIdea || 'Not recorded') + ' · source date ' + (row.sourceDate || 'undated')));
            host.appendChild(el('p', '', 'Variant perception: ' + (row.variantPerception || 'Not recorded')));
            host.appendChild(el('p', '', 'Catalyst: ' + (row.catalyst || 'Not recorded') + ' · ' + (row.timingWindow || '')));
            host.appendChild(el('p', '', 'Valuation approach: ' + (row.valuationApproach || 'Not recorded')));
            host.appendChild(el('p', '', 'Risks: ' + (row.risks || 'Not recorded')));
            host.appendChild(el('p', '', 'Disconfirming evidence: ' + (row.disconfirming || 'Not recorded')));
            host.appendChild(el('p', '', 'Outstanding questions: ' + (row.questions || 'Not recorded')));
            host.appendChild(el('p', '', 'Next action: ' + (row.nextAction || 'Not recorded') + ' · review ' + (row.reviewDate || 'unscheduled')));
            host.appendChild(el('p', 'thesis-note', C.completeness(row).label));
            host.appendChild(el('h3', '', 'Claims'));
            var claimStatus = [];
            (row.claims || []).forEach(function (claim, index) {
                var card = el('div', 'thesis-card');
                var tag = el('select', 'thesis-field');
                ['unverified', 'partially verified', 'verified', 'contradicted', 'rejected'].forEach(function (status) {
                    var opt = el('option', '', status);
                    opt.value = status;
                    tag.appendChild(opt);
                });
                tag.value = claim.status || 'unverified';
                claimStatus[index] = tag;
                card.appendChild(tag);
                card.appendChild(el('p', '', claim.text));
                if (claim.evidence) card.appendChild(el('p', 'thesis-note', claim.evidence));
                host.appendChild(card);
            });
            if (row.issuerId === 'issuer:nutrien') paintNutrienPack();
            var stage = el('select', 'thesis-field');
            C.STAGES.forEach(function (item) {
                var opt = el('option', '', item);
                opt.value = item;
                stage.appendChild(opt);
            });
            stage.value = row.stage;
            var save = el('button', 'thesis-btn primary', 'Save research');
            save.type = 'button';
            save.addEventListener('click', function () {
                var nextRow = JSON.parse(JSON.stringify(row));
                nextRow.stage = stage.value;
                (nextRow.claims || []).forEach(function (claim, index) {
                    if (claimStatus[index]) claim.status = claimStatus[index].value;
                });
                var added = C.upsertCandidate(state.doc, nextRow, new Date().toISOString());
                if (!added.ok) { state.message = added.error; paint(); return; }
                saveDoc(added.doc);
            });
            host.appendChild(stage);
            host.appendChild(save);
        }

        function paintNutrienPack() {
            var screen = C.nutrienScreen();
            var val = C.valuationScreen(screen, null);
            host.appendChild(el('h3', '', 'Screening pack'));
            host.appendChild(el('p', 'thesis-warn', screen.quote.note));
            host.appendChild(el('p', 'thesis-note', screen.quoteCurrencyNote));
            screen.segments.forEach(function (seg) {
                host.appendChild(el('p', '', seg.name + ': nine-month sales USD ' + seg.sales9m + ' million, adjusted EBITDA USD ' + seg.ebitda9m + ' million. ' + seg.note));
            });
            var foldBtn = el('button', 'thesis-btn', state.packOpen ? 'Hide cash flow, debt, operations, and sources' : 'Show cash flow, debt, operations, and sources');
            foldBtn.type = 'button';
            foldBtn.addEventListener('click', function () { state.packOpen = !state.packOpen; paint(); });
            host.appendChild(foldBtn);
            if (state.packOpen) {
                var fold = el('div', 'rs-fold');
                fold.appendChild(el('p', '', 'Nine-month operating cash flow USD ' + screen.cashFlow9m.operating + ' million. Capital expenditures USD ' + screen.cashFlow9m.capex + ' million. Dividends paid USD ' + screen.cashFlow9m.dividends + ' million. Buybacks USD ' + screen.cashFlow9m.buybacks + ' million.'));
                fold.appendChild(el('p', '', screen.cashFlow9m.workingCapitalNote));
                fold.appendChild(el('p', '', screen.capexNote));
                fold.appendChild(el('p', '', 'Cash USD ' + screen.balanceSheet.cash + ' million. Defined net debt USD ' + val.netDebtUsdM + ' million. ' + val.netDebtDefinition));
                screen.operations.forEach(function (line) { fold.appendChild(el('p', '', line)); });
                screen.sources.forEach(function (src) {
                    var p = el('p', '');
                    var a = el('a', '', src.title);
                    a.href = src.url;
                    a.target = '_blank';
                    a.rel = 'noopener';
                    p.appendChild(a);
                    p.appendChild(document.createTextNode(' · published ' + src.published + ' · period ' + src.period + ' · retrieved ' + src.retrieved));
                    fold.appendChild(p);
                });
                host.appendChild(fold);
            }
            host.appendChild(el('h3', '', 'Valuation screen'));
            host.appendChild(el('p', '', val.reportedCashFlowNote));
            host.appendChild(el('p', '', val.normalizedNote));
            host.appendChild(el('p', '', val.evEbitdaNote));
            host.appendChild(el('p', '', val.equityCashFlowYieldDefinition));
            host.appendChild(el('p', '', 'Dividend coverage: ' + (val.dividendCoverage == null ? 'unavailable' : (val.dividendCoverage * 100).toFixed(1) + '% of nine-month operating cash flow') + '. ' + val.dividendCoverageDefinition));
            host.appendChild(el('p', '', val.segmentFramework));
            host.appendChild(el('h3', '', 'Claim check'));
            C.claimChecks().forEach(function (row) {
                var card = el('div', 'thesis-card');
                card.appendChild(el('strong', '', row.claim));
                card.appendChild(el('p', '', row.evidence));
                card.appendChild(el('p', 'thesis-note', row.status + ' · ' + row.implication + ' Next: ' + row.next));
                host.appendChild(card);
            });
        }

        function paintCompare() {
            host.appendChild(el('h2', '', 'Compare with portfolio'));
            host.appendChild(el('p', 'rs-lead', 'Tenaz is the recorded holding. Nutrien is a research candidate. Nutrien is not labeled a hedge.'));
            var table = el('table', 'rs-table cv-matrix');
            var hr = el('tr');
            ['Factor', 'Tenaz', 'Nutrien'].forEach(function (h) { hr.appendChild(el('th', '', h)); });
            table.appendChild(hr);
            C.exposureMatrix().forEach(function (row) {
                var tr = el('tr');
                tr.appendChild(el('td', '', row.factor));
                [row.tenaz, row.nutrien].forEach(function (cell) {
                    tr.appendChild(el('td', '', cell.direction + ' · ' + cell.segment + '. ' + cell.mechanism + ' Horizon: ' + cell.horizon + '. Source: ' + cell.source + '. Confidence: ' + cell.confidence + '.'));
                });
                table.appendChild(tr);
            });
            host.appendChild(table);
            var notes = C.comparisonNotes();
            host.appendChild(el('h3', '', 'Shared drivers'));
            notes.shared.forEach(function (line) { host.appendChild(el('p', '', line)); });
            host.appendChild(el('h3', '', 'Different drivers'));
            notes.different.forEach(function (line) { host.appendChild(el('p', '', line)); });
            host.appendChild(el('h3', '', 'Scenarios where both could lose'));
            notes.bothLose.forEach(function (line) { host.appendChild(el('p', '', line)); });
            host.appendChild(el('h3', '', 'Potential offsets and why they could fail'));
            notes.offsets.forEach(function (line) { host.appendChild(el('p', '', line)); });

            host.appendChild(el('h3', '', 'Hypothetical allocation preview'));
            host.appendChild(el('p', 'thesis-note', 'This preview does not book a trade and does not change the recorded holding.'));
            var capital = el('input', 'thesis-field');
            capital.placeholder = 'Hypothetical capital, optional';
            capital.value = state.capital;
            var weight = el('input', 'thesis-field');
            weight.placeholder = 'Hypothetical weight, optional';
            weight.value = state.weight;
            host.appendChild(capital);
            host.appendChild(weight);
            var previewBtn = el('button', 'thesis-btn', 'Preview allocation');
            previewBtn.type = 'button';
            var out = el('div', 'cv-preview');
            previewBtn.addEventListener('click', function () {
                state.capital = capital.value;
                state.weight = weight.value;
                fetch('data/private/holdings.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (book) {
                    var lots = (book && book.holdings) || [];
                    var tenaz = lots.filter(function (lot) { return String(lot.ticker || '').toUpperCase() === 'TNZ'; })[0];
                    var preview = C.allocationPreview({
                        holdingValue: null,
                        hypotheticalCapital: capital.value === '' ? null : Number(capital.value),
                        hypotheticalWeight: weight.value === '' ? null : Number(weight.value),
                        cash: null
                    });
                    while (out.firstChild) out.removeChild(out.firstChild);
                    out.appendChild(el('p', '', 'Recorded holdings stay unchanged. Tenaz quantity remains ' + (tenaz ? tenaz.quantity : 'unknown') + '. Nutrien remains a candidate, not a holding.'));
                    out.appendChild(el('p', '', 'Before recorded weights: Tenaz market weight is unknown until a dated holding value is read from Portfolio. Nutrien recorded weight is 0 because it is not held.'));
                    out.appendChild(el('p', '', 'After recorded weights: unchanged. Hypothetical Nutrien capital: ' + (preview.hypotheticalCapital == null ? 'unset' : preview.hypotheticalCapital) + '. Hypothetical weight: ' + (preview.hypotheticalWeight == null ? 'unset' : preview.hypotheticalWeight) + '.'));
                    out.appendChild(el('p', '', preview.denominatorNote));
                    out.appendChild(el('p', '', 'Shared qualitative exposures remain the matrix above. Sourced numerical scenario sensitivities are unavailable. Nutrien market sensitivity: ' + preview.unknownSensitivity + '. Unknown is not treated as zero.'));
                    out.appendChild(el('p', 'thesis-note', preview.note));
                    var savePreview = el('button', 'thesis-btn', 'Save research preview');
                    savePreview.type = 'button';
                    savePreview.addEventListener('click', function () {
                        var next = JSON.parse(JSON.stringify(state.doc));
                        next.previews = (next.previews || []).concat([{
                            id: 'preview-' + new Date().toISOString(),
                            savedAt: new Date().toISOString(),
                            candidateId: 'coverage-nutrien',
                            hypotheticalCapital: preview.hypotheticalCapital,
                            hypotheticalWeight: preview.hypotheticalWeight,
                            bookedTrade: false,
                            note: preview.note
                        }]);
                        next.updated = new Date().toISOString();
                        saveDoc(next);
                    });
                    out.appendChild(savePreview);
                });
            });
            host.appendChild(previewBtn);
            host.appendChild(out);
            var hedge = C.hedgeChecklist();
            var hedgeBtn = el('button', 'thesis-btn', state.hedgeOpen ? 'Hide hedge investigation checklist' : 'Show hedge investigation checklist');
            hedgeBtn.type = 'button';
            hedgeBtn.addEventListener('click', function () { state.hedgeOpen = !state.hedgeOpen; paint(); });
            host.appendChild(hedgeBtn);
            if (state.hedgeOpen) {
                var hedgeFold = el('div', 'rs-fold');
                Object.keys(hedge).forEach(function (key) { hedgeFold.appendChild(el('p', '', key + ': ' + hedge[key])); });
                host.appendChild(hedgeFold);
            }
        }

        var style = document.getElementById('research');
        if (style) {
            research.addEventListener('click', function (ev) {
                if (ev.target && ev.target.closest && ev.target.closest('.rs-head') && !ev.target.closest('#thesis-more')) closeMenus();
            });
        }
        load();
        root.KutunCoverageUI = { show: showCoverage, hide: hideCoverage, reload: load };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})(typeof window !== 'undefined' ? window : globalThis);
