// Stage 3B1 demo model. Fictional scenarios only.
// Geography, entities, relationships and scenarios are separate records.
// This module does not read or write thesis storage or market datasets.
(function (root) {
    'use strict';

    var LAYERS = [
        { id: 'demand', label: 'Demand regions' },
        { id: 'power', label: 'Power regions' },
        { id: 'equipment', label: 'Equipment regions' },
        { id: 'fuel', label: 'Fuel regions' }
    ];

    var NODES = [
        { id: 'node-nova', name: 'Northern Virginia demand region', layer: 'demand', lat: 39.04, lon: -77.49, monitored: true, note: 'Illustrative region. Not a facility and not an asset.' },
        { id: 'node-dfw', name: 'North Texas demand region', layer: 'demand', lat: 32.78, lon: -96.8, monitored: true, note: 'Illustrative region. Not a facility and not an asset.' },
        { id: 'node-se', name: 'US Southeast load region', layer: 'demand', lat: 33.75, lon: -84.39, monitored: true, note: 'Illustrative region. Not a facility and not an asset.' },
        { id: 'node-ercot', name: 'ERCOT interconnection region', layer: 'power', lat: 31.2, lon: -99.3, monitored: true, note: 'Illustrative grid region. Not a named plant.' },
        { id: 'node-pnw', name: 'Pacific Northwest power region', layer: 'power', lat: 45.52, lon: -122.68, monitored: true, note: 'Illustrative region. Not a named dam or plant.' },
        { id: 'node-quebec', name: 'Eastern Canada power region', layer: 'power', lat: 46.81, lon: -71.21, monitored: true, note: 'Illustrative region. Not a named plant.' },
        { id: 'node-midwest', name: 'Midwest equipment region', layer: 'equipment', lat: 41.88, lon: -87.63, monitored: true, note: 'Illustrative supply region. Not a factory.' },
        { id: 'node-gulf', name: 'US Gulf Coast gas-export region', layer: 'fuel', lat: 29.3, lon: -94.8, monitored: true, note: 'Illustrative region. Not a named terminal.' },
        { id: 'node-alberta', name: 'Western Canada gas region', layer: 'fuel', lat: 53.55, lon: -113.49, monitored: true, note: 'Illustrative region. Not a named field.' },
        { id: 'node-nweu', name: 'Northwest Europe gas-demand region', layer: 'fuel', lat: 51.92, lon: 4.48, monitored: true, note: 'Selected global connection. Illustrative region, not a terminal.' }
    ];

    function link(fields) {
        return {
            supportingEvidence: 'No source is loaded.',
            counterevidence: 'No counter-source is loaded.',
            invalidation: 'The link is invalid in this demo if the stated assumption is dropped.',
            assumptions: 'Demonstration assumption only.',
            affected: [],
            direction: 'unspecified',
            timing: 'One week to one year (demo horizon, not a forecast).',
            outcomeIds: [],
            dependencyId: null,
            alsoScenarioId: null,
            kind: 'causal',
            fromId: null,
            toId: null,
            scenarioId: null,
            mechanism: '',
            id: fields.id
        };
    }

    var LINKS = [
        Object.assign(link({ id: 'rel-s-dfw-ercot' }), {
            kind: 'structural', scenarioId: 'sc-ai', fromId: 'node-dfw', toId: 'node-ercot', dependencyId: 'dep-demand-power',
            mechanism: 'In this demo the North Texas demand region is drawn as sitting in the ERCOT region. That is a structural placement, not a causal claim.',
            affected: ['power generators', 'data-center demand'], direction: 'geographic placement',
            assumptions: 'The demo treats North Texas load as inside the ERCOT drawing.'
        }),
        Object.assign(link({ id: 'rel-s-midwest-nova' }), {
            kind: 'structural', scenarioId: 'sc-ai', fromId: 'node-midwest', toId: 'node-nova', dependencyId: 'dep-equipment',
            mechanism: 'The demo draws an equipment region as a supplier geography for the Northern Virginia demand region.',
            affected: ['electrical equipment'], direction: 'supply geography',
            assumptions: 'No factory, order book or lead time is loaded.'
        }),
        Object.assign(link({ id: 'rel-s-quebec-nova' }), {
            kind: 'structural', scenarioId: 'sc-grid', fromId: 'node-quebec', toId: 'node-nova', dependencyId: 'dep-demand-power',
            mechanism: 'The demo draws an eastern Canadian power region as a neighbouring supply geography. It does not assert a measured export flow.',
            affected: ['power generators'], direction: 'neighbouring geography'
        }),
        Object.assign(link({ id: 'rel-s-gulf-ercot' }), {
            kind: 'structural', scenarioId: 'sc-lng', fromId: 'node-gulf', toId: 'node-ercot', dependencyId: 'dep-fuel-power',
            mechanism: 'The demo places Gulf Coast gas geography next to ERCOT as a possible fuel input. It is not a pipeline map.',
            affected: ['gas suppliers', 'power generators'], direction: 'fuel geography'
        }),
        Object.assign(link({ id: 'rel-s-alberta-gulf' }), {
            kind: 'structural', scenarioId: 'sc-lng', fromId: 'node-alberta', toId: 'node-gulf', dependencyId: 'dep-fuel-power',
            mechanism: 'Western Canada gas geography is linked to the Gulf export region as a demo supply geography.',
            affected: ['gas suppliers'], direction: 'supply geography'
        }),
        Object.assign(link({ id: 'rel-s-gulf-nweu' }), {
            kind: 'structural', scenarioId: 'sc-lng', fromId: 'node-gulf', toId: 'node-nweu', dependencyId: 'dep-fuel-power',
            mechanism: 'A selected global connection in the demo: Gulf export geography to Northwest European gas demand. Not a measured voyage.',
            affected: ['gas suppliers'], direction: 'selected global connection'
        }),
        Object.assign(link({ id: 'rel-c-ai-load' }), {
            kind: 'causal', scenarioId: 'sc-ai', fromId: 'node-nova', toId: 'node-ercot', dependencyId: 'dep-demand-power',
            outcomeIds: ['out-ai-proceeds'], alsoScenarioId: 'sc-grid',
            mechanism: 'If the demo demand case proceeds, added server load is assumed to raise electricity demand in the drawn power regions.',
            affected: ['data-center demand', 'power generators'], direction: 'demand to power',
            assumptions: 'Efficiency gains do not fully offset the extra load in this branch.',
            invalidation: 'Invalid in the deferred-demand branch, and if efficiency is assumed to offset the load.'
        }),
        Object.assign(link({ id: 'rel-c-ai-equip' }), {
            kind: 'causal', scenarioId: 'sc-ai', fromId: 'node-dfw', toId: 'node-midwest', dependencyId: 'dep-equipment',
            outcomeIds: ['out-ai-proceeds'], alsoScenarioId: 'sc-grid',
            mechanism: 'Proceeding demand is assumed to increase orders for grid equipment from the Midwest region.',
            affected: ['electrical equipment'], direction: 'demand to equipment',
            assumptions: 'Equipment can be ordered; availability is a separate scenario.'
        }),
        Object.assign(link({ id: 'rel-c-ai-pause' }), {
            kind: 'causal', scenarioId: 'sc-ai', fromId: 'node-nova', toId: 'node-midwest', dependencyId: 'dep-equipment',
            outcomeIds: ['out-ai-deferred'],
            mechanism: 'In the deferred branch, equipment orders are assumed to wait. The load-to-power path is not active.',
            affected: ['electrical equipment', 'data-center demand'], direction: 'demand pauses equipment',
            assumptions: 'Deferral is a planning choice in the demo, not an observed delay.'
        }),
        Object.assign(link({ id: 'rel-c-queue' }), {
            kind: 'causal', scenarioId: 'sc-grid', fromId: 'node-ercot', toId: 'node-dfw', dependencyId: 'dep-demand-power',
            outcomeIds: ['out-grid-binds'], alsoScenarioId: 'sc-ai',
            mechanism: 'If connection capacity binds, new demand in North Texas cannot be connected on the demo timetable.',
            affected: ['data-center demand', 'power generators'], direction: 'grid constraint to demand',
            assumptions: 'The queue does not clear inside the demo horizon.',
            invalidation: 'Drops out in the branch where the queue clears.'
        }),
        Object.assign(link({ id: 'rel-c-equip-delay' }), {
            kind: 'causal', scenarioId: 'sc-grid', fromId: 'node-midwest', toId: 'node-nova', dependencyId: 'dep-equipment',
            outcomeIds: ['out-grid-binds'], alsoScenarioId: 'sc-ai',
            mechanism: 'If equipment is scarce, Northern Virginia deployment in the demo waits on that equipment.',
            affected: ['electrical equipment', 'data-center demand'], direction: 'equipment scarcity to demand'
        }),
        Object.assign(link({ id: 'rel-f-grid-ai' }), {
            kind: 'feedback', scenarioId: 'sc-grid', fromId: 'node-midwest', toId: 'node-nova', dependencyId: 'dep-equipment',
            outcomeIds: ['out-grid-binds'], alsoScenarioId: 'sc-ai',
            mechanism: 'Reinforcing demo loop: a binding equipment constraint feeds back into the demand scenario and slows that branch.',
            affected: ['electrical equipment', 'data-center demand'], direction: 'feedback into AI demand scenario',
            assumptions: 'The loop exists only while the binding branch is selected.'
        }),
        Object.assign(link({ id: 'rel-c-queue-clear' }), {
            kind: 'causal', scenarioId: 'sc-grid', fromId: 'node-ercot', toId: 'node-dfw', dependencyId: 'dep-demand-power',
            outcomeIds: ['out-grid-clears'],
            mechanism: 'In the clearing branch, connection delay is assumed not to bind. Scarcity paths are inactive.',
            affected: ['power generators', 'data-center demand'], direction: 'constraint inactive'
        }),
        Object.assign(link({ id: 'rel-c-lng-fuel' }), {
            kind: 'causal', scenarioId: 'sc-lng', fromId: 'node-gulf', toId: 'node-ercot', dependencyId: 'dep-fuel-power',
            outcomeIds: ['out-lng-persists'], alsoScenarioId: 'sc-grid',
            mechanism: 'A fictional lasting disruption is assumed to change fuel economics for gas-fired power in the ERCOT drawing. No price is stated.',
            affected: ['gas suppliers', 'power generators'], direction: 'fuel disruption to power',
            assumptions: 'Gas-fired generation is the relevant marginal fuel in this branch only.',
            invalidation: 'Inactive if the demo supply resumes, or if gas is not the relevant fuel.'
        }),
        Object.assign(link({ id: 'rel-c-lng-eu' }), {
            kind: 'causal', scenarioId: 'sc-lng', fromId: 'node-gulf', toId: 'node-nweu', dependencyId: 'dep-fuel-power',
            outcomeIds: ['out-lng-persists'],
            mechanism: 'The same fictional disruption is drawn through to Northwest European gas demand. This is a selected global connection, not a cargo record.',
            affected: ['gas suppliers'], direction: 'export region to European demand region'
        }),
        Object.assign(link({ id: 'rel-f-fuel-grid' }), {
            kind: 'feedback', scenarioId: 'sc-lng', fromId: 'node-gulf', toId: 'node-ercot', dependencyId: 'dep-fuel-power',
            outcomeIds: ['out-lng-persists'], alsoScenarioId: 'sc-grid',
            mechanism: 'Reinforcing demo loop: dearer regional fuel feeds back into the grid scenario as a tighter operating constraint.',
            affected: ['gas suppliers', 'power generators'], direction: 'feedback into grid scenario'
        }),
        Object.assign(link({ id: 'rel-c-lng-resume' }), {
            kind: 'causal', scenarioId: 'sc-lng', fromId: 'node-alberta', toId: 'node-gulf', dependencyId: 'dep-fuel-power',
            outcomeIds: ['out-lng-resumes'],
            mechanism: 'In the resume branch the disruption path is off. Western Canada supply geography remains, without a fuel-cost claim.',
            affected: ['gas suppliers'], direction: 'disruption inactive'
        })
    ];

    var NOT_ASSESSED = 'Not assessed';

    function marketBlock(evidenceNeeded, differing) {
        return {
            evidenceStatus: NOT_ASSESSED,
            evidenceNeeded: evidenceNeeded,
            expectation: NOT_ASSESSED,
            differingOutcome: differing,
            businessImpact: 'Illustrative industry classes only. This is not an asset view.',
            assetReturn: 'Not assessed. No asset return is stated.'
        };
    }

    var SCENARIOS = [
        {
            id: 'sc-ai',
            code: 'A',
            title: 'AI infrastructure demand expands',
            summary: 'A fictional case in which data-center electricity demand grows in a few North American regions.',
            whatChanged: 'In the demonstration, planners assume more server load in the Northern Virginia, North Texas and Southeast drawings.',
            mechanism: 'Extra server load is treated as higher regional electricity demand and, in one branch, more equipment orders.',
            industries: ['data-center demand', 'electrical equipment', 'power generators'],
            counterarguments: [
                'Efficiency could offset the extra load.',
                'Projects could be deferred without a change in the long-run story.'
            ],
            unresolved: ['No interconnection queue, meter data or equipment order is loaded.'],
            nextSteps: ['Which public filings would show a connection request?', 'Which equipment categories would have to be scarce before scenario B binds?'],
            nodeIds: ['node-nova', 'node-dfw', 'node-se', 'node-ercot', 'node-midwest', 'node-pnw'],
            relatedIds: ['sc-grid', 'sc-lng'],
            outcomes: [
                { id: 'out-ai-proceeds', label: 'Demand proceeds', summary: 'Load-to-power and load-to-equipment paths are active.' },
                { id: 'out-ai-deferred', label: 'Demand deferred', summary: 'Those paths are off. A pause path replaces them.' }
            ],
            market: marketBlock(
                'Observable evidence would include connection requests and equipment lead times. None are loaded.',
                'The deferred branch would differ from an expectation that load arrives on the demo timetable. That is not a price statement.'
            )
        },
        {
            id: 'sc-grid',
            code: 'B',
            title: 'Grid connection and equipment constrain deployment',
            summary: 'A fictional case in which interconnection and equipment availability, not demand itself, set the pace.',
            whatChanged: 'The demonstration switches the binding constraint from demand to connection capacity and equipment availability.',
            mechanism: 'Scarce equipment and a binding connection queue are assumed to delay deployment in the regions drawn.',
            industries: ['electrical equipment', 'power generators', 'data-center demand'],
            counterarguments: [
                'The queue could clear inside the horizon.',
                'Another region could serve the same demand without this equipment path.'
            ],
            unresolved: ['No queue length, transformer output or factory status is loaded.'],
            nextSteps: ['What filing would show a queue?', 'Which shared equipment dependency also appears in scenario A?'],
            nodeIds: ['node-ercot', 'node-midwest', 'node-nova', 'node-quebec', 'node-dfw', 'node-pnw'],
            relatedIds: ['sc-ai', 'sc-lng'],
            outcomes: [
                { id: 'out-grid-binds', label: 'Constraint binds', summary: 'Queue, equipment-delay and feedback paths are active.' },
                { id: 'out-grid-clears', label: 'Queue clears', summary: 'Those paths are off. A clearing path replaces them.' }
            ],
            market: marketBlock(
                'Observable evidence would include queue status and equipment availability. None are loaded.',
                'A clearing branch would differ from an expectation that the constraint stays binding. Asset returns are not assessed.'
            )
        },
        {
            id: 'sc-lng',
            code: 'C',
            title: 'An LNG supply disruption changes regional fuel economics',
            summary: 'A fictional disruption in Gulf Coast gas-export geography, with one selected link toward Northwest Europe.',
            whatChanged: 'The demonstration assumes a lasting interruption of the Gulf export drawing, then offers a branch where supply resumes.',
            mechanism: 'The lasting branch assumes gas-fired power in the ERCOT drawing faces different fuel economics. No price is stated.',
            industries: ['gas suppliers', 'power generators'],
            counterarguments: [
                'Supply could resume.',
                'Gas might not be the relevant fuel for the power region.'
            ],
            unresolved: ['No cargo, outage or generation-mix record is loaded.'],
            nextSteps: ['What shipping or outage record would be required before this left demo status?', 'How does the fuel path feed back into scenario B?'],
            nodeIds: ['node-gulf', 'node-alberta', 'node-nweu', 'node-ercot'],
            relatedIds: ['sc-grid', 'sc-ai'],
            outcomes: [
                { id: 'out-lng-persists', label: 'Disruption persists', summary: 'Fuel-to-power, Europe and feedback paths are active.' },
                { id: 'out-lng-resumes', label: 'Supply resumes', summary: 'Those paths are off. A resume path replaces them.' }
            ],
            market: marketBlock(
                'Observable evidence would include a sourced outage or cargo interruption. None are loaded.',
                'A resume branch would differ from an expectation that the disruption lasts. No price forecast is implied.'
            )
        }
    ];

    function byId(list, id) {
        for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
        return null;
    }

    function clone(v) { return JSON.parse(JSON.stringify(v)); }

    function createState() {
        return {
            scenarioId: 'sc-ai',
            outcomeId: 'out-ai-proceeds',
            linkId: null,
            layers: LAYERS.map(function (l) { return l.id; }),
            projection: 'globe',
            explorerOpen: false,
            explorerSection: 'overview'
        };
    }

    function scenario(id) { return byId(SCENARIOS, id); }
    function node(id) { return byId(NODES, id); }
    function getLink(id) { return byId(LINKS, id); }

    function selectScenario(state, id) {
        var sc = scenario(id);
        if (!sc) return clone(state);
        var next = clone(state);
        next.scenarioId = sc.id;
        next.outcomeId = sc.outcomes[0].id;
        next.linkId = null;
        return next;
    }

    function setOutcome(state, outcomeId) {
        var sc = scenario(state.scenarioId);
        if (!sc || !sc.outcomes.some(function (o) { return o.id === outcomeId; })) return clone(state);
        var next = clone(state);
        next.outcomeId = outcomeId;
        var still = activeLinks(next).some(function (l) { return l.id === state.linkId; });
        if (!still) next.linkId = null;
        return next;
    }

    function selectLink(state, linkId) {
        var next = clone(state);
        var found = activeLinks(next).some(function (l) { return l.id === linkId; });
        next.linkId = found ? linkId : null;
        return next;
    }

    function followLink(state, linkId) {
        var rel = getLink(linkId);
        if (!rel || !rel.alsoScenarioId) return { ok: false, state: clone(state), error: 'This connection does not open another scenario.' };
        var next = selectScenario(state, rel.alsoScenarioId);
        next.layers = clone(state.layers);
        next.projection = state.projection;
        next.explorerOpen = state.explorerOpen;
        next.explorerSection = 'domino';
        var visible = activeLinks(next).some(function (l) { return l.id === linkId; });
        next.linkId = visible ? linkId : null;
        return { ok: true, state: next, scenarioId: next.scenarioId };
    }

    function setLayer(state, layerId, on) {
        if (!LAYERS.some(function (l) { return l.id === layerId; })) return clone(state);
        var next = clone(state);
        var has = next.layers.indexOf(layerId) >= 0;
        if (on && !has) next.layers.push(layerId);
        if (!on && has) next.layers = next.layers.filter(function (id) { return id !== layerId; });
        if (next.linkId && !activeLinks(next).some(function (l) { return l.id === next.linkId; })) next.linkId = null;
        return next;
    }

    function resetLayers(state) {
        var next = clone(state);
        next.layers = LAYERS.map(function (l) { return l.id; });
        return next;
    }

    function layerOn(state, id) { return state.layers.indexOf(id) >= 0; }

    function visibleNodes(state) {
        var sc = scenario(state.scenarioId);
        var wanted = {};
        (sc ? sc.nodeIds : []).forEach(function (id) { wanted[id] = true; });
        return NODES.filter(function (n) {
            return layerOn(state, n.layer) && wanted[n.id];
        }).map(clone);
    }

    function activeLinks(state) {
        return LINKS.filter(function (rel) {
            if (rel.scenarioId !== state.scenarioId) return false;
            if (rel.kind !== 'structural' && rel.outcomeIds.indexOf(state.outcomeId) < 0) return false;
            var a = node(rel.fromId);
            var b = node(rel.toId);
            if (!a || !b) return false;
            return layerOn(state, a.layer) && layerOn(state, b.layer);
        }).map(clone);
    }

    function filtersEmpty(state) { return state.layers.length === 0; }

    function marketView(state) {
        var sc = scenario(state.scenarioId);
        if (!sc) return null;
        return clone(sc.market);
    }

    function sharedExposure(scenarioId) {
        var mine = {};
        LINKS.forEach(function (rel) {
            if (rel.scenarioId === scenarioId && rel.dependencyId) mine[rel.dependencyId] = true;
        });
        var out = [];
        Object.keys(mine).forEach(function (dep) {
            var ids = [];
            LINKS.forEach(function (rel) {
                if (rel.dependencyId === dep && ids.indexOf(rel.scenarioId) < 0) ids.push(rel.scenarioId);
            });
            out.push({
                dependencyId: dep,
                scenarioIds: ids,
                label: dep === 'dep-equipment' ? 'Shared equipment geography' : (dep === 'dep-fuel-power' ? 'Shared fuel and power geography' : 'Shared demand and power geography')
            });
        });
        return out;
    }

    function selectedBrief(state) {
        var sc = scenario(state.scenarioId);
        if (!sc) return null;
        var outcome = sc.outcomes.filter(function (o) { return o.id === state.outcomeId; })[0] || null;
        var rel = state.linkId ? getLink(state.linkId) : null;
        return {
            scenario: clone(sc),
            outcome: outcome ? clone(outcome) : null,
            link: rel && activeLinks(state).some(function (l) { return l.id === rel.id; }) ? clone(rel) : null,
            nodes: visibleNodes(state),
            links: activeLinks(state),
            shared: sharedExposure(sc.id),
            market: clone(sc.market),
            demo: true,
            cutoff: null,
            horizon: 'Fictional demonstration. Not a research horizon.',
            title: sc.title,
            question: sc.summary
        };
    }

    root.KutunWorldModel = {
        DEMO_LABEL: 'Demo data — not current research',
        LAYERS: LAYERS,
        NODES: NODES,
        LINKS: LINKS,
        SCENARIOS: SCENARIOS,
        NOT_ASSESSED: NOT_ASSESSED,
        createState: createState,
        selectScenario: selectScenario,
        setOutcome: setOutcome,
        selectLink: selectLink,
        followLink: followLink,
        setLayer: setLayer,
        resetLayers: resetLayers,
        visibleNodes: visibleNodes,
        activeLinks: activeLinks,
        filtersEmpty: filtersEmpty,
        marketView: marketView,
        sharedExposure: sharedExposure,
        selectedBrief: selectedBrief,
        scenario: scenario,
        node: node,
        getLink: getLink
    };
})(typeof window !== 'undefined' ? window : globalThis);
