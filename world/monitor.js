// Stage 3B1 view. MapLibre GL JS 5.6.2 draws the globe.
// Country geometry is the local Natural Earth file. No basemap tiles.
(function (root) {
    'use strict';

    var M = root.KutunWorldModel;
    var active = M;
    var researchCase = null;
    var state = active.createState();
    var docRef = null;
    var map = null;
    var mapReady = false;
    var useSchematic = false;

    var SCHEMATIC = {
        'node-nova': [78, 42],
        'node-dfw': [58, 52],
        'node-se': [72, 55],
        'node-ercot': [55, 58],
        'node-pnw': [28, 38],
        'node-quebec': [82, 32],
        'node-midwest': [64, 40],
        'node-gulf': [60, 64],
        'node-alberta': [40, 28],
        'node-nweu': [92, 30]
    };

    function el(tag, className, text) {
        var node = docRef.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }
    function clear(node) {
        while (node.firstChild) node.removeChild(node.firstChild);
    }
    function setText(id, value) {
        var node = docRef.getElementById(id);
        if (node) node.textContent = value == null ? '' : String(value);
    }

    function paint() {
        var rootEl = docRef.getElementById('world');
        if (!rootEl.classList.contains('mode-research')) return;
        rootEl.classList.toggle('explorer-open', state.explorerOpen);
        var badge = docRef.querySelector('#world .world-header .world-badge');
        if (badge) badge.textContent = active.DEMO_LABEL || '';
        var globeBtn = docRef.getElementById('world-proj-globe');
        var flatBtn = docRef.getElementById('world-proj-flat');
        if (globeBtn) globeBtn.classList.toggle('on', state.projection !== 'mercator');
        if (flatBtn) flatBtn.classList.toggle('on', state.projection === 'mercator');
        renderList();
        renderBrief();
        renderExplorer();
        renderSchematic();
        syncMap();
    }

    function renderList() {
        var list = docRef.getElementById('world-scenario-list');
        clear(list);
        if (!researchCase) list.appendChild(el('p', 'world-note', 'The research case file is not loaded. The news map is unchanged.'));
        active.SCENARIOS.forEach(function (sc) {
            var btn = el('button', 'world-item' + (sc.id === state.scenarioId ? ' active' : ''));
            btn.type = 'button';
            btn.appendChild(el('span', '', sc.code + '. ' + sc.title));
            var small = el('small', '', sc.summary);
            btn.appendChild(small);
            btn.addEventListener('click', function () {
                state = active.selectScenario(state, sc.id);
                paint();
            });
            list.appendChild(btn);
        });
        active.LAYERS.forEach(function (layer) {
            var box = docRef.getElementById('layer-' + layer.id);
            if (box) box.checked = state.layers.indexOf(layer.id) >= 0;
        });
        var empty = docRef.getElementById('world-filter-empty');
        clear(empty);
        if (active.filtersEmpty(state)) {
            empty.appendChild(el('p', 'world-note', 'No layers are selected, so this view has no markers. That is not a statement about those regions.'));
            var restore = el('button', 'world-btn', 'Show all layers');
            restore.type = 'button';
            restore.addEventListener('click', function () {
                state = active.resetLayers(state);
                paint();
            });
            empty.appendChild(restore);
        }
    }

    function fold(title, fill) {
        var box = el('details', 'world-fold');
        var summary = el('summary', '', title);
        box.appendChild(summary);
        var body = el('div', 'world-fold-body');
        fill(body);
        box.appendChild(body);
        return box;
    }

    function renderFlow(parent, view) {
        var flow = el('div', 'world-flow');
        flow.setAttribute('role', 'group');
        flow.setAttribute('aria-label', 'Situation flowchart');
        var start = el('div', 'world-flow-node');
        start.appendChild(el('span', 'world-flow-k', 'Development'));
        start.appendChild(el('span', '', view.scenario.whatChanged || view.scenario.summary || ''));
        var mechanism = el('div', 'world-flow-node');
        mechanism.appendChild(el('span', 'world-flow-k', 'Mechanism'));
        mechanism.appendChild(el('span', '', view.scenario.mechanism || ''));
        flow.appendChild(start);
        flow.appendChild(el('div', 'world-flow-arrow', '↓'));
        flow.appendChild(mechanism);
        flow.appendChild(el('div', 'world-flow-arrow', '↓'));
        var outcomes = el('div', 'world-flow-row');
        (view.scenario.outcomes || []).forEach(function (o) {
            var b = el('button', 'world-flow-node world-flow-btn' + (o.id === state.outcomeId ? ' active' : ''));
            b.type = 'button';
            b.setAttribute('aria-pressed', o.id === state.outcomeId ? 'true' : 'false');
            b.appendChild(el('span', 'world-flow-k', 'Outcome'));
            b.appendChild(el('span', '', o.label));
            b.addEventListener('click', function () {
                state = active.setOutcome(state, o.id);
                paint();
            });
            b.addEventListener('keydown', function (ev) {
                if (ev.key !== 'Enter' && ev.key !== ' ') return;
                ev.preventDefault();
                state = active.setOutcome(state, o.id);
                paint();
            });
            outcomes.appendChild(b);
        });
        flow.appendChild(outcomes);
        var causal = (view.links || []).filter(function (rel) { return rel.kind !== 'structural'; });
        if (causal.length) {
            flow.appendChild(el('div', 'world-flow-arrow', '↓'));
            var links = el('div', 'world-flow-row');
            causal.forEach(function (rel) {
                var from = active.node(rel.fromId);
                var to = active.node(rel.toId);
                var b = el('button', 'world-flow-node world-flow-btn' + (state.linkId === rel.id ? ' active' : ''));
                b.type = 'button';
                b.setAttribute('aria-pressed', state.linkId === rel.id ? 'true' : 'false');
                b.appendChild(el('span', 'world-flow-k', 'Causal link'));
                b.appendChild(el('span', '', (from ? from.name : rel.fromId) + ' → ' + (to ? to.name : rel.toId)));
                b.addEventListener('click', function () {
                    state = active.selectLink(state, rel.id);
                    paint();
                });
                b.addEventListener('keydown', function (ev) {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return;
                    ev.preventDefault();
                    state = active.selectLink(state, rel.id);
                    paint();
                });
                links.appendChild(b);
            });
            flow.appendChild(links);
        }
        parent.appendChild(flow);
        if (view.outcome) {
            parent.appendChild(el('p', '', 'Selected outcome: ' + view.outcome.label + '. ' + (view.outcome.summary || '')));
            parent.appendChild(el('p', '', 'Invalidation: ' + (view.outcome.invalidation || 'Not recorded on this outcome.')));
        }
        if (view.link) {
            parent.appendChild(el('h2', '', 'Selected causal link'));
            parent.appendChild(el('p', '', view.link.mechanism || ''));
            parent.appendChild(el('p', '', 'Evidence: ' + (view.link.supportingEvidence || 'Not recorded.')));
            parent.appendChild(el('p', '', 'Invalidation: ' + (view.link.invalidation || 'Not recorded.')));
        }
        var textView = fold('Text view of the same relationships', function (body) {
            body.appendChild(el('p', '', 'Development: ' + (view.scenario.whatChanged || '')));
            body.appendChild(el('p', '', 'Mechanism: ' + (view.scenario.mechanism || '')));
            (view.scenario.outcomes || []).forEach(function (o) {
                body.appendChild(el('p', '', 'Outcome ' + o.label + (o.id === state.outcomeId ? ' (selected)' : '') + ': ' + (o.summary || '') + ' Invalidation: ' + (o.invalidation || 'Not recorded.')));
            });
            causal.forEach(function (rel) {
                var from = active.node(rel.fromId);
                var to = active.node(rel.toId);
                body.appendChild(el('p', '', 'Link ' + rel.id + (state.linkId === rel.id ? ' (selected)' : '') + ': ' + (from ? from.name : rel.fromId) + ' → ' + (to ? to.name : rel.toId) + '. ' + (rel.mechanism || '') + ' Invalidation: ' + (rel.invalidation || 'Not recorded.')));
            });
        });
        parent.appendChild(textView);
    }

    function renderCaseJournal(parent) {
        if (active.kind !== 'research' || !root.KutunThesis || !researchCase) return;
        var api = root.KutunThesis;
        var loaded = api.readCaseJournalBrowser();
        parent.appendChild(el('h2', '', 'Dated notes'));
        if (!loaded.ok) parent.appendChild(el('p', 'world-note', loaded.error + ' Existing notes were not replaced.'));
        var mine = (loaded.entries || []).filter(function (entry) { return entry.caseId === researchCase.id; });
        if (!mine.length) parent.appendChild(el('p', 'world-note', 'No dated notes for this case.'));
        mine.forEach(function (entry) {
            var card = el('div', 'thesis-card');
            card.appendChild(el('p', '', entry.observationDate + ' · ' + api.decisionLabel(entry.decision)));
            card.appendChild(el('p', '', entry.changed));
            card.appendChild(el('p', 'world-note', 'Source: ' + (entry.source || 'Not recorded')));
            parent.appendChild(card);
        });
        var date = docRef.createElement('input');
        date.type = 'date';
        date.className = 'thesis-field';
        date.value = new Date().toISOString().slice(0, 10);
        var changed = docRef.createElement('textarea');
        changed.className = 'thesis-field';
        var source = docRef.createElement('input');
        source.className = 'thesis-field';
        source.type = 'text';
        var implication = docRef.createElement('textarea');
        implication.className = 'thesis-field';
        var review = docRef.createElement('input');
        review.type = 'date';
        review.className = 'thesis-field';
        var decision = docRef.createElement('select');
        decision.className = 'thesis-field';
        [['', 'Unset'], ['buy', 'Buy'], ['pass', 'Pass'], ['watch', 'Watch']].forEach(function (pair) {
            var opt = docRef.createElement('option');
            opt.value = pair[0];
            opt.textContent = pair[1];
            decision.appendChild(opt);
        });
        function labeled(text, node) {
            var wrap = el('label', 'world-note', text);
            wrap.appendChild(node);
            return wrap;
        }
        parent.appendChild(labeled('Observation date', date));
        parent.appendChild(labeled('What changed', changed));
        parent.appendChild(labeled('Source or personal observation', source));
        parent.appendChild(labeled('Thesis implication', implication));
        parent.appendChild(labeled('Next review date', review));
        parent.appendChild(labeled('Decision', decision));
        var add = el('button', 'world-btn', 'Add note');
        add.type = 'button';
        add.addEventListener('click', function () {
            var entry = api.emptyJournalEntry(new Date().toISOString(), 'case-note-' + Date.now().toString(16));
            entry.caseId = researchCase.id;
            entry.observationDate = date.value;
            entry.changed = changed.value;
            entry.source = source.value;
            entry.implication = implication.value;
            entry.nextReviewDate = review.value;
            entry.decision = decision.value;
            entry.outcomeId = state.outcomeId || '';
            entry.linkId = state.linkId || '';
            var result = api.appendCaseJournalBrowser(entry);
            var status = docRef.getElementById('world-copy-status');
            if (!result.ok) {
                if (status) status.textContent = result.error;
                return;
            }
            paint();
        });
        parent.appendChild(add);
    }

    function renderBrief() {
        var brief = docRef.getElementById('world-brief');
        clear(brief);
        var view = active.selectedBrief(state);
        if (!view) return;
        brief.appendChild(el('p', 'world-kicker', active.DEMO_LABEL));
        brief.appendChild(el('h2', 'world-case-title', view.title || view.scenario.title));
        var facts = el('dl', 'world-overview');
        function fact(label, value) {
            facts.appendChild(el('dt', '', label));
            facts.appendChild(el('dd', '', value || 'Not recorded'));
        }
        fact('Evidence cutoff', view.cutoff || 'Not a dated research case');
        fact('Horizon', view.horizon || 'Not recorded');
        fact('Active outcome', view.outcome ? view.outcome.label : 'None');
        fact('What changed', view.scenario.whatChanged);
        var watch = (view.scenario.nextSteps || []).slice(0, 2).join(' ');
        fact('What to watch', watch);
        brief.appendChild(facts);
        brief.appendChild(el('p', 'world-note', 'Open "Full case analysis" below for the mechanism, evidence and exposures, or switch to the Impact map.'));
        var detail = docRef.getElementById('world-case');
        if (detail) clear(detail);
        else detail = brief;
        detail.appendChild(el('h2', '', 'Case analysis'));
        renderFlow(detail, view);
        detail.appendChild(fold('Evidence and counterarguments', function (body) {
            (view.scenario.unresolved || []).forEach(function (item) { body.appendChild(el('p', '', item)); });
            (view.scenario.counterarguments || []).forEach(function (item) { body.appendChild(el('p', '', 'Counterargument: ' + item)); });
            if (view.indicators) {
                view.indicators.forEach(function (ind) {
                    body.appendChild(el('p', '', ind.name + ': ' + (ind.value == null ? 'Unavailable' : ind.value) + (ind.units ? ' ' + ind.units : '')));
                });
            }
        }));
        detail.appendChild(fold('Exposures and valuation notes', function (body) {
            (view.instruments || []).forEach(function (ins) {
                body.appendChild(el('p', '', ins.ticker + ' — ' + ins.exposure));
                body.appendChild(el('p', 'world-note', 'Valuation: ' + ins.valuation));
                renderValuationNote(body, ins);
            });
            if (!(view.instruments || []).length) body.appendChild(el('p', 'world-note', 'This demonstration does not name securities.'));
            body.appendChild(el('p', '', 'Market evidence: ' + view.market.evidenceStatus));
            body.appendChild(el('p', '', 'Asset return: ' + view.market.assetReturn));
        }));
        renderCaseJournal(detail);
        var open = el('button', 'world-btn on', 'Open scenario explorer');
        open.type = 'button';
        open.addEventListener('click', function () {
            state.explorerOpen = true;
            paint();
        });
        detail.appendChild(open);
    }

    function connectionBlock(rel) {
        var box = el('div');
        var dl = el('dl', 'world-brief');
        function row(label, value) {
            dl.appendChild(el('dt', '', label));
            dl.appendChild(el('dd', rel.kind === 'causal' && state.scenarioId === 'sc-lng' && state.outcomeId === 'out-lng-persists' ? 'adverse' : '', value));
        }
        row('Id', rel.id);
        row('Relationship', rel.kind === 'structural' ? 'Structural (not a causal effect)' : (rel.kind === 'feedback' ? 'Feedback / reinforcing' : 'Hypothetical causal effect'));
        row('Mechanism', rel.mechanism);
        row('Direction', rel.direction);
        row('Timing', rel.timing);
        row('Assumptions', rel.assumptions);
        row('Affected industries', rel.affected.join(', '));
        row('Supporting evidence', rel.supportingEvidence);
        row('Counterevidence', rel.counterevidence);
        row('Invalidation', rel.invalidation);
        box.appendChild(dl);
        if (rel.alsoScenarioId) {
            var follow = el('button', 'world-btn', 'Follow shared dependency');
            follow.type = 'button';
            follow.addEventListener('click', function () {
                var jumped = active.followLink(state, rel.id);
                if (jumped.ok) state = jumped.state;
                paint();
            });
            box.appendChild(follow);
        }
        return box;
    }

    function renderValuationNote(parent, ins) {
        var note = ins.valuationNote;
        if (!note) return;
        parent.appendChild(el('p', '', ins.ticker + ' valuation note'));
        parent.appendChild(el('p', 'world-note', note.status));
        parent.appendChild(el('p', '', 'Price: ' + (note.price == null ? 'Unavailable' : String(note.price)) + '. Observation date: ' + (note.priceDate || 'not recorded') + '. Currency: ' + (note.currency || 'not recorded') + '. Retrieved: ' + (note.retrieved || 'not recorded') + '.'));
        parent.appendChild(el('p', '', note.multipleRule));
        parent.appendChild(el('p', '', 'User assumptions: ' + (note.assumptions == null ? 'unset' : String(note.assumptions))));
        (note.statements || []).forEach(function (st) {
            var bits = '[' + st.kind + '] ' + st.text;
            if (st.period) bits += ' Period: ' + st.period + '.';
            if (st.scope) bits += ' Scope: ' + st.scope + '.';
            if (st.sourceIds && st.sourceIds.length) bits += ' Sources: ' + st.sourceIds.join(', ') + '.';
            parent.appendChild(el('p', '', bits));
        });
        (note.sensitivities || []).forEach(function (s) {
            parent.appendChild(el('p', '', 'Sensitivity: ' + s));
        });
        (note.gaps || []).forEach(function (g) {
            parent.appendChild(el('p', '', 'Missing evidence: ' + g));
        });
        parent.appendChild(el('p', '', 'Invalidation: ' + note.invalidation));
    }

    function renderExplorer() {
        var pane = docRef.getElementById('world-explorer');
        clear(pane);
        if (!state.explorerOpen) return;
        var view = active.selectedBrief(state);
        pane.appendChild(el('h2', '', 'Scenario explorer'));
        pane.appendChild(el('p', 'world-badge', active.DEMO_LABEL));
        var sections = (active.explorerSections ? active.explorerSections() : [
            ['overview', 'Overview'],
            ['domino', 'Domino network'],
            ['outcomes', 'Alternative outcomes'],
            ['market', 'Market expectations'],
            ['related', 'Related scenarios'],
            ['evidence', 'Evidence and research questions']
        ]);
        var nav = el('div', 'world-sections');
        sections.forEach(function (pair) {
            var b = el('button', 'world-btn' + (state.explorerSection === pair[0] ? ' on' : ''), pair[1]);
            b.type = 'button';
            b.addEventListener('click', function () {
                state.explorerSection = pair[0];
                paint();
            });
            nav.appendChild(b);
        });
        pane.appendChild(nav);
        var body = el('div');
        if (state.explorerSection === 'current' && view.indicators) {
            body.appendChild(el('p', 'world-note', 'Research cutoff ' + view.cutoff + '. Values are not combined across incompatible definitions.'));
            view.indicators.forEach(function (ind) {
                var card = el('div', 'thesis-card');
                card.appendChild(el('p', '', ind.name));
                card.appendChild(el('p', '', displayValue(ind)));
                card.appendChild(el('p', 'world-note', ind.note || ''));
                body.appendChild(card);
            });
        } else if (state.explorerSection === 'policy' && view.decisions) {
            view.decisions.forEach(function (d) {
                var card = el('div', 'thesis-card');
                card.appendChild(el('p', '', d.actor + ' — ' + d.title));
                card.appendChild(el('p', '', 'Status: ' + d.status));
                card.appendChild(el('p', '', d.mechanism));
                card.appendChild(el('p', 'world-note', 'Timing: ' + d.timing));
                body.appendChild(card);
            });
            body.appendChild(el('h2', '', 'Draft forecast questions, not adopted by the user'));
            (view.forecastQuestions || []).forEach(function (q) {
                body.appendChild(el('p', '', q.question + ' Deadline: ' + q.deadline + '. Resolution: ' + q.resolution));
            });
        } else if (state.explorerSection === 'exposures' && view.instruments) {
            body.appendChild(el('p', 'world-note', 'Research candidates, not recommendations and not a portfolio.'));
            view.instruments.forEach(function (ins) {
                var card = el('div', 'thesis-card');
                card.appendChild(el('p', '', ins.name + ' (' + ins.ticker + ', ' + ins.exchange + ', ' + ins.currency + ')'));
                card.appendChild(el('p', '', ins.exposure));
                card.appendChild(el('p', '', 'Why capture can fail: ' + ins.captureRisk));
                card.appendChild(el('p', 'world-note', 'Valuation: ' + ins.valuation));
                renderValuationNote(card, ins);
                body.appendChild(card);
            });
        } else if (state.explorerSection === 'gaps' && view.gaps) {
            view.gaps.forEach(function (g) {
                body.appendChild(el('p', '', g.area + ': ' + g.text));
            });
            if (view.challenge) {
                body.appendChild(el('h2', '', 'Analytical challenge'));
                body.appendChild(el('p', '', 'Strongest competing explanation: ' + view.challenge.competing));
                body.appendChild(el('p', '', 'Weakest causal link: ' + view.challenge.weakest));
                body.appendChild(el('p', '', 'Possible double counting: ' + view.challenge.doubleCount));
                body.appendChild(el('p', '', 'Announcement versus implementation: ' + view.challenge.implementation));
                body.appendChild(el('p', '', 'Evidence that would change the assessment: ' + view.challenge.changer));
                body.appendChild(el('p', 'world-note', 'This review does not prove the case is complete or correct.'));
            }
        } else if (state.explorerSection === 'overview') {
            body.appendChild(el('p', '', view.scenario.summary));
            body.appendChild(el('p', '', view.scenario.whatChanged));
            body.appendChild(el('p', '', 'Mechanism: ' + view.scenario.mechanism));
        } else if (state.explorerSection === 'domino') {
            body.appendChild(el('p', 'world-note', active.kind === 'research'
                ? 'Structural links are documented relationships. Other links are hypotheses and follow the selected outcome.'
                : 'Structural lines are geography in the demo. Causal and feedback lines are hypothetical and depend on the selected outcome.'));
            view.links.forEach(function (rel) {
                var b = el('button', 'world-item world-linkbtn' + (state.linkId === rel.id ? ' active' : ''));
                b.type = 'button';
                var from = active.node(rel.fromId);
                var to = active.node(rel.toId);
                b.appendChild(el('span', 'kind-' + rel.kind, rel.kind + ': ' + (from ? from.name : rel.fromId) + ' → ' + (to ? to.name : rel.toId)));
                b.addEventListener('click', function () {
                    state = active.selectLink(state, rel.id);
                    paint();
                });
                body.appendChild(b);
            });
            if (view.link) body.appendChild(connectionBlock(view.link));
            if (!view.links.length) body.appendChild(el('p', '', 'No connections match the current layers and outcome.'));
        } else if (state.explorerSection === 'outcomes') {
            view.scenario.outcomes.forEach(function (o) {
                var b = el('button', 'world-item' + (o.id === state.outcomeId ? ' active' : ''), o.label);
                b.type = 'button';
                var small = el('small', '', o.summary);
                b.appendChild(small);
                b.addEventListener('click', function () {
                    state = active.setOutcome(state, o.id);
                    paint();
                });
                body.appendChild(b);
            });
            body.appendChild(el('p', 'world-note', 'Active paths now: ' + view.links.map(function (l) { return l.id; }).join(', ')));
        } else if (state.explorerSection === 'market') {
            body.appendChild(el('p', '', 'Evidence status: ' + view.market.evidenceStatus));
            body.appendChild(el('p', '', 'What observable evidence would be needed? ' + view.market.evidenceNeeded));
            body.appendChild(el('p', '', 'What expectation might explain that evidence? ' + view.market.expectation));
            body.appendChild(el('p', '', 'What outcome would differ from that expectation? ' + view.market.differingOutcome));
            body.appendChild(el('p', '', 'Business impact (industries, not assets): ' + view.market.businessImpact));
            body.appendChild(el('p', '', 'Asset return: ' + view.market.assetReturn));
            body.appendChild(el('p', 'world-note', 'Shared exposure is listed so the same dependency can be seen in more than one scenario. Effects are not summed and this is not a portfolio recommendation.'));
            (view.instruments || []).forEach(function (ins) {
                if (!ins.valuationNote) return;
                var card = el('div', 'thesis-card');
                renderValuationNote(card, ins);
                body.appendChild(card);
            });
            view.shared.forEach(function (s) {
                body.appendChild(el('p', '', s.label + ': ' + s.scenarioIds.join(', ')));
            });
        } else if (state.explorerSection === 'related') {
            view.scenario.relatedIds.forEach(function (id) {
                var other = active.scenario(id);
                var b = el('button', 'world-item', other.code + '. ' + other.title);
                b.type = 'button';
                b.addEventListener('click', function () {
                    state = active.selectScenario(state, id);
                    state.explorerOpen = true;
                    state.explorerSection = 'overview';
                    paint();
                });
                body.appendChild(b);
            });
        } else {
            body.appendChild(el('p', '', 'Evidence status: ' + view.market.evidenceStatus));
            view.scenario.unresolved.forEach(function (q) { body.appendChild(el('p', '', q)); });
            view.scenario.nextSteps.forEach(function (q) { body.appendChild(el('p', '', q)); });
            view.scenario.counterarguments.forEach(function (q) { body.appendChild(el('p', '', 'Counterargument: ' + q)); });
        }
        pane.appendChild(body);
        var back = el('button', 'world-btn', 'Back to map');
        back.type = 'button';
        back.addEventListener('click', function () {
            state.explorerOpen = false;
            paint();
            if (map) map.resize();
        });
        pane.appendChild(back);
    }

    function renderSchematic() {
        var box = docRef.getElementById('world-fallback');
        clear(box);
        box.classList.toggle('show', useSchematic);
        if (!useSchematic) return;
        box.appendChild(el('div', 'world-schema-label', 'Schematic fallback — not geographic geometry. ' + active.DEMO_LABEL));
        active.visibleNodes(state).forEach(function (n) {
            var pos = SCHEMATIC[n.id] || [50, 50];
            var dot = el('button', 'world-dot');
            dot.type = 'button';
            dot.style.left = pos[0] + '%';
            dot.style.top = pos[1] + '%';
            dot.style.background = n.layer === 'fuel' && state.scenarioId === 'sc-lng' && state.outcomeId === 'out-lng-persists' ? '#ff4c4c' : (n.layer === 'demand' ? '#00d1ff' : '#ffb800');
            dot.title = n.name;
            dot.addEventListener('click', function () {
                state = active.selectScenario(state, state.scenarioId);
                paint();
            });
            box.appendChild(dot);
        });
    }

    function nodeCollection() {
        return {
            type: 'FeatureCollection',
            features: active.visibleNodes(state).filter(function (n) { return typeof n.lat === 'number' && typeof n.lon === 'number'; }).map(function (n) {
                return {
                    type: 'Feature',
                    properties: {
                        id: n.id,
                        name: n.name,
                        tone: (state.scenarioId === 'sc-lng' && state.outcomeId === 'out-lng-persists' && n.layer === 'fuel') ? 'adverse' : n.layer
                    },
                    geometry: { type: 'Point', coordinates: [n.lon, n.lat] }
                };
            })
        };
    }

    function lineCollection() {
        return {
            type: 'FeatureCollection',
            features: active.activeLinks(state).filter(function (rel) {
                var a = active.node(rel.fromId);
                var b = active.node(rel.toId);
                return a && b && typeof a.lat === 'number' && typeof b.lat === 'number';
            }).map(function (rel) {
                var a = active.node(rel.fromId);
                var b = active.node(rel.toId);
                var adverse = state.scenarioId === 'sc-lng' && state.outcomeId === 'out-lng-persists' && rel.kind !== 'structural';
                return {
                    type: 'Feature',
                    properties: { id: rel.id, kind: rel.kind, adverse: adverse ? 1 : 0 },
                    geometry: { type: 'LineString', coordinates: [[a.lon, a.lat], [b.lon, b.lat]] }
                };
            })
        };
    }

    function syncMap() {
        if (!map || !mapReady) return;
        var nodes = map.getSource('demo-nodes');
        var lines = map.getSource('demo-lines');
        if (nodes) nodes.setData(nodeCollection());
        if (lines) lines.setData(lineCollection());
    }

    function showSchematic(reason) {
        useSchematic = true;
        setText('world-map-status', reason);
        renderSchematic();
    }

    function initMap() {
        if (map || useSchematic) return;
        if (!root.maplibregl) {
            showSchematic('MapLibre did not load. Check the network for the pinned MapLibre files. The scenario list still works.');
            return;
        }
        try {
            map = new root.maplibregl.Map({
                container: 'world-map',
                style: {
                    version: 8,
                    sources: {},
                    layers: [{ id: 'ocean', type: 'background', paint: { 'background-color': '#070b10' } }]
                },
                center: [-98, 42],
                zoom: 1.4,
                attributionControl: true
            });
            map.addControl(new root.maplibregl.NavigationControl({ showCompass: false }), 'top-right');
            map.on('load', function () {
                map.setProjection({ type: state.projection === 'mercator' ? 'mercator' : 'globe' });
                fetch('world/ne_110m_admin_0_countries.geojson').then(function (res) {
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    return res.json();
                }).then(function (geo) {
                    map.addSource('countries', { type: 'geojson', data: geo });
                    map.addLayer({
                        id: 'countries-fill',
                        type: 'fill',
                        source: 'countries',
                        paint: {
                            'fill-color': ['case', ['==', ['get', 'CONTINENT'], 'North America'], '#1e3d4f', '#2c3138'],
                            'fill-opacity': 0.95
                        }
                    });
                    map.addLayer({
                        id: 'countries-line',
                        type: 'line',
                        source: 'countries',
                        paint: { 'line-color': '#3d4650', 'line-width': 0.6 }
                    });
                    map.addSource('demo-lines', { type: 'geojson', data: lineCollection() });
                    map.addLayer({
                        id: 'demo-lines',
                        type: 'line',
                        source: 'demo-lines',
                        paint: {
                            'line-color': ['case', ['==', ['get', 'adverse'], 1], '#ff4c4c', ['case', ['==', ['get', 'kind'], 'structural'], '#66707a', '#ffb800']],
                            'line-width': 1.4
                        }
                    });
                    map.addSource('demo-nodes', { type: 'geojson', data: nodeCollection() });
                    map.addLayer({
                        id: 'demo-nodes',
                        type: 'circle',
                        source: 'demo-nodes',
                        paint: {
                            'circle-radius': 6,
                            'circle-color': ['match', ['get', 'tone'], 'demand', '#00d1ff', 'adverse', '#ff4c4c', 'fuel', '#c8c8c8', '#ffb800'],
                            'circle-stroke-width': 1,
                            'circle-stroke-color': '#071016'
                        }
                    });
                    map.on('click', 'demo-nodes', function (ev) {
                        var id = ev.features && ev.features[0] && ev.features[0].properties.id;
                        if (!id) return;
                        state.explorerOpen = true;
                        state.explorerSection = 'overview';
                        paint();
                    });
                    mapReady = true;
                    syncMap();
                    setText('world-map-status', (state.projection === 'mercator' ? 'Flat map' : 'Globe') + ': Natural Earth 110m countries. Neutral grey means not monitored in this prototype, not that a region is safe.');
                }).catch(function () {
                    showSchematic('Country geometry failed to load. Schematic fallback is not a geographic map.');
                });
            });
            map.on('error', function () {
                if (!mapReady) showSchematic('The globe could not be created. The scenario list still works.');
            });
        } catch (e) {
            showSchematic('The globe could not be created (' + (e && e.message ? e.message : 'error') + ').');
        }
    }

    function displayValue(ind) {
        var bits = [ind.kind, ind.value == null ? 'Unavailable' : String(ind.value)];
        if (ind.units) bits.push(ind.units);
        if (ind.geography) bits.push(ind.geography);
        if (ind.period) bits.push(ind.period);
        return bits.join(' · ');
    }

    function setPack(kind) {
        var projection = state.projection;
        if (kind === 'research' && researchCase && root.KutunResearch) {
            active = root.KutunResearch.createApi(researchCase);
        } else {
            active = M;
        }
        state = active.createState();
        state.projection = projection;
        paint();
        if (map) map.resize();
    }

    function copyStatus(text, kind) {
        var node = docRef.getElementById('world-copy-status');
        if (!node) return;
        node.textContent = text || '';
        node.className = kind === 'ok' ? 'thesis-ok' : 'thesis-warn';
    }

    function llmText() {
        var view = active.selectedBrief(state);
        var include = docRef.getElementById('world-include-private');
        var journal = [];
        if (include && include.checked && root.KutunThesis && researchCase) {
            var loaded = root.KutunThesis.readCaseJournalBrowser();
            journal = (loaded.entries || []).filter(function (entry) { return entry.caseId === researchCase.id; });
        }
        if (active.kind === 'research' && researchCase && root.KutunResearch && root.KutunResearch.llmMarkdown) {
            return root.KutunResearch.llmMarkdown(researchCase, view, { includePrivate: !!(include && include.checked), journal: journal });
        }
        var lines = ['# ' + (view && view.title ? view.title : 'World Monitor')];
        lines.push(active.DEMO_LABEL || '');
        if (view && view.outcome) lines.push('Outcome: ' + view.outcome.label);
        if (view && view.link) lines.push('Link: ' + view.link.id + ' ' + (view.link.mechanism || ''));
        lines.push('Private notes, decisions, and holdings are omitted.');
        return lines.join('\n');
    }

    function copyPacket() {
        var text = llmText();
        var fallback = docRef.getElementById('world-copy-fallback');
        function showFallback() {
            if (fallback) { fallback.hidden = false; fallback.value = text; }
            copyStatus('Clipboard unavailable. The packet is in the box below so you can copy it.', 'warn');
        }
        var clip = root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText;
        if (!clip) { showFallback(); return; }
        root.navigator.clipboard.writeText(text).then(function () {
            if (fallback) fallback.hidden = true;
            copyStatus('Copied for LLM.', 'ok');
        }, showFallback);
    }

    function exportPacket(ev) {
        if (!root.KutunThesis || !root.KutunThesis.mayStartDownload(ev, 'markdown')) return;
        if (!researchCase || !root.KutunResearch) return;
        var text = root.KutunResearch.exportMarkdown(researchCase);
        var a = docRef.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
        a.download = 'kutun-ai-infra-case.md';
        a.click();
        URL.revokeObjectURL(a.href);
        copyStatus('Markdown download started. Private notes stay out of that file.', 'ok');
    }

    function mount(documentRef) {
        docRef = documentRef;
        active.LAYERS.forEach(function (layer) {
            var box = docRef.getElementById('layer-' + layer.id);
            if (!box) return;
            box.addEventListener('change', function () {
                state = active.setLayer(state, layer.id, box.checked);
                paint();
            });
        });
        function applyProjection(type) {
            try { map.setProjection({ type: type }); return ''; }
            catch (e1) {
                try { map.setProjection(type); return ''; }
                catch (e2) { return (e1 && e1.message) || String(e2); }
            }
        }
        function chooseProjection(type) {
            state.projection = type;
            var err = map ? applyProjection(type) : '';
            if (err && map && /loading|style/i.test(err)) {
                map.once('idle', function () {
                    if (state.projection !== type) return;
                    var again = applyProjection(type);
                    var status = docRef.getElementById('world-map-status');
                    if (status) status.textContent = again ? ('Projection change failed: ' + again) : ((type === 'mercator' ? 'Flat map' : 'Globe') + ': Natural Earth 110m countries. Neutral grey means not monitored in this prototype, not that a region is safe.');
                });
                err = '';
            }
            paint();
            var status = docRef.getElementById('world-map-status');
            if (status) status.textContent = err ? ('Projection change failed: ' + err) : ((type === 'mercator' ? 'Flat map' : 'Globe') + ': Natural Earth 110m countries. Neutral grey means not monitored in this prototype, not that a region is safe.');
        }
        docRef.getElementById('world-proj-globe').addEventListener('click', function () { chooseProjection('globe'); });
        docRef.getElementById('world-proj-flat').addEventListener('click', function () { chooseProjection('mercator'); });
        docRef.getElementById('world-collapse-left').addEventListener('click', function () {
            docRef.getElementById('world').classList.toggle('left-collapsed');
            if (map) map.resize();
        });
        docRef.getElementById('world-collapse-right').addEventListener('click', function () {
            docRef.getElementById('world').classList.toggle('right-collapsed');
            if (map) map.resize();
        });
        docRef.getElementById('world-open-explorer').addEventListener('click', function () {
            state.explorerOpen = true;
            paint();
        });
        docRef.getElementById('world-data-status').addEventListener('click', function () {
            docRef.getElementById('data-status-panel').classList.toggle('ds-open');
        });
        var exportBtn = docRef.getElementById('world-export-case');
        if (exportBtn && !exportBtn.hidden) exportBtn.addEventListener('click', exportPacket);
        var copyBtn = docRef.getElementById('world-copy-llm');
        if (copyBtn && !copyBtn.hidden) copyBtn.addEventListener('click', copyPacket);
        var researchBtn = docRef.getElementById('world-open-research');
        if (researchBtn) researchBtn.addEventListener('click', function () {
            var shell = docRef.getElementById('world');
            var on = !shell.classList.contains('mode-research');
            shell.classList.toggle('mode-research', on);
            researchBtn.classList.toggle('on', on);
            researchBtn.textContent = on ? 'News map' : 'Research case';
            if (on && researchCase) { setPack('research'); onTabShown(); }
            else if (!on && root.KutunNewsMap) root.KutunNewsMap.onTabShown();
        });
        root.addEventListener('kutun-open-case', function (ev) {
            var detail = ev.detail || {};
            if (!researchCase || (detail.caseId && detail.caseId !== researchCase.id)) return;
            setPack('research');
            if (detail.outcomeId) {
                var next = active.setOutcome(state, detail.outcomeId);
                if (next.outcomeId === detail.outcomeId) state = next;
            }
            if (detail.linkId) {
                var linked = active.selectLink(state, detail.linkId);
                if (linked.linkId === detail.linkId) state = linked;
            }
            paint();
            if (map) map.resize();
        });
        fetch('world/ai-infra-case.json', { cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(function (data) {
            var check = root.KutunResearch && root.KutunResearch.validateCase(data);
            if (!check || !check.ok) throw new Error(check ? check.errors[0] : 'validator missing');
            researchCase = data;
        }).catch(function () {
            researchCase = null;
        });
    }

    function onTabShown() {
        initMap();
        if (map) map.resize();
    }

    root.KutunWorld = { onTabShown: onTabShown, mount: mount };

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () {
            if (document.getElementById('world')) mount(document);
        });
    }
})(typeof window !== 'undefined' ? window : globalThis);
