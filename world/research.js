// Stage 3B2.2 research-case logic. Reads a versioned JSON case.
// Does not read or write browser-saved personal research records or market datasets.
// Valuation notes may record a null price. They do not read saved price files.
(function (root) {
    'use strict';

    var KINDS = ['observed', 'forecast', 'estimated', 'guidance', 'company-reported', 'unavailable'];
    var NOTE_KINDS = ['observed', 'company-reported', 'guidance', 'plan', 'assumption', 'unavailable'];
    var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function byId(list, id) {
        for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
        return null;
    }

    function validateCase(data) {
        var errors = [];
        if (!data || data.schema !== 1 || data.kind !== 'kutun-research-case') errors.push('unsupported research document');
        if (!data || typeof data.cutoffUtc !== 'string' || data.cutoffUtc.indexOf('T') < 0) errors.push('cutoffUtc required');
        var sourceIds = {};
        (data && data.sources || []).forEach(function (s) {
            if (!s.id || !s.url || !s.publisher || !s.title) errors.push('source missing id, publisher, title or url');
            if (s.url && !/^https:\/\//.test(s.url)) errors.push('source url must be https: ' + s.id);
            sourceIds[s.id] = true;
        });
        function needSource(id, path) {
            if (!sourceIds[id]) errors.push(path + ' missing source ' + id);
        }
        (data && data.indicators || []).forEach(function (ind) {
            if (KINDS.indexOf(ind.kind) < 0) errors.push('indicator kind invalid: ' + ind.id);
            (ind.sourceIds || []).forEach(function (id) { needSource(id, ind.id); });
            if (ind.kind === 'unavailable' && ind.value != null) errors.push('unavailable indicator has a value: ' + ind.id);
        });
        (data && data.claims || []).forEach(function (c) {
            if (!c.interpretation || !c.fact) errors.push('claim needs fact and interpretation: ' + c.id);
            (c.sourceIds || []).forEach(function (id) { needSource(id, c.id); });
            if (!c.counter || !c.status) errors.push('claim needs counterevidence and status: ' + c.id);
        });
        var nodeIds = {};
        (data && data.nodes || []).forEach(function (n) { nodeIds[n.id] = true; });
        var outcomeIds = {};
        var scenario = data && data.scenario;
        if (!scenario || !scenario.id) errors.push('scenario required');
        (scenario && scenario.outcomes || []).forEach(function (o) { outcomeIds[o.id] = true; });
        (data && data.links || []).forEach(function (rel) {
            if (!nodeIds[rel.fromId] || !nodeIds[rel.toId]) errors.push('link endpoint missing: ' + rel.id);
            (rel.outcomeIds || []).forEach(function (id) {
                if (!outcomeIds[id]) errors.push('link outcome missing: ' + rel.id);
            });
            (rel.sourceIds || []).forEach(function (id) { needSource(id, rel.id); });
        });
        (data && data.instruments || []).forEach(function (ins) {
            if (!ins.ticker || !ins.valuation) errors.push('instrument incomplete: ' + (ins && ins.id));
            (ins.sourceIds || []).forEach(function (id) { needSource(id, ins.id); });
            if (ins.valuationNote) validateValuationNote(ins.valuationNote, ins.id);
        });
        function blank(v) { return v == null || v === ''; }
        function validateValuationNote(note, path) {
            if (!note.id || !note.status || !note.multipleRule || !note.invalidation) errors.push('valuation note incomplete: ' + path);
            (note.statements || []).forEach(function (st, i) {
                if (NOTE_KINDS.indexOf(st.kind) < 0) errors.push('valuation statement kind invalid: ' + path + '#' + i);
                if (!st.text) errors.push('valuation statement needs text: ' + path + '#' + i);
                (st.sourceIds || []).forEach(function (id) { needSource(id, path); });
                if (st.kind === 'assumption' && st.value != null) errors.push('assumption value must stay unset: ' + path);
            });
            if (blank(note.price)) {
                if (!blank(note.priceDate) || !blank(note.priceSourceId) || !blank(note.currency) || !blank(note.retrieved)) {
                    errors.push('null price must keep price metadata empty: ' + path);
                }
                return;
            }
            if (!note.priceSourceId || !sourceIds[note.priceSourceId]) errors.push('price needs an existing source: ' + path);
            if (!DATE_RE.test(note.priceDate || '')) errors.push('price needs an observation date: ' + path);
            if (blank(note.currency)) errors.push('price needs a currency: ' + path);
            if (!DATE_RE.test(note.retrieved || '')) errors.push('price needs a retrieval date: ' + path);
        }
        return { ok: errors.length === 0, errors: errors };
    }

    function createApi(data) {
        var check = validateCase(data);
        if (!check.ok) throw new Error(check.errors[0]);
        var scenario = data.scenario;

        function createState() {
            return {
                scenarioId: scenario.id,
                outcomeId: data.defaultOutcomeId,
                linkId: null,
                layers: data.defaultLayers.slice(),
                projection: 'globe',
                explorerOpen: false,
                explorerSection: 'overview'
            };
        }
        function activeLinks(state) {
            return data.links.filter(function (rel) {
                if (rel.kind !== 'structural' && rel.outcomeIds.indexOf(state.outcomeId) < 0) return false;
                var a = byId(data.nodes, rel.fromId);
                var b = byId(data.nodes, rel.toId);
                if (!a || !b) return false;
                return state.layers.indexOf(a.layer) >= 0 && state.layers.indexOf(b.layer) >= 0;
            }).map(clone);
        }
        function visibleNodes(state) {
            var wanted = {};
            scenario.nodeIds.forEach(function (id) { wanted[id] = true; });
            return data.nodes.filter(function (n) {
                return wanted[n.id] && state.layers.indexOf(n.layer) >= 0;
            }).map(clone);
        }
        function selectScenario(state, id) {
            if (id !== scenario.id) return clone(state);
            var next = clone(state);
            next.scenarioId = scenario.id;
            next.linkId = null;
            return next;
        }
        function setOutcome(state, outcomeId) {
            if (!scenario.outcomes.some(function (o) { return o.id === outcomeId; })) return clone(state);
            var next = clone(state);
            next.outcomeId = outcomeId;
            if (!activeLinks(next).some(function (l) { return l.id === state.linkId; })) next.linkId = null;
            return next;
        }
        function selectLink(state, linkId) {
            var next = clone(state);
            next.linkId = activeLinks(next).some(function (l) { return l.id === linkId; }) ? linkId : null;
            return next;
        }
        function followLink(state, linkId) {
            var rel = byId(data.links, linkId);
            if (!rel || !rel.alsoOutcomeId) return { ok: false, state: clone(state), error: 'This connection does not open another outcome.' };
            if (!activeLinks(state).some(function (l) { return l.id === linkId; })) return { ok: false, state: clone(state), error: 'Inactive connection.' };
            var next = setOutcome(state, rel.alsoOutcomeId);
            next.layers = clone(state.layers);
            next.projection = state.projection;
            next.explorerOpen = state.explorerOpen;
            next.explorerSection = 'domino';
            return { ok: true, state: next, scenarioId: next.scenarioId };
        }
        function setLayer(state, layerId, on) {
            if (!data.layers.some(function (l) { return l.id === layerId; })) return clone(state);
            var next = clone(state);
            var has = next.layers.indexOf(layerId) >= 0;
            if (on && !has) next.layers.push(layerId);
            if (!on && has) next.layers = next.layers.filter(function (id) { return id !== layerId; });
            if (next.linkId && !activeLinks(next).some(function (l) { return l.id === next.linkId; })) next.linkId = null;
            return next;
        }
        function resetLayers(state) {
            var next = clone(state);
            next.layers = data.layers.map(function (l) { return l.id; });
            return next;
        }
        function selectedBrief(state) {
            var outcome = scenario.outcomes.filter(function (o) { return o.id === state.outcomeId; })[0];
            var rel = byId(data.links, state.linkId);
            return {
                scenario: clone(scenario),
                outcome: outcome ? clone(outcome) : null,
                link: rel && activeLinks(state).some(function (l) { return l.id === rel.id; }) ? clone(rel) : null,
                nodes: visibleNodes(state),
                links: activeLinks(state),
                shared: [],
                market: clone(scenario.market),
                demo: false,
                indicators: clone(data.indicators),
                decisions: clone(data.decisions),
                forecastQuestions: clone(data.forecastQuestions),
                instruments: clone(data.instruments),
                gaps: clone(data.gaps),
                challenge: clone(data.challenge),
                cutoff: data.cutoffUtc,
                horizon: data.horizon,
                title: data.title,
                question: data.question
            };
        }
        return {
            kind: 'research',
            DEMO_LABEL: data.label,
            LAYERS: data.layers,
            NODES: data.nodes,
            SCENARIOS: [scenario],
            createState: createState,
            selectScenario: selectScenario,
            setOutcome: setOutcome,
            selectLink: selectLink,
            followLink: followLink,
            setLayer: setLayer,
            resetLayers: resetLayers,
            visibleNodes: visibleNodes,
            activeLinks: activeLinks,
            filtersEmpty: function (state) { return state.layers.length === 0; },
            selectedBrief: selectedBrief,
            node: function (id) { return byId(data.nodes, id); },
            scenario: function (id) { return id === scenario.id ? scenario : null; },
            explorerSections: function () {
                return [
                    ['overview', 'Overview'],
                    ['current', 'Current State'],
                    ['domino', 'Causal Network'],
                    ['outcomes', 'Alternative Outcomes'],
                    ['policy', 'Policy Decisions'],
                    ['exposures', 'Stock and ETF Exposures'],
                    ['market', 'Market expectations'],
                    ['gaps', 'Evidence and Open Questions']
                ];
            }
        };
    }

    function exportMarkdown(data) {
        var lines = [];
        lines.push('# ' + data.title);
        lines.push('');
        lines.push(data.label);
        lines.push('');
        lines.push('Question: ' + data.question);
        lines.push('');
        lines.push('Research cutoff (UTC): ' + data.cutoffUtc);
        lines.push('');
        lines.push('Horizon: ' + data.horizon);
        lines.push('');
        lines.push('## Current state');
        data.indicators.forEach(function (ind) {
            lines.push('- ' + ind.name + ' [' + ind.kind + ']: ' + (ind.value == null ? 'Unavailable' : ind.value) + (ind.units ? ' ' + ind.units : '') + '. ' + (ind.note || '') + ' Sources: ' + (ind.sourceIds || []).join(', '));
        });
        lines.push('');
        lines.push('## Scenarios');
        data.scenario.outcomes.forEach(function (o) {
            lines.push('### ' + o.label);
            lines.push(o.summary);
            lines.push('Assumptions: ' + o.assumptions);
            lines.push('Invalidation: ' + o.invalidation);
            lines.push('');
        });
        lines.push('Counterarguments:');
        data.scenario.counterarguments.forEach(function (c) { lines.push('- ' + c); });
        lines.push('');
        lines.push('## Actor decisions');
        data.decisions.forEach(function (d) {
            lines.push('- ' + d.actor + ': ' + d.title + ' (' + d.status + '). ' + d.mechanism + ' Timing: ' + d.timing);
        });
        lines.push('');
        lines.push('## Instrument exposure watchlist');
        lines.push('Research candidates only. Not recommendations.');
        data.instruments.forEach(function (ins) {
            lines.push('- ' + ins.name + ' ' + ins.ticker + ' ' + ins.exchange + ' ' + ins.currency + '. ' + ins.exposure + ' Capture risk: ' + ins.captureRisk + ' Valuation: ' + ins.valuation);
        });
        lines.push('');
        lines.push('## Valuation notes');
        lines.push('Prices, multiples, consensus, targets and returns stay unassigned until a sourced price and a documented financial denominator are both stored. Their dates would be shown separately. Saved terminal price files are not used.');
        data.instruments.forEach(function (ins) {
            var note = ins.valuationNote;
            if (!note) return;
            lines.push('');
            lines.push('### ' + ins.ticker + ' valuation note');
            lines.push('Status: ' + note.status);
            lines.push('Price: ' + (note.price == null ? 'Unavailable' : note.price) + '. Observation date: ' + (note.priceDate || 'not recorded') + '. Currency: ' + (note.currency || 'not recorded') + '. Retrieved: ' + (note.retrieved || 'not recorded') + '. Price source: ' + (note.priceSourceId || 'none') + '.');
            lines.push(note.multipleRule);
            lines.push('User assumptions: ' + (note.assumptions == null ? 'unset' : note.assumptions));
            (note.statements || []).forEach(function (st) {
                lines.push('- [' + st.kind + '] ' + st.text + (st.period ? ' Period: ' + st.period + '.' : '') + (st.scope ? ' Scope: ' + st.scope + '.' : '') + ((st.sourceIds && st.sourceIds.length) ? ' Sources: ' + st.sourceIds.join(', ') + '.' : ''));
            });
            (note.sensitivities || []).forEach(function (s) { lines.push('- Sensitivity: ' + s); });
            (note.gaps || []).forEach(function (g) { lines.push('- Missing evidence: ' + g); });
            lines.push('Invalidation: ' + note.invalidation);
        });
        lines.push('');
        lines.push('## Sources');
        data.sources.forEach(function (s) {
            lines.push('- ' + s.id + '. ' + s.publisher + '. ' + s.title + '. Publication: ' + (s.publicationDate || 'not recorded') + '. Retrieved: ' + s.retrieved + '. ' + s.url);
        });
        lines.push('');
        lines.push('## Unresolved questions');
        data.gaps.forEach(function (g) { lines.push('- ' + g.area + ': ' + g.text); });
        lines.push('');
        lines.push('## Draft forecast questions, not adopted by the user');
        data.forecastQuestions.forEach(function (q) {
            lines.push('- ' + q.question + ' Deadline: ' + q.deadline + '. Resolution: ' + q.resolution);
        });
        lines.push('');
        return lines.join('\n');
    }

    function llmMarkdown(data, brief, options) {
        var lines = [exportMarkdown(data)];
        lines.push('## Selected view');
        if (brief && brief.outcome) {
            lines.push('Outcome: ' + brief.outcome.label);
            lines.push(brief.outcome.summary || '');
            lines.push('Assumptions: ' + (brief.outcome.assumptions || 'Not recorded'));
            lines.push('Invalidation: ' + (brief.outcome.invalidation || 'Not recorded'));
        } else {
            lines.push('No outcome is selected.');
        }
        if (brief && brief.link) {
            lines.push('Causal link: ' + brief.link.id + ' (' + brief.link.kind + ')');
            lines.push(brief.link.mechanism || '');
            lines.push('Supporting evidence: ' + (brief.link.supportingEvidence || 'Not recorded'));
            lines.push('Invalidation: ' + (brief.link.invalidation || 'Not recorded'));
        } else {
            lines.push('No causal link is selected.');
        }
        lines.push('');
        lines.push('## Missing valuation inputs');
        var noted = false;
        (data.instruments || []).forEach(function (ins) {
            if (!ins.valuationNote) return;
            noted = true;
            lines.push('- ' + ins.ticker + ': ' + ins.valuationNote.status + ' Price: ' + (ins.valuationNote.price == null ? 'Unavailable' : ins.valuationNote.price) + '.');
            (ins.valuationNote.gaps || []).forEach(function (gap) { lines.push('  - ' + gap); });
        });
        if (!noted) lines.push('No valuation notes are attached to this case.');
        lines.push('');
        if (options && options.includePrivate) {
            lines.push('## Private notes included by the user');
            var notes = (options.journal || []).slice();
            if (!notes.length) lines.push('No private notes were stored for this case.');
            notes.forEach(function (entry) {
                lines.push('- ' + entry.observationDate + ' ' + (entry.decision || 'unset') + '. ' + entry.changed + ' Source: ' + (entry.source || 'Not recorded') + ' Implication: ' + (entry.implication || 'Not recorded') + (entry.outcomeId ? ' Outcome: ' + entry.outcomeId : '') + (entry.linkId ? ' Link: ' + entry.linkId : ''));
            });
        } else {
            lines.push('Private notes, decisions, and holdings are omitted.');
        }
        lines.push('');
        return lines.join('\n');
    }

    root.KutunResearch = {
        KINDS: KINDS,
        validateCase: validateCase,
        createApi: createApi,
        exportMarkdown: exportMarkdown,
        llmMarkdown: llmMarkdown
    };
})(typeof window !== 'undefined' ? window : globalThis);
