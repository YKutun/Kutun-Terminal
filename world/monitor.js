// Stage 3B1 view. MapLibre GL JS 5.6.2 draws the globe.
// Country geometry is the local Natural Earth file. No basemap tiles.
(function (root) {
    'use strict';

    var M = root.KutunWorldModel;
    var state = M.createState();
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
        M.SCENARIOS.forEach(function (sc) {
            var btn = el('button', 'world-item' + (sc.id === state.scenarioId ? ' active' : ''));
            btn.type = 'button';
            btn.appendChild(el('span', '', sc.code + '. ' + sc.title));
            var small = el('small', '', sc.summary);
            btn.appendChild(small);
            btn.addEventListener('click', function () {
                state = M.selectScenario(state, sc.id);
                paint();
            });
            list.appendChild(btn);
        });
        M.LAYERS.forEach(function (layer) {
            var box = docRef.getElementById('layer-' + layer.id);
            if (box) box.checked = state.layers.indexOf(layer.id) >= 0;
        });
        var empty = docRef.getElementById('world-filter-empty');
        clear(empty);
        if (M.filtersEmpty(state)) {
            empty.appendChild(el('p', 'world-note', 'No layers are selected, so the map has no demo nodes. This is not a statement about those regions.'));
            var restore = el('button', 'world-btn', 'Show all layers');
            restore.type = 'button';
            restore.addEventListener('click', function () {
                state = M.resetLayers(state);
                paint();
            });
            empty.appendChild(restore);
        }
    }

    function renderBrief() {
        var brief = docRef.getElementById('world-brief');
        clear(brief);
        var view = M.selectedBrief(state);
        if (!view) return;
        brief.appendChild(el('h2', '', 'Strategy brief'));
        brief.appendChild(el('p', 'world-badge', M.DEMO_LABEL));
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
        row('What changed in the demonstration', view.scenario.whatChanged);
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
                var jumped = M.followLink(state, rel.id);
                if (jumped.ok) state = jumped.state;
                paint();
            });
            box.appendChild(follow);
        }
        return box;
    }

    function renderExplorer() {
        var pane = docRef.getElementById('world-explorer');
        clear(pane);
        if (!state.explorerOpen) return;
        var view = M.selectedBrief(state);
        pane.appendChild(el('h2', '', 'Scenario explorer'));
        pane.appendChild(el('p', 'world-badge', M.DEMO_LABEL));
        var sections = [
            ['overview', 'Overview'],
            ['domino', 'Domino network'],
            ['outcomes', 'Alternative outcomes'],
            ['market', 'Market expectations'],
            ['related', 'Related scenarios'],
            ['evidence', 'Evidence and research questions']
        ];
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
        if (state.explorerSection === 'overview') {
            body.appendChild(el('p', '', view.scenario.summary));
            body.appendChild(el('p', '', view.scenario.whatChanged));
            body.appendChild(el('p', '', 'Mechanism: ' + view.scenario.mechanism));
        } else if (state.explorerSection === 'domino') {
            body.appendChild(el('p', 'world-note', 'Structural lines are geography in the demo. Causal and feedback lines are hypothetical and depend on the selected outcome.'));
            view.links.forEach(function (rel) {
                var b = el('button', 'world-item world-linkbtn' + (state.linkId === rel.id ? ' active' : ''));
                b.type = 'button';
                var from = M.node(rel.fromId);
                var to = M.node(rel.toId);
                b.appendChild(el('span', 'kind-' + rel.kind, rel.kind + ': ' + (from ? from.name : rel.fromId) + ' → ' + (to ? to.name : rel.toId)));
                b.addEventListener('click', function () {
                    state = M.selectLink(state, rel.id);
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
                    state = M.setOutcome(state, o.id);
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
            view.shared.forEach(function (s) {
                body.appendChild(el('p', '', s.label + ': ' + s.scenarioIds.join(', ')));
            });
        } else if (state.explorerSection === 'related') {
            view.scenario.relatedIds.forEach(function (id) {
                var other = M.scenario(id);
                var b = el('button', 'world-item', other.code + '. ' + other.title);
                b.type = 'button';
                b.addEventListener('click', function () {
                    state = M.selectScenario(state, id);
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
        box.appendChild(el('div', 'world-schema-label', 'Schematic fallback — not geographic geometry. ' + M.DEMO_LABEL));
        M.visibleNodes(state).forEach(function (n) {
            var pos = SCHEMATIC[n.id] || [50, 50];
            var dot = el('button', 'world-dot');
            dot.type = 'button';
            dot.style.left = pos[0] + '%';
            dot.style.top = pos[1] + '%';
            dot.style.background = n.layer === 'fuel' && state.scenarioId === 'sc-lng' && state.outcomeId === 'out-lng-persists' ? '#ff4c4c' : (n.layer === 'demand' ? '#00d1ff' : '#ffb800');
            dot.title = n.name;
            dot.addEventListener('click', function () {
                state = M.selectScenario(state, state.scenarioId);
                paint();
            });
            box.appendChild(dot);
        });
    }

    function nodeCollection() {
        return {
            type: 'FeatureCollection',
            features: M.visibleNodes(state).map(function (n) {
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
            features: M.activeLinks(state).map(function (rel) {
                var a = M.node(rel.fromId);
                var b = M.node(rel.toId);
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

    function mount(documentRef) {
        docRef = documentRef;
        M.LAYERS.forEach(function (layer) {
            var box = docRef.getElementById('layer-' + layer.id);
            if (!box) return;
            box.addEventListener('change', function () {
                state = M.setLayer(state, layer.id, box.checked);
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
