/* Daily review screen. Private records stay in data/private/reviews.json. */
(function (root) {
    'use strict';
    var R = root.KutunReview;
    if (!R || typeof document === 'undefined') return;

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function money(n) { return 'CAD ' + Number(n).toFixed(2); }
    function pct(n) { return (n * 100).toFixed(2) + '%'; }
    function signed(n) {
        if (n == null || !isFinite(n)) return '—';
        return (n > 0 ? '+' : n < 0 ? '−' : '') + 'CAD ' + Math.abs(n).toFixed(2);
    }

    function mount() {
        var fallback = document.getElementById('review-root');
        var state = { host: fallback, doc: R.emptyDoc(), quote: null, holding: null, thesis: null, company: null, news: [], market: null, message: '', includePrivate: false, packet: '', decision: '', rationale: '', nextReview: '', viewingId: '' };

        function saveDoc(next, done) {
            fetch('/save-private-reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) })
                .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
                .then(function (res) {
                    state.message = res.ok ? 'Review saved. Earlier snapshots were not rewritten.' : ((res.body.errors || [res.body.error]).join('; '));
                    if (res.ok) state.doc = next;
                    if (res.ok && root.KutunThesis && root.KutunThesis.noteLastReview) root.KutunThesis.noteLastReview(String((next.reviews[next.reviews.length - 1] || {}).savedAt || '').slice(0, 10));
                    if (done) done(res.ok);
                    paint();
                })
                .catch(function () { state.message = 'The private review file was not saved.'; paint(); });
        }

        function load() {
            Promise.all([
                fetch('data/private/reviews.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : R.emptyDoc(); }).catch(function () { return R.emptyDoc(); }),
                fetch('data/private/holdings.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('data/private/thesis.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('model/tnz-market.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('model/tenaz-data.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('cache/material_feed.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('world/tenaz-catalysts.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; })
            ]).then(function (rows) {
                state.doc = rows[0] && rows[0].schema === R.SCHEMA ? rows[0] : R.emptyDoc();
                state.holding = rows[1] && rows[1].holdings && rows[1].holdings[0];
                state.thesis = rows[2] && rows[2].theses && rows[2].theses[0];
                state.market = rows[3];
                state.company = rows[4];
                var filed = rows[4] && rows[4].market && rows[4].market.price;
                state.quote = root.KutunQuote ? root.KutunQuote.select(rows[3], filed, null, new Date().toISOString()) : null;
                var feedItems = (rows[5] && rows[5].items) || [];
                var yahooItems = (rows[3] && rows[3].news && rows[3].news.items) || [];
                var companyItems = ((rows[4] && rows[4].sources) || []).filter(function (src) {
                    return String(src.published || '') >= '2026-12-14';
                }).map(function (src) {
                    return { title: src.title, url: src.url, published: src.published, retrievedAt: (rows[4].company && rows[4].company.retrieved) || 'on file', summary: 'Tenaz ' + src.title };
                });
                state.news = feedItems.concat(yahooItems).concat(companyItems);
                state.catalysts = rows[6];
                paint();
            });
        }

        function fold(host, title, lines) {
            var box = document.createElement('details');
            box.className = 'rs-fold';
            box.appendChild(el('summary', '', title));
            (lines || []).forEach(function (line) { if (line) box.appendChild(el('p', 'thesis-note', line)); });
            host.appendChild(box);
            return box;
        }

        function paint() {
            var host = state.host;
            if (!host) return;
            while (host.firstChild) host.removeChild(host.firstChild);
            host.appendChild(el('h2', '', 'Review'));
            if (state.message) host.appendChild(el('p', 'thesis-ok', state.message));
            var quote = state.quote;
            var lot = state.holding;
            var math = lot && quote ? R.holdingMath(lot, quote) : null;
            var prior = R.lastReview(state.doc);
            var since = R.sinceReview(quote, prior);
            if (!math) host.appendChild(el('p', 'thesis-warn', 'The holding or the eligible observation is unavailable.'));
            else {
                var change = since.baseline
                    ? ('Since the last saved review (' + since.fromDate + '): ' + signed(since.change) + '.')
                    : since.note;
                host.appendChild(el('p', 'rs-lead', change + ' Price appreciation is not proof of a geopolitical explanation.'));
                if (quote && quote.refreshFailed) host.appendChild(el('p', 'thesis-warn', 'Refresh failed. The last saved observation is still shown.'));
                if (quote && quote.status === 'stale') host.appendChild(el('p', 'thesis-warn', 'The holding price is stale.'));
            }

            var aliases = ['tenaz', 'tnz', 'ttf', 'netherlands gas'];
            var classified = R.classifyNews(state.news, aliases, prior && prior.savedAt, state.market && state.market.retrievedAt);
            host.appendChild(el('h3', '', 'Questions requiring attention'));
            var questions = [
                'Did the 14 Dec well update change 2027 volumes?',
                'What sourced TTF print matches the purchase window?',
                'Does later evidence support or contradict the recorded hypotheses?'
            ];
            questions.forEach(function (q) { host.appendChild(el('p', '', q)); });
            if (!classified.length) host.appendChild(el('p', 'thesis-note', 'No matched headline is in the current caches. That is missing evidence, not a negative finding.'));
            classified.slice(0, 3).forEach(function (item) {
                host.appendChild(el('p', '', item.title + ' · published ' + (item.published || 'undated') + ' · retrieved ' + (item.retrievedAt || 'unknown')));
            });

            host.appendChild(el('h3', '', 'Decision'));
            var decision = el('input', 'thesis-field');
            decision.placeholder = 'Decision';
            decision.value = state.decision || '';
            decision.addEventListener('input', function () { state.decision = decision.value; });
            var rationale = el('textarea', 'thesis-field');
            rationale.rows = 3;
            rationale.placeholder = 'Rationale. Keep observed changes separate from hypotheses.';
            rationale.value = state.rationale || state.findings || '';
            rationale.addEventListener('input', function () { state.rationale = rationale.value; });
            var nextDate = el('input', 'thesis-field');
            nextDate.type = 'date';
            nextDate.value = state.nextReview || (state.thesis && state.thesis.nextReviewDate) || '';
            nextDate.addEventListener('input', function () { state.nextReview = nextDate.value; });
            host.appendChild(decision);
            host.appendChild(rationale);
            host.appendChild(el('label', 'thesis-label', 'Next review'));
            host.appendChild(nextDate);
            var include = el('input');
            include.type = 'checkbox';
            include.checked = state.includePrivate;
            include.addEventListener('change', function () { state.includePrivate = include.checked; });
            var includeLabel = el('label', 'thesis-note');
            includeLabel.appendChild(include);
            includeLabel.appendChild(document.createTextNode(' Include private holding and journal in the copied packet only'));
            host.appendChild(includeLabel);

            var actions = el('div', 'thesis-actions');
            function button(label, primary, fn) {
                var b = el('button', 'thesis-btn' + (primary ? ' primary' : ''), label);
                b.type = 'button';
                b.addEventListener('click', fn);
                actions.appendChild(b);
            }
            button('Save review', true, function () {
                if (!quote || !math) { state.message = 'A review needs the eligible observation.'; paint(); return; }
                var snap = {
                    id: 'review-' + new Date().toISOString(),
                    savedAt: new Date().toISOString(),
                    observation: { value: quote.value, date: quote.date, currency: quote.currency, basis: quote.basis, source: quote.source, retrievedAt: quote.retrievedAt, timezone: quote.timezone },
                    modelVersion: 'tax-2026-12-16',
                    scenario: 'base',
                    evidence: classified.map(function (item) { return { title: item.title, url: item.url, published: item.published, retrievedAt: item.retrievedAt }; }),
                    thesisState: state.thesis ? { id: state.thesis.id, status: state.thesis.status, nextReviewDate: state.thesis.nextReviewDate } : null,
                    decision: decision.value,
                    rationale: rationale.value,
                    nextReviewDate: nextDate.value,
                    findings: rationale.value,
                    holding: { instrument: 'tsx:TNZ', quantity: lot.quantity, entry: lot.entry_price, account: lot.account || '', currency: lot.currency || 'CAD' },
                    portfolioContext: { quantity: lot.quantity, entry: lot.entry_price, cost: math.cost, value: math.value, pnl: math.pnl }
                };
                var added = R.appendReview(state.doc, snap);
                if (!added.ok) { state.message = added.error; paint(); return; }
                saveDoc(added.doc);
            });
            button('Copy research packet', false, function () {
                var text = R.packet({
                    question: 'Do the recorded Tenaz hypotheses still hold after the latest eligible observation and evidence?',
                    quote: quote,
                    sinceEntry: math ? signed(math.pnl) + ' (' + pct(math.pct) + ')' : '',
                    sinceReview: since.baseline ? signed(since.change) : 'no saved review baseline',
                    changes: [since.baseline ? ('Price change since last review: ' + signed(since.change)) : since.note],
                    evidence: classified.map(function (item) { return item.title + ' · published ' + (item.published || 'undated') + (item.url ? ' · ' + item.url : ''); }),
                    assumptions: ['Development of reserves and contingent resources remains a hypothesis.', 'Management alignment remains a hypothesis.', 'European energy security remains a hypothesis.', 'LNG or shipping disruption affecting gas prices remains a hypothesis.', 'A higher discount rate can raise modeled value when late cash flows are negative.'],
                    gaps: ['Daily TTF is missing.', 'Fees are unknown.', 'Cash is unknown.', 'Price movement is not attribution.'],
                    questions: questions,
                    scenarios: R.scenarioCases().map(function (spec) { return spec.label + ': ' + spec.channel; }),
                    includePrivate: state.includePrivate,
                    privateHolding: lot ? (lot.quantity + ' shares at ' + lot.entry_price) : '',
                    journal: state.thesis && state.thesis.journal ? JSON.stringify(state.thesis.journal) : ''
                });
                state.packet = text;
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
                state.message = 'Packet copied. Private holdings stay out unless the include box is checked.';
                paint();
            });
            button('Open valuation scenario', false, function () { if (typeof root.switchTab === 'function') root.switchTab('valuation'); });
            host.appendChild(actions);
            if (state.packet) {
                var box = el('textarea', 'thesis-field');
                box.rows = 8;
                box.value = state.packet;
                host.appendChild(box);
            }

            var details = [];
            if (quote) {
                details.push((quote.source || '') + ' Basis: ' + (quote.basis || '') + '. Retrieved ' + (quote.retrievedAt || '') + '. Status: ' + (quote.status || '') + '.');
                if (quote.rejectedIncomplete) details.push('Not used: ' + quote.rejectedIncomplete.date + ' print. ' + (quote.rejectedIncomplete.reason || ''));
                if (quote.yahooGap) details.push(quote.yahooGap);
                if (quote.calendarNote) details.push(quote.calendarNote);
            }
            fold(host, 'Quote provenance and rejected bars', details);
            fold(host, 'Model limitations', [
                'Saved discount rate 12%. Unedited Base common equity remains a residual bridge, not the market price.',
                'WACC is provisional. The TSX regression beta is unusable and is not the selected beta.',
                'A higher discount rate can increase modeled value because late negative cash flows, mostly abandonment, are discounted more heavily.',
                'A floored zero is a financing diagnostic, not a stock price.'
            ]);
            var exposure = R.exposures()[0];
            fold(host, 'Full exposure description', exposure ? [
                exposure.instrument + ' lists in ' + exposure.listingCurrency + '. Economic exposure: ' + exposure.economicCurrency + '.',
                'Sector ' + exposure.sector + '. Geography ' + exposure.geography + '. Commodity: ' + exposure.commodity + '.',
                'Rates: ' + exposure.rates + '. Execution: ' + exposure.execution + '.'
            ] : []);
            var scenarioFold = fold(host, 'Scenario calculation details', ['These copies do not edit Base and are not predictions. Saved user scenarios are not rewritten.']);
            R.scenarioCases().forEach(function (spec) {
                var run = root.KutunValuationUI && root.KutunValuationUI._run ? root.KutunValuationUI._run('base', spec.ops) : null;
                var linked = run && math ? R.scenarioHolding(math.value, run.commonPerShare, lot.quantity) : null;
                var text = spec.label + ': ' + spec.channel;
                if (linked) text += ' Modeled common-equity position ' + money(linked.modeledValue) + '.';
                else text += ' Open Valuation once so the model can run.';
                scenarioFold.appendChild(el('p', 'thesis-note', text));
                var copy = el('button', 'thesis-btn', 'Copy scenario: ' + spec.label);
                copy.type = 'button';
                copy.addEventListener('click', function () {
                    if (!root.KutunValuationUI || !root.KutunValuationUI.copyScenario) { state.message = 'Valuation is not ready to copy a scenario.'; paint(); return; }
                    var id = root.KutunValuationUI.copyScenario(spec.label, spec.ops, spec.channel);
                    state.message = 'Saved scenario copy ' + id + '. Base was not edited.';
                    paint();
                });
                scenarioFold.appendChild(copy);
            });
            prefForm(host);

            host.appendChild(el('h3', '', 'Saved reviews'));
            if (!(state.doc.reviews || []).length) host.appendChild(el('p', '', 'No review snapshot is saved.'));
            (state.doc.reviews || []).forEach(function (row) {
                var open = el('button', 'thesis-btn', 'Open ' + String(row.savedAt || row.id).slice(0, 10));
                open.type = 'button';
                open.addEventListener('click', function () {
                    state.viewingId = row.id;
                    var demo = root.KutunCoverage && root.KutunCoverage.isDemonstrationReview(row);
                    state.message = (demo ? 'Demonstration review flagged for user review. Not treated as a genuine investment decision. ' : '') + 'Reading saved review from ' + String(row.savedAt || '').slice(0, 10) + '. Decision: ' + (row.decision || 'none') + '. Observation ' + row.observation.currency + ' ' + row.observation.value + ' on ' + row.observation.date + '. The current thesis was not replaced.';
                    paint();
                });
                host.appendChild(open);
            });
        }

        function prefForm(host) {
            var box = document.createElement('details');
            box.className = 'rs-fold';
            box.appendChild(el('summary', '', 'Planning assumptions'));
            var prefs = state.doc.preferences || R.emptyDoc().preferences;
            var fields = [
                ['investableCapital', 'Investable capital'],
                ['cash', 'Cash'],
                ['maxPosition', 'Maximum position size'],
                ['maxSector', 'Maximum sector or theme concentration'],
                ['liquidityReserve', 'Desired liquidity reserve'],
                ['reviewHorizon', 'Review horizon'],
                ['scenarioLossTolerance', 'Scenario-loss tolerance']
            ];
            var inputs = {};
            fields.forEach(function (pair) {
                var label = el('label', 'thesis-note', pair[1] + ' ');
                var input = el('input', 'thesis-field');
                input.value = prefs[pair[0]] == null ? '' : prefs[pair[0]];
                input.placeholder = 'Unset';
                inputs[pair[0]] = input;
                label.appendChild(input);
                box.appendChild(label);
            });
            var save = el('button', 'thesis-btn', 'Save planning assumptions');
            save.type = 'button';
            save.addEventListener('click', function () {
                var next = JSON.parse(JSON.stringify(state.doc));
                fields.forEach(function (pair) {
                    var raw = inputs[pair[0]].value.trim();
                    next.preferences[pair[0]] = raw === '' ? null : (pair[0] === 'reviewHorizon' ? raw : Number(raw));
                    if (pair[0] !== 'reviewHorizon' && raw !== '' && !isFinite(next.preferences[pair[0]])) next.preferences[pair[0]] = null;
                });
                saveDoc(next);
            });
            box.appendChild(save);
            box.appendChild(el('p', 'thesis-note', 'Preferences stay unset until entered. No allocation percentage is generated from an invented preference.'));
            host.appendChild(box);
        }

        function mountInto(nextHost) {
            state.host = nextHost || fallback;
            if (state.quote || state.holding) paint();
            else load();
        }
        function showReview() {
            if (typeof root.switchTab === 'function') root.switchTab('research');
            if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved('personal-tenaz-2026-12-16', 'review');
            load();
        }
        var openBtn = document.getElementById('research-review-open');
        if (openBtn) openBtn.addEventListener('click', showReview);

        load();
        root.KutunReviewUI = { reload: load, show: showReview, mountInto: mountInto, lastReviewAt: function () { var row = R.lastReview(state.doc); return row ? String(row.savedAt || '').slice(0, 10) : ''; } };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})(typeof window !== 'undefined' ? window : globalThis);
