/* Kutun Impact Map graph model. Pure functions, no DOM. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunImpactGraph = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var TYPES = {
        geopolitical: { label: 'Geopolitical event', color: '#ff7a59', rank: 0 },
        economic: { label: 'Economic development', color: '#ffb800', rank: 1 },
        commodity: { label: 'Commodity price', color: '#f2d24b', rank: 2 },
        industry: { label: 'Industry impact', color: '#00d1ff', rank: 3 },
        company: { label: 'Company exposure', color: '#7fd1ae', rank: 4 },
        operating: { label: 'Operating metric', color: '#9fb8ff', rank: 5 },
        financial: { label: 'Financial metric', color: '#c6a0ff', rank: 6 },
        valuation: { label: 'Valuation assumption', color: '#ffffff', rank: 7 },
        outcome: { label: 'Investment outcome', color: '#5dff8a', rank: 8 },
        counter: { label: 'Counterargument', color: '#ff4c4c', rank: 9 }
    };
    var EPISTEMIC = {
        sourced: 'Sourced observation',
        forecast: 'Forecast or guidance',
        hypothesis: 'Personal hypothesis',
        unknown: 'Unknown'
    };

    function epistemicOfIndicator(kind) {
        if (kind === 'observed' || kind === 'company-reported') return 'sourced';
        if (kind === 'forecast' || kind === 'guidance' || kind === 'plan') return 'forecast';
        if (kind === 'unavailable') return 'unknown';
        return 'hypothesis';
    }
    function shorten(text, n) {
        text = String(text || '');
        return text.length > n ? text.slice(0, n - 1).trim() + '…' : text;
    }

    // Build the AI infrastructure case graph from the research-case JSON without inventing relationships.
    function fromAiCase(c) {
        var nodes = [], edges = [], ids = {};
        function add(n) { if (!ids[n.id]) { ids[n.id] = true; nodes.push(n); } }
        var sc = c.scenario || {};
        add({ id: 'ai-case', type: 'economic', epistemic: 'sourced', label: shorten(sc.title || c.title, 70),
            summary: sc.whatChanged || '', detail: { mechanism: sc.mechanism, question: c.question, horizon: c.horizon }, sourceIds: [] });
        (c.nodes || []).forEach(function (n) {
            add({ id: n.id, type: 'industry', epistemic: 'sourced', label: n.name, summary: n.note || '', detail: { layer: n.layer }, sourceIds: [] });
        });
        var targets = {};
        (c.links || []).forEach(function (l) { targets[l.toId] = true; });
        (c.nodes || []).forEach(function (n) {
            if (!targets[n.id]) edges.push({ id: 'ai-root-' + n.id, from: 'ai-case', to: n.id, epistemic: 'sourced',
                mechanism: 'Part of the case question: ' + (n.note ? shorten(n.note, 120) : n.name), direction: 'context', lag: '', evidence: '', confidence: '', alternative: '', invalidation: '' });
        });
        (c.decisions || []).forEach(function (d) {
            add({ id: d.id, type: 'geopolitical', epistemic: 'sourced', label: shorten(d.title, 60), summary: d.mechanism || '',
                detail: { actor: d.actor, status: d.status, timing: d.timing, signals: d.signals, constraints: d.constraints }, sourceIds: [] });
            var text = (d.actor + ' ' + d.title).toUpperCase();
            var target = text.indexOf('ERCOT') >= 0 ? 'node-ercot' : text.indexOf('PJM') >= 0 ? 'node-pjm' : 'ai-case';
            if (ids[target]) edges.push({ id: 'ai-dec-' + d.id, from: d.id, to: target, epistemic: 'sourced', mechanism: d.mechanism || '',
                direction: 'constrains', lag: d.timing || '', evidence: d.status || '', confidence: '', alternative: d.responses || '', invalidation: '' });
        });
        (c.links || []).forEach(function (l) {
            if (!ids[l.fromId] || !ids[l.toId]) return;
            edges.push({ id: l.id, from: l.fromId, to: l.toId, epistemic: l.kind === 'causal' ? 'hypothesis' : 'sourced',
                mechanism: l.mechanism || '', direction: l.direction || '', lag: l.timing || '',
                evidence: [].concat(l.supportingEvidence || []).join(' '), confidence: l.kind === 'causal' ? 'Causal hypothesis' : 'Documented structural relationship',
                alternative: [].concat(l.counterevidence || []).join(' '), invalidation: l.invalidation || '', sourceIds: l.sourceIds || [], outcomeIds: l.outcomeIds || [] });
        });
        (sc.outcomes || []).forEach(function (o) {
            add({ id: o.id, type: 'outcome', epistemic: 'hypothesis', label: o.label, summary: o.summary || '',
                detail: { assumptions: [].concat(o.assumptions || []).join(' '), invalidation: o.invalidation }, sourceIds: [] });
        });
        var outEdgeSeen = {};
        (c.links || []).forEach(function (l) {
            [].concat(l.outcomeIds || [], l.alsoOutcomeId ? [l.alsoOutcomeId] : []).forEach(function (oid) {
                var key = l.toId + '>' + oid;
                if (!ids[oid] || !ids[l.toId] || outEdgeSeen[key]) return;
                outEdgeSeen[key] = true;
                edges.push({ id: 'ai-out-' + l.id + '-' + oid, from: l.toId, to: oid, epistemic: 'hypothesis', mechanism: 'Via ' + l.id + ': ' + shorten(l.mechanism, 140),
                    direction: l.direction || '', lag: l.timing || '', evidence: '', confidence: 'Scenario mapping', alternative: '', invalidation: '' });
            });
        });
        var geoTarget = { 'ERCOT': 'node-ercot', 'PJM': 'node-pjm' };
        var instrumentsBySource = {};
        (c.instruments || []).forEach(function (ins) {
            var text = ((ins.exposure || '') + ' ' + (ins.name || '')).toLowerCase();
            var parent = /equipment|turbine|electrical|transformer|cable/.test(text) ? 'node-equip'
                : /utility|grid|transmission|generation|power/.test(text) ? 'node-pjm' : 'node-dom';
            if (!ids[parent]) parent = 'ai-case';
            add({ id: ins.id, type: 'company', epistemic: 'sourced', label: ins.name + ' (' + ins.ticker + ')', summary: ins.exposure || '', parent: parent, isDetail: true,
                detail: { scenarioEffect: ins.scenarioEffect, captureRisk: ins.captureRisk, valuation: ins.valuation, dataDate: ins.dataDate }, sourceIds: ins.sourceIds || [] });
            edges.push({ id: 'ai-exp-' + ins.id, from: parent, to: ins.id, epistemic: 'sourced', mechanism: ins.scenarioEffect || '', direction: 'exposure',
                lag: '', evidence: ins.dataDate || '', confidence: '', alternative: ins.captureRisk || '', invalidation: ins.valuationNote ? ins.valuationNote.invalidation : '' });
            (ins.sourceIds || []).forEach(function (s) { if (!instrumentsBySource[s]) instrumentsBySource[s] = ins.id; });
        });
        (c.indicators || []).forEach(function (ind) {
            var parent = geoTarget[ind.geography] || null;
            (c.instruments || []).forEach(function (ins) {
                if (!parent && ind.id.indexOf('-' + ins.id.replace(/^ins-/, '') + '-') >= 0) parent = ins.id;
            });
            if (!parent) (ind.sourceIds || []).forEach(function (s) { if (!parent && instrumentsBySource[s]) parent = instrumentsBySource[s]; });
            if (!parent) parent = 'ai-case';
            var financial = /\$|dollar|usd|billion|capex|capital/i.test((ind.units || '') + ' ' + ind.name);
            add({ id: ind.id, type: financial ? 'financial' : 'operating', epistemic: epistemicOfIndicator(ind.kind), label: shorten(ind.name, 60),
                summary: (ind.value == null ? 'Unavailable' : ind.value + (ind.units ? ' ' + ind.units : '')) + (ind.period ? ' (' + ind.period + ')' : ''), parent: parent, isDetail: true,
                detail: { kind: ind.kind, geography: ind.geography, note: ind.note }, sourceIds: ind.sourceIds || [] });
            edges.push({ id: 'ai-ind-' + ind.id, from: parent, to: ind.id, epistemic: epistemicOfIndicator(ind.kind), mechanism: 'Indicator for this node', direction: 'measures',
                lag: ind.period || '', evidence: ind.note || '', confidence: ind.kind, alternative: '', invalidation: '' });
        });
        (sc.counterarguments || []).forEach(function (text, i) {
            var id = 'ai-counter-' + i;
            add({ id: id, type: 'counter', epistemic: 'hypothesis', label: shorten(text, 70), summary: text, sourceIds: [] });
            edges.push({ id: 'ai-ce-' + i, from: id, to: 'ai-case', epistemic: 'hypothesis', mechanism: text, direction: 'challenges', lag: '', evidence: '', confidence: '', alternative: '', invalidation: '' });
        });
        var ch = c.challenge || {};
        if (ch.weakest) {
            add({ id: 'ai-weakest', type: 'counter', epistemic: 'unknown', label: 'Weakest link: ' + shorten(ch.weakest, 60), summary: ch.weakest, sourceIds: [] });
            edges.push({ id: 'ai-we', from: 'ai-weakest', to: ids['node-equip'] ? 'node-equip' : 'ai-case', epistemic: 'unknown', mechanism: ch.weakest, direction: 'challenges', lag: '', evidence: '', confidence: '', alternative: ch.competing || '', invalidation: '' });
        }
        add({ id: 'ai-valuation', type: 'valuation', epistemic: 'unknown', label: 'Valuation not assigned', summary: 'No sourced price or multiple was retrieved for any instrument in this case.', sourceIds: [] });
        edges.push({ id: 'ai-val', from: 'out-bind', to: 'ai-valuation', epistemic: 'unknown', mechanism: 'Any valuation needs a sourced price and denominator.', direction: '', lag: '', evidence: '', confidence: '', alternative: '', invalidation: '' });
        return finish({ id: c.id, title: c.title, label: c.label, cutoff: c.cutoffUtc, sources: c.sources || [], nodes: nodes, edges: edges.filter(function (e) { return ids[e.from] && ids[e.to]; }) });
    }

    function fromImpactCase(c) {
        return finish({ id: c.id, title: c.title, label: c.label, cutoff: c.cutoff, note: c.note, sources: c.sources || [],
            nodes: (c.nodes || []).map(function (n) { var o = Object.assign({ sourceIds: [] }, n); return o; }),
            edges: (c.edges || []).map(function (e) { return Object.assign({}, e); }) });
    }

    // Each node gets a tree parent for collapsing: explicit parent, else the first incoming edge source.
    function finish(g) {
        var byId = {};
        g.nodes.forEach(function (n) { byId[n.id] = n; });
        g.edges.forEach(function (e) {
            var t = byId[e.to];
            if (t && t.parent == null && byId[e.from] && e.from !== e.to) t.parent = e.from;
        });
        g.nodes.forEach(function (n) { n.children = []; });
        g.nodes.forEach(function (n) { if (n.parent && byId[n.parent]) byId[n.parent].children.push(n.id); });
        // break parent cycles
        g.nodes.forEach(function (n) {
            var seen = {}, cur = n;
            while (cur && cur.parent) {
                if (seen[cur.id]) { cur.parent = null; break; }
                seen[cur.id] = true;
                cur = byId[cur.parent];
            }
        });
        return g;
    }

    function validate(g) {
        var errors = [], ids = {};
        g.nodes.forEach(function (n) {
            if (ids[n.id]) errors.push('Duplicate node ' + n.id);
            ids[n.id] = true;
            if (!TYPES[n.type]) errors.push('Unknown node type ' + n.type + ' on ' + n.id);
            if (!EPISTEMIC[n.epistemic]) errors.push('Missing epistemic label on ' + n.id);
        });
        var eids = {};
        g.edges.forEach(function (e) {
            if (eids[e.id]) errors.push('Duplicate edge ' + e.id);
            eids[e.id] = true;
            if (!ids[e.from] || !ids[e.to]) errors.push('Edge ' + e.id + ' references a missing node');
            if (!EPISTEMIC[e.epistemic]) errors.push('Missing epistemic label on edge ' + e.id);
        });
        return { ok: errors.length === 0, errors: errors };
    }

    // Detail nodes (indicators, instruments) start hidden behind their parent.
    function detailCount(g, id) {
        return g.nodes.filter(function (n) { return n.isDetail && n.parent === id; }).length;
    }

    // view = { collapsed: [ids], expanded: [ids] }.
    // A collapsed node hides whatever is no longer reachable from a root without passing through it.
    // A detail node is visible only when its parent is expanded and visible.
    function hiddenSet(g, view) {
        view = view || {};
        var col = {}, exp = {}, byId = {};
        (view.collapsed || []).forEach(function (id) { col[id] = true; });
        (view.expanded || []).forEach(function (id) { exp[id] = true; });
        g.nodes.forEach(function (n) { byId[n.id] = n; });
        function detailHidden(n) {
            var cur = n;
            while (cur && cur.isDetail) {
                if (!exp[cur.parent]) return true;
                cur = byId[cur.parent];
            }
            return false;
        }
        var base = {};
        g.nodes.forEach(function (n) { if (detailHidden(n)) base[n.id] = true; });
        var inc = {}, out = {};
        g.nodes.forEach(function (n) { inc[n.id] = 0; out[n.id] = []; });
        g.edges.forEach(function (e) {
            if (base[e.from] || base[e.to]) return;
            inc[e.to] += 1;
            out[e.from].push(e.to);
        });
        var reach = {}, stack = g.nodes.filter(function (n) { return !base[n.id] && inc[n.id] === 0; }).map(function (n) { return n.id; });
        stack.forEach(function (id) { reach[id] = true; });
        while (stack.length) {
            var cur = stack.pop();
            if (col[cur]) continue;
            out[cur].forEach(function (t) { if (!reach[t]) { reach[t] = true; stack.push(t); } });
        }
        var hidden = {};
        g.nodes.forEach(function (n) {
            if (base[n.id]) hidden[n.id] = true;
            else if (!reach[n.id] && Object.keys(col).length) hidden[n.id] = true;
        });
        return hidden;
    }

    function visibleGraph(g, view) {
        var hidden = hiddenSet(g, view);
        var nodes = g.nodes.filter(function (n) { return !hidden[n.id]; });
        var edges = g.edges.filter(function (e) { return !hidden[e.from] && !hidden[e.to]; });
        return { nodes: nodes, edges: edges, hidden: hidden };
    }

    function adjacency(g) {
        var out = {}, inc = {};
        g.nodes.forEach(function (n) { out[n.id] = []; inc[n.id] = []; });
        g.edges.forEach(function (e) {
            if (out[e.from]) out[e.from].push(e.to);
            if (inc[e.to]) inc[e.to].push(e.from);
        });
        return { out: out, inc: inc };
    }

    // Selected-path highlight: everything upstream and downstream of a node, with the edges between them.
    function pathThrough(g, nodeId) {
        var adj = adjacency(g);
        function walk(start, next) {
            var seen = {}, stack = [start];
            while (stack.length) {
                var cur = stack.pop();
                (next[cur] || []).forEach(function (n) { if (!seen[n]) { seen[n] = true; stack.push(n); } });
            }
            return seen;
        }
        var up = walk(nodeId, adj.inc), down = walk(nodeId, adj.out);
        var nodes = {};
        nodes[nodeId] = true;
        Object.keys(up).forEach(function (k) { nodes[k] = true; });
        Object.keys(down).forEach(function (k) { nodes[k] = true; });
        var edges = g.edges.filter(function (e) {
            return (up[e.from] || e.from === nodeId) && (up[e.to] || e.to === nodeId) || (down[e.to] || e.to === nodeId) && (down[e.from] || e.from === nodeId);
        }).map(function (e) { return e.id; });
        return { nodes: Object.keys(nodes), edges: edges, upstream: Object.keys(up), downstream: Object.keys(down) };
    }

    // Keyboard stepping on the visible graph: right = first child, left = first parent, up/down = siblings.
    function step(g, current, key) {
        var adj = adjacency(g);
        if (!current) return g.nodes.length ? g.nodes[0].id : null;
        if (key === 'ArrowRight') return (adj.out[current] || [])[0] || current;
        if (key === 'ArrowLeft') return (adj.inc[current] || [])[0] || current;
        if (key === 'ArrowUp' || key === 'ArrowDown') {
            var parent = (adj.inc[current] || [])[0];
            var sibs = parent ? adj.out[parent] : g.nodes.filter(function (n) { return !(adj.inc[n.id] || []).length; }).map(function (n) { return n.id; });
            var i = sibs.indexOf(current);
            if (i < 0) return current;
            var j = key === 'ArrowDown' ? Math.min(sibs.length - 1, i + 1) : Math.max(0, i - 1);
            return sibs[j];
        }
        return current;
    }

    function valuationLinks(g) {
        return g.nodes.filter(function (n) { return n.valuationLink; }).map(function (n) {
            return Object.assign({ nodeId: n.id, nodeLabel: n.label, epistemic: n.epistemic }, n.valuationLink);
        });
    }

    return {
        TYPES: TYPES, EPISTEMIC: EPISTEMIC,
        fromAiCase: fromAiCase, fromImpactCase: fromImpactCase, validate: validate,
        detailCount: detailCount, hiddenSet: hiddenSet, visibleGraph: visibleGraph,
        pathThrough: pathThrough, step: step, valuationLinks: valuationLinks, adjacency: adjacency
    };
});
