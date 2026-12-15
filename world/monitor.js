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
        rootEl.classList.toggle('explorer-open', state.explorerOpen);
        renderList();
        renderBrief();
        renderExplorer();
        renderSchematic();
        syncMap();
    }

    function renderList() {
        var list = docRef.getElementById('world-scenario-list');
        clear(list);
        var packs = el('div', 'world-sections');
        var researchBtn = el('button', 'world-btn' + (active.kind === 'research' ? ' on' : ''), 'Research case');
        var demoBtn = el('button', 'world-btn' + (active.kind === 'research' ? '' : ' on'), 'Fictional demo');
        researchBtn.type = 'button';
        demoBtn.type = 'button';
        researchBtn.addEventListener('click', function () { setPack('research'); });
        demoBtn.addEventListener('click', function () { setPack('demo'); });
        packs.appendChild(researchBtn);
        packs.appendChild(demoBtn);
        list.appendChild(packs);
        if (!researchCase) list.appendChild(el('p', 'world-note', 'Research case file is not loaded. The fictional demo remains available.'));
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

    function renderBrief() {
        var brief = docRef.getElementById('world-brief');
        clear(brief);
        var view = active.selectedBrief(state);
        if (!view) return;
        brief.appendChild(el('h2', '', 'Strategy brief'));
        brief.appendChild(el('p', 'world-badge', active.DEMO_LABEL));
        var dl = el('dl', 'world-brief');
        function row(label, value) {
            dl.appendChild(el('dt', '', label));
            var dd = el('dd');
            if (Array.isArray(value)) {
                if (!value.length) dd.textContent = 'None listed.';
                else {
                    var ul = el('ul');
                    value.forEach(function (item) { ul.appendChild(el('li', '', item)); });
                    dd.appendChild(ul);
                }
            } else dd.textContent = value || '';
            dl.appendChild(dd);
        }
        row('Scenario', view.scenario.code + '. ' + view.scenario.title);
        row('What changed', view.scenario.whatChanged);
        row('Selected outcome', view.outcome ? view.outcome.label + ' — ' + view.outcome.summary : '');
        row('Main economic mechanism', view.scenario.mechanism);
        row('Potentially affected industries', view.scenario.industries);
        row('Counterarguments', view.scenario.counterarguments);
        row('Unresolved evidence', view.scenario.unresolved);
        row('What to investigate next', view.scenario.nextSteps);
        row('Market evidence', view.market.evidenceStatus);
        row('Asset return', view.market.assetReturn);
        brief.appendChild(dl);
        if (view.link) {
            brief.appendChild(el('h2', '', 'Selected connection'));
            brief.appendChild(connectionBlock(view.link));
        } else {
            brief.appendChild(el('p', 'world-note', 'Select a connection in the scenario explorer to inspect its mechanism.'));
        }
        var open = el('button', 'world-btn on', 'Open scenario explorer');
        open.type = 'button';
        open.addEventListener('click', function () {
            state.explorerOpen = true;
            paint();
        });
        brief.appendChild(open);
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
                    setText('world-map-status', 'Globe: Natural Earth 110m countries. Neutral grey means not monitored in this prototype, not that a region is safe.');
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

    function exportPacket() {
        if (!researchCase || !root.KutunResearch) return;
        var text = root.KutunResearch.exportMarkdown(researchCase);
        var a = docRef.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
        a.download = 'kutun-ai-infra-case.md';
        a.click();
        URL.revokeObjectURL(a.href);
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
        docRef.getElementById('world-proj-globe').addEventListener('click', function () {
            state.projection = 'globe';
            if (map) map.setProjection({ type: 'globe' });
            paint();
        });
        docRef.getElementById('world-proj-flat').addEventListener('click', function () {
            state.projection = 'mercator';
            if (map) map.setProjection({ type: 'mercator' });
            paint();
        });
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
        if (exportBtn) exportBtn.addEventListener('click', exportPacket);
        fetch('world/ai-infra-case.json', { cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(function (data) {
            var check = root.KutunResearch && root.KutunResearch.validateCase(data);
            if (!check || !check.ok) throw new Error(check ? check.errors[0] : 'validator missing');
            researchCase = data;
            setPack('research');
        }).catch(function () {
            researchCase = null;
            paint();
        });
        paint();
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
