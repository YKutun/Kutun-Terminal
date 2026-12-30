/* Kutun World Monitor: view modes, resizable inspector and the Impact Map. */
(function (root) {
    'use strict';
    var G = root.KutunImpactGraph;
    var JOURNAL_KEY = 'kutun.impactJournal.v1';
    var docRef = null;
    var cy = null;
    var cases = {};          // id -> graph
    var order = [];          // case ids in menu order
    var st = { caseId: null, selected: null, selectedEdge: null, views: {}, history: [], minimap: true };
    var MAIN_CHAIN = {
        'case-eu-gas-tenaz-2026': ['e-imports', 'c-ttf', 'i-hedges', 'co-tenaz', 'f-ffo', 'v-ttf']
    };

    function el(tag, cls, text) {
        var n = docRef.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function reducedMotion() {
        return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    function graph() { return cases[st.caseId]; }
    function defaultView(id) {
        return MAIN_CHAIN[id] ? { collapsed: [], expanded: [], mainOnly: true } : { collapsed: [], expanded: [], mainOnly: false };
    }
    function view() {
        if (!st.views[st.caseId]) st.views[st.caseId] = defaultView(st.caseId);
        return st.views[st.caseId];
    }
    function shownGraph() {
        var g = graph();
        if (!g) return null;
        var vis = G.visibleGraph(g, view());
        var chain = MAIN_CHAIN[g.id];
        if (!view().mainOnly || !chain) return vis;
        var keep = {};
        chain.forEach(function (id) { keep[id] = true; });
        return {
            nodes: vis.nodes.filter(function (n) { return keep[n.id]; }),
            edges: vis.edges.filter(function (e) { return keep[e.from] && keep[e.to]; }),
            hidden: vis.hidden
        };
    }

    // ── journal (dated observations on edges) ──
    function loadJournal() {
        try { return JSON.parse(root.localStorage.getItem(JOURNAL_KEY) || '{}') || {}; } catch (e) { return {}; }
    }
    function saveJournal(j) {
        try { root.localStorage.setItem(JOURNAL_KEY, JSON.stringify(j)); return true; } catch (e) { return false; }
    }

    // ── view mode + inspector chrome ──
    function setMode(mode) {
        var w = docRef.getElementById('world');
        var impact = mode === 'impact';
        w.classList.toggle('mode-impact', impact);
        docRef.getElementById('world-impact').hidden = !impact;
        ['world-mode-geo', 'world-mode-impact'].forEach(function (id) {
            var on = (id === 'world-mode-impact') === impact;
            var b = docRef.getElementById(id);
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (impact) ensureImpact();
        else if (root.KutunWorld) root.KutunWorld.onTabShown();
    }
    function mountChrome() {
        docRef.getElementById('world-mode-geo').addEventListener('click', function () { setMode('geo'); });
        docRef.getElementById('world-mode-impact').addEventListener('click', function () { setMode('impact'); });
        var w = docRef.getElementById('world');
        var expand = docRef.getElementById('world-insp-expand');
        expand.addEventListener('click', function () {
            var on = !w.classList.contains('insp-wide');
            w.classList.toggle('insp-wide', on);
            expand.setAttribute('aria-pressed', on ? 'true' : 'false');
            expand.textContent = on ? 'Narrow' : 'Widen';
            if (root.KutunWorld) root.KutunWorld.onTabShown();
        });
        var handle = docRef.getElementById('world-insp-handle');
        function setWidth(px) {
            var max = Math.max(320, Math.round(w.clientWidth * 0.6));
            px = Math.max(280, Math.min(max, px));
            w.style.setProperty('--insp-w', px + 'px');
            w.classList.remove('insp-wide');
            if (root.KutunWorld) root.KutunWorld.onTabShown();
        }
        handle.addEventListener('pointerdown', function (ev) {
            ev.preventDefault();
            handle.setPointerCapture(ev.pointerId);
            var body = w.querySelector('.world-body').getBoundingClientRect();
            function move(e) { setWidth(body.right - e.clientX); }
            function up() { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); }
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', up);
        });
        handle.addEventListener('keydown', function (ev) {
            var cur = docRef.getElementById('world-inspector').getBoundingClientRect().width;
            if (ev.key === 'ArrowLeft') { setWidth(cur + 40); ev.preventDefault(); }
            if (ev.key === 'ArrowRight') { setWidth(cur - 40); ev.preventDefault(); }
        });
        // Close the More menu after an action or an outside click.
        var more = docRef.getElementById('world-more');
        docRef.addEventListener('click', function (ev) {
            if (more.open && !more.contains(ev.target)) more.open = false;
        });
    }

    // ── Impact Map ──
    function ensureImpact() {
        var host = docRef.getElementById('world-impact');
        if (!host.dataset.built) buildShell(host);
        if (!order.length) { loadCases().then(function () { selectCase(cases['case-eu-gas-tenaz-2026'] ? 'case-eu-gas-tenaz-2026' : order[0]); }); return; }
        if (cy) { cy.resize(); } else render();
    }

    function buildShell(host) {
        host.dataset.built = '1';
        var bar = el('div', 'impact-bar');
        var label = el('label', 'world-note', 'Case ');
        var sel = el('select', 'k-select');
        sel.id = 'impact-case';
        label.appendChild(sel);
        sel.addEventListener('change', function () { pushHistory(); selectCase(sel.value); });
        bar.appendChild(label);
        [['impact-back', 'Back', back], ['impact-fit', 'Fit to screen', fit], ['impact-secondary', 'Show secondary effects', showSecondary], ['impact-expand-all', 'Expand all', expandAll], ['impact-collapse-all', 'Reset view', resetView]].forEach(function (b) {
            var btn = el('button', 'world-btn', b[1]);
            btn.type = 'button';
            btn.id = b[0];
            btn.addEventListener('click', b[2]);
            bar.appendChild(btn);
        });
        var mm = el('label', 'world-note');
        var mmBox = el('input');
        mmBox.type = 'checkbox';
        mmBox.checked = st.minimap;
        mmBox.id = 'impact-minimap-toggle';
        mmBox.addEventListener('change', function () { st.minimap = mmBox.checked; drawMinimap(); });
        mm.appendChild(mmBox);
        mm.appendChild(docRef.createTextNode(' Minimap'));
        bar.appendChild(mm);
        var legend = el('details', 'k-menu impact-legend');
        legend.appendChild(el('summary', 'world-btn', 'Legend'));
        var lb = el('div', 'k-menu-body');
        Object.keys(G.TYPES).forEach(function (k) {
            var row = el('div', 'impact-legend-row');
            var sw = el('span', 'impact-swatch');
            sw.style.borderColor = G.TYPES[k].color;
            row.appendChild(sw);
            row.appendChild(docRef.createTextNode(G.TYPES[k].label));
            lb.appendChild(row);
        });
        Object.keys(G.EPISTEMIC).forEach(function (k) {
            var row = el('div', 'impact-legend-row');
            row.appendChild(el('span', 'impact-line ep-' + k));
            row.appendChild(docRef.createTextNode(G.EPISTEMIC[k]));
            lb.appendChild(row);
        });
        legend.appendChild(lb);
        bar.appendChild(legend);
        host.appendChild(bar);
        var body = el('div', 'impact-body');
        var canvas = el('div', 'impact-canvas');
        canvas.id = 'impact-canvas';
        canvas.tabIndex = 0;
        canvas.setAttribute('role', 'application');
        canvas.setAttribute('aria-label', 'Impact map. Arrow keys move between connected nodes, Enter expands details, F fits, Backspace goes back.');
        canvas.addEventListener('keydown', onKey);
        body.appendChild(canvas);
        var mini = el('canvas', 'impact-minimap');
        mini.id = 'impact-minimap';
        mini.width = 180; mini.height = 120;
        mini.addEventListener('click', onMinimapClick);
        body.appendChild(mini);
        var insp = el('aside', 'impact-inspector');
        insp.id = 'impact-inspector';
        insp.setAttribute('aria-live', 'polite');
        body.appendChild(insp);
        host.appendChild(body);
        var note = el('p', 'world-note impact-note');
        note.id = 'impact-note';
        host.appendChild(note);
    }

    function loadCases() {
        function get(url) {
            return fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
        }
        return Promise.all([
            get('world/ai-infra-case.json').then(function (c) { return G.fromAiCase(c); }).catch(function () { return null; }),
            get('world/tenaz-gas-case.json').then(function (c) { return G.fromImpactCase(c); }).catch(function () { return null; })
        ]).then(function (list) {
            var sel = docRef.getElementById('impact-case');
            list.forEach(function (g) {
                if (!g) return;
                var check = G.validate(g);
                if (!check.ok) return;
                cases[g.id] = g;
                order.push(g.id);
                var o = el('option', '', g.title);
                o.value = g.id;
                sel.appendChild(o);
            });
            if (!order.length) docRef.getElementById('impact-note').textContent = 'No case file loaded. Check that the server is serving the world folder.';
        });
    }

    function selectCase(id) {
        if (!cases[id]) return;
        st.caseId = id;
        st.selected = null;
        st.selectedEdge = null;
        if (!st.views[id]) st.views[id] = defaultView(id);
        docRef.getElementById('impact-case').value = id;
        var g = graph();
        docRef.getElementById('impact-note').textContent = (g.label || '') + (g.cutoff ? ' Evidence cutoff ' + String(g.cutoff).slice(0, 10) + '.' : '') + (g.note ? ' ' + g.note : '');
        render(true);
    }

    function nodeLabel(n) {
        var count = G.detailCount(graph(), n.id);
        var open = view().expanded.indexOf(n.id) >= 0;
        var col = view().collapsed.indexOf(n.id) >= 0;
        return n.label + (count ? (open ? '  [−' + count + ']' : '  [+' + count + ']') : '') + (col ? '  [collapsed]' : '');
    }

    function render(refit) {
        var g = graph();
        if (!g) return;
        var vis = shownGraph();
        var canvas = docRef.getElementById('impact-canvas');
        if (!root.cytoscape) { renderFallback(canvas, vis); renderInspector(); return; }
        var elements = vis.nodes.map(function (n) {
            return { group: 'nodes', data: { id: n.id, label: nodeLabel(n), color: G.TYPES[n.type].color, ep: n.epistemic, type: n.type } };
        }).concat(vis.edges.map(function (e) {
            return { group: 'edges', data: { id: e.id, source: e.from, target: e.to, ep: e.epistemic } };
        }));
        if (!cy) {
            if (root.cytoscapeDagre && !root.__kutunDagre) { root.cytoscape.use(root.cytoscapeDagre); root.__kutunDagre = true; }
            cy = root.cytoscape({
                container: canvas, elements: elements, wheelSensitivity: 0.25, minZoom: 0.15, maxZoom: 2.5,
                boxSelectionEnabled: false, autoungrabify: true,
                style: [
                    { selector: 'node', style: { shape: 'round-rectangle', width: 190, height: 'label', padding: '10px', 'background-color': '#111418', 'border-width': 2, 'border-color': 'data(color)', label: 'data(label)', color: '#f2f2f2', 'font-family': 'Segoe UI, system-ui, sans-serif', 'font-size': 13, 'text-wrap': 'wrap', 'text-max-width': 176, 'text-valign': 'center', 'text-halign': 'center' } },
                    { selector: 'node[ep = "forecast"]', style: { 'border-style': 'dashed' } },
                    { selector: 'node[ep = "hypothesis"]', style: { 'border-style': 'dotted', 'background-color': '#14110a' } },
                    { selector: 'node[ep = "unknown"]', style: { 'border-style': 'double', 'border-width': 4, 'background-color': '#160c0c' } },
                    { selector: 'edge', style: { width: 1.6, 'curve-style': 'bezier', 'line-color': '#5c6670', 'target-arrow-color': '#5c6670', 'target-arrow-shape': 'triangle', 'arrow-scale': 1.1 } },
                    { selector: 'edge[ep = "forecast"]', style: { 'line-style': 'dashed' } },
                    { selector: 'edge[ep = "hypothesis"]', style: { 'line-style': 'dotted' } },
                    { selector: 'edge[ep = "unknown"]', style: { 'line-style': 'dashed', 'line-color': '#7a3a3a', 'target-arrow-color': '#7a3a3a' } },
                    { selector: '.faded', style: { opacity: 0.18 } },
                    { selector: 'edge.path', style: { 'line-color': '#00d1ff', 'target-arrow-color': '#00d1ff', width: 2.6 } },
                    { selector: 'node.sel', style: { 'border-width': 4, 'background-color': '#08202a' } },
                    { selector: 'edge.sel', style: { 'line-color': '#ffb800', 'target-arrow-color': '#ffb800', width: 3.4 } }
                ]
            });
            cy.on('tap', 'node', function (ev) { pushHistory(); selectNode(ev.target.id(), false); });
            cy.on('dbltap', 'node', function (ev) { toggleDetails(ev.target.id()); });
            cy.on('tap', 'edge', function (ev) { pushHistory(); selectEdge(ev.target.id()); });
            cy.on('tap', function (ev) { if (ev.target === cy) { if (st.selected || st.selectedEdge) pushHistory(); st.selected = null; st.selectedEdge = null; highlight(); renderInspector(); } });
            cy.on('viewport', drawMinimap);
        } else {
            cy.elements().remove();
            cy.add(elements);
        }
        layout(refit);
        highlight();
        renderInspector();
    }

    function layout(refit) {
        var opts = root.cytoscapeDagre
            ? { name: 'dagre', rankDir: 'LR', nodeSep: 18, rankSep: 70, edgeSep: 8, animate: false }
            : { name: 'breadthfirst', directed: true, spacingFactor: 1.1, animate: false };
        cy.layout(opts).run();
        if (refit) {
            cy.fit(undefined, 30);
            // Below this zoom the 13px labels stop being readable; start at the roots instead.
            if (cy.zoom() < 0.72) {
                var roots = cy.nodes().roots();
                var anchor = st.selected && cy.getElementById(st.selected).length ? cy.getElementById(st.selected) : roots.length ? roots : cy.nodes();
                cy.zoom(0.72);
                var bb = anchor.boundingBox();
                cy.pan({ x: 40 - bb.x1 * 0.72, y: cy.height() / 2 - ((bb.y1 + bb.y2) / 2) * 0.72 });
            }
        }
        drawMinimap();
    }

    function renderFallback(canvas, vis) {
        clear(canvas);
        canvas.appendChild(el('p', 'world-note', 'The graph library did not load, so the map is shown as a list. Relationships and the inspector still work.'));
        var ranks = {};
        vis.nodes.forEach(function (n) { (ranks[G.TYPES[n.type].rank] = ranks[G.TYPES[n.type].rank] || []).push(n); });
        Object.keys(ranks).sort(function (a, b) { return a - b; }).forEach(function (r) {
            var col = el('div', 'impact-fallback-col');
            ranks[r].forEach(function (n) {
                var b = el('button', 'world-flow-node world-flow-btn' + (st.selected === n.id ? ' active' : ''), nodeLabel(n));
                b.type = 'button';
                b.style.borderColor = G.TYPES[n.type].color;
                b.addEventListener('click', function () { pushHistory(); selectNode(n.id, false); });
                col.appendChild(b);
            });
            canvas.appendChild(col);
        });
    }

    function highlight() {
        if (!cy) return;
        cy.elements().removeClass('faded path sel');
        if (st.selected && cy.getElementById(st.selected).length) {
            var vis = shownGraph();
            var p = G.pathThrough({ nodes: vis.nodes, edges: vis.edges }, st.selected);
            var keep = {};
            p.nodes.forEach(function (id) { keep[id] = true; });
            p.edges.forEach(function (id) { keep[id] = true; });
            cy.elements().forEach(function (ele) { if (!keep[ele.id()]) ele.addClass('faded'); });
            p.edges.forEach(function (id) { cy.getElementById(id).addClass('path'); });
            cy.getElementById(st.selected).addClass('sel');
        }
        if (st.selectedEdge && cy.getElementById(st.selectedEdge).length) cy.getElementById(st.selectedEdge).addClass('sel');
    }

    function focusOn(id) {
        if (!cy) return;
        var ele = cy.getElementById(id);
        if (!ele.length) return;
        var zoom = Math.max(cy.zoom(), 0.85);
        if (reducedMotion()) { cy.zoom(zoom); cy.center(ele); return; }
        cy.animate({ center: { eles: ele }, zoom: zoom }, { duration: 320, easing: 'ease-in-out-cubic' });
    }

    function selectNode(id, focus) {
        st.selected = id;
        st.selectedEdge = null;
        highlight();
        renderInspector();
        if (focus) focusOn(id);
        if (!root.cytoscape) render(false);
    }
    function selectEdge(id) {
        st.selectedEdge = id;
        highlight();
        renderInspector();
    }

    function pushHistory() {
        if (!st.caseId) return;
        st.history.push({ caseId: st.caseId, selected: st.selected, selectedEdge: st.selectedEdge, view: JSON.parse(JSON.stringify(view())), pan: cy ? cy.pan() : null, zoom: cy ? cy.zoom() : null });
        if (st.history.length > 50) st.history.shift();
    }
    function back() {
        var h = st.history.pop();
        if (!h) return;
        if (h.caseId !== st.caseId) { st.caseId = h.caseId; docRef.getElementById('impact-case').value = h.caseId; }
        st.views[h.caseId] = h.view;
        st.selected = h.selected;
        st.selectedEdge = h.selectedEdge;
        render(false);
        if (cy && h.pan) {
            if (reducedMotion()) cy.viewport({ zoom: h.zoom, pan: h.pan });
            else cy.animate({ zoom: h.zoom, pan: h.pan }, { duration: 260 });
        }
    }
    function fit() { if (cy) { if (reducedMotion()) cy.fit(undefined, 30); else cy.animate({ fit: { eles: cy.elements(), padding: 30 } }, { duration: 300 }); } }
    function showSecondary() {
        pushHistory();
        view().mainOnly = false;
        render(true);
    }
    function expandAll() {
        pushHistory();
        var g = graph();
        view().mainOnly = false;
        view().expanded = g.nodes.filter(function (n) { return G.detailCount(g, n.id) > 0; }).map(function (n) { return n.id; });
        view().collapsed = [];
        render(true);
    }
    function resetView() { pushHistory(); st.views[st.caseId] = defaultView(st.caseId); st.selected = null; st.selectedEdge = null; render(true); }
    function toggleDetails(id) {
        if (!G.detailCount(graph(), id)) return;
        pushHistory();
        var ex = view().expanded, i = ex.indexOf(id);
        if (i >= 0) ex.splice(i, 1); else ex.push(id);
        st.selected = id;
        render(false);
        focusOn(id);
    }
    function toggleCollapse(id) {
        pushHistory();
        var c = view().collapsed, i = c.indexOf(id);
        if (i >= 0) c.splice(i, 1); else c.push(id);
        st.selected = id;
        render(false);
    }

    function onKey(ev) {
        var g = graph();
        if (!g) return;
        var vis = shownGraph();
        var sub = { nodes: vis.nodes, edges: vis.edges };
        if (/^Arrow/.test(ev.key)) {
            ev.preventDefault();
            var next = G.step(sub, st.selected, ev.key);
            if (next && next !== st.selected) { pushHistory(); selectNode(next, true); }
            else if (next && !st.selected) selectNode(next, true);
        } else if (ev.key === 'Enter' && st.selected) { ev.preventDefault(); toggleDetails(st.selected); }
        else if (ev.key === 'Backspace') { ev.preventDefault(); back(); }
        else if (ev.key === 'f' || ev.key === 'F') { ev.preventDefault(); fit(); }
        else if (ev.key === 'Escape') { st.selected = null; st.selectedEdge = null; highlight(); renderInspector(); }
    }

    function drawMinimap() {
        var mini = docRef.getElementById('impact-minimap');
        if (!mini) return;
        mini.hidden = !st.minimap || !cy;
        if (mini.hidden) return;
        var ctx = mini.getContext('2d');
        ctx.clearRect(0, 0, mini.width, mini.height);
        var bb = cy.elements().boundingBox();
        if (!bb.w || !bb.h) return;
        var s = Math.min((mini.width - 8) / bb.w, (mini.height - 8) / bb.h);
        mini._map = { s: s, x1: bb.x1, y1: bb.y1 };
        ctx.fillStyle = 'rgba(10,12,14,0.9)';
        ctx.fillRect(0, 0, mini.width, mini.height);
        cy.nodes().forEach(function (n) {
            var p = n.position();
            ctx.fillStyle = n.data('color');
            ctx.fillRect(4 + (p.x - bb.x1) * s - 3, 4 + (p.y - bb.y1) * s - 2, 6, 4);
        });
        var ext = cy.extent();
        ctx.strokeStyle = '#00d1ff';
        ctx.lineWidth = 1;
        ctx.strokeRect(4 + (ext.x1 - bb.x1) * s, 4 + (ext.y1 - bb.y1) * s, ext.w * s, ext.h * s);
    }
    function onMinimapClick(ev) {
        var mini = ev.currentTarget, m = mini._map;
        if (!m || !cy) return;
        var r = mini.getBoundingClientRect();
        var x = (ev.clientX - r.left) * (mini.width / r.width), y = (ev.clientY - r.top) * (mini.height / r.height);
        var gx = (x - 4) / m.s + m.x1, gy = (y - 4) / m.s + m.y1;
        var z = cy.zoom();
        cy.pan({ x: cy.width() / 2 - gx * z, y: cy.height() / 2 - gy * z });
    }

    function sourceLinks(g, ids) {
        var wrap = el('div', 'impact-sources');
        (ids || []).forEach(function (sid) {
            var s = (g.sources || []).filter(function (x) { return x.id === sid; })[0];
            if (!s) { wrap.appendChild(el('span', 'world-note', sid)); return; }
            var a = el('a', '', (s.title || s.publisher || sid) + (s.date || s.publicationDate ? ' (' + (s.date || s.publicationDate) + ')' : ''));
            a.href = s.url || '#';
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            wrap.appendChild(a);
        });
        return wrap;
    }
    function dl(rows) {
        var d = el('dl', 'impact-dl');
        rows.forEach(function (r) {
            if (r[1] == null || r[1] === '') return;
            d.appendChild(el('dt', '', r[0]));
            d.appendChild(el('dd', '', String(r[1])));
        });
        return d;
    }
    function epBadge(ep) { return el('span', 'ep-badge ep-' + ep, G.EPISTEMIC[ep] || ep); }

    function renderInspector() {
        var insp = docRef.getElementById('impact-inspector');
        if (!insp) return;
        clear(insp);
        var g = graph();
        if (!g) return;
        var byId = {};
        g.nodes.forEach(function (n) { byId[n.id] = n; });
        if (st.selectedEdge) {
            var e = g.edges.filter(function (x) { return x.id === st.selectedEdge; })[0];
            if (!e) return;
            insp.appendChild(el('p', 'impact-kicker', 'Relationship'));
            insp.appendChild(epBadge(e.epistemic));
            insp.appendChild(el('h3', 'impact-title', (byId[e.from] || {}).label + ' → ' + (byId[e.to] || {}).label));
            insp.appendChild(dl([['Mechanism', e.mechanism], ['Direction', e.direction], ['Lag', e.lag], ['Evidence', e.evidence], ['Confidence', e.confidence], ['Alternative outcome', e.alternative], ['Invalidation', e.invalidation]]));
            if (e.sourceIds && e.sourceIds.length) insp.appendChild(sourceLinks(g, e.sourceIds));
            renderJournal(insp, g.id + '/' + e.id);
            return;
        }
        if (!st.selected || !byId[st.selected]) {
            insp.appendChild(el('h3', 'impact-title', g.title));
            insp.appendChild(el('p', '', 'Select a node for evidence. Secondary effects stay collapsed until expanded.'));
            return;
        }
        var n = byId[st.selected];
        insp.appendChild(el('p', 'impact-kicker', G.TYPES[n.type].label));
        insp.appendChild(epBadge(n.epistemic));
        insp.appendChild(el('h3', 'impact-title', n.label));
        if (n.summary) insp.appendChild(el('p', '', n.summary));
        var d = n.detail || {};
        insp.appendChild(dl(Object.keys(d).map(function (k) { return [k.replace(/([A-Z])/g, ' $1').replace(/^./, function (c) { return c.toUpperCase(); }), d[k]]; })));
        if (n.locator) insp.appendChild(el('p', 'world-note', 'Locator: ' + n.locator));
        if (n.sourceIds && n.sourceIds.length) insp.appendChild(sourceLinks(g, n.sourceIds));
        var actions = el('div', 'impact-actions');
        var count = G.detailCount(g, n.id);
        if (count) {
            var open = view().expanded.indexOf(n.id) >= 0;
            var b1 = el('button', 'world-btn', (open ? 'Hide ' : 'Show ') + count + ' indicators and exposures');
            b1.type = 'button';
            b1.addEventListener('click', function () { toggleDetails(n.id); });
            actions.appendChild(b1);
        }
        var adj = G.adjacency(g);
        if ((adj.out[n.id] || []).length) {
            var colOn = view().collapsed.indexOf(n.id) >= 0;
            var b2 = el('button', 'world-btn', colOn ? 'Expand branch' : 'Collapse branch');
            b2.type = 'button';
            b2.addEventListener('click', function () { toggleCollapse(n.id); });
            actions.appendChild(b2);
        }
        var b3 = el('button', 'world-btn', 'Focus');
        b3.type = 'button';
        b3.addEventListener('click', function () { focusOn(n.id); });
        actions.appendChild(b3);
        if (n.valuationLink) {
            var b4 = el('button', 'world-btn on', 'Preview in Valuation');
            b4.type = 'button';
            b4.id = 'impact-to-valuation';
            b4.addEventListener('click', function () {
                var link = Object.assign({ nodeId: n.id, nodeLabel: n.label, caseId: g.id, epistemic: n.epistemic }, n.valuationLink);
                Promise.resolve(root.switchTab && root.switchTab('valuation')).then(function () {
                    root.dispatchEvent(new CustomEvent('kutun-impact-valuation', { detail: link }));
                });
            });
            actions.appendChild(b4);
            insp.appendChild(el('p', 'world-note', 'Valuation link: ' + n.valuationLink.label + '. Previewing never changes the base scenario; applying creates a scenario copy.'));
        }
        insp.appendChild(actions);
        var rel = el('div', 'impact-rel');
        function list(title, edges, other) {
            if (!edges.length) return;
            rel.appendChild(el('h4', '', title));
            edges.forEach(function (e) {
                var b = el('button', 'world-item', (byId[e[other]] || {}).label || e[other]);
                b.type = 'button';
                b.appendChild(el('small', '', (e.mechanism || '').slice(0, 140)));
                b.addEventListener('click', function () { pushHistory(); selectEdge(e.id); });
                rel.appendChild(b);
            });
        }
        list('Caused by', g.edges.filter(function (e) { return e.to === n.id; }), 'from');
        list('Leads to', g.edges.filter(function (e) { return e.from === n.id; }), 'to');
        insp.appendChild(rel);
    }

    function renderJournal(parent, key) {
        var box = el('div', 'impact-journal');
        box.appendChild(el('h4', '', 'Dated observations'));
        var j = loadJournal();
        var items = j[key] || [];
        if (!items.length) box.appendChild(el('p', 'world-note', 'No observations yet. Observations are stored only in this browser.'));
        items.slice().reverse().forEach(function (it) {
            var p = el('p', '', it.date + ' — ' + it.text);
            box.appendChild(p);
        });
        var form = el('form', 'impact-journal-form');
        var date = el('input', 'thesis-field');
        date.type = 'date';
        date.value = new Date().toISOString().slice(0, 10);
        date.setAttribute('aria-label', 'Observation date');
        var text = el('input', 'thesis-field');
        text.type = 'text';
        text.placeholder = 'What did you observe?';
        text.setAttribute('aria-label', 'Observation');
        var add = el('button', 'world-btn', 'Add');
        add.type = 'submit';
        form.appendChild(date);
        form.appendChild(text);
        form.appendChild(add);
        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (!text.value.trim()) return;
            var all = loadJournal();
            (all[key] = all[key] || []).push({ date: date.value, text: text.value.trim(), recorded: new Date().toISOString() });
            saveJournal(all);
            renderInspector();
        });
        box.appendChild(form);
        parent.appendChild(box);
    }

    function mount(doc) {
        docRef = doc;
        if (!G || !doc.getElementById('world-mode-impact')) return;
        mountChrome();
    }

    root.KutunImpactMap = { mount: mount, setMode: setMode, _state: function () { return st; }, _cy: function () { return cy; } };
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () { mount(document); });
    }
})(typeof window !== 'undefined' ? window : globalThis);
