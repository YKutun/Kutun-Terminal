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

    function mount() {
        var host = document.getElementById('review-root');
        if (!host) return;
        var state = { doc: R.emptyDoc(), quote: null, holding: null, thesis: null, company: null, news: [], market: null, message: '', includePrivate: false, packet: '', preview: '', decision: '', findings: '', nextReview: '' };

        function saveDoc(next, done) {
            fetch('/save-private-reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) })
                .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
                .then(function (res) {
                    state.message = res.ok ? 'Saved to data/private/reviews.json.' : ((res.body.errors || [res.body.error]).join('; '));
                    if (res.ok) state.doc = next;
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

        function paint() {
            while (host.firstChild) host.removeChild(host.firstChild);
            var back = el('button', 'thesis-btn', 'Back to theses');
            back.type = 'button';
            back.addEventListener('click', hideReview);
            host.appendChild(back);
            host.appendChild(el('h2', '', 'What changed since my last review?'));
            if (state.message) host.appendChild(el('p', 'thesis-ok', state.message));
            var quote = state.quote;
            var lot = state.holding;
            var math = lot && quote ? R.holdingMath(lot, quote) : null;
            var prior = R.lastReview(state.doc);
            host.appendChild(el('h3', '', 'Holding and dated price'));
            if (!math) host.appendChild(el('p', '', 'The holding or the eligible observation is unavailable.'));
            else {
                var ownerLabel = root.KutunHoldings && root.KutunHoldings.ownerDisplayName ? root.KutunHoldings.ownerDisplayName(lot.owner) : lot.owner;
                host.appendChild(el('p', '', lot.quantity + ' ' + lot.exchange + ':' + lot.ticker + ' · owner ' + ownerLabel + ' · account ' + (lot.account || 'not entered') + ' · bought ' + lot.purchase_date + ' at ' + money(lot.entry_price) + '. Fees ' + (lot.fees == null ? 'unknown' : money(lot.fees)) + '.'));
                host.appendChild(el('p', '', 'Eligible raw close ' + money(quote.value) + ' on ' + quote.date + '. Market value ' + money(math.value) + '. Price change ' + money(math.pnl) + ' (' + pct(math.pct) + ') before fees.'));
                host.appendChild(el('p', 'thesis-note', quote.source + ' Basis: ' + quote.basis + '. Exchange ' + (quote.exchange || '') + ', timezone ' + quote.timezone + ', retrieved ' + quote.retrievedAt + '. Status: ' + quote.status + '. Clock ' + quote.sessionClock + '.'));
                if (quote.rejectedIncomplete) host.appendChild(el('p', 'thesis-note', 'Not used: ' + quote.rejectedIncomplete.date + ' print ' + quote.rejectedIncomplete.rawClose + '. ' + quote.rejectedIncomplete.reason));
                if (quote.yahooGap) host.appendChild(el('p', 'thesis-note', quote.yahooGap + ' The selected close is the corroborated secondary close, not a Yahoo bar.'));
                if (quote.refreshFailed) host.appendChild(el('p', 'thesis-bad', 'Refresh failed. The last-good observation is still shown. ' + ((quote.refresh && quote.refresh.error) || '')));
                host.appendChild(el('p', 'thesis-note', quote.calendarNote || ''));
                var adj = (quote.adjustedHistory || []).slice(-3).map(function (row) { return row.date + ' ' + row.adjustedClose; }).join('; ');
                host.appendChild(el('p', 'thesis-note', 'Adjusted analysis history, separate from the raw holding price: ' + (adj || 'not stored') + '.'));
            }
            var since = R.sinceReview(quote, prior);
            host.appendChild(el('p', '', since.baseline ? ('Since the last saved review (' + since.fromDate + ' at ' + money(since.from) + '): ' + money(since.change) + ' (' + pct(since.pct) + ').') : since.note));

            var actions = el('div', 'thesis-actions');
            function button(label, fn) {
                var b = el('button', 'thesis-btn', label);
                b.type = 'button';
                b.addEventListener('click', fn);
                actions.appendChild(b);
            }
            button('Refresh Tenaz observation', function () {
                state.message = 'Refreshing the Tenaz observation…';
                paint();
                fetch('/refresh-tenaz-observation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
                    .then(function (res) { return res.json(); })
                    .then(function (body) {
                        state.message = body.ok ? 'Observation refreshed.' : ('Refresh failed. Last-good observation kept. ' + (body.error || ''));
                        load();
                    })
                    .catch(function () { state.message = 'Refresh request failed. Last-good observation kept.'; paint(); });
            });
            button('Open thesis', function () {
                hideReview();
                try { sessionStorage.setItem('kutun.theses.openId', 'personal-tenaz-2026-12-16'); } catch (e) {}
                if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved('personal-tenaz-2026-12-16');
                if (typeof root.switchTab === 'function') root.switchTab('research');
            });
            button('Open valuation scenario', function () { if (typeof root.switchTab === 'function') root.switchTab('valuation'); });
            host.appendChild(actions);

            host.appendChild(el('h3', '', 'Disclosures and headlines'));
            var aliases = ['tenaz', 'tnz', 'ttf', 'netherlands gas'];
            var classified = R.classifyNews(state.news, aliases, prior && prior.savedAt, state.market && state.market.retrievedAt);
            if (state.market && state.market.news && state.market.news.ok === false) {
                host.appendChild(el('p', 'thesis-note', 'Yahoo news was not retrieved: ' + state.market.news.error));
            }
            if (!classified.length) host.appendChild(el('p', '', 'No matched headline is in the current caches. March market headlines that do not name Tenaz are not treated as Tenaz news.'));
            classified.forEach(function (item) {
                var line = item.title + ' · published ' + (item.published || 'undated') + ' · retrieved ' + (item.retrievedAt || 'unknown') + ' · ' + item.why;
                if (!prior) line += ' · no saved review, so this is not labeled as a change since a review';
                else line += item.newlyPublished ? ' · newly published since the last review' : (item.newlyRetrieved ? ' · newly retrieved, publication is not new' : ' · already known at the last review');
                var p = el('p', '', line);
                if (item.url) {
                    var a = el('a', '', ' Open evidence');
                    a.href = item.url;
                    a.target = '_blank';
                    a.rel = 'noopener';
                    p.appendChild(a);
                }
                host.appendChild(p);
            });

            host.appendChild(el('h3', '', 'Drivers, catalysts, and overdue tasks'));
            host.appendChild(el('p', '', 'Operating drivers on file: K17-FA-102B restricted 24.7 MMcf/d gross after the 14 Dec 2026 update; RBL C$300 million, undrawn. A daily TTF series is not in this app. The model TTF path is a hedge-anchored assumption, and the 15 Dec 2026 forward screen is a separate scenario.'));
            var today = new Date().toISOString().slice(0, 10);
            ((state.catalysts && state.catalysts.events) || []).forEach(function (ev) {
                var saved = state.doc.catalystDates && state.doc.catalystDates[ev.id];
                var expected = (saved && saved.expectedStart) || ev.expectedStart;
                var overdue = ev.reviewDate && ev.reviewDate < today;
                host.appendChild(el('p', '', ev.title + ' · expected ' + expected + ' · review ' + (ev.reviewDate || 'unscheduled') + (overdue ? ' · overdue' : '') + ' · revisions ' + (((saved && saved.revisions) || ev.revisions || []).length)));
            });
            if (state.thesis && state.thesis.nextReviewDate) {
                host.appendChild(el('p', '', 'Thesis next review ' + state.thesis.nextReviewDate + (state.thesis.nextReviewDate < today ? ' · overdue' : '') + '.'));
            }
            var dateBox = el('input', 'thesis-field');
            dateBox.type = 'date';
            dateBox.value = '2027-03-31';
            var reasonBox = el('input', 'thesis-field');
            reasonBox.placeholder = 'Why the expected date moved';
            var move = el('button', 'thesis-btn', 'Update reserve-report expected date');
            move.type = 'button';
            move.addEventListener('click', function () {
                var next = JSON.parse(JSON.stringify(state.doc));
                var prev = (next.catalystDates && next.catalystDates['tenaz-reserves-2026']) || { expectedStart: '2027-03-31', revisions: [] };
                next.catalystDates = next.catalystDates || {};
                next.catalystDates['tenaz-reserves-2026'] = {
                    expectedStart: dateBox.value,
                    revisions: (prev.revisions || []).concat([{ at: new Date().toISOString(), previousExpectedStart: prev.expectedStart, reason: reasonBox.value || '' }])
                };
                saveDoc(next);
            });
            host.appendChild(dateBox);
            host.appendChild(reasonBox);
            host.appendChild(move);

            host.appendChild(el('h3', '', 'Model and valuation'));
            host.appendChild(el('p', 'thesis-note', 'Saved model version tax-2026-12-16. Saved discount rate 12%. Unedited Base common equity remains a residual bridge, not the market price. WACC is provisional. The TSX regression beta is unusable and is not the selected beta. Harbour EBITDAX inferred from a rounded 0.6x leverage ratio is an approximate cross-check, not exact reported LTM earnings. Open items: peer metric subsets, remaining EV reconciliations, WACC inputs, tax-pool continuity, NAV versus DCF.'));

            host.appendChild(el('h3', '', 'Evidence and missing data'));
            host.appendChild(el('p', '', 'Supporting: 14 Dec 2026 company release, verified from the company PDF, reports K17-FA-102B on production and the RBL increase. Contradicting or unresolved: the purchase thesis about a December 2026 security shock was not verified as an operational fact. Missing: daily TTF, fees, cash, a saved review baseline if none exists, and a completed close for any session Yahoo omitted unless a secondary close is corroborated.'));

            host.appendChild(el('h3', '', 'Performance since the purchase'));
            var start = state.market && (state.market.sessions || []).filter(function (row) { return row.date === '2026-12-14'; })[0];
            host.appendChild(el('p', '', 'A. Observed: entry CAD 42.17 on 2026-12-14. Purchase-date Yahoo close ' + (start ? start.rawClose : 'unavailable') + '. Selected close ' + (quote ? quote.value + ' on ' + quote.date : 'unavailable') + '. S&P/TSX last completed Yahoo session ' + benchText(state.market && state.market.benchmarks && state.market.benchmarks.tsx) + '. XEG.TO ' + benchText(state.market && state.market.benchmarks && state.market.benchmarks.energy) + '. Yahoo also omitted 22 Dec on those benchmarks if the last stored session is 21 Dec. Company announcement: 14 Dec operational and credit update.'));
            host.appendChild(el('p', '', 'B. Plausible explanations, not causes: the well and facility update, European gas prices, broad-market and energy moves, and position-specific news. Co-movement over a few sessions is not attribution and is not a significance test.'));
            host.appendChild(el('p', '', 'C. Evidence needed: a daily TTF print for the same dates, the 22 Dec benchmark closes if they stay missing, volume and peer moves, and any later company filing.'));
            var ttf = el('input', 'thesis-field');
            ttf.placeholder = 'Manual TTF observation, with source and date';
            var ttfSave = el('button', 'thesis-btn', 'Save manual TTF observation');
            ttfSave.type = 'button';
            ttfSave.addEventListener('click', function () {
                if (!ttf.value.trim()) return;
                var next = JSON.parse(JSON.stringify(state.doc));
                next.attribution = next.attribution || { manual: [] };
                next.attribution.manual = (next.attribution.manual || []).concat([{ text: ttf.value.trim(), at: new Date().toISOString() }]);
                saveDoc(next);
            });
            host.appendChild(ttf);
            host.appendChild(ttfSave);
            ((state.doc.attribution && state.doc.attribution.manual) || []).forEach(function (row) {
                host.appendChild(el('p', 'thesis-note', 'Manual observation: ' + row.text));
            });
            var explain = el('textarea', 'thesis-field');
            explain.rows = 3;
            explain.placeholder = 'Editable explanation. Keep observed changes separate from hypotheses.';
            explain.value = (state.doc.attribution && state.doc.attribution.explanations) || '';
            var explainSave = el('button', 'thesis-btn', 'Save attribution notes');
            explainSave.type = 'button';
            explainSave.addEventListener('click', function () {
                var next = JSON.parse(JSON.stringify(state.doc));
                next.attribution = next.attribution || {};
                next.attribution.explanations = explain.value;
                saveDoc(next);
            });
            host.appendChild(explain);
            host.appendChild(explainSave);

            host.appendChild(el('h3', '', 'Portfolio exposure'));
            var cash = state.doc.preferences && state.doc.preferences.cash;
            var book = math ? [{ value: math.value }] : [];
            var w = R.weights(book, cash);
            host.appendChild(el('p', '', 'Recorded invested holdings ' + money(w.invested) + '. Weight label: ' + w.label + '. ' + w.note));
            R.exposures().forEach(function (row) {
                host.appendChild(el('p', '', row.instrument + ' lists in ' + row.listingCurrency + '. Economic exposure: ' + row.economicCurrency + '. Sector ' + row.sector + '. Geography ' + row.geography + '. Commodity: ' + row.commodity + '. Rates: ' + row.rates + '. Execution: ' + row.execution + '. Source: ' + row.source + '. Confidence: ' + row.confidence + '.'));
            });
            host.appendChild(el('p', 'thesis-note', 'One recorded holding means the shared risk driver is that holding\'s own gas, currency, rate, and execution exposure. Total capital is not assumed.'));
            prefForm(host, state, saveDoc);

            host.appendChild(el('h3', '', 'Scenarios and the recorded position'));
            if (math) host.appendChild(el('p', '', 'Current market value ' + money(math.value) + '. Market price change ' + money(math.pnl) + '. These are not scenario values.'));
            R.scenarioCases().forEach(function (spec) {
                var run = root.KutunValuationUI && root.KutunValuationUI._run ? root.KutunValuationUI._run('base', spec.ops) : null;
                var linked = run && math ? R.scenarioHolding(math.value, run.commonPerShare, lot.quantity) : null;
                var text = spec.label + ': ' + spec.channel;
                if (linked) text += ' Common-equity position value ' + money(linked.modeledValue) + ' at ' + money(linked.intrinsicPerShare) + ' per share. Algebraic residual ' + money(run.perShare) + ' per share. Shortfall ' + money(run.shortfall) + '. Difference of floored common equity versus market ' + money(linked.difference) + '. A floored zero is a financing diagnostic, not a stock price.';
                else text += ' Open Valuation once so the model can run, then return here.';
                host.appendChild(el('p', '', text));
                var copy = el('button', 'thesis-btn', 'Copy scenario: ' + spec.label);
                copy.type = 'button';
                copy.addEventListener('click', function () {
                    if (!root.KutunValuationUI || !root.KutunValuationUI.copyScenario) { state.message = 'Valuation is not ready to copy a scenario.'; paint(); return; }
                    var id = root.KutunValuationUI.copyScenario(spec.label, spec.ops, spec.channel);
                    state.message = 'Saved scenario copy ' + id + '. Base was not edited. This is an assumption set, not a prediction.';
                    paint();
                });
                host.appendChild(copy);
            });
            host.appendChild(el('p', 'thesis-note', 'Horizon is the model forecast, not a two-year promise. Funding: notes outstanding, RBL undrawn. Tax pools remain uncertain. No probability is assigned.'));

            host.appendChild(el('h3', '', 'Save this review'));
            var decision = el('input', 'thesis-field');
            decision.placeholder = 'Decision';
            decision.value = state.decision || '';
            decision.addEventListener('input', function () { state.decision = decision.value; });
            var nextDate = el('input', 'thesis-field');
            nextDate.type = 'date';
            nextDate.value = state.nextReview || (state.thesis && state.thesis.nextReviewDate) || '';
            nextDate.addEventListener('input', function () { state.nextReview = nextDate.value; });
            var findings = el('textarea', 'thesis-field');
            findings.rows = 3;
            findings.placeholder = 'Accepted findings';
            findings.value = state.findings || '';
            findings.addEventListener('input', function () { state.findings = findings.value; });
            var include = el('input');
            include.type = 'checkbox';
            include.checked = state.includePrivate;
            include.addEventListener('change', function () { state.includePrivate = include.checked; });
            host.appendChild(decision);
            host.appendChild(nextDate);
            host.appendChild(findings);
            host.appendChild(include);
            host.appendChild(el('span', '', ' Include private holding and journal in the packet'));
            var previewBtn = el('button', 'thesis-btn', 'Preview accepted findings');
            previewBtn.type = 'button';
            previewBtn.addEventListener('click', function () { state.preview = findings.value; paint(); });
            var saveBtn = el('button', 'thesis-btn primary', 'Save review snapshot');
            saveBtn.type = 'button';
            saveBtn.addEventListener('click', function () {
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
                    nextReviewDate: nextDate.value,
                    findings: findings.value,
                    holding: state.includePrivate ? { quantity: lot.quantity, entry: lot.entry_price, account: lot.account } : { instrument: 'tsx:TNZ' }
                };
                var added = R.appendReview(state.doc, snap);
                if (!added.ok) { state.message = added.error; paint(); return; }
                saveDoc(added.doc);
            });
            var copyBtn = el('button', 'thesis-btn', 'Copy research packet');
            copyBtn.type = 'button';
            copyBtn.addEventListener('click', function () {
                var text = R.packet({
                    quote: quote,
                    sinceEntry: math ? money(math.pnl) + ' (' + pct(math.pct) + ')' : '',
                    sinceReview: since.baseline ? money(since.change) : 'no saved review baseline',
                    changes: classified.map(function (item) { return item.title + ' (' + item.why + ')'; }),
                    gaps: ['Daily TTF is missing.', 'Fees are unknown.', 'Cash is ' + (cash == null ? 'unknown' : 'entered') + '.'],
                    questions: ['Did the 14 Dec well update change 2027 volumes?', 'What TTF print matches the purchase window?'],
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
            host.appendChild(previewBtn);
            host.appendChild(saveBtn);
            host.appendChild(copyBtn);
            if (state.preview) host.appendChild(el('p', '', 'Preview: ' + state.preview));
            if (state.packet) {
                var box = el('textarea', 'thesis-field');
                box.rows = 8;
                box.value = state.packet;
                host.appendChild(box);
            }
            host.appendChild(el('h3', '', 'Saved reviews'));
            if (!(state.doc.reviews || []).length) host.appendChild(el('p', '', 'No review snapshot is saved.'));
            (state.doc.reviews || []).forEach(function (row) {
                var open = el('button', 'thesis-btn', 'Open ' + row.id);
                open.type = 'button';
                open.addEventListener('click', function () {
                    state.message = 'Saved review ' + row.id + ' observed ' + row.observation.currency + ' ' + row.observation.value + ' on ' + row.observation.date + '. Decision: ' + (row.decision || 'none') + '. Next review ' + (row.nextReviewDate || 'unset') + '.';
                    paint();
                });
                host.appendChild(open);
            });
        }

        function benchText(row) {
            if (!row || row.rawClose == null) return 'unavailable';
            return row.rawClose + ' on ' + row.date + ' (' + row.symbol + ')';
        }

        function prefForm(host, state, saveDoc) {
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
                host.appendChild(label);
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
            host.appendChild(save);
            host.appendChild(el('p', 'thesis-note', 'Preferences stay unset until entered. No allocation percentage is generated from an invented preference.'));
        }

        function showReview() {
            if (typeof root.switchTab === 'function') root.switchTab('research');
            var research = document.getElementById('research');
            if (research) research.classList.add('review-open');
            load();
        }
        function hideReview() {
            var research = document.getElementById('research');
            if (research) research.classList.remove('review-open');
        }
        var openBtn = document.getElementById('research-review-open');
        if (openBtn) openBtn.addEventListener('click', showReview);

        load();
        root.KutunReviewUI = { reload: load, show: showReview, hide: hideReview };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})(typeof window !== 'undefined' ? window : globalThis);
