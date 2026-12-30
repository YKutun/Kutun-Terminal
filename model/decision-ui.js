/* Valuation decision views. Numbers come from the Tenaz engine and decision-core. */
(function (root) {
    'use strict';
    var D = root.KutunDecision;
    var T = root.KutunTenaz;
    var F = root.KutunFin;

    function el(doc, tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function fmt(v, d) {
        if (!isNum(v)) return '—';
        d = d == null ? 2 : d;
        return v.toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
    }
    function money(v) { return isNum(v) ? (v < 0 ? '-C$' : 'C$') + fmt(Math.abs(v), 2) : '—'; }
    function pct(v) { return isNum(v) ? fmt(v * 100, 1) + '%' : '—'; }
    function table(doc, headers, rows) {
        var t = el(doc, 'table', 'val-table');
        var hr = el(doc, 'tr');
        headers.forEach(function (h) { hr.appendChild(el(doc, 'th', '', h)); });
        t.appendChild(hr);
        rows.forEach(function (r) {
            var tr = el(doc, 'tr');
            r.forEach(function (c) { tr.appendChild(el(doc, 'td', '', c == null ? '—' : String(c))); });
            t.appendChild(tr);
        });
        return t;
    }
    function fold(doc, pane, title, build) {
        var d = el(doc, 'details', 'val-fold');
        d.appendChild(el(doc, 'summary', '', title));
        var body = el(doc, 'div', 'val-fold-body');
        d.appendChild(body);
        var built = false;
        d.addEventListener('toggle', function () {
            if (d.open && !built) { built = true; build(body); }
        });
        pane.appendChild(d);
    }
    function showImplied(row) {
        if (!row.ok) return 'No solution';
        if (row.id === 'decline' || row.id === 'discount' || row.id === 'contingent') return pct(row.implied);
        if (row.id === 'efficiency') return 'C$' + fmt(row.implied, 1) + 'k';
        return (row.implied > 0 ? '+' : '') + fmt(row.implied, 1);
    }
    function showBase(row) {
        if (row.id === 'ttf') return '0 shift';
        if (row.id === 'decline' || row.id === 'discount' || row.id === 'contingent') return pct(row.base);
        if (row.id === 'efficiency') return 'C$' + fmt(row.base, 1) + 'k';
        return fmt(row.base, 2);
    }

    function priceLine(ctx) {
        var p = ctx.price;
        if (!p) return 'No eligible TNZ price is loaded.';
        return money(p.value) + ' · ' + (p.currency || 'CAD') + ' · ' + p.date + ' · ' + (p.source || 'source not recorded');
    }

    function withoutHedges(data) {
        var copy = JSON.parse(JSON.stringify(data));
        if (copy.hedges) copy.hedges.contracts = [];
        return copy;
    }

    function production2027(result) {
        var rows = result.forecast.rows.filter(function (r) { return /^2027Q/.test(r.key); });
        if (!rows.length) return null;
        return rows.reduce(function (a, r) { return a + r.totalBoe; }, 0) / rows.length;
    }

    function renderImplied(doc, pane, ctx) {
        var price = ctx.price;
        pane.appendChild(el(doc, 'p', 'val-note', 'Observed price: ' + priceLine(ctx) + '. These are conditional implied assumptions. The share price does not uniquely identify market expectations. One input is changed at a time. The Base model is not rewritten.'));
        if (!price) {
            pane.appendChild(el(doc, 'p', 'val-warn', 'A dated eligible price is required. Nothing is solved against a hardcoded price.'));
            return;
        }
        var baseRun = ctx.run([]);
        var cards = el(doc, 'div', 'val-cards');
        [['Base DCF, algebraic', money(baseRun.perShare)], ['Base common equity', money(baseRun.commonPerShare)], ['Reserve NAV', money(T.navTable(ctx.data, baseRun.inputs, true).perShare)], ['Market', money(price.value)]].forEach(function (c) {
            var card = el(doc, 'div', 'val-card');
            card.appendChild(el(doc, 'div', 'k', c[0]));
            card.appendChild(el(doc, 'div', 'v', c[1]));
            cards.appendChild(card);
        });
        pane.appendChild(cards);
        pane.appendChild(el(doc, 'p', 'val-note', 'The reverse solve uses the algebraic residual, the same figure as the existing reverse DCF. Overview floors common equity at zero when claims exceed asset value.'));

        var rows = D.impliedCases(T, F, ctx.data, ctx.baseInputs, price.value);
        pane.appendChild(table(doc, ['Assumption', 'Base', 'Implied', 'Difference', 'Range', 'Solution'], rows.map(function (r) {
            return [r.label, showBase(r), showImplied(r), r.ok ? fmt(r.difference, 2) : '—', fmt(r.lo, 2) + ' to ' + fmt(r.hi, 2), r.ok ? 'Valid in range' : r.reason];
        })));

        var book = D.resourceBook(ctx.data.reserves);
        pane.appendChild(el(doc, 'h3', '', 'Resources, kept separate'));
        pane.appendChild(table(doc, ['Layer', 'Volume', 'Booked'], book.layers.map(function (l) {
            return [l.label, l.missing ? 'Not disclosed' : fmt(l.volume, 0) + ' Mboe', l.booked ? 'Yes' : 'No'];
        })));
        pane.appendChild(el(doc, 'p', 'val-note', book.note + ' Company chance of development on file: ' + pct(book.chanceOfDevelopment) + '. Risked 2C on file: ' + fmt(book.risked2C, 0) + ' Mboe. That chance is a company figure, not a personal conversion assumption.'));

        var conv = D.conversionCase(ctx.data.reserves.contingent.c2, null, {});
        pane.appendChild(el(doc, 'p', 'val-warn', 'Contingent conversion inputs still missing for a full resource case: ' + conv.missing.join(', ') + '. Volumes and probabilities were not invented.'));

        var gap = price.value - baseRun.commonPerShare;
        pane.appendChild(el(doc, 'p', '', 'Incremental value required to bridge Base common equity to the market price: ' + money(gap) + ' per share. Full unrisked 2C in the DCF reaches ' + money(D.tenazValue(T, F, ctx.data, ctx.baseInputs, [{ type: 'set', path: 'scalars.includeContingent', value: 1 }, { type: 'set', path: 'scalars.contingentChance', value: 1 }])) + ', which does not close that gap. A conversion percentage above 100% would be infeasible, and none is reported as a solution.'));

        fold(doc, pane, 'Valuation bridge to Bull', function (body) {
            var order = [
                { id: 'ttf', label: 'TTF +20%', ops: [{ type: 'scale', key: 'ttf', factor: 1.2 }] },
                { id: 'wti', label: 'WTI unchanged in Bull', ops: [] },
                { id: 'decline', label: 'Decline unchanged in Bull', ops: [] },
                { id: 'timing', label: 'All probable reserves developed', ops: [{ type: 'set', path: 'scalars.probableDevPct', value: 1 }] },
                { id: 'capital', label: 'Capital efficiency C$16k', ops: [{ type: 'fill', key: 'capitalEfficiency', value: 16 }] },
                { id: 'hedge', label: 'Hedge book unchanged', ops: [] },
                { id: 'contingent', label: 'Risked 2C included', ops: [{ type: 'set', path: 'scalars.includeContingent', value: 1 }] },
                { id: 'tax', label: 'Tax unchanged', ops: [] },
                { id: 'discount', label: 'Discount rate unchanged', ops: [] },
                { id: 'claims', label: 'Debt and claims unchanged', ops: [] }
            ];
            var applied = [];
            var steps = order.map(function (step) {
                applied = applied.concat(step.ops);
                return { id: step.id, label: step.label, value: ctx.run(applied).perShare };
            });
            var bridge = D.sequentialBridge(baseRun.perShare, steps);
            body.appendChild(el(doc, 'p', 'val-note', bridge.note + ' Order: ' + bridge.order.join(', ') + '.'));
            body.appendChild(table(doc, ['Step', 'Value after step', 'Change'], [['Base', money(bridge.base), '—']].concat(bridge.rows.map(function (r) {
                return [r.label, money(r.to), money(r.change)];
            })).concat([
                ['Bull alternative', money(bridge.alternative), ''],
                ['Market price', money(price.value), ''],
                ['Remaining unexplained vs Bull', money(price.value - ctx.scenario('bull').commonPerShare), '']
            ])));
        });

        fold(doc, pane, 'Hedges and a lower TTF path', function (body) {
            var hedged = ctx.run([]);
            var bareData = withoutHedges(ctx.data);
            var unhedged = T.evaluate(bareData, hedged.inputs);
            var down = D.applyOps(F, hedged.inputs, [{ type: 'scale', key: 'ttf', factor: 0.75 }]);
            body.appendChild(table(doc, ['Case', 'Algebraic value per share', '2027 average production'], [
                ['Base, reported hedges', money(hedged.perShare), fmt(production2027(hedged.result), 0) + ' boe/d'],
                ['Base, hedge book removed for this diagnostic', money(unhedged.perShare), fmt(production2027(unhedged.forecast), 0) + ' boe/d'],
                ['TTF -25%, reported hedges', money(T.evaluate(ctx.data, down).perShare), ''],
                ['TTF -25%, hedge book removed', money(T.evaluate(bareData, down).perShare), '']
            ]));
            body.appendChild(el(doc, 'p', 'val-note', 'Removing the hedge book is a diagnostic. It does not change the saved Base scenario. Hedges limit near-term upside when TTF is above the strikes.'));
        });

        fold(doc, pane, 'Method and limits', function (body) {
            body.appendChild(el(doc, 'p', '', 'Each solve samples the range, refuses a non-monotonic curve, and reports no solution when the price is outside the model range. Discount rate is checked because late abandonment costs can make value rise when the discount rate rises. Production growth is not a separate model input; the production-path solve uses Netherlands base decline. Capital efficiency is solved separately.'));
        });
    }

    function renderOptions(doc, pane, ctx) {
        var q = ctx.options || {};
        pane.appendChild(el(doc, 'p', 'val-note', 'Listed options: ' + (q.listed ? 'yes, ' + q.listing : 'not verified') + '. Standard multiplier on file: ' + (q.standardMultiplier || 'not recorded') + '. Exercise style: ' + (q.exerciseStyle || 'not recorded') + '.'));
        var fresh = (q.contracts || []).filter(function (c) { return D.quoteUsable(c, ctx.asOf, q.maxAgeDays).ok; });
        if (q.quoteStatus !== 'available' || !fresh.length) {
            pane.appendChild(el(doc, 'p', 'val-warn', 'Options data unavailable. ' + (q.reason || 'No reliable chain is loaded.')));
            pane.appendChild(el(doc, 'p', 'val-note', 'Update model/options-quotes.json in Cursor with fresh bid, ask, multiplier and timestamp. No brokerage connection or order entry is provided.'));
        } else {
            pane.appendChild(table(doc, ['Contract', 'Bid', 'Ask', 'Time', 'Multiplier', 'IV'], fresh.map(function (c) {
                return [c.kind + ' ' + c.strike + ' ' + c.expiry, fmt(c.bid, 2), fmt(c.ask, 2), c.quoteTime, c.multiplier, c.impliedVolatility == null ? '—' : pct(c.impliedVolatility)];
            })));
        }
        var px = ctx.price ? ctx.price.value : null;
        pane.appendChild(el(doc, 'h3', '', 'Shares and cash'));
        if (isNum(px)) {
            var bull = ctx.scenario('bull').commonPerShare;
            var bear = ctx.scenario('bear').commonPerShare;
            pane.appendChild(table(doc, ['Expression', 'Capital for 100 shares or equivalent', 'P&L at Bear model value', 'P&L at Bull model value'], [
                ['Shares', money(px * 100), money((bear - px) * 100), money((bull - px) * 100)],
                ['Cash / no position', 'C$0.00', 'C$0.00', 'C$0.00']
            ]));
            pane.appendChild(el(doc, 'p', 'val-note', 'Bear and Bull figures are model values, not price targets. Share P&L uses the observed close and ignores later dividends and costs.'));
        }
        fold(doc, pane, 'Payoff rules', function (body) {
            body.appendChild(el(doc, 'p', '', 'Long options use the ask for the entry estimate. Actual fills may differ. A long option can lose the entire premium. Spreads use the long ask and the short bid. Expiry payoff is separate from estimated value before expiry. If a pricing model is used, it is European Black-Scholes with the limitations stated there. Implied volatility below recent realized volatility is not treated as cheapness. Naked short options, margin borrowing and automatic trading are not supported.'));
        });
    }

    function renderDecision(doc, pane, ctx) {
        var price = ctx.price;
        var brief = ctx.brief || {};
        pane.appendChild(el(doc, 'p', 'val-note', 'Decision brief. This is not a buy or sell signal.'));
        pane.appendChild(el(doc, 'p', '', 'Observed price: ' + priceLine(ctx)));
        var bear = ctx.scenario('bear'), base = ctx.scenario('base'), bull = ctx.scenario('bull');
        pane.appendChild(table(doc, ['Case', 'Common equity per share', 'Algebraic residual'], [
            ['Bear', money(bear.commonPerShare), money(bear.perShare)],
            ['Base', money(base.commonPerShare), money(base.perShare)],
            ['Bull', money(bull.commonPerShare), money(bull.perShare)]
        ]));
        if (price) {
            var implied = D.impliedCases(T, F, ctx.data, ctx.baseInputs, price.value);
            var ttf = implied.filter(function (r) { return r.id === 'ttf'; })[0];
            pane.appendChild(el(doc, 'p', '', 'Market-implied TTF shift: ' + (ttf.ok ? '+' + fmt(ttf.implied, 1) + ' EUR/MWh on every period of the Base path.' : ttf.reason)));
            pane.appendChild(el(doc, 'p', '', 'Expected model gap versus the observed price: Base ' + pct(base.commonPerShare / price.value - 1) + ', Bull ' + pct(bull.commonPerShare / price.value - 1) + '. These are valuation gaps, not forecast returns.'));
            pane.appendChild(el(doc, 'p', '', 'Downside if the thesis is wrong: Bear common equity is ' + money(bear.commonPerShare) + '. The share price can still fall further than the model floor.'));
        }
        [['Thesis', brief.thesis], ['Main disagreement', brief.disagreement], ['Next catalyst', brief.catalyst], ['Invalidation', brief.invalidate], ['Expression', brief.expressionNote]].forEach(function (r) {
            if (!r[1]) return;
            var line = el(doc, 'p');
            line.appendChild(el(doc, 'b', '', r[0] + ': '));
            line.appendChild(doc.createTextNode(r[1]));
            pane.appendChild(line);
        });
        pane.appendChild(el(doc, 'p', '', 'Missing information: ' + ((brief.missing || []).join(' ') || 'None recorded.')));
        var link = el(doc, 'button', 'val-btn', 'Open Portfolio Risk');
        link.type = 'button';
        link.addEventListener('click', function () {
            var opened = root.switchTab ? root.switchTab('portfolio') : null;
            function openRisk() { root.dispatchEvent(new CustomEvent('kutun-open-portfolio-risk')); }
            if (opened && typeof opened.then === 'function') opened.then(openRisk);
            else openRisk();
        });
        pane.appendChild(link);

        fold(doc, pane, 'Tenaz brief', function (body) {
            var nav = T.navTable(ctx.data, base.inputs, true).perShare;
            var lines = [
                'The valuation range is wide because Base DCF common equity is floored at zero when claims exceed asset value, Reserve NAV is an evaluator figure at 31 Dec 2025 prices, and Bull adds higher TTF, better capital efficiency, full probable development and risked 2C.',
                price ? 'The observed close can be matched in this model by a constant TTF shift. Other one-variable solves on the tested ranges do not reach the price.' : 'No eligible price is loaded.',
                price ? 'Unexplained difference versus Bull common equity: ' + money(price.value - bull.commonPerShare) + ' per share.' : '',
                'A production-growth rate is not a model input. The decline solve is reported in Market implied.',
                'Full 2C conversion in the DCF does not reach the observed price on the current Base path.',
                'Hedges reduce near-term upside. See Market implied.',
                'A 25% TTF decline lowers the algebraic value. See Market implied.',
                'Catalyst: ' + (brief.catalyst || ''),
                'Reliable current options quotes: no.',
                'Evidence still required: ' + ((brief.missing || []).join(' '))
            ];
            lines.filter(Boolean).forEach(function (t) { body.appendChild(el(doc, 'p', '', t)); });
            body.appendChild(el(doc, 'p', 'val-note', 'Reserve NAV after tax on the Base inputs is ' + money(nav) + '. NAV does not move with the scenario TTF path.'));
            (brief.evidence || []).forEach(function (t) { body.appendChild(el(doc, 'p', 'val-note', t)); });
        });

        fold(doc, pane, 'Company exposure', function (body) {
            var mx = ctx.exposure;
            if (!mx) { body.appendChild(el(doc, 'p', 'val-warn', 'Exposure matrix file is missing.')); return; }
            body.appendChild(el(doc, 'p', 'val-note', mx.note));
            (mx.companies || []).forEach(function (co) {
                body.appendChild(el(doc, 'h3', '', co.name + ' · ' + co.listing + ' · ' + co.listingCurrency));
                body.appendChild(table(doc, ['Factor', 'Link', 'Direction', 'Quantitative', 'Source'], (co.exposures || []).map(function (x) {
                    return [x.factor, x.link, x.direction, x.quantitative || 'None recorded', x.source + ' (' + x.date + ')'];
                })));
            });
        });

        fold(doc, pane, 'Forecast records', function (body) {
            var file = ctx.forecasts;
            if (!file) { body.appendChild(el(doc, 'p', 'val-warn', 'Forecast file is missing.')); return; }
            (file.forecasts || []).forEach(function (f) {
                var v = (f.versions || [])[f.versions.length - 1];
                if (!v) return;
                body.appendChild(el(doc, 'p', '', f.id + ' · ' + v.version + ' · ' + v.horizon + ' · probability ' + (v.probability == null ? 'not recorded' : pct(v.probability)) + ' · ' + (v.resolved ? 'resolved' : 'unresolved')));
                body.appendChild(el(doc, 'p', 'val-note', v.outcomeDefinition));
            });
            var scored = D.brierScore((file.forecasts || []).map(function (f) { return (f.versions || [])[f.versions.length - 1]; }));
            body.appendChild(el(doc, 'p', 'val-note', scored.scored.length ? 'Brier scores are stored by horizon.' : 'No forecast is scored. Unresolved or unscored records are left out.'));
            body.appendChild(el(doc, 'p', 'val-note', file.policyReversalTracker && file.policyReversalTracker.note));
        });
    }

    root.KutunDecisionUI = { renderImplied: renderImplied, renderOptions: renderOptions, renderDecision: renderDecision };
})(typeof window !== 'undefined' ? window : globalThis);
