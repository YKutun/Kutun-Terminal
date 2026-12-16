// Stage 4A — world/impact-graph.js: graph building, epistemic labels, collapse/expand, paths, valuation links.
// Run: node tests/test_impact_graph.js
'use strict';

const path = require('path');
const G = require(path.join(__dirname, '..', 'world', 'impact-graph.js'));
const ai = require(path.join(__dirname, '..', 'world', 'ai-infra-case.json'));
const tenaz = require(path.join(__dirname, '..', 'world', 'tenaz-gas-case.json'));

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function section(name) { console.log('\n── ' + name + ' ──'); }

section('vocabulary');
{
    assert('ten node types', Object.keys(G.TYPES).length === 10);
    ['sourced', 'forecast', 'hypothesis', 'unknown'].forEach(function (k) { assert('epistemic label ' + k + ' exists', !!G.EPISTEMIC[k]); });
}

section('AI infrastructure case');
{
    const g = G.fromAiCase(ai);
    const v = G.validate(g);
    assert('graph validates', v.ok);
    if (!v.ok) v.errors.slice(0, 5).forEach(function (e) { console.error('     ' + e); });
    assert('graph is built from the case (more than 20 nodes)', g.nodes.length > 20);
    assert('every edge carries a mechanism', g.edges.every(function (e) { return typeof e.mechanism === 'string'; }));
    assert('the valuation node is labelled unknown (no sourced price)', g.nodes.some(function (n) { return n.type === 'valuation' && n.epistemic === 'unknown'; }));
    const vis = G.visibleGraph(g, {});
    assert('indicators and instruments start hidden', vis.nodes.length < g.nodes.length && vis.nodes.every(function (n) { return !n.isDetail; }));
    const parent = g.nodes.find(function (n) { return G.detailCount(g, n.id) > 0; });
    const exp = G.visibleGraph(g, { expanded: [parent.id] });
    assert('expanding a node shows its detail nodes', exp.nodes.length === vis.nodes.length + G.detailCount(g, parent.id));
    assert('visible edges only join visible nodes', vis.edges.every(function (e) { return !vis.hidden[e.from] && !vis.hidden[e.to]; }));
    const allDetailParents = g.nodes.filter(function (n) { return G.detailCount(g, n.id) > 0; }).map(function (n) { return n.id; });
    assert('expand all shows every node', G.visibleGraph(g, { expanded: g.nodes.map(function (n) { return n.id; }) }).nodes.length === g.nodes.length && allDetailParents.length > 0);
}

section('European gas and Tenaz case');
{
    const g = G.fromImpactCase(tenaz);
    assert('graph validates', G.validate(g).ok);
    assert('17 nodes and 17 edges', g.nodes.length === 17 && g.edges.length === 17);
    assert('every edge has mechanism, direction, lag, confidence and invalidation', g.edges.every(function (e) { return e.mechanism && e.direction && e.lag && e.confidence && e.invalidation; }));
    assert('sourced nodes cite a source id', g.nodes.filter(function (n) { return n.epistemic === 'sourced'; }).every(function (n) { return n.sourceIds.length > 0; }));
    assert('all four epistemic labels are used', ['sourced', 'forecast', 'hypothesis', 'unknown'].every(function (k) { return g.nodes.some(function (n) { return n.epistemic === k; }) || g.edges.some(function (e) { return e.epistemic === k; }); }));
    const links = G.valuationLinks(g);
    assert('valuation links point to model drivers', links.length >= 3 && links.every(function (l) { return l.driver && l.nodeId; }));
    assert('valuation shocks are labelled hypotheses, not sourced facts', links.filter(function (l) { return l.magnitude; }).every(function (l) { return l.epistemic === 'hypothesis'; }));
    const roots = g.nodes.filter(function (n) { return !g.edges.some(function (e) { return e.to === n.id; }); }).map(function (n) { return n.id; });
    const root = { id: roots[0] };
    assert('collapsing one root keeps nodes still reachable from other roots', G.visibleGraph(g, { collapsed: [roots[0]] }).nodes.length === g.nodes.length);
    const col = G.visibleGraph(g, { collapsed: roots });
    assert('collapsing every root leaves only the roots', col.nodes.length === roots.length);
    const mid = g.edges[0].to;
    const p = G.pathThrough(g, mid);
    assert('path highlight includes upstream and downstream nodes', p.nodes.indexOf(mid) >= 0 && p.upstream.length > 0 && p.edges.length > 0);
    assert('arrow right steps to a child', G.step(g, g.edges[0].from, 'ArrowRight') !== g.edges[0].from);
    assert('arrow left from a root stays put', G.step(g, root.id, 'ArrowLeft') === root.id);
}

section('validation catches bad graphs');
{
    const bad = G.fromImpactCase({ id: 'x', nodes: [{ id: 'a', type: 'nope', epistemic: 'sourced' }, { id: 'a', type: 'event' }], edges: [{ id: 'e', from: 'a', to: 'z', epistemic: 'sourced' }] });
    const v = G.validate(bad);
    assert('duplicate ids, unknown types, missing labels and dangling edges are reported', !v.ok && v.errors.length >= 4);
    const cyc = G.fromImpactCase({ id: 'c', nodes: [{ id: 'a', type: 'event', epistemic: 'sourced' }, { id: 'b', type: 'event', epistemic: 'sourced' }], edges: [{ id: '1', from: 'a', to: 'b', epistemic: 'sourced' }, { id: '2', from: 'b', to: 'a', epistemic: 'sourced' }] });
    assert('parent cycles are broken', cyc.nodes.some(function (n) { return !n.parent; }));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
