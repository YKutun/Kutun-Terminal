/* Kutun Valuation & Credit workspace. Rendering and interaction only; all numbers come from fin-core and tenaz-model. */
(function (root) {
    'use strict';
    var F = root.KutunFin, T = root.KutunTenaz;
    var STORE = 'kutun.valuation.v1';
    var SECTIONS = [
        ['decision', 'Decision'], ['summary', 'Investment Summary'], ['historical', 'Historical Financials'], ['operating', 'Operating Model'],
        ['assumptions', 'Assumptions'], ['forecast', 'Financial Forecast'], ['dcf', 'DCF'], ['nav', 'Reserve NAV'],
        ['comps', 'Comparable Companies'], ['sens', 'Sensitivities'], ['scenarios', 'Scenarios'], ['sources', 'Sources and Reconciliation']
    ];
    var BUILT_IN = {
        base: { id: 'base', label: 'Base', builtIn: true, ops: [], note: 'Default inputs: hedge-anchored TTF path, guided capex, calibrated capital efficiency.' },
        bear: { id: 'bear', label: 'Bear', builtIn: true, note: 'Assumption set, not a forecast.', ops: [
            { type: 'scale', key: 'ttf', factor: 0.75, label: 'TTF -25% in every period' },
            { type: 'fill', key: 'capitalEfficiency', value: 24, label: 'Capital efficiency C$24k per boe/d' },
            { type: 'set', path: 'scalars.nlBaseDecline', value: 0.22, label: 'Netherlands base decline 22%' }] },
        bull: { id: 'bull', label: 'Bull', builtIn: true, note: 'Assumption set, not a forecast.', ops: [
            { type: 'scale', key: 'ttf', factor: 1.2, label: 'TTF +20% in every period' },
            { type: 'fill', key: 'capitalEfficiency', value: 16, label: 'Capital efficiency C$16k per boe/d' },
            { type: 'set', path: 'scalars.probableDevPct', value: 1, label: 'All probable reserves developed' },
            { type: 'set', path: 'scalars.includeContingent', value: 1, label: 'Risked 2C contingent included' }] },
        custom: { id: 'custom', label: 'Custom', builtIn: true, ops: [], note: 'Starts equal to Base. Edit any input.' }
    };
    function installForwardScenario(curve) {
        if (!curve || BUILT_IN.forwards) return;
        var ops = [];
        T.PERIODS.forEach(function (p) {
            var v = Object.prototype.hasOwnProperty.call(curve.quotes, p.key) ? curve.quotes[p.key] : curve.extrapolation;
            var tail = p.year >= 2033;
            ops.push({ type: 'set', path: 'series.ttf.' + p.key, value: tail ? curve.extrapolation : v, label: tail ? 'TTF extrapolation' : 'TTF forward' });
        });
        BUILT_IN.forwards = { id: 'forwards', label: 'TTF forwards 15 Dec 2026', builtIn: true, ops: ops, note: curve.note };
    }

    var doc, host, data, base, cat, catByKey, keys;
    var cache = {};
    var st = null;

    // ── helpers ──
    function el(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function fmt(v, d) {
        if (!isNum(v)) return '—';
        d = d == null ? 0 : d;
        if (Math.abs(v) < 0.5 * Math.pow(10, -d)) v = 0;
        return v.toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
    }
    function money(v) { return isNum(v) ? 'C$' + fmt(v, 2) : '—'; }
    function mm(v) { return isNum(v) ? 'C$' + fmt(v / 1000, 1) + 'M' : '—'; }
    function pct(v, d) { return isNum(v) ? fmt(v * 100, d == null ? 1 : d) + '%' : '—'; }
    function btn(label, onClick, cls) {
        var b = el('button', 'val-btn' + (cls ? ' ' + cls : ''), label);
        b.type = 'button';
        b.addEventListener('click', onClick);
        return b;
    }
    function field(label, input) {
        var l = el('label', '', label + ' ');
        l.appendChild(input);
        return l;
    }
    function numInput(value, step) {
        var i = el('input', 'val-input');
        i.type = 'number';
        if (step) i.step = step;
        i.value = value == null ? '' : value;
        return i;
    }
    function textInput(value, wide) {
        var i = el('input', 'val-input' + (wide ? ' wide' : ''));
        i.type = 'text';
        i.value = value == null ? '' : value;
        return i;
    }
    function table(headers, rows, cls) {
        var t = el('table', 'val-table' + (cls ? ' ' + cls : ''));
        var hr = el('tr');
        headers.forEach(function (h) { hr.appendChild(el('th', typeof h === 'object' ? h.cls : '', typeof h === 'object' ? h.label : h)); });
        t.appendChild(hr);
        rows.forEach(function (r) {
            var tr = el('tr', r.cls || '');
            r.cells.forEach(function (c) {
                var td = el('td', typeof c === 'object' && c !== null ? (c.cls || '') : '');
                if (typeof c === 'object' && c !== null && c.node) td.appendChild(c.node);
                else td.textContent = typeof c === 'object' && c !== null ? c.text : (c == null ? '—' : String(c));
                tr.appendChild(td);
            });
            t.appendChild(tr);
        });
        return t;
    }

    // ── scenario state ──
    function defaultState() {
        var order = ['bear', 'base', 'bull', 'forwards', 'custom'].filter(function (id) { return BUILT_IN[id]; });
        return { section: 'decision', active: 'base', scenarios: clone(BUILT_IN), order: order, edits: {}, price: null, peers: {}, compareA: 'base', compareB: 'bull', extraLinks: [], reviewQuestion: 'What has to be true for the observed price?' };
    }
    function load() {
        var s = defaultState();
        try {
            var raw = root.localStorage.getItem(STORE);
            if (!raw) return s;
            var d = JSON.parse(raw);
            if (!d || d.kind !== 'kutun-valuation' || d.schema !== 1) return s;
            Object.keys(d.scenarios || {}).forEach(function (id) {
                if (!BUILT_IN[id]) { s.scenarios[id] = d.scenarios[id]; if (s.order.indexOf(id) < 0) s.order.push(id); }
            });
            s.edits = d.edits || {};
            s.price = d.price || null;
            s.peers = d.peers || {};
            s.weights = d.weights || null;
            if (d.active && s.scenarios[d.active]) s.active = d.active;
            s.loadNote = '';
        } catch (e) { s.loadNote = 'Saved valuation workspace could not be read; defaults are shown and nothing was overwritten.'; s.readOnlyStore = true; }
        return s;
    }
    function persist() {
        if (st.readOnlyStore) return;
        var user = {};
        st.order.forEach(function (id) { if (!BUILT_IN[id]) user[id] = st.scenarios[id]; });
        try {
            root.localStorage.setItem(STORE, JSON.stringify({ schema: 1, kind: 'kutun-valuation', model: 'tenaz', savedAt: new Date().toISOString(), active: st.active, scenarios: user, edits: st.edits, price: st.price, peers: st.peers, weights: st.weights || null }));
        } catch (e) { /* storage full or blocked; the session keeps working */ }
    }

    function applyOps(inputs, ops) {
        var x = clone(inputs);
        (ops || []).forEach(function (op) {
            if (op.type === 'scale') keys.forEach(function (k) { x.series[op.key][k] = x.series[op.key][k] * op.factor; });
            else if (op.type === 'add') keys.forEach(function (k) { x.series[op.key][k] = x.series[op.key][k] + op.value; });
            else if (op.type === 'fill') keys.forEach(function (k) { x.series[op.key][k] = op.value; });
            else if (op.type === 'set') x = F.applyOverrides(x, (function () { var o = {}; o[op.path] = op.value; return o; })());
            else if (op.type === 'scaleScalar') x.scalars[op.key] = x.scalars[op.key] * op.factor;
            else if (op.type === 'shock') {
                if (!x.series[op.key]) throw new Error('Unknown driver ' + op.key);
                x.series[op.key] = F.shockSeries(x.series[op.key], keys, { start: op.start, duration: op.duration, normalize: op.normalize || 0, magnitude: op.magnitude, mode: op.mode });
            }
        });
        return x;
    }
    function inputsFor(id, extraOps) {
        var sc = st.scenarios[id];
        var x = applyOps(base, sc.ops);
        x = F.applyOverrides(x, st.edits[id] || {});
        if (extraOps) x = applyOps(x, extraOps);
        return x;
    }
    function run(inputs) {
        var key = JSON.stringify(inputs);
        if (cache[key]) return cache[key];
        var r = T.evaluate(data, inputs);
        var out = { inputs: inputs, result: r, perShare: r.perShare, commonPerShare: r.bridge.commonPerShare, shortfall: r.bridge.shortfall, ev: r.dcf.enterpriseValue, equity: r.bridge.equityValue };
        var ks = Object.keys(cache);
        if (ks.length > 400) cache = {};
        cache[key] = out;
        return out;
    }
    function scenarioRun(id, extraOps) { return run(inputsFor(id, extraOps)); }
    function perShareWith(id, ops) { return scenarioRun(id, ops).perShare; }
    function setEdits(list) {
        var e = st.edits[st.active] = st.edits[st.active] || {};
        list.forEach(function (it) { e[it.path] = it.value; });
        persist();
        render();
    }
    function resetDriver(key) {
        var e = st.edits[st.active] || {};
        Object.keys(e).forEach(function (p) { if (p === 'scalars.' + key || p.indexOf('series.' + key + '.') === 0) delete e[p]; });
        persist();
        render();
    }

    // ── spreadsheet ──
    // spec: { cols:[label], rows:[{label, type, cells:[{v, cls, d, path, formula, source}]}], onEdit(list) }
    function sheet(parent, spec) {
        var wrap = el('div', 'sheet-wrap');
        wrap.tabIndex = 0;
        wrap.setAttribute('role', 'grid');
        wrap.setAttribute('aria-label', spec.label || 'Spreadsheet');
        var t = el('table', 'sheet');
        var thead = el('thead');
        var hr = el('tr');
        hr.appendChild(el('th', 'sheet-label', spec.corner || ''));
        spec.cols.forEach(function (c) { hr.appendChild(el('th', '', c)); });
        thead.appendChild(hr);
        t.appendChild(thead);
        var tbody = el('tbody');
        var grid = [];
        spec.rows.forEach(function (row, ri) {
            var tr = el('tr', row.type || '');
            var lab = el('td', 'sheet-label', row.label);
            if (row.title) lab.title = row.title;
            tr.appendChild(lab);
            var line = [];
            (row.cells || []).forEach(function (c, ci) {
                c = c || { v: null, cls: 'na' };
                var td = el('td', 'c ' + (c.cls || 'calc') + (c.edited ? ' edited' : '') + (isNum(c.v) && c.v < 0 && c.cls !== 'input' ? ' neg' : ''));
                td.textContent = c.text != null ? c.text : (isNum(c.v) ? fmt(c.v, c.d == null ? 0 : c.d) : (c.cls === 'na' || c.v == null ? '—' : String(c.v)));
                td.addEventListener('mousedown', function (ev) { select(ri, ci, ev.shiftKey); wrap.focus(); ev.preventDefault(); });
                td.addEventListener('dblclick', function () { beginEdit(); });
                tr.appendChild(td);
                line.push({ td: td, cell: c, row: row, col: spec.cols[ci] });
            });
            grid.push(line);
            tbody.appendChild(tr);
        });
        t.appendChild(tbody);
        wrap.appendChild(t);
        parent.appendChild(wrap);
        var insp = el('div', 'val-inspect');
        insp.textContent = 'Select a cell to see its formula or source. Arrow keys move, Shift extends, Enter edits yellow input cells, Ctrl+C copies, Ctrl+V pastes.';
        parent.appendChild(insp);
        var sel = { r: -1, c: -1, r2: -1, c2: -1 };
        function at(r, c) { return grid[r] && grid[r][c]; }
        function paint() {
            grid.forEach(function (line, r) {
                line.forEach(function (g, c) {
                    var inR = r >= Math.min(sel.r, sel.r2) && r <= Math.max(sel.r, sel.r2) && c >= Math.min(sel.c, sel.c2) && c <= Math.max(sel.c, sel.c2);
                    g.td.classList.toggle('range', inR && !(r === sel.r2 && c === sel.c2));
                    g.td.classList.toggle('sel', r === sel.r2 && c === sel.c2);
                });
            });
            var g = at(sel.r2, sel.c2);
            if (!g) return;
            clear(insp);
            var kind = { actual: 'Actual (reported)', input: 'Input (editable)', guidance: 'Guidance-based input', calc: 'Calculated', na: 'Unavailable' }[g.cell.cls || 'calc'] || g.cell.cls;
            insp.appendChild(el('strong', '', g.row.label + ' · ' + g.col + ' · ' + kind + ': '));
            insp.appendChild(doc.createTextNode(g.td.textContent + ' '));
            if (g.cell.formula) { insp.appendChild(doc.createTextNode(' Formula: ')); insp.appendChild(el('code', '', g.cell.formula)); }
            if (g.cell.source) insp.appendChild(doc.createTextNode(' Source: ' + g.cell.source));
            if (g.cell.edited) insp.appendChild(doc.createTextNode(' (edited in this scenario)'));
            if (spec.onInspect) spec.onInspect(g, insp);
            g.td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        function select(r, c, extend) {
            if (!at(r, c)) return;
            if (!extend) { sel.r = r; sel.c = c; }
            sel.r2 = r; sel.c2 = c;
            paint();
        }
        function editable(g) { return g && g.cell.path && (g.cell.cls === 'input' || g.cell.cls === 'guidance'); }
        function parseNum(s) {
            s = String(s).trim().replace(/,/g, '').replace(/^C\$/, '');
            if (/%$/.test(s)) return parseFloat(s) / 100;
            var v = parseFloat(s);
            return isNum(v) ? v : null;
        }
        function beginEdit(initial) {
            var g = at(sel.r2, sel.c2);
            if (!editable(g)) { insp.textContent = 'This cell is ' + (g ? (g.cell.cls === 'actual' ? 'a reported actual' : g.cell.cls === 'na' ? 'unavailable' : 'calculated') : 'empty') + ' and cannot be edited. Edit the yellow input cells in Assumptions.'; return; }
            var input = el('input');
            input.value = initial != null ? initial : (isNum(g.cell.v) ? String(g.cell.v) : '');
            g.td.textContent = '';
            g.td.appendChild(input);
            input.focus();
            if (initial == null) input.select();
            var done = false;
            function finish(commit) {
                if (done) return;
                done = true;
                var v = parseNum(input.value);
                if (commit && v != null) spec.onEdit([{ path: g.cell.path, value: v }]);
                else { g.td.textContent = isNum(g.cell.v) ? fmt(g.cell.v, g.cell.d || 0) : '—'; wrap.focus(); }
            }
            input.addEventListener('keydown', function (ev) {
                ev.stopPropagation();
                if (ev.key === 'Enter') finish(true);
                if (ev.key === 'Escape') finish(false);
            });
            input.addEventListener('blur', function () { finish(true); });
        }
        function rangeText() {
            var r0 = Math.min(sel.r, sel.r2), r1 = Math.max(sel.r, sel.r2), c0 = Math.min(sel.c, sel.c2), c1 = Math.max(sel.c, sel.c2);
            var lines = [];
            for (var r = r0; r <= r1; r++) {
                var vals = [];
                for (var c = c0; c <= c1; c++) { var g = at(r, c); vals.push(g && isNum(g.cell.v) ? String(g.cell.v) : ''); }
                lines.push(vals.join('\t'));
            }
            return lines.join('\n');
        }
        wrap.addEventListener('keydown', function (ev) {
            if (sel.r2 < 0) { if (/^Arrow/.test(ev.key)) { select(0, 0); ev.preventDefault(); } return; }
            var move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, ev.shiftKey ? -1 : 1] }[ev.key];
            if (move) {
                ev.preventDefault();
                var r = Math.max(0, Math.min(grid.length - 1, sel.r2 + move[0]));
                var c = Math.max(0, Math.min((grid[r] || []).length - 1, sel.c2 + move[1]));
                select(r, c, ev.shiftKey && ev.key !== 'Tab');
            } else if (ev.key === 'Enter' || ev.key === 'F2') { ev.preventDefault(); beginEdit(); }
            else if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'c' || ev.key === 'C')) {
                ev.preventDefault();
                var text = rangeText();
                if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
                wrap.dataset.copied = text;
                insp.textContent = 'Copied ' + text.split('\n').length + ' row(s) as tab-separated values.';
            } else if (/^[0-9.\-]$/.test(ev.key) && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); beginEdit(ev.key); }
        });
        wrap.addEventListener('paste', function (ev) {
            var text = (ev.clipboardData || root.clipboardData).getData('text');
            ev.preventDefault();
            pasteText(text);
        });
        function pasteText(text) {
            if (sel.r2 < 0 || !text) return;
            var rows = String(text).replace(/\r/g, '').split('\n').filter(function (l, i, a) { return l !== '' || i < a.length - 1; });
            var list = [], skipped = 0;
            var r0 = Math.min(sel.r, sel.r2), c0 = Math.min(sel.c, sel.c2);
            rows.forEach(function (line, i) {
                line.split('\t').forEach(function (v, j) {
                    var g = at(r0 + i, c0 + j);
                    var num = parseNum(v);
                    if (editable(g) && num != null) list.push({ path: g.cell.path, value: num });
                    else skipped++;
                });
            });
            if (list.length) spec.onEdit(list);
            insp.textContent = 'Pasted ' + list.length + ' value(s)' + (skipped ? '; ' + skipped + ' skipped (not input cells or not numbers).' : '.');
        }
        return { select: select, paste: pasteText, copy: function () { return rangeText(); }, wrap: wrap };
    }

    // ── data views ──
    function actualCell(v, source) { return v == null ? { v: null, cls: 'na' } : { v: v, cls: 'actual', source: source }; }

    function historicalRows() {
        var periods = data.statements.periods.map(function (p) { return p.key; });
        var S = data.statements.data;
        var cols = periods.concat(['LTM Q3 2026']);
        var rows = [];
        function ltmOf(get) {
            var a = get(S.FY2025), b = get(S['9M2026']), c = get(S['9M2025']);
            return isNum(a) && isNum(b) && isNum(c) ? { v: a + b - c, cls: 'calc', formula: 'FY2025 + 9M2026 - 9M2025' } : { v: null, cls: 'na' };
        }
        function head(label) { rows.push({ label: label, type: 'head', cells: cols.map(function () { return { v: null, cls: 'na', text: '' }; }) }); }
        function lineBlock(section, field, flow) {
            var labels = [];
            periods.forEach(function (k) { var s = S[k][section]; (s && s[field] || []).forEach(function (l) { if (labels.indexOf(l[0]) < 0) labels.push(l[0]); }); });
            labels.forEach(function (lab) {
                function get(p) { var s = p && p[section]; var hit = (s && s[field] || []).filter(function (l) { return l[0] === lab; })[0]; return hit ? hit[1] : null; }
                var cells = periods.map(function (k) { return actualCell(get(S[k]), (S[k][section] || {}).ref); });
                cells.push(flow ? ltmOf(get) : actualCell(get(S['9M2026']), 'Balance at 2026-09-30'));
                rows.push({ label: lab, cells: cells });
            });
        }
        function total(label, section, field, flow) {
            function get(p) { var s = p && p[section]; return s && s[field] != null ? s[field] : null; }
            var cells = periods.map(function (k) { return actualCell(get(S[k]), (S[k][section] || {}).ref); });
            cells.push(flow ? ltmOf(get) : actualCell(get(S['9M2026']), 'Balance at 2026-09-30'));
            rows.push({ label: label, type: 'sub', cells: cells });
        }
        head('Income statement (C$ thousands)');
        lineBlock('income', 'revenue', true); total('Revenue', 'income', 'revenueTotal', true);
        lineBlock('income', 'expenses', true); total('Total expenses', 'income', 'expensesTotal', true);
        total('Income before tax', 'income', 'pretax', true);
        lineBlock('income', 'taxes', true); total('Net income', 'income', 'netIncome', true);
        head('Balance sheet (C$ thousands, period end)');
        lineBlock('balance', 'currentAssets', false); total('Current assets', 'balance', 'currentAssetsTotal', false);
        lineBlock('balance', 'nonCurrentAssets', false); total('Total assets', 'balance', 'assetsTotal', false);
        lineBlock('balance', 'currentLiabilities', false); total('Current liabilities', 'balance', 'currentLiabilitiesTotal', false);
        lineBlock('balance', 'nonCurrentLiabilities', false); total('Total liabilities', 'balance', 'liabilitiesTotal', false);
        lineBlock('balance', 'equity', false); total('Shareholders\u2019 equity', 'balance', 'equityTotal', false);
        total('Total liabilities and equity', 'balance', 'liabilitiesEquityTotal', false);
        head('Cash flow (C$ thousands)');
        total('Net income', 'cashflow', 'netIncome', true);
        lineBlock('cashflow', 'adjustments', true); total('Cash from operating activities', 'cashflow', 'cfo', true);
        lineBlock('cashflow', 'investing', true); total('Cash from investing activities', 'cashflow', 'cfi', true);
        lineBlock('cashflow', 'financing', true); total('Cash from financing activities', 'cashflow', 'cff', true);
        total('Change in cash', 'cashflow', 'changeInCash', true);
        total('Cash, end of period', 'cashflow', 'cashEnd', false);
        head('Funds flow and operating data');
        lineBlock('ffo', 'items', true); total('FFO as reported', 'ffo', 'reported', true);
        var norm = {};
        periods.forEach(function (k) { norm[k] = F.normalizePeriod(S[k]); });
        var ltmN = F.ltm(norm.FY2025, norm['9M2026'], norm['9M2025']);
        [['capex', 'Capital expenditures (PP&E + E&E)', 'Cash flow statement: property and equipment plus E&E expenditures'], ['fcfCompany', 'Free funds flow (FFO - capex)', 'Company definition'], ['fieldEbitda', 'Field EBITDA (sales + royalties - opex - transport)', 'Calculated'], ['totalBoe', 'Production (boe/d)', 'MD&A'], ['netDebt', 'Net debt (as restated)', 'Q3 2026 definition']].forEach(function (m) {
            var cells = periods.map(function (k) { return norm[k][m[0]] == null ? { v: null, cls: 'na' } : { v: norm[k][m[0]], cls: m[0] === 'totalBoe' || m[0] === 'netDebt' ? 'actual' : 'calc', formula: m[2] }; });
            cells.push(ltmN[m[0]] == null ? (m[0] === 'netDebt' ? actualCell(norm['9M2026'].netDebt, 'Q3 2026') : { v: null, cls: 'na' }) : { v: ltmN[m[0]], cls: 'calc', formula: 'FY2025 + 9M2026 - 9M2025' });
            rows.push({ label: m[1], cells: cells });
        });
        rows.push({ label: 'Net debt as originally reported', cells: periods.map(function (k) { var o = S[k].operating || {}; return o.netDebtAsOriginallyReported == null ? { v: null, cls: 'na' } : actualCell(o.netDebtAsOriginallyReported, 'Original filing; the Q3 2026 definition differs'); }).concat([{ v: null, cls: 'na' }]) });
        return { cols: cols, rows: rows };
    }

    function forecastCols(r) { return r.result.forecast.rows.map(function (x) { return x.label; }); }
    function seriesRow(r, label, fn, opts) {
        opts = opts || {};
        return { label: label, type: opts.type, cells: r.result.forecast.rows.map(function (x) { var v = fn(x); return { v: v, cls: 'calc', d: opts.d || 0, formula: opts.formula }; }) };
    }

    // ── sections ──
    function sectionDecision(pane) {
        var C = root.KutunCase, W = root.KutunWacc;
        var cur = scenarioRun(st.active);
        var price = currentPrice();
        var quote = C ? C.eligibleQuote(data.market) : { status: 'unavailable', value: null };
        if (price && price.value) { quote.value = price.value; quote.date = price.date; quote.source = price.source; quote.currency = price.currency || quote.currency || 'CAD'; }
        pane.appendChild(el('h2', '', 'Tenaz decision'));
        pane.appendChild(el('p', 'val-note', 'This screen does not recommend a buy, hold, or sale. Common equity is floored at zero when the bridge is short. The algebraic residual is shown separately and can be negative. A gap versus the market price is not an expected return.'));
        var holding = (st.holdingFile && st.holdingFile.holdings || []).filter(function (h) { return String(h.ticker || '').toUpperCase() === 'TNZ'; });
        if (!st.holdingFile) pane.appendChild(el('p', '', 'No private holding file was loaded. Portfolio explains how to add data/private/holdings.json.'));
        holding.forEach(function (h) {
            var cost = isNum(h.quantity) && isNum(h.entry_price) ? h.quantity * h.entry_price : null;
            var change = quote.value != null && h.entry_price ? (quote.value - h.entry_price) : null;
            pane.appendChild(el('p', '', (h.owner || 'Owner') + ' · ' + h.exchange + ':' + h.ticker + ' · ' + h.quantity + ' shares · bought ' + h.purchase_date + ' at ' + h.currency + ' ' + fmt(h.entry_price, 2) + (cost == null ? '' : ' · cost before fees ' + h.currency + ' ' + fmt(cost, 2)) + (h.fees == null ? ' · fees unknown' : '') + (change == null ? '' : ' · price change ' + h.currency + ' ' + fmt(change * h.quantity, 2) + ' (' + pct(change / h.entry_price) + ')')));
        });
        pane.appendChild(el('p', '', quote.value == null ? 'Market observation unavailable.' : ('Market observation ' + (quote.currency || 'CAD') + ' ' + fmt(quote.value, 2) + ' on ' + quote.date + '. ' + (quote.source || '') + '. ' + (quote.status || '') + '. Entry price is a separate comparison.')));
        var navAT = T.navTable(data, cur.inputs, true);
        var compImplied = null;
        (data.peerObservations || []).forEach(function (o) {
            if (!o.confirmed || o.currency !== 'CAD' || !isNum(o.marketCap) || !isNum(o.netDebt) || !isNum(o.ffo) || !(o.ffo > 0)) return;
            compImplied = ((o.marketCap + o.netDebt) / o.ffo);
        });
        pane.appendChild(el('p', '', 'Common equity ' + money(cur.commonPerShare) + ' per basic share. Algebraic residual ' + money(cur.perShare) + '. Reserve NAV after tax ' + money(navAT.perShare) + ' per basic share. CAD EV/FFO multiple ' + (compImplied == null ? 'n/a' : fmt(compImplied, 2) + 'x, Vermilion only') + '.'));
        pane.appendChild(el('p', 'val-note', 'NAV and DCF both use booked volumes, on different dates, price decks, and discount rates. A blend is a judgment about method error. It is not a sum of two independent assets, and it is not a scenario probability. An empty method weight is missing, not zero, and is not redistributed.'));
        if (W && price) {
            var equityM = price.value * cur.inputs.scalars.dilutedShares / 1000;
            var debtM = data.debt.notes.carrying / 1000;
            var est = W.estimate({ equityValue: equityM, debtValue: debtM });
            var cmp = W.compareToProposal(est);
            pane.appendChild(el('h3', '', est.label));
            pane.appendChild(el('p', 'val-note', est.formulas.costOfEquity + '. ' + est.formulas.wacc + '. Cash-flow currency ' + est.currency + '. Valuation date ' + est.valuationDate + '.'));
            pane.appendChild(el('p', '', 'Risk-free ' + pct(est.inputs.riskFree) + ' (' + W.FILED.riskFree.date + ', ' + W.FILED.riskFree.label + '). Equity risk premium ' + pct(est.inputs.erp) + ' (' + W.FILED.erp.date + '). Debt in the weight is the notes carrying amount, C$' + fmt(debtM, 1) + 'M, not company net debt of C$' + fmt(data.debt.netDebtQ3.value / 1000, 1) + 'M. The facility is undrawn. Cash stays in the equity bridge and is not subtracted here. Leases (rig and barge, about C$' + fmt((data.debt.leases.current + data.debt.leases.nonCurrent) / 1000, 1) + 'M) are excluded from this weight because those payments are a financing item beside capex; adding them here and in the cash flows would count them twice. Coupon ' + pct(est.inputs.costOfDebt) + ' is not a yield: the notes have no current price, so yield to the 14 Nov 2029 maturity is not calculated. Tax shield in the base row is ' + pct(est.inputs.taxShield) + '. Netherlands CIT and state profit share are not the same shield.'));
            if (est.waccRange) pane.appendChild(el('p', '', 'Provisional cost of equity ' + pct(est.costOfEquityRange[0]) + ' to ' + pct(est.costOfEquityRange[1]) + '. Provisional WACC ' + pct(est.waccRange[0]) + ' to ' + pct(est.waccRange[1]) + '. ' + cmp.note));
            est.gaps.forEach(function (g) { pane.appendChild(el('p', 'val-note', g)); });
            if (st.marketDoc && st.marketDoc.beta) pane.appendChild(el('p', 'val-note', 'Regression versus the S&P/TSX Composite on completed sessions: weekly beta ' + st.marketDoc.beta.weekly.beta + ' (standard error ' + st.marketDoc.beta.weekly.standardError + ', R-squared ' + st.marketDoc.beta.weekly.rSquared + ', n=' + st.marketDoc.beta.weekly.n + '). Daily beta ' + st.marketDoc.beta.daily.beta + ' (standard error ' + st.marketDoc.beta.daily.standardError + '). ' + st.marketDoc.beta.note));
            if (st.selectedQuote && st.selectedQuote.rejectedIncomplete) pane.appendChild(el('p', 'val-note', 'Rejected incomplete bar: ' + st.selectedQuote.rejectedIncomplete.date + ' raw close ' + st.selectedQuote.rejectedIncomplete.rawClose + '. ' + st.selectedQuote.rejectedIncomplete.reason));
            var sensRows = [0.095, 0.10, 0.102, 0.12].map(function (rate) {
                var run = scenarioRun(st.active, [{ type: 'set', path: 'scalars.discountRate', value: rate }]);
                return { cells: [pct(rate), money(run.commonPerShare), money(run.perShare)] };
            });
            pane.appendChild(table(['Discount rate', 'Common equity / basic share', 'Algebraic residual / basic share'], sensRows));
            pane.appendChild(el('p', 'val-note', '9.5%, 10.0%, and 10.2% are the user band and nearby points. 12% is the saved model assumption. 10% is also the reserve evaluator column, which is a different object from WACC. These rows do not replace the saved assumption.'));
        }
        pane.appendChild(el('h3', '', 'Why the published NAV, the DCF, and the price differ'));
        var open0 = cur;
        var openAssumed = scenarioRun(st.active, [{ type: 'set', path: 'scalars.nlOpeningTaxBase', value: 500000 }]);
        var life5 = scenarioRun(st.active, [{ type: 'set', path: 'scalars.nlTaxLifeYears', value: 5 }]);
        ['Effective dates: reserve NAV is the evaluator schedule at 31 Dec 2025. The DCF valuation date is ' + cur.inputs.scalars.valuationDate + '. The balance sheet is 30 Sep 2026.',
            'Price deck and FX: NAV uses the consultant deck in euros, converted at the NAV EUR/CAD. The DCF uses the scenario TTF path in CAD.',
            'Inventory and timing: NAV follows the evaluator life. The DCF develops booked reserves only as fast as the capital schedule allows.',
            'Capital, costs, hedges, and abandonment are inside one schedule or the other, not both as an extra deduction.',
            'Share count: per-share figures use basic shares at 30 Sep 2026 (' + fmt(cur.inputs.scalars.dilutedShares) + ' thousand). The diluted average (' + fmt(cur.inputs.scalars.dilutedProxy) + ' thousand) is disclosed and not used.',
            'Opening Netherlands tax base is undisclosed and saved as zero. That zero is not established by the filing. An explicit assumption of C$500 million changes common equity from ' + money(open0.commonPerShare) + ' to ' + money(openAssumed.commonPerShare) + ' (residual ' + money(openAssumed.perShare) + '). A 5-year tax life, still an assumption, gives common equity ' + money(life5.commonPerShare) + ' (residual ' + money(life5.perShare) + '). The saved baseline is unchanged.',
            'A primary tax-pool continuity schedule would resolve the opening base. The deferred-tax balance is not that pool.'
        ].forEach(function (s) { pane.appendChild(el('p', 'val-note', s)); });
        pane.appendChild(el('h3', '', 'Peer coverage'));
        if (C) (data.peerObservations || []).forEach(function (o) {
            var row = C.peerCoverage(o);
            var box = el('details');
            box.appendChild(el('summary', '', row.name + (row.confirmed ? ' · eligible metrics' : ' · not in the median')));
            row.eligible.forEach(function (s) { box.appendChild(el('p', '', s)); });
            row.exclusions.forEach(function (s) { box.appendChild(el('p', 'val-note', s)); });
            if (row.missing) box.appendChild(el('p', 'val-note', row.missing));
            pane.appendChild(box);
        });
        pane.appendChild(el('p', 'val-note', 'Sterling quotes in pence are not multiplied by a share count. GBP and GBp are not mixed. Six- and nine-month figures stay on their own period.'));
        pane.appendChild(el('h3', '', 'What the observed price requires'));
        if (!price) pane.appendChild(el('p', 'val-warn', 'No dated price is loaded, so nothing is solved.'));
        else if (C) {
            var cases = [
                { name: 'TTF shift, EUR/MWh, every period', lo: -40, hi: 80, show: function (v) { return (v > 0 ? '+' : '') + fmt(v, 1); }, ops: function (v) { return [{ type: 'add', key: 'ttf', value: v }]; } },
                { name: 'Capital efficiency, C$ thousands per flowing boe/d', lo: 6, hi: 80, show: function (v) { return fmt(v, 1); }, ops: function (v) { return [{ type: 'fill', key: 'capitalEfficiency', value: v }]; } },
                { name: 'Netherlands base decline', lo: 0.05, hi: 0.4, show: function (v) { return pct(v); }, ops: function (v) { return [{ type: 'set', path: 'scalars.nlBaseDecline', value: v }]; } }
            ];
            cases.forEach(function (c) {
                var sol = C.oneVariable(function (v) { return scenarioRun(st.active, c.ops(v)).perShare; }, price.value, c.lo, c.hi);
                pane.appendChild(el('p', '', c.name + ': ' + (sol.ok ? c.show(sol.value) : 'No feasible solution. ' + sol.reason)));
            });
            var ttf = C.oneVariable(function (v) { return scenarioRun(st.active, [{ type: 'add', key: 'ttf', value: v }]).perShare; }, price.value, -40, 80);
            if (ttf.ok) {
                var half = scenarioRun(st.active, [{ type: 'add', key: 'ttf', value: ttf.value / 2 }]);
                pane.appendChild(el('p', 'val-note', 'One combined illustration uses half of that TTF shift and leaves every other input fixed. The algebraic residual is then ' + money(half.perShare) + ', which is not the observed price. Other combinations can reach the same price. None of them is evidence of what investors believe. Contingent resources are not valued by multiplying volume by an equity value; they enter only when the contingent switch and its cost, timing, and chance are turned on in a scenario.'));
            }
        }
        var thesis = root.KutunThesis && root.KutunThesis.personalTenazThesis ? root.KutunThesis.personalTenazThesis('2026-12-16') : null;
        var saved = root.KutunThesis && root.localStorage ? root.KutunThesis.readStored(root.localStorage) : null;
        var live = saved && saved.ok ? saved.theses.filter(function (t) { return t.id === 'personal-tenaz-2026-12-16'; })[0] : null;
        var shown = live || thesis;
        if (C && shown) {
            pane.appendChild(el('h3', '', 'Thesis under investigation'));
            C.investigation(shown).forEach(function (row) { pane.appendChild(el('p', '', row[0] + ': ' + row[1])); });
        }
        pane.appendChild(el('p', '', 'Next catalyst on the timeline: year-end 2026 reserve report, expected 2027-03-31, official date not established. Next review date on the personal thesis: 2027-03-31.'));
        var details = el('details');
        details.appendChild(el('summary', '', 'Schedules and technical notes'));
        details.appendChild(el('p', 'val-note', 'Full statements, the forecast, the DCF bridge, and the reserve layers are on their own tabs. The saved discount rate is not overwritten by this screen.'));
        pane.appendChild(details);
        var q = el('select', 'k-select');
        ['What has to be true for the observed price?', 'What would the reserve report have to show?', 'Which peer metrics are actually comparable?'].forEach(function (s) {
            var o = el('option', '', s); o.value = s; q.appendChild(o);
        });
        q.value = st.reviewQuestion || q.options[0].value;
        q.addEventListener('change', function () { st.reviewQuestion = q.value; });
        pane.appendChild(q);
        pane.appendChild(btn('Copy Tenaz research review packet', function (ev) {
            if (!ev || !ev.isTrusted || !C) return;
            var wtxt = '';
            if (W && price) {
                var est2 = W.estimate({ equityValue: price.value * cur.inputs.scalars.dilutedShares / 1000, debtValue: data.debt.notes.carrying / 1000 });
                wtxt = est2.label + '. ' + (est2.waccRange ? (pct(est2.waccRange[0]) + ' to ' + pct(est2.waccRange[1])) : 'no range') + '. ' + est2.gaps.join(' ');
            }
            var peerTxt = (data.peerObservations || []).map(function (o) {
                var row = C.peerCoverage(o);
                return row.name + ': eligible ' + (row.eligible.join('; ') || 'none') + '. Excluded: ' + row.exclusions.join('; ');
            }).join('\n');
            var text = C.researchPacket({
                question: st.reviewQuestion,
                cutoff: data.market && data.market.informationCutoff,
                scenario: st.scenarios[st.active].label + ' ' + (cur.inputs.scalars.modelVersion || ''),
                quote: quote,
                entry: 'CAD 42.17 on 2026-12-14 is the reported entry and is not the market observation.',
                investigation: C.investigation(shown || {}),
                valuation: 'Common equity ' + money(cur.commonPerShare) + '. Algebraic residual ' + money(cur.perShare) + '. NAV after tax ' + money(navAT.perShare) + '.',
                wacc: wtxt,
                peers: peerTxt,
                implied: 'One-variable searches are on the decision screen. A feasible TTF shift is not a belief.',
                since: (live && live.reviews && live.reviews.length) ? (live.reviews.length + ' prior draft review(s).') : 'No previous accepted review is stored.',
                includePrivate: false
            });
            var box = el('textarea');
            box.value = text;
            box.readOnly = true;
            pane.appendChild(box);
            if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(text).catch(function () {});
        }));
        var review = el('textarea');
        review.placeholder = 'Paste a review. Headings: Findings, Evidence references, Alternative explanations, Suggested scenario tests, Research tasks.';
        pane.appendChild(review);
        pane.appendChild(btn('Preview review import', function () {
            if (!C) return;
            st.reviewDraft = C.previewReview(review.value);
            render();
        }));
        if (st.reviewDraft) {
            pane.appendChild(el('p', st.reviewDraft.ok ? 'val-ok' : 'val-bad', st.reviewDraft.ok ? st.reviewDraft.note : st.reviewDraft.error));
            if (st.reviewDraft.ok) pane.appendChild(btn('Accept as a dated draft', function () {
                var KT = root.KutunThesis;
                if (!KT || !live) { st.message = 'No saved personal thesis to attach this draft to. Nothing in the model changed.'; st.messageKind = 'bad'; render(); return; }
                var iso = new Date().toISOString();
                var next = C.acceptReviewDraft(live, st.reviewDraft, iso);
                var written = KT.commitSave(saved.theses, next, root.localStorage, iso, 'Research review accepted as a draft. Facts and model assumptions were not changed.');
                st.message = written.ok ? 'Draft review saved on the thesis. The valuation model was not changed.' : written.error;
                st.messageKind = written.ok ? 'ok' : 'bad';
                st.reviewDraft = null;
                render();
            }));
        }
    }

    function sectionSummary(pane) {
        var cur = scenarioRun(st.active);
        var res = cur.result;
        pane.appendChild(el('h2', '', 'Tenaz Energy (TSX: TNZ) — ' + st.scenarios[st.active].label + ' scenario'));
        pane.appendChild(el('p', 'val-note', 'Intrinsic value from a finite-life DCF of the modelled cash flows. It is not an expected market price and not a recommendation. Inputs are labelled actual, guidance, calibrated or assumption; see Assumptions and Sources.'));
        var navAT = T.navTable(data, cur.inputs, true), navBT = T.navTable(data, cur.inputs, false);
        var y27 = res.forecast.rows.filter(function (x) { return /^2027/.test(x.key); });
        var prod27 = y27.reduce(function (a, x) { return a + x.totalBoe * x.days; }, 0) / y27.reduce(function (a, x) { return a + x.days; }, 0);
        var cards = el('div', 'val-cards');
        function card(k, v, s) { var c = el('div', 'val-card'); c.appendChild(el('div', 'k', k)); c.appendChild(el('div', 'v', v)); if (s) c.appendChild(el('div', 's', s)); cards.appendChild(c); }
        var edited = Object.keys(st.edits[st.active] || {});
        pane.appendChild(el('p', 'val-note', 'Model ' + (cur.inputs.scalars.modelVersion || '') + '. Common equity uses basic shares outstanding at 30 Sep 2026 (' + fmt(cur.inputs.scalars.dilutedShares) + ' thousand). The Q3 diluted weighted average of ' + fmt(cur.inputs.scalars.dilutedProxy) + ' thousand is a proxy and is not the denominator. Intrinsic value is not the observed market price.'));
        if (edited.length) pane.appendChild(el('p', 'val-warn', 'This built-in scenario has ' + edited.length + ' saved edit(s) in this browser, kept as you left them: ' + edited.slice(0, 8).join(', ') + (edited.length > 8 ? '…' : '') + '. Reset on the Scenarios tab restores the code defaults. Unedited ' + st.scenarios[st.active].label + ' common equity is ' + money(run(applyOps(base, st.scenarios[st.active].ops)).commonPerShare) + ' per share.'));
        if (st.baseline) pane.appendChild(el('p', 'val-note', 'Frozen Stage 4 baseline (read-only): C$' + fmt(st.baseline.base.perShare, 2) + ' per share at ' + pct(st.baseline.discountRate) + ', valuation date ' + st.baseline.valuationDate + '. The same frozen model at 11.3% is C$' + fmt(st.baseline.at11_3pct.perShare, 2) + '. That 11.3% figure is a saved discount-rate edit.'));
        if (st.auditBaseline) pane.appendChild(el('p', 'val-note', 'Frozen audit baseline (read-only, ' + st.auditBaseline.git + '): common equity C$' + fmt(st.auditBaseline.base.commonPerShare, 2) + ' per share. Immediate capex deduction, Canada tax rate zero, diluted average ' + fmt(st.auditBaseline.dilutedShares) + ' thousand, valuation date ' + st.auditBaseline.valuationDate + '.'));
        card('Common equity per share', money(cur.commonPerShare), 'Discount rate ' + pct(cur.inputs.scalars.discountRate) + ', valuation date ' + cur.inputs.scalars.valuationDate + (data.market ? ', cutoff ' + data.market.informationCutoff : '') + (cur.shortfall < 0 ? '. Residual per share would be ' + money(cur.perShare) + '; that is not shown as a price.' : ''));
        card('Enterprise value', mm(cur.ev), 'PV of unlevered cash flow after the valuation date. No terminal value.');
        card('Equity value', mm(cur.equity), fmt(cur.inputs.scalars.dilutedShares) + 'k basic shares at 30 Sep 2026. Q3 diluted average ' + fmt(cur.inputs.scalars.dilutedProxy) + 'k is not used.');
        if (cur.shortfall < 0) card('Residual shortfall', mm(cur.shortfall), 'Claims exceed asset value. Common equity is shown as zero. Limited liability is applied; option value is not modelled.');
        card('Reserve NAV after tax', money(navAT.perShare), 'Before tax ' + money(navBT.perShare) + ' (consultant deck, 10%)');
        card('2027 production', fmt(prod27) + ' boe/d', 'Guidance 26,000-30,000');
        var price = currentPrice();
        card('Market price observation', price ? money(price.value) : 'None', price ? (price.date + ' · ' + price.source) : 'Enter a sourced price below');
        if (price) card('Valuation gap, floored common equity versus price', pct(cur.commonPerShare / price.value - 1), 'This uses common equity after the zero floor. It is not an expected return. The algebraic residual is ' + money(cur.perShare) + '.');
        pane.appendChild(cards);
        pane.appendChild(el('h3', '', 'Method weights'));
        pane.appendChild(el('p', 'val-note', 'DCF, reserve NAV, and a comparable multiple are different methods. They are not averaged unless you enter weights that sum to 1. An empty weight means that method is shown and not blended. The blend is not a new cash-flow model.'));
        var w = st.weights || { dcf: '', nav: '', comps: '' };
        var wrow = el('div', 'val-row');
        function weightInput(key, label) {
            var input = numInput(w[key], '0.01');
            input.setAttribute('aria-label', label + ' weight');
            input.addEventListener('change', function () {
                if (!st.weights) st.weights = { dcf: '', nav: '', comps: '' };
                st.weights[key] = input.value === '' ? '' : parseFloat(input.value);
                persist();
                render();
            });
            wrow.appendChild(field(label, input));
        }
        weightInput('dcf', 'DCF weight');
        weightInput('nav', 'NAV weight');
        weightInput('comps', 'Comps weight');
        pane.appendChild(wrow);
        var compImplied = null;
        (data.peerObservations || []).forEach(function (o) {
            if (!o.confirmed || o.currency !== 'CAD' || !isNum(o.marketCap) || !isNum(o.netDebt) || !isNum(o.ffo) || !(o.ffo > 0)) return;
            var mult = (o.marketCap + o.netDebt) / o.ffo;
            var ltmFfo = null;
            try {
                var S = data.statements.data;
                var l = F.ltm(F.normalizePeriod(S.FY2025), F.normalizePeriod(S['9M2026']), F.normalizePeriod(S['9M2025']));
                ltmFfo = l.ffo / 1000;
            } catch (e) { ltmFfo = null; }
            if (isNum(ltmFfo) && isNum(data.debt.netDebtQ3.value)) compImplied = (mult * ltmFfo - data.debt.netDebtQ3.value / 1000) / (cur.inputs.scalars.dilutedShares / 1000);
        });
        var parts = [['DCF common equity', cur.commonPerShare], ['NAV after tax', navAT.perShare], ['CAD comps, EV/FFO', compImplied]];
        var blend = null;
        var nums = [w.dcf, w.nav, w.comps].map(function (x) { return x === '' || x == null ? null : Number(x); });
        if (nums.every(isNum) && Math.abs(nums[0] + nums[1] + nums[2] - 1) < 0.001 && parts.every(function (p) { return isNum(p[1]); })) {
            blend = nums[0] * parts[0][1] + nums[1] * parts[1][1] + nums[2] * parts[2][1];
        }
        pane.appendChild(el('p', '', parts.map(function (p) { return p[0] + ' ' + (isNum(p[1]) ? money(p[1]) : 'n/a'); }).join(' · ') + (blend == null ? '. No blend.' : '. Weighted blend ' + money(blend) + '.')));
        if (price) {
            var implied = F.bisect(function (v) { return perShareWith(st.active, [{ type: 'add', key: 'ttf', value: v }]); }, price.value, -40, 80, { tol: 0.05, maxIter: 28 });
            pane.appendChild(el('p', 'val-note', implied.ok
                ? ('Market-implied expectation: the observed ' + money(price.value) + ' equals this scenario\'s algebraic residual if TTF is shifted by ' + (implied.value > 0 ? '+' : '') + fmt(implied.value, 1) + ' EUR/MWh in every period. Common equity stays floored at zero when the residual is negative. The shift is not the base case.')
                : ('Market-implied expectation: no TTF shift between -40 and +80 EUR/MWh makes this scenario\'s residual equal the observed ' + money(price.value) + '. The market price and the model are different objects.')));
        }
        pane.appendChild(el('h3', '', 'Scenarios'));
        pane.appendChild(scenarioTable(false));
        var negative = st.order.filter(function (id) { return scenarioRun(id).equity < 0; });
        if (negative.length) pane.appendChild(el('p', 'val-note val-warn', 'Residual shortfall in ' + negative.map(function (id) { return st.scenarios[id].label; }).join(', ') + ': modelled cash flows do not cover the claims in the bridge. Common equity is shown as C$0. The shortfall is a financing diagnostic, not a negative stock price. No option value is added.'));
        pane.appendChild(el('h3', '', 'Market price observation'));
        priceForm(pane);
        pane.appendChild(el('h3', '', 'What drives this value'));
        var ufcf = res.dcf.detail;
        var near = ufcf.filter(function (d) { return d.t < 2.25; }).reduce(function (a, d) { return a + d.pv; }, 0);
        var tail = ufcf.filter(function (d) { return d.ufcf < 0; }).reduce(function (a, d) { return a + d.pv; }, 0);
        var hedge = res.forecast.rows.reduce(function (a, x) { return a + (x.beforeValuation ? 0 : x.hedge); }, 0);
        pane.appendChild(el('p', '', 'Present value through 2028: ' + mm(near) + '. Negative late-life cash flows, mostly abandonment: ' + mm(tail) + '. Undiscounted hedge settlements in the forecast: ' + mm(hedge) + '. Production is capped by booked reserves (base ' + fmt(res.forecast.caps.base / 1000, 1) + ' MMboe, development ' + fmt(res.forecast.caps.dev / 1000, 1) + ' MMboe), so the last producing period is ' + res.forecast.lastProducingPeriod + '.'));
        pane.appendChild(el('h3', '', 'Completed and missing'));
        var ul = el('ul');
        ['Historical statements FY2021-FY2025 and 9M 2025/2026 reconciled (see Sources).',
            'Forecast, DCF, NAV, scenarios, sensitivities and reverse DCF are calculated from the inputs shown.',
            'Still missing: year-end 2026 reserves, an ICE settlement file (the 15 Dec 2026 Elexys screen is a separate scenario), disclosed Netherlands and Canada tax-pool balances, and LTM EBITDA. Vermilion LTM FFO and FCF are entered; Serica H1 figures are in US dollars and are not in the median.',
            'The May 14, 2026 note used a different price deck, a C$85 base and a different liability and tax setup. This model is not fitted to that target.'].forEach(function (s) { ul.appendChild(el('li', '', s)); });
        pane.appendChild(ul);
        if (!st.changeBridge) st.changeBridge = T.changeFromFrozen(data);
        var cb = st.changeBridge;
        pane.appendChild(el('h3', '', 'From the frozen C$7.07 case to this model'));
        pane.appendChild(el('p', 'val-note', 'Steps are sequential and use the algebraic residual per share, so a negative residual is not shown as zero. Depreciation is applied before the loss pool. Reversing that order would assign more of the net change to depreciation, because the loss pool would absorb income that immediate expensing had already sheltered.'));
        pane.appendChild(table(['Step', { label: 'Change C$/share', cls: 'num' }, { label: 'Residual C$/share', cls: 'num' }], [{ cells: ['Frozen audit case', '', { text: money(cb.start), cls: 'num' }] }].concat(cb.steps.map(function (s) {
            return { cells: [s.label, { text: (s.delta > 0 ? '+' : '') + fmt(s.delta, 2), cls: 'num' }, { text: money(s.value), cls: 'num' }] };
        }))));
    }

    function filedPrice() {
        var p = data && data.market && data.market.price;
        if (p && isNum(p.value)) return p;
        return null;
    }
    function currentPrice() {
        if (st.price && isNum(st.price.value)) return st.price;
        if (st.selectedQuote && st.selectedQuote.ok && isNum(st.selectedQuote.value)) return st.selectedQuote;
        var filed = filedPrice();
        if (filed) return filed;
        if (st.cachedQuote) return st.cachedQuote;
        return null;
    }
    function priceForm(pane) {
        var p = st.price || {};
        var row = el('div', 'val-row');
        var v = numInput(p.value, '0.01'), d = textInput(p.date || ''), s = textInput(p.source || '', true), u = textInput(p.url || '', true);
        d.placeholder = 'YYYY-MM-DD';
        s.placeholder = 'Source (e.g. TSX close, broker screen)';
        u.placeholder = 'https:// link (optional)';
        row.appendChild(field('Price C$', v));
        row.appendChild(field('Date', d));
        row.appendChild(field('Source', s));
        row.appendChild(field('URL', u));
        var msg = el('span', 'val-note');
        row.appendChild(btn('Save observation', function () {
            var val = parseFloat(v.value);
            if (!isNum(val) || val <= 0) { msg.textContent = 'Enter a positive price.'; return; }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(d.value)) { msg.textContent = 'Enter the observation date as YYYY-MM-DD.'; return; }
            if (!s.value.trim()) { msg.textContent = 'Name the source. Unsourced prices are not accepted.'; return; }
            if (u.value && !/^https?:[/][/]/i.test(u.value)) { msg.textContent = 'The link must start with http:// or https://.'; return; }
            st.price = { value: val, date: d.value, source: s.value.trim(), url: u.value.trim(), currency: 'CAD', origin: 'manual', recorded: new Date().toISOString() };
            persist();
            render();
        }, 'primary'));
        if (st.price) row.appendChild(btn('Clear', function () { st.price = null; persist(); render(); }));
        row.appendChild(msg);
        pane.appendChild(row);
        var filed = filedPrice();
        if (filed) pane.appendChild(el('p', 'val-note', 'Filed observation: ' + money(filed.value) + ' ' + (filed.currency || 'CAD') + ' close on ' + filed.date + ', ' + filed.listing + '. ' + filed.source + '. ' + (filed.note || '')));
        if (st.price) pane.appendChild(el('p', 'val-note', 'Your saved observation is used for the comparison above. Clear it to use the filed observation.'));
        else if (st.cachedQuote) pane.appendChild(el('p', 'val-note', 'Quote cache: ' + money(st.cachedQuote.value) + ' on ' + st.cachedQuote.date + ' (' + st.cachedQuote.source + ').'));
    }

    function scenarioTable(actions) {
        var price = currentPrice();
        var rows = st.order.map(function (id) {
            var r = scenarioRun(id);
            var nav = T.navTable(data, r.inputs, true);
            var cells = [
                { text: st.scenarios[id].label + (id === st.active ? ' (active)' : '') + (Object.keys(st.edits[id] || {}).length ? ' · edited' : '') },
                { text: mm(r.ev), cls: 'num' }, { text: mm(r.equity), cls: 'num' }, { text: money(r.commonPerShare), cls: 'num' },
                { text: money(nav.perShare), cls: 'num' },
                { text: price ? pct(r.commonPerShare / price.value - 1) : 'Needs price', cls: 'num' }
            ];
            if (actions) {
                var box = el('span');
                if (id !== st.active) box.appendChild(btn('Activate', function () { st.active = id; persist(); render(); }));
                box.appendChild(btn('Reset', function () { delete st.edits[id]; persist(); render(); }));
                if (!BUILT_IN[id]) box.appendChild(btn('Delete', function () {
                    delete st.scenarios[id]; delete st.edits[id];
                    st.order = st.order.filter(function (x) { return x !== id; });
                    if (st.active === id) st.active = 'base';
                    persist(); render();
                }));
                cells.push({ node: box });
            }
            return { cells: cells, cls: id === st.active ? 'sub' : '' };
        });
        var heads = ['Scenario', { label: 'EV', cls: 'num' }, { label: 'Equity', cls: 'num' }, { label: 'Per share (DCF)', cls: 'num' }, { label: 'NAV AT / share', cls: 'num' }, { label: 'vs observed price', cls: 'num' }];
        if (actions) heads.push('');
        return table(heads, rows);
    }

    function sectionHistorical(pane) {
        pane.appendChild(el('h2', '', 'Historical financials'));
        pane.appendChild(el('p', 'val-note', 'Reported figures in C$ thousands, from the annual reports and the Q3 2026 interim report. FY2024 uses the reclassified comparatives in the 2025 annual report. LTM = FY2025 + 9M 2026 - 9M 2025. Blue cells are actuals; grey cells are calculated.'));
        legend(pane);
        var h = historicalRows();
        sheet(pane, { label: 'Historical financials', corner: 'C$ thousands', cols: h.cols, rows: h.rows, onEdit: function () {} });
    }

    function legend(pane) {
        var l = el('div', 'sheet-legend');
        [['l-actual', 'Actual'], ['l-input', 'Input'], ['l-guidance', 'Guidance-based input'], ['l-calc', 'Calculated'], ['l-na', 'Unavailable']].forEach(function (x) { l.appendChild(el('span', x[0], x[1])); });
        pane.appendChild(l);
    }

    function sectionOperating(pane) {
        var r = scenarioRun(st.active);
        pane.appendChild(el('h2', '', 'Operating model'));
        pane.appendChild(el('p', 'val-note', 'Quarterly to 2028, then annual to 2050. Production is base decline plus development cohorts from capital, capped by booked reserves (PDP + PDNP for base; PUD + developed share of probable for development). Edit drivers in Assumptions.'));
        var roll = T.reserveRollforward(data, r.result);
        pane.appendChild(el('h3', '', 'Reserve roll-forward (Mboe)'));
        pane.appendChild(el('p', 'val-note', roll.endpoint + ' ' + roll.grossNote + ' ' + roll.pdnpNote));
        pane.appendChild(table(['Year', { label: 'Opening', cls: 'num' }, { label: 'Production', cls: 'num' }, { label: 'Additions', cls: 'num' }, { label: 'Revisions', cls: 'num' }, { label: 'Closing', cls: 'num' }, 'Kind'], roll.rows.map(function (x) {
            return { cells: [x.year, { text: fmt(x.opening, 0), cls: 'num' }, { text: fmt(x.production, 0), cls: 'num' }, { text: fmt(x.additions, 0), cls: 'num' }, { text: 'n/a', cls: 'num' }, { text: fmt(x.closing, 0), cls: 'num' }, x.kind] };
        })));
        var c = roll.classifications;
        pane.appendChild(el('p', 'val-note', 'Opening at ' + roll.effective + ', company interest, Mboe. Netherlands PDP ' + fmt(c.netherlands.pdp, 0) + ', PDNP ' + fmt(c.netherlands.pdnp, 0) + ', PUD ' + fmt(c.netherlands.pud, 0) + ', probable ' + fmt(c.netherlands.probable, 0) + '. Canada PDP ' + fmt(c.canada.pdp, 0) + ', PDNP ' + fmt(c.canada.pdnp, 0) + ', PUD ' + fmt(c.canada.pud, 0) + ', probable ' + fmt(c.canada.probable, 0) + '. Total 2P ' + fmt(c.total.twoP, 0) + '. The model develops ' + pct(r.inputs.scalars.probableDevPct, 0) + ' of probable and none of 2C unless that switch is on. Capital efficiency is calibrated, not disclosed, and every developed barrel carries its development capex and operating costs.'));
        legend(pane);
        var S = r.inputs.scalars;
        var rows = [
            { label: 'Prices', type: 'head', cells: r.result.forecast.rows.map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'TTF (EUR/MWh)', function (x) { return x.ttf; }, { d: 1, formula: S.ttfMode === 'macro' ? 'Base path + macro driver transmission' : 'Direct TTF path' }),
            seriesRow(r, 'EUR/CAD', function (x) { return x.eurcad; }, { d: 3 }),
            seriesRow(r, 'TTF (C$/Mcf)', function (x) { return x.ttfCadMcf; }, { d: 2, formula: 'TTF x EUR/CAD x ' + S.mwhPerMcf.toFixed(4) + ' MWh/Mcf' }),
            seriesRow(r, 'Netherlands realized gas (C$/Mcf)', function (x) { return x.nlGasPrice; }, { d: 2, formula: 'TTF C$/Mcf x realized factor' }),
            seriesRow(r, 'WTI (US$/bbl)', function (x) { return x.wti; }, { d: 1 }),
            { label: 'Production (boe/d)', type: 'head', cells: r.result.forecast.rows.map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'Base (existing wells)', function (x) { return x.baseBoe; }, { formula: 'Exponential decline from Q3 2026 rates, capped by base reserves' }),
            seriesRow(r, 'Development adds', function (x) { return x.devBoe; }, { formula: 'Cohorts: dev capex / capital efficiency x success x WI, then new-well decline' }),
            seriesRow(r, 'Netherlands', function (x) { return x.nlBoe; }),
            seriesRow(r, 'Canada', function (x) { return x.caBoe; }),
            seriesRow(r, 'Total', function (x) { return x.totalBoe; }, { type: 'sub' }),
            seriesRow(r, 'Gas (Mcf/d)', function (x) { return x.gasMcfd; }),
            seriesRow(r, 'Cumulative base (Mboe)', function (x) { return x.cumBaseMboe; }, { d: 0 }),
            seriesRow(r, 'Cumulative development (Mboe)', function (x) { return x.cumDevMboe; }, { d: 0 }),
            { label: 'Hedging', type: 'head', cells: r.result.forecast.rows.map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'TTF volume hedged (%)', function (x) { return x.ttfHedgedPct * 100; }, { d: 0, formula: 'Hedged MWh / Netherlands gas MWh' }),
            seriesRow(r, 'Realized gas after hedges (C$/Mcf)', function (x) { return x.realizedGasAfterHedge; }, { d: 2 })
        ];
        sheet(pane, { label: 'Operating model', corner: 'Period', cols: forecastCols(r), rows: rows, onEdit: function () {} });
    }

    function sectionAssumptions(pane) {
        var r = scenarioRun(st.active);
        var e = st.edits[st.active] || {};
        pane.appendChild(el('h2', '', 'Assumptions — ' + st.scenarios[st.active].label));
        pane.appendChild(el('p', 'val-note', 'Yellow cells are inputs for the active scenario. Edits apply only to this scenario. Copy and paste ranges from a spreadsheet. ' + (st.scenarios[st.active].ops.length ? 'This scenario also applies: ' + st.scenarios[st.active].ops.map(function (o) { return o.label || o.type; }).join('; ') + '.' : '')));
        legend(pane);
        var cols = T.PERIODS.map(function (p) { return p.label; });
        var rows = [], group = '';
        cat.filter(function (c) { return c.kind === 'series'; }).forEach(function (c) {
            if (c.group !== group) { group = c.group; rows.push({ label: group, type: 'head', cells: cols.map(function () { return { text: '', cls: 'na' }; }) }); }
            rows.push({ label: c.label + ' (' + c.unit + ')', title: c.note, key: c.key, cells: keys.map(function (k) {
                var path = 'series.' + c.key + '.' + k;
                var v = r.inputs.series[c.key][k];
                return { v: v, cls: c.basis === 'guidance' ? 'guidance' : 'input', d: Math.abs(v) < 10 && v % 1 !== 0 ? 3 : (Math.abs(v) < 1000 ? 1 : 0), path: path, edited: path in e, source: (c.basis + (c.source ? ' · ' + c.source : '')) + (c.note ? ' · ' + c.note : '') };
            }) });
        });
        var reset = el('div', 'val-row');
        sheet(pane, { label: 'Series assumptions', corner: 'Driver', cols: cols, rows: rows, onEdit: setEdits, onInspect: function (g, insp) {
            var key = g.row.key;
            if (!key) return;
            insp.appendChild(doc.createTextNode(' '));
            insp.appendChild(btn('Reset ' + g.row.label, function () { resetDriver(key); }));
        } });
        pane.appendChild(reset);
        pane.appendChild(el('h3', '', 'Scalar inputs'));
        var srows = [];
        cat.filter(function (c) { return c.kind === 'scalar'; }).forEach(function (c) {
            var v = r.inputs.scalars[c.key];
            var path = 'scalars.' + c.key;
            var input;
            if (typeof v === 'string') {
                input = textInput(v);
                if (c.key === 'ttfMode') { input = el('select', 'k-select'); ['direct', 'macro'].forEach(function (m) { var o = el('option', '', m); o.value = m; input.appendChild(o); }); input.value = v; }
            } else input = numInput(v, 'any');
            input.setAttribute('aria-label', c.label);
            input.addEventListener('change', function () {
                var val = typeof v === 'string' ? input.value : parseFloat(input.value);
                if (typeof v !== 'string' && !isNum(val)) return;
                if (c.key === 'valuationDate' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                setEdits([{ path: path, value: val }]);
            });
            var resetB = path in e ? btn('Reset', function () { resetDriver(c.key); }) : el('span');
            srows.push({ cells: [c.group, c.label, { node: input }, c.unit, c.basis + (path in e ? ' (edited)' : ''), (c.note || '') + (c.source ? ' Source: ' + c.source : ''), { node: resetB }] });
        });
        pane.appendChild(table(['Group', 'Input', 'Value', 'Unit', 'Basis', 'Note and source', ''], srows));
    }

    function sectionForecast(pane) {
        var r = scenarioRun(st.active);
        pane.appendChild(el('h2', '', 'Financial forecast (C$ thousands)'));
        pane.appendChild(el('p', 'val-note', 'Unlevered: interest is not deducted in the tax schedule and the note coupon sits in the equity bridge. Netherlands development capex is depreciated straight-line. Canada uses a declining-balance pool at the Canada rate. Losses and carry-back are in the tax rows.'));
        legend(pane);
        var rows = [
            seriesRow(r, 'Netherlands sales', function (x) { return x.salesNl; }),
            seriesRow(r, 'Canada sales', function (x) { return x.salesCa; }),
            seriesRow(r, 'Sales', function (x) { return x.sales; }, { type: 'sub' }),
            seriesRow(r, 'Royalties', function (x) { return -x.royalties; }),
            seriesRow(r, 'Operating expense', function (x) { return -x.opex; }, { formula: 'Fixed per year x inflation + variable per boe' }),
            seriesRow(r, 'Transportation', function (x) { return -x.transport; }),
            seriesRow(r, 'Field netback', function (x) { return x.fieldNetback; }, { type: 'sub' }),
            seriesRow(r, 'G&A', function (x) { return -x.ga; }),
            seriesRow(r, 'EBITDA', function (x) { return x.ebitda; }, { type: 'sub' }),
            seriesRow(r, 'Hedge settlements', function (x) { return x.hedge; }, { formula: 'Sum of swap and option payoffs on the Q3 2026 hedge book (plus extra swaps) x volume x FX' }),
            seriesRow(r, 'Tax depreciation', function (x) { return -x.taxDep; }, { formula: 'Netherlands straight-line on forecast capex over the tax life, plus the Canada declining-balance deduction' }),
            seriesRow(r, 'Cash tax (incl. windfall)', function (x) { return -x.cashTax; }),
            seriesRow(r, 'Of which tax refund', function (x) { return x.taxRefund || 0; }, { formula: 'Carry-back limited to tax already accrued in the model' }),
            seriesRow(r, 'Netherlands loss pool, end', function (x) { return x.nlLossClose; }),
            seriesRow(r, 'Maintenance capex', function (x) { return -x.capexMaint; }),
            seriesRow(r, 'Development capex', function (x) { return -x.capexDev; }),
            seriesRow(r, 'Exploration capex', function (x) { return -x.capexExpl; }),
            seriesRow(r, 'Working capital change', function (x) { return -x.wcChange; }),
            seriesRow(r, 'Abandonment', function (x) { return -x.abandonment; }, { formula: 'Annual spend while producing; remainder over the tail years after the last producing period' }),
            seriesRow(r, 'TEN earn-out payment', function (x) { return -x.contingentPayment; }, { formula: '25% x TEN share x Netherlands share of 2027 free cash flow, paid Q1 2028' }),
            seriesRow(r, 'Unlevered free cash flow', function (x) { return x.ufcf; }, { type: 'sub', formula: 'EBITDA + hedges - tax - capex - working capital - abandonment - earn-out' })
        ];
        sheet(pane, { label: 'Financial forecast', corner: 'C$ thousands', cols: forecastCols(r), rows: rows, onEdit: function () {} });
    }

    function sectionDcf(pane) {
        var r = scenarioRun(st.active);
        var S = r.inputs.scalars;
        pane.appendChild(el('h2', '', 'Discounted cash flow'));
        pane.appendChild(el('p', 'val-note', 'Finite life. No perpetuity. A period that straddles the valuation date is included only for the days still ahead, discounted from the midpoint of that stub. Cash tax is Netherlands CIT plus state profit share, not the old flat 30%.'));
        var row = el('div', 'val-row');
        var rate = numInput(S.discountRate * 100, '0.25');
        rate.addEventListener('change', function () { var v = parseFloat(rate.value); if (isNum(v) && v > 0 && v < 50) setEdits([{ path: 'scalars.discountRate', value: v / 100 }]); });
        var date = textInput(S.valuationDate);
        date.addEventListener('change', function () { if (/^\d{4}-\d{2}-\d{2}$/.test(date.value)) setEdits([{ path: 'scalars.valuationDate', value: date.value }]); });
        row.appendChild(field('Discount rate %', rate));
        row.appendChild(field('Valuation date', date));
        pane.appendChild(row);
        var det = r.result.dcf.detail;
        var cols = det.map(function (d) { return d.label; });
        var rows = [
            { label: 'Unlevered FCF (full period)', cells: det.map(function (d) { return { v: d.ufcf, cls: 'calc' }; }) },
            { label: 'Fraction after valuation date', cells: det.map(function (d) { return { v: d.frac, cls: 'calc', d: 3 }; }) },
            { label: 'Included in the DCF', cells: det.map(function (d) { return { v: d.included, cls: 'calc' }; }) },
            { label: 'Years from valuation date (mid-period)', cells: det.map(function (d) { return { v: d.t, cls: 'calc', d: 3 }; }) },
            { label: 'Discount factor', cells: det.map(function (d) { return { v: d.df, cls: 'calc', d: 4, formula: '1 / (1 + ' + S.discountRate + ')^t' }; }) },
            { label: 'Present value', type: 'sub', cells: det.map(function (d) { return { v: d.pv, cls: 'calc' }; }) }
        ];
        sheet(pane, { label: 'DCF', corner: 'C$ thousands', cols: cols, rows: rows, onEdit: function () {} });
        pane.appendChild(el('h3', '', 'Equity bridge'));
        var b = r.result.bridge;
        var brows = [{ cells: ['Enterprise value (sum of PV)', { text: fmt(b.enterpriseValue), cls: 'num' }, { text: fmt(b.enterpriseValue), cls: 'num' }, ''], cls: 'sub' }];
        b.lines.forEach(function (l) { brows.push({ cls: l.inForecast ? 'off' : '', cells: [l.label, { text: fmt(l.amount), cls: 'num' }, { text: fmt(l.applied), cls: 'num' }, (l.inForecast ? 'Not deducted: already in the forecast. ' : '') + l.note] }); });
        brows.push({ cls: 'sub', cells: ['Residual equity (can be negative)', '', { text: fmt(b.equityValue), cls: 'num' }, 'Enterprise value plus applied bridge items.'] });
        brows.push({ cells: ['Common equity (limited liability)', '', { text: fmt(b.commonEquity), cls: 'num' }, 'Zero when the residual is negative. Option value is excluded.'] });
        brows.push({ cells: ['Residual shortfall', '', { text: fmt(b.shortfall), cls: 'num' }, 'Shown only as a diagnostic. Not a share price.'] });
        brows.push({ cells: ['Shares used (thousands)', '', { text: fmt(b.dilutedShares), cls: 'num' }, 'Basic shares outstanding at 2026-09-30. The Q3 diluted weighted average of ' + fmt(S.dilutedProxy) + ' thousand is not applied.'] });
        brows.push({ cls: 'sub', cells: ['Common equity per share', '', { text: money(b.commonPerShare), cls: 'num' }, 'Residual per share, if different, is ' + money(b.perShare) + '.'] });
        pane.appendChild(table(['Item', { label: 'Balance', cls: 'num' }, { label: 'Applied', cls: 'num' }, 'Treatment'], brows));
        if (r.result.stubRoll) {
            pane.appendChild(el('h3', '', 'Cash roll-forward, 1 Oct 2026 to the valuation date'));
            pane.appendChild(el('p', 'val-note', 'The unlevered piece is ' + mm(r.result.stub.amount) + '. Financing lines sit outside it. Reported items are marked; the operating lines are a proration of the Q4 model, not a filed quarter.'));
            pane.appendChild(table(['Movement', { label: 'C$ thousands', cls: 'num' }, 'Kind', 'Basis'], r.result.stubRoll.lines.map(function (l) {
                return { cells: [l.label, { text: fmt(l.amount), cls: 'num' }, l.kind, l.note] };
            }).concat([{ cls: 'sub', cells: ['Net cash effect', { text: fmt(r.result.stubRoll.netCash), cls: 'num' }, '', 'Unlevered portion plus financing. Lease principal is excluded so it is not deducted twice.'] }])));
        }
    }

    function sectionNav(pane) {
        var r = scenarioRun(st.active);
        pane.appendChild(el('h2', '', 'Reserve NAV'));
        pane.appendChild(el('p', 'val-note', 'Built from the evaluator\u2019s reserve values (effective 2025-12-31, consultant price deck, EUR converted at the NAV EUR/CAD). Decommissioning is inside the reserve values. Hedges are excluded from reserve values, so the derivative liability is deducted here.'));
        var wrap = el('div', 'val-row');
        wrap.style.alignItems = 'flex-start';
        [false, true].forEach(function (at) {
            var n = T.navTable(data, r.inputs, at);
            var box = el('div');
            box.appendChild(el('h3', '', (at ? 'After tax' : 'Before tax') + ' at ' + pct(n.rate, 0)));
            box.appendChild(table(['Layer or adjustment', { label: 'C$ thousands', cls: 'num' }, { label: 'Cumulative', cls: 'num' }], n.rows.map(function (x) {
                return { cls: x.included ? '' : 'off', cells: [x.label + (x.included ? '' : ' (excluded)'), { text: fmt(x.value), cls: 'num' }, { text: x.included ? fmt(x.cumulative) : '', cls: 'num' }] };
            }).concat([{ cls: 'sub', cells: ['NAV', { text: fmt(n.total), cls: 'num' }, ''] }, { cls: 'sub', cells: ['NAV per basic share', { text: money(n.perShare), cls: 'num' }, '30 Sep 2026 basic count. The diluted average is not the denominator.'] }])));
            wrap.appendChild(box);
        });
        pane.appendChild(wrap);
        var at10 = run(F.applyOverrides(r.inputs, { 'scalars.discountRate': 0.10 }));
        pane.appendChild(el('h3', '', 'Why NAV and DCF differ'));
        var ul = el('ul');
        ['Price deck: NAV uses the January 2026 consultant deck; the DCF uses the scenario TTF path (' + fmt(r.result.forecast.rows[0].ttf, 1) + ' EUR/MWh in Q4 2026).',
            'Discount rate: NAV is at 10%; the DCF is at ' + pct(r.inputs.scalars.discountRate) + '. At 10% the DCF gives ' + money(at10.perShare) + ' per share.',
            'Hedges: NAV deducts the C$' + fmt(data.debt.derivativesNetLiabilityQ3 / 1000, 1) + 'M mark-to-market liability; the DCF pays settlements at the scenario prices.',
            'Volumes and timing: the evaluator schedules 2P development over a longer life; the DCF develops booked reserves as fast as guided capital allows, then stops.',
            'Tax: the before-tax NAV ignores tax; the DCF applies cash tax each period.'].forEach(function (s) { ul.appendChild(el('li', '', s)); });
        pane.appendChild(ul);
    }

    function sectionComps(pane) {
        pane.appendChild(el('h2', '', 'Comparable companies'));
        if (st.peerDoc && root.KutunPeers) {
            var sets = root.KutunPeers.subsets(st.peerDoc);
            pane.appendChild(el('p', '', sets.ffo.metric + ': ' + sets.ffo.count + ' eligible. Median ' + (sets.ffo.median == null ? 'n/a' : fmt(sets.ffo.median, 2) + 'x ' + sets.ffo.currency) + '. ' + sets.ffo.excluded));
            pane.appendChild(el('p', '', sets.ebitdax.metric + ': ' + sets.ebitdax.count + ' eligible. Median ' + (sets.ebitdax.median == null ? 'n/a' : fmt(sets.ebitdax.median, 2) + 'x ' + sets.ebitdax.currency) + '. ' + sets.ebitdax.excluded));
            (st.peerDoc.companies || []).forEach(function (c) {
                var box = el('details');
                box.appendChild(el('summary', '', c.name + ' · ' + c.listing + (c.confirmed ? '' : ' · not in an eligible median')));
                box.appendChild(el('p', '', c.exposure || ''));
                box.appendChild(el('p', '', c.versusTenaz || ''));
                (c.eligible || []).forEach(function (s) { box.appendChild(el('p', '', 'Eligible: ' + s)); });
                (c.excluded || []).forEach(function (s) { box.appendChild(el('p', 'val-note', 'Excluded: ' + s)); });
                pane.appendChild(box);
            });
            pane.appendChild(el('p', 'val-note', 'EV per reserve barrel and EV per flowing barrel are not stand-alone values. A low ratio can be undeveloped barrels, tax, decline, or a liability. Listing country is not the eligibility test.'));
        }
        pane.appendChild(el('p', 'val-note', 'Peers are candidates until you confirm the listing and enter sourced figures with a date and currency. Only confirmed peers with inputs enter the medians. Enter figures in C$ millions (convert at the stated date).'));
        var filedPeers = {};
        (data.peerObservations || []).forEach(function (o) { filedPeers[o.name] = o; });
        var rows = T.PEERS.map(function (p) {
            var seed = filedPeers[p.name] || {};
            var d = st.peers[p.name];
            if (!d) d = st.peers[p.name] = Object.assign({ confirmed: false }, seed);
            else if (!d.touched) Object.keys(seed).forEach(function (k) { if (d[k] == null || d[k] === '') d[k] = seed[k]; });
            var conf = el('input');
            conf.type = 'checkbox';
            conf.checked = !!d.confirmed;
            conf.setAttribute('aria-label', 'Listing confirmed for ' + p.name);
            conf.addEventListener('change', function () { d.confirmed = conf.checked; d.touched = true; persist(); render(); });
            function inp(k, w) {
                var i = numInput(d[k], 'any');
                i.style.width = w || '6rem';
                i.setAttribute('aria-label', p.name + ' ' + k);
                i.addEventListener('change', function () { var v = parseFloat(i.value); d[k] = isNum(v) ? v : null; d.touched = true; persist(); render(); });
                return { node: i };
            }
            var date = textInput(d.date || '');
            date.style.width = '7rem';
            date.placeholder = 'YYYY-MM-DD';
            date.addEventListener('change', function () { d.date = date.value; persist(); });
            var src = textInput(d.source || '');
            src.style.width = '10rem';
            src.placeholder = 'Source';
            src.addEventListener('change', function () { d.source = src.value; persist(); });
            return { cells: [p.name, p.listing, { node: conf }, inp('marketCap'), inp('netDebt'), inp('ebitda'), inp('ffo'), inp('productionBoed'), inp('reserves2PMboe'), inp('fcf'), { node: date }, { node: src }] };
        });
        pane.appendChild(table(['Peer', 'Listing (to confirm)', 'Confirmed', 'Mkt cap', 'Net debt', 'LTM EBITDA', 'LTM FFO', 'Prod. boe/d', '2P MMboe', 'LTM FCF', 'Date', 'Source'], rows));
        var used = T.PEERS.filter(function (p) { var d = st.peers[p.name]; return d && d.confirmed && isNum(d.marketCap) && isNum(d.netDebt); });
        var metrics = [['evEbitda', 'EV/EBITDA', 'x'], ['evFfo', 'EV/FFO', 'x'], ['evFcf', 'EV/FCF', 'x'], ['priceFfo', 'P/FFO', 'x'], ['evPerFlowing', 'EV per flowing boe/d', 'C$M'], ['evPer2P', 'EV per 2P boe', 'C$'], ['fcfYield', 'FCF yield', '%']];
        pane.appendChild(el('h3', '', 'Medians and implied Tenaz value'));
        (data.peerObservations || []).forEach(function (o) {
            if (o.missing) pane.appendChild(el('p', 'val-note', o.name + ' missing: ' + o.missing + '. ' + (o.source || '')));
        });
        pane.appendChild(el('p', 'val-note', 'Only Vermilion is in the Canadian median. Serica and Kistos are six-month US-dollar figures. Harbour and Ithaca are nine-month figures, not LTM, and their December sterling prices are not multiplied by a May or unknown share count. EBITDAX is not EBITDA, FFO, cash from operations, or free cash flow. Local currency is kept; no FX conversion is invented.'));
        if (!used.length) { pane.appendChild(el('p', 'val-warn', 'No confirmed peer has a market cap and net debt, so no implied value is shown.')); return; }
        var mult = used.map(function (p) { var d = st.peers[p.name]; return F.peerMultiples({ marketCap: d.marketCap, netDebt: d.netDebt, ebitda: d.ebitda, ffo: d.ffo, productionBoed: d.productionBoed ? d.productionBoed / 1000 : null, reserves2PMboe: d.reserves2PMboe, fcf: d.fcf }); });
        var S = data.statements.data;
        var n25 = F.normalizePeriod(S.FY2025), n9 = F.normalizePeriod(S['9M2026']), n9p = F.normalizePeriod(S['9M2025']);
        var l = F.ltm(n25, n9, n9p);
        var netDebt = data.debt.netDebtQ3.value / 1000;
        var ltmEbitda = (l.fieldEbitda - l.ga) / 1000, ltmFfo = l.ffo / 1000;
        var tz = { ebitda: ltmEbitda, ffo: ltmFfo, fcf: (l.ffo - l.capex) / 1000, prod: n9.totalBoe / 1000, twoP: data.reserves.reportedTotals.twoP / 1000 };
        var shares = data.statements.data['9M2026'].operating.sharesEnd / 1000;
        var out = metrics.map(function (m) {
            var vals = mult.map(function (x) { return x[m[0]]; }).filter(isNum);
            var med = F.median(vals);
            var lo = vals.length ? Math.min.apply(null, vals) : null, hi = vals.length ? Math.max.apply(null, vals) : null;
            var implied = null;
            if (isNum(med)) {
                if (m[0] === 'evEbitda') implied = (med * tz.ebitda - netDebt) / shares;
                else if (m[0] === 'evFfo' && tz.ffo > 0) implied = (med * tz.ffo - netDebt) / shares;
                else if (m[0] === 'evFcf' && tz.fcf > 0) implied = (med * tz.fcf - netDebt) / shares;
                else if (m[0] === 'priceFfo') implied = med * tz.ffo / shares;
                else if (m[0] === 'evPerFlowing') implied = (med * tz.prod - netDebt) / shares;
                else if (m[0] === 'evPer2P') implied = (med * tz.twoP - netDebt) / shares;
            }
            return { cells: [m[1], { text: fmt(med, 2), cls: 'num' }, { text: lo == null ? '—' : fmt(lo, 2) + ' – ' + fmt(hi, 2), cls: 'num' }, { text: String(vals.length), cls: 'num' }, { text: implied == null ? 'n/a' : money(implied), cls: 'num' }] };
        });
        pane.appendChild(table(['Metric', { label: 'Median', cls: 'num' }, { label: 'Range', cls: 'num' }, { label: 'Peers', cls: 'num' }, { label: 'Implied TNZ / share', cls: 'num' }], out));
        pane.appendChild(el('p', 'val-note', 'Tenaz metrics: LTM EBITDA (field EBITDA less G&A) ' + mm(ltmEbitda * 1000) + ', LTM FFO ' + mm(ltmFfo * 1000) + ', Q3 2026 YTD production ' + fmt(n9.totalBoe) + ' boe/d, 2P ' + fmt(tz.twoP, 1) + ' MMboe, net debt ' + mm(netDebt * 1000) + ', ' + fmt(shares * 1000) + 'k basic shares. Tenaz trades on growth into 2027 that LTM multiples do not capture.'));
    }

    function sectionSens(pane) {
        var id = st.active;
        var b = scenarioRun(id);
        pane.appendChild(el('h2', '', 'Sensitivities (algebraic residual per basic share)'));
        pane.appendChild(el('p', 'val-note', 'Each cell re-runs the full forecast for the ' + st.scenarios[id].label + ' scenario with the two inputs changed. The outlined cell is the scenario as it stands.'));
        function gridTable(title, xs, ys, xl, yl, fn, isBase) {
            pane.appendChild(el('h3', '', title));
            var t = el('table', 'val-table val-grid-sens');
            var h = el('tr');
            h.appendChild(el('th', '', yl + ' \\ ' + xl));
            xs.forEach(function (x) { h.appendChild(el('th', 'num', x.label)); });
            t.appendChild(h);
            ys.forEach(function (y) {
                var tr = el('tr');
                tr.appendChild(el('th', '', y.label));
                xs.forEach(function (x) {
                    var v = fn(x.v, y.v);
                    tr.appendChild(el('td', 'c' + (isBase(x.v, y.v) ? ' base' : ''), money(v)));
                });
                t.appendChild(tr);
            });
            pane.appendChild(t);
        }
        var ttfShifts = [-20, -10, 0, 10, 20].map(function (v) { return { v: v, label: (v > 0 ? '+' : '') + v + ' EUR' }; });
        var dr = b.inputs.scalars.discountRate;
        gridTable('TTF shift vs discount rate', ttfShifts, [dr - 0.04, dr - 0.02, dr, dr + 0.02, dr + 0.04].map(function (v) { return { v: v, label: pct(v) }; }), 'TTF', 'Discount rate', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'set', path: 'scalars.discountRate', value: y }]);
        }, function (x, y) { return x === 0 && Math.abs(y - dr) < 1e-9; });
        gridTable('TTF shift vs production (base rates and capital efficiency scaled)', ttfShifts, [0.9, 0.95, 1, 1.05, 1.1].map(function (v) { return { v: v, label: 'x' + v.toFixed(2) }; }), 'TTF', 'Production', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'scaleScalar', key: 'nlBaseRate', factor: y }, { type: 'scaleScalar', key: 'caBaseRate', factor: y }, { type: 'scale', key: 'capitalEfficiency', factor: 1 / y }]);
        }, function (x, y) { return x === 0 && y === 1; });
        gridTable('Reserve development vs development capex', [0.4, 0.6, 0.8, 1].map(function (v) { return { v: v, label: pct(v, 0) + ' probable' }; }), [0.8, 0.9, 1, 1.1, 1.2].map(function (v) { return { v: v, label: 'capex x' + v.toFixed(1) }; }), 'Probable developed', 'Dev capex', function (x, y) {
            return perShareWith(id, [{ type: 'set', path: 'scalars.probableDevPct', value: x }, { type: 'scale', key: 'capexDev', factor: y }]);
        }, function (x, y) { return Math.abs(x - b.inputs.scalars.probableDevPct) < 1e-9 && y === 1; });
        gridTable('EUR/CAD vs TTF', ttfShifts, [1.45, 1.53, 1.61, 1.69, 1.77].map(function (v) { return { v: v, label: v.toFixed(2) }; }), 'TTF', 'EUR/CAD', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'fill', key: 'eurcad', value: y }]);
        }, function (x, y) { return x === 0 && Math.abs(y - 1.61) < 1e-9; });
        pane.appendChild(el('h3', '', 'Tornado: one input at a time'));
        var items = [
            { key: 'ttf', label: 'TTF -20% / +20%', low: [{ type: 'scale', key: 'ttf', factor: 0.8 }], high: [{ type: 'scale', key: 'ttf', factor: 1.2 }] },
            { key: 'dr', label: 'Discount rate +2pt / -2pt', low: [{ type: 'set', path: 'scalars.discountRate', value: dr + 0.02 }], high: [{ type: 'set', path: 'scalars.discountRate', value: dr - 0.02 }] },
            { key: 'eff', label: 'Capital efficiency C$24k / C$16k', low: [{ type: 'fill', key: 'capitalEfficiency', value: 24 }], high: [{ type: 'fill', key: 'capitalEfficiency', value: 16 }] },
            { key: 'dec', label: 'NL base decline 22% / 14%', low: [{ type: 'set', path: 'scalars.nlBaseDecline', value: 0.22 }], high: [{ type: 'set', path: 'scalars.nlBaseDecline', value: 0.14 }] },
            { key: 'fx', label: 'EUR/CAD 1.50 / 1.72', low: [{ type: 'fill', key: 'eurcad', value: 1.5 }], high: [{ type: 'fill', key: 'eurcad', value: 1.72 }] },
            { key: 'opex', label: 'NL fixed opex +15% / -15%', low: [{ type: 'scaleScalar', key: 'nlFixedOpexPerYear', factor: 1.15 }], high: [{ type: 'scaleScalar', key: 'nlFixedOpexPerYear', factor: 0.85 }] },
            { key: 'prob', label: 'Probable developed 50% / 100%', low: [{ type: 'set', path: 'scalars.probableDevPct', value: 0.5 }], high: [{ type: 'set', path: 'scalars.probableDevPct', value: 1 }] },
            { key: 'tax', label: 'Cash tax rate 35% / 25%', low: [{ type: 'fill', key: 'cashTaxRate', value: 0.35 }], high: [{ type: 'fill', key: 'cashTaxRate', value: 0.25 }] },
            { key: 'life', label: 'Netherlands tax life 15y / 5y', low: [{ type: 'set', path: 'scalars.nlTaxLifeYears', value: 15 }], high: [{ type: 'set', path: 'scalars.nlTaxLifeYears', value: 5 }] },
            { key: 'aban', label: 'Abandonment +25% / -25%', low: [{ type: 'scaleScalar', key: 'abandonmentTotal', factor: 1.25 }], high: [{ type: 'scaleScalar', key: 'abandonmentTotal', factor: 0.75 }] }
        ];
        var tor = F.tornado(function (key, ops) { return perShareWith(id, ops); }, b.perShare, items.map(function (it) { return { key: it.key, label: it.label, low: it.low, high: it.high }; }));
        var lo = Math.min.apply(null, tor.map(function (t) { return Math.min(t.outLow, t.outHigh); }));
        var hi = Math.max.apply(null, tor.map(function (t) { return Math.max(t.outLow, t.outHigh); }));
        var span = Math.max(1e-9, hi - lo);
        var box = el('div', 'tornado');
        tor.forEach(function (t) {
            var row = el('div', 'tornado-row');
            row.appendChild(el('span', '', t.label));
            var bar = el('div', 'tornado-bar');
            var a = Math.min(t.outLow, b.perShare), z = Math.max(t.outLow, b.perShare);
            var sLo = el('span', 'lo'); sLo.style.left = ((a - lo) / span * 100) + '%'; sLo.style.width = ((z - a) / span * 100) + '%';
            var a2 = Math.min(t.outHigh, b.perShare), z2 = Math.max(t.outHigh, b.perShare);
            var sHi = el('span', 'hi'); sHi.style.left = ((a2 - lo) / span * 100) + '%'; sHi.style.width = ((z2 - a2) / span * 100) + '%';
            var mid = el('span', 'mid'); mid.style.left = ((b.perShare - lo) / span * 100) + '%';
            bar.appendChild(sLo); bar.appendChild(sHi); bar.appendChild(mid);
            row.appendChild(bar);
            row.appendChild(el('span', ''));
            row.appendChild(el('span', 'tornado-vals', money(t.outLow) + ' / ' + money(t.outHigh)));
            box.appendChild(row);
        });
        pane.appendChild(box);
        reverseDcf(pane, id, b);
    }

    function reverseDcf(pane, id, b) {
        pane.appendChild(el('h3', '', 'Reverse DCF'));
        var price = currentPrice();
        if (!price) { pane.appendChild(el('p', 'val-warn', 'Needs a sourced market price. Enter one in Investment Summary. Nothing is solved against an unverified price.')); return; }
        pane.appendChild(el('p', 'val-note', 'Solves one input at a time so the algebraic residual, not the floored common equity, equals the observed price of ' + money(price.value) + ' (' + price.date + ', ' + price.source + '). Everything else stays at the ' + st.scenarios[id].label + ' scenario. No solution means the price is outside the bounds.'));
        var cases = [
            { label: 'TTF shift in every period (EUR/MWh)', lo: -40, hi: 120, ops: function (v) { return [{ type: 'add', key: 'ttf', value: v }]; }, show: function (v) { return (v > 0 ? '+' : '') + fmt(v, 1) + ' EUR/MWh'; } },
            { label: 'Capital efficiency (C$k per flowing boe/d)', lo: 6, hi: 80, ops: function (v) { return [{ type: 'fill', key: 'capitalEfficiency', value: v }]; }, show: function (v) { return 'C$' + fmt(v, 1) + 'k'; } },
            { label: 'Share of probable reserves developed', lo: 0, hi: 1, ops: function (v) { return [{ type: 'set', path: 'scalars.probableDevPct', value: v }]; }, show: function (v) { return pct(v); } },
            { label: 'Operating cost multiplier (fixed and variable)', lo: 0.3, hi: 2, ops: function (v) { return [{ type: 'scaleScalar', key: 'nlFixedOpexPerYear', factor: v }, { type: 'scaleScalar', key: 'caFixedOpexPerYear', factor: v }, { type: 'scaleScalar', key: 'nlVarOpex', factor: v }, { type: 'scaleScalar', key: 'caVarOpex', factor: v }]; }, show: function (v) { return 'x' + fmt(v, 2); } }
        ];
        var rows = cases.map(function (c) {
            var res = F.bisect(function (v) { return perShareWith(id, c.ops(v)); }, price.value, c.lo, c.hi, { tol: 1e-4, maxIter: 60 });
            return { cells: [c.label, res.ok ? c.show(res.value) : 'Infeasible', res.ok ? '' : res.reason] };
        });
        pane.appendChild(table(['Unknown', 'Implied value', 'Note'], rows));
    }

    function sectionScenarios(pane) {
        pane.appendChild(el('h2', '', 'Scenarios'));
        pane.appendChild(el('p', 'val-note', 'Bear, Bull and Custom are assumption sets, not forecasts. Scenario weights are not probabilities. The gap compares a model value with the observed price. It is not an expected return.'));
        pane.appendChild(scenarioTable(true));
        var row = el('div', 'val-row');
        var name = textInput('', true);
        name.placeholder = 'Name for a copy of the active scenario';
        row.appendChild(name);
        row.appendChild(btn('Save as new scenario', function () {
            var label = name.value.trim() || (st.scenarios[st.active].label + ' copy');
            var id = 'user-' + Date.now().toString(36);
            st.scenarios[id] = { id: id, label: label, builtIn: false, ops: clone(st.scenarios[st.active].ops), basedOn: st.active, createdAt: new Date().toISOString() };
            st.edits[id] = clone(st.edits[st.active] || {});
            st.order.push(id);
            st.active = id;
            persist();
            render();
        }, 'primary'));
        pane.appendChild(row);
        Object.keys(BUILT_IN).forEach(function (k) {
            if (BUILT_IN[k].ops.length) pane.appendChild(el('p', 'val-note', BUILT_IN[k].label + ': ' + BUILT_IN[k].ops.map(function (o) { return o.label; }).join('; ') + '.'));
        });
        pane.appendChild(el('h3', '', 'Compare two scenarios'));
        var cr = el('div', 'val-row');
        function pick(v, set) {
            var s = el('select', 'k-select');
            st.order.forEach(function (id) { var o = el('option', '', st.scenarios[id].label); o.value = id; s.appendChild(o); });
            s.value = st.scenarios[v] ? v : 'base';
            s.addEventListener('change', function () { set(s.value); render(); });
            return s;
        }
        cr.appendChild(field('From', pick(st.compareA, function (v) { st.compareA = v; })));
        cr.appendChild(field('To', pick(st.compareB, function (v) { st.compareB = v; })));
        pane.appendChild(cr);
        var A = inputsFor(st.scenarios[st.compareA] ? st.compareA : 'base'), B = inputsFor(st.scenarios[st.compareB] ? st.compareB : 'base');
        var steps = [];
        Object.keys(A.series).forEach(function (k) {
            var ov = {}, diff = false;
            keys.forEach(function (p) { if (A.series[k][p] !== B.series[k][p]) { diff = true; ov['series.' + k + '.' + p] = B.series[k][p]; } });
            if (diff) steps.push({ label: (catByKey[k] || {}).label || k, overrides: ov });
        });
        Object.keys(A.scalars).forEach(function (k) {
            if (A.scalars[k] !== B.scalars[k]) { var ov = {}; ov['scalars.' + k] = B.scalars[k]; steps.push({ label: ((catByKey[k] || {}).label || k) + ': ' + A.scalars[k] + ' → ' + B.scalars[k], overrides: ov }); }
        });
        if (!steps.length) { pane.appendChild(el('p', 'val-note', 'These scenarios have identical inputs.')); }
        else {
            var bridge = F.valuationBridge(function (ov) { return run(F.applyOverrides(A, ov)).perShare; }, {}, steps);
            var rows = [{ cls: 'sub', cells: [st.scenarios[st.compareA].label, '', { text: money(bridge.start), cls: 'num' }] }];
            bridge.steps.forEach(function (s) { rows.push({ cells: [s.label, { text: (s.delta >= 0 ? '+' : '') + fmt(s.delta, 2), cls: 'num' }, { text: money(s.value), cls: 'num' }] }); });
            rows.push({ cls: 'sub', cells: [st.scenarios[st.compareB].label, '', { text: money(bridge.end), cls: 'num' }] });
            pane.appendChild(table(['Change (applied in order)', { label: 'Δ per share', cls: 'num' }, { label: 'Running value', cls: 'num' }], rows));
            pane.appendChild(el('p', 'val-note', 'Sequential attribution: each step\u2019s effect depends on the order, because drivers interact.'));
        }
        geoEvents(pane);
    }

    function linkToOp(link) {
        return { type: 'shock', key: link.driver, mode: link.mode, magnitude: link.magnitude, start: link.start, duration: link.duration, normalize: link.normalize || 0, label: link.label, trace: { caseId: link.caseId, nodeId: link.nodeId } };
    }
    function geoEvents(pane) {
        pane.appendChild(el('h3', '', 'Geopolitical events from the Impact Map'));
        pane.appendChild(el('p', 'val-note', 'Each event is a labelled hypothesis on the European gas and Tenaz case. Preview shows the change on the active scenario without saving anything; Apply creates a new scenario copy that records which map node it came from.'));
        var links = (st.caseLinks || []).concat(st.extraLinks || []).filter(function (l) { return l.magnitude !== 0; });
        var seen = {};
        links = links.filter(function (l) { var k = l.nodeId + l.label; if (seen[k]) return false; seen[k] = true; return true; });
        if (!links.length) { pane.appendChild(el('p', 'val-note', 'No event links loaded. Open the Impact Map case "European natural gas and Tenaz Energy".')); return; }
        var basePs = scenarioRun(st.active).perShare;
        var rows = links.map(function (l) {
            var cell = el('span');
            var preview = st.preview && st.preview.nodeId === l.nodeId;
            cell.appendChild(btn(preview ? 'Hide preview' : 'Preview', function () { st.preview = preview ? null : l; render(); }));
            cell.appendChild(btn('Apply to scenario copy', function () {
                var id = 'user-' + Date.now().toString(36);
                st.scenarios[id] = { id: id, label: st.scenarios[st.active].label + ' + ' + l.label, builtIn: false, ops: clone(st.scenarios[st.active].ops).concat([linkToOp(l)]), basedOn: st.active, createdAt: new Date().toISOString(), trace: { caseId: l.caseId, nodeId: l.nodeId } };
                st.edits[id] = clone(st.edits[st.active] || {});
                st.order.push(id);
                st.active = id;
                st.preview = null;
                persist();
                render();
            }));
            var after = null, err = '';
            try { after = perShareWith(st.active, [linkToOp(l)]); } catch (e) { err = e.message; }
            return { cells: [l.nodeLabel || l.nodeId, l.label, l.epistemic || '', { text: err ? err : money(after), cls: 'num' }, { text: err ? '' : (after - basePs >= 0 ? '+' : '') + fmt(after - basePs, 2), cls: 'num' }, { node: cell }] };
        });
        pane.appendChild(table(['Map node', 'Shock', 'Label', { label: 'Per share after', cls: 'num' }, { label: 'Δ', cls: 'num' }, ''], rows));
        if (st.preview) {
            var l = st.preview;
            var before = inputsFor(st.active), afterIn = inputsFor(st.active, [linkToOp(l)]);
            var rb = run(before), ra = run(afterIn);
            pane.appendChild(el('h3', '', 'Preview: ' + l.label));
            var cols = rb.result.forecast.rows.slice(0, 13).map(function (x) { return x.label; });
            function line(label, r, f, d) { return { label: label, cells: r.result.forecast.rows.slice(0, 13).map(function (x) { return { v: f(x), cls: 'calc', d: d || 0 }; }) }; }
            sheet(pane, { label: 'Event preview', corner: 'Before / after', cols: cols, onEdit: function () {}, rows: [
                line('Driver before: ' + l.driver, rb, function (x) { return l.driver === 'ttf' ? x.ttf : rb.inputs.series[l.driver][x.key]; }, 2),
                line('Driver after', ra, function (x) { return l.driver === 'ttf' ? x.ttf : ra.inputs.series[l.driver][x.key]; }, 2),
                line('UFCF before', rb, function (x) { return x.ufcf; }),
                line('UFCF after', ra, function (x) { return x.ufcf; }),
                line('Hedge settlement change', ra, function (x) { var y = rb.result.forecast.rows.filter(function (z) { return z.key === x.key; })[0]; return x.hedge - y.hedge; }),
                line('Cash tax change', ra, function (x) { var y = rb.result.forecast.rows.filter(function (z) { return z.key === x.key; })[0]; return -(x.cashTax - y.cashTax); })
            ] });
            pane.appendChild(el('p', '', 'EV ' + mm(rb.ev) + ' → ' + mm(ra.ev) + '; per share ' + money(rb.perShare) + ' → ' + money(ra.perShare) + '. The earn-out and hedges absorb part of any price gain.'));
        }
    }

    function sectionSources(pane) {
        pane.appendChild(el('h2', '', 'Sources and reconciliation'));
        pane.appendChild(el('p', 'val-note', 'FY2025 current tax expense was C$5.3M, all Netherlands, while taxes paid were C$38.0M. Nine-month 2026 current tax was C$20.5M and taxes paid were C$15.4M. The forecast books cash tax when income is earned. It does not force those two reported figures to match. Opening loss balances are the 31 Dec 2025 gross amounts. The recognized deferred-tax asset on losses, C$23.5M, is smaller than 50% of the Netherlands losses and is not used as the pool.'));
        if (data.ttfForwards && data.ttfForwards.proxy) pane.appendChild(el('p', 'val-note', 'TTF forwards scenario: ' + data.ttfForwards.note));
        pane.appendChild(table(['Source', 'Date', 'Period', 'Currency and units', 'Reference'], data.sources.map(function (s) {
            var a = el('span');
            if (s.url) { var link = el('a', '', s.title || s.id); link.href = s.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; a.appendChild(link); } else a.textContent = (s.title || s.id) + ' (no public URL)';
            return { cells: [{ node: a }, s.published || s.date || '', s.period || '', [s.currency, s.units].filter(Boolean).join(', '), s.ref || s.pages || s.note || ''] };
        })));
        var checks = F.reconcileAll(data.statements.data);
        var norm = Object.keys(data.statements.data).map(function (k) { var n = F.normalizePeriod(data.statements.data[k]); return { id: k + ':capex', label: 'Normalized capex equals reported capex', expected: n.capexReported, actual: n.capex, diff: (n.capex || 0) - (n.capexReported || 0), ok: Math.abs((n.capex || 0) - (n.capexReported || 0)) <= 1 }; });
        checks = checks.concat(norm);
        var bad = checks.filter(function (c) { return !c.ok; });
        pane.appendChild(el('h3', '', 'Reconciliation: ' + (checks.length - bad.length) + ' of ' + checks.length + ' checks pass'));
        pane.appendChild(el('p', bad.length ? 'val-bad' : 'val-ok', bad.length ? bad.length + ' check(s) fail; see the rows marked FAIL.' : 'Balance sheets balance, cash rolls forward, net income and equity tie, FFO matches the company reconciliation, capex ties and production totals add within rounding.'));
        var fold = el('details');
        fold.appendChild(el('summary', '', 'Show all checks'));
        fold.appendChild(table(['Check', 'Description', { label: 'Expected', cls: 'num' }, { label: 'Calculated', cls: 'num' }, { label: 'Difference', cls: 'num' }, 'Result'], checks.map(function (c) {
            return { cls: c.ok ? '' : 'sub', cells: [c.id, c.label, { text: fmt(c.expected, 1), cls: 'num' }, { text: fmt(c.actual, 1), cls: 'num' }, { text: fmt(c.diff, 1), cls: 'num' }, c.ok ? 'pass' : 'FAIL'] };
        })));
        pane.appendChild(fold);
        pane.appendChild(el('h3', '', 'Restatements and discrepancies'));
        var ul = el('ul');
        ['Net debt definition changed in Q3 2026 (current leases excluded): FY2025 C$334.8M restated vs C$345.2M originally reported. Both are shown in Historical Financials.',
            'FY2024 figures use the reclassified comparatives in the 2025 annual report, not the 2024 report as filed.',
            '9M 2025 production differs from the sum of products by about 1 boe/d (rounding in the filing).',
            'Reserve NPVs are in thousands of euros; NAV converts at the NAV EUR/CAD input (default 1.61, the Q3 2026 average).'].forEach(function (s) { ul.appendChild(el('li', '', s)); });
        pane.appendChild(ul);
        if (data.statementCoverage) {
            pane.appendChild(el('h3', '', 'Statement coverage'));
            pane.appendChild(el('p', 'val-note', data.statementCoverage.checkedAgainst));
            var cov = el('ul');
            data.statementCoverage.spotChecks.forEach(function (s) { cov.appendChild(el('li', '', 'Spot check: ' + s)); });
            cov.appendChild(el('li', '', 'Reported: ' + data.statementCoverage.reported.join('; ') + '.'));
            cov.appendChild(el('li', '', 'Derived: ' + data.statementCoverage.derived.join('; ') + '.'));
            cov.appendChild(el('li', '', 'Unavailable: ' + data.statementCoverage.unavailable.join('; ') + '.'));
            pane.appendChild(cov);
        }
        pane.appendChild(el('h3', '', 'Tax'));
        pane.appendChild(el('p', 'val-note', 'Cash tax is Netherlands corporate tax at 25.8% (Belastingdienst 2026, profit above EUR 200,000) plus state profit share at 50% (Mijnbouwwet article 69), with a 10% cost uplift and a 40% capital uplift. The Article 69 credit makes the combined charge 50% of the SPS base, and CIT still applies to profit the uplift removes from that base. Q3 2026 current tax was entirely Netherlands and SPS was nil that quarter. Canada cash tax defaults to zero because pools are not in the source set. Abandonment after shutdown gets no tax refund: loss carry-back is not modelled. Capex is deducted in the year it is spent, which is simpler than tax depreciation.'));
        pane.appendChild(el('h3', '', 'Missing or unverified'));
        var ul2 = el('ul');
        [st.selectedQuote && st.selectedQuote.ok ? ('TNZ close: C$' + st.selectedQuote.value + ' on ' + st.selectedQuote.date + '. ' + st.selectedQuote.source + ' Basis ' + st.selectedQuote.basis + '. Retrieved ' + st.selectedQuote.retrievedAt + '.') : 'TNZ close: no eligible completed observation.',
            'TTF: a 15 Dec 2026 ICE Endex screen republished by Elexys is the "TTF forwards" scenario. It is not an exchange settlement file. The Base path remains the hedge-anchored hypothesis. Years after 2032 are extrapolation.',
            'Peer data: no peer figures are stored; listings must be confirmed before use.',
            'Year-end 2026 reserves: not yet published; the model uses the 2025 year-end report.',
            'Quarterly statements for Q4 2025 and Q1/Q2 2026 balance sheets: only the Q3 interim columns are stored.',
            'Cash tax pools and Dutch tax rules are simplified to a flat rate on EBITDA less capex.'].forEach(function (s) { ul2.appendChild(el('li', '', s)); });
        pane.appendChild(ul2);
        pane.appendChild(el('h3', '', 'Historical reference: May 14, 2026 research note'));
        pane.appendChild(el('p', 'val-note', data.historicalReference.label + ' The model is not fitted to the note\u2019s target.'));
        var hc = T.historicalComparison(data, scenarioRun(st.active).result);
        pane.appendChild(table(['Item', { label: 'May 14 note', cls: 'num' }, { label: 'Now', cls: 'num' }, 'Explanation'], hc.map(function (h) {
            return { cells: [h.item, { text: h.note == null ? '—' : fmt(h.note, h.note < 100 ? 2 : 0), cls: 'num' }, { text: h.now == null ? '—' : fmt(h.now, h.now < 100 ? 2 : 0), cls: 'num' }, h.explain] };
        })));
    }

    // ── shell ──
    function render() {
        if (!host) return;
        var scrollKeep = host.querySelector('.val-pane') ? host.querySelector('.val-pane').scrollTop : 0;
        clear(host);
        var head = el('div', 'val-head');
        head.appendChild(el('h1', 'val-title', 'Valuation & Credit'));
        var sel = el('select', 'k-select');
        sel.id = 'val-scenario';
        sel.setAttribute('aria-label', 'Active scenario');
        st.order.forEach(function (id) { var o = el('option', '', 'Scenario: ' + st.scenarios[id].label); o.value = id; sel.appendChild(o); });
        sel.value = st.active;
        sel.addEventListener('change', function () { st.active = sel.value; persist(); render(); });
        head.appendChild(el('span', 'val-kpi', 'Company: Tenaz Energy (TSX: TNZ)'));
        head.appendChild(sel);
        var r = null, err = '';
        try { r = scenarioRun(st.active); } catch (e) { err = e.message; }
        var k = el('div', 'val-kpis');
        if (r) {
            [['Common / share', money(r.commonPerShare)], ['EV', mm(r.ev)], ['Equity', mm(r.equity)], ['Last producing', r.result.forecast.lastProducingPeriod]].forEach(function (x) { var s = el('span', 'val-kpi', x[0]); s.appendChild(el('b', '', x[1])); k.appendChild(s); });
        }
        head.appendChild(k);
        var tools = el('details', 'k-menu k-menu-right');
        tools.appendChild(el('summary', 'val-btn', 'Backup'));
        var tb = el('div', 'k-menu-body');
        var exp = btn('Export valuation JSON', exportJson);
        exp.id = 'val-export';
        exp.setAttribute('data-explicit-download', 'valuation');
        tb.appendChild(exp);
        var imp = el('input');
        imp.type = 'file';
        imp.accept = 'application/json,.json';
        imp.id = 'val-import';
        imp.setAttribute('aria-label', 'Import valuation JSON');
        imp.addEventListener('change', importJson);
        tb.appendChild(field('Import', imp));
        tb.appendChild(el('p', 'val-note', 'Scenarios, edits, price observations and peer inputs are stored in this browser only (kutun.valuation.v1). Import validates the file before replacing anything.'));
        tools.appendChild(tb);
        head.appendChild(tools);
        host.appendChild(head);
        if (st.loadNote) host.appendChild(el('p', 'val-warn', st.loadNote));
        if (st.message) host.appendChild(el('p', st.messageKind === 'bad' ? 'val-bad' : 'val-ok', st.message));
        var main = el('div', 'val-main');
        var nav = el('div', 'val-nav');
        nav.setAttribute('role', 'navigation');
        nav.setAttribute('aria-label', 'Valuation sections');
        SECTIONS.forEach(function (s, i) {
            var b = el('button', st.section === s[0] ? 'on' : '');
            b.type = 'button';
            b.dataset.section = s[0];
            b.appendChild(el('span', 'val-nav-n', String(i + 1)));
            b.appendChild(doc.createTextNode(s[1]));
            b.addEventListener('click', function () { st.section = s[0]; render(); });
            nav.appendChild(b);
        });
        main.appendChild(nav);
        var pane = el('section', 'val-pane');
        pane.id = 'val-pane';
        main.appendChild(pane);
        host.appendChild(main);
        if (err) { pane.appendChild(el('p', 'val-bad', 'The model could not run with these inputs: ' + err + '. Reset the scenario or the last edited input.')); pane.appendChild(btn('Reset this scenario', function () { delete st.edits[st.active]; persist(); render(); })); return; }
        var fn = { decision: sectionDecision, summary: sectionSummary, historical: sectionHistorical, operating: sectionOperating, assumptions: sectionAssumptions, forecast: sectionForecast, dcf: sectionDcf, nav: sectionNav, comps: sectionComps, sens: sectionSens, scenarios: sectionScenarios, sources: sectionSources }[st.section];
        try { fn(pane); } catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
        if (st.keepScroll) pane.scrollTop = scrollKeep;
        st.keepScroll = true;
    }

    function exportJson(ev) {
        if (!ev || !ev.isTrusted) return;
        persist();
        var blob = new Blob([root.localStorage.getItem(STORE) || '{}'], { type: 'application/json' });
        var a = doc.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kutun-valuation-backup.json';
        doc.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    }
    function importJson(ev) {
        var file = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
            var d;
            try { d = JSON.parse(String(reader.result || '')); } catch (e) { d = null; }
            var ok = d && d.kind === 'kutun-valuation' && d.schema === 1 && typeof d.scenarios === 'object' && typeof d.edits === 'object';
            if (ok) Object.keys(d.scenarios).forEach(function (id) { var s = d.scenarios[id]; if (!s || typeof s.label !== 'string' || !Array.isArray(s.ops)) ok = false; });
            if (!ok) { st.message = 'That file is not a Kutun valuation backup. Nothing was changed.'; st.messageKind = 'bad'; render(); return; }
            try { root.localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) { st.message = 'Could not store the backup.'; st.messageKind = 'bad'; render(); return; }
            var keepSection = st.section;
            st = load();
            st.section = keepSection;
            st.message = 'Backup imported.';
            st.messageKind = 'ok';
            render();
        };
        reader.readAsText(file);
    }

    function loadQuote() {
        fetch('cache/quotes.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (q) {
            var e = q.quotes && q.quotes['TNZ|TSX'];
            if (e && e.status === 'available' && e.observation && isNum(e.observation.price) && (e.observation.currency || 'CAD') === 'CAD') {
                st.cachedQuote = { value: e.observation.price, date: e.observation.observedDate, source: 'quote cache (' + (e.observation.provider || 'provider') + ')', origin: 'cache' };
                render();
            }
        }).catch(function () { /* no cache */ });
    }
    function loadCaseLinks() {
        fetch('world/tenaz-gas-case.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (c) {
            st.caseLinks = (c.nodes || []).filter(function (n) { return n.valuationLink; }).map(function (n) {
                return Object.assign({ nodeId: n.id, nodeLabel: n.label, caseId: c.id, epistemic: n.epistemic }, n.valuationLink);
            });
            if (st.section === 'scenarios') render();
        }).catch(function () { st.caseLinks = []; });
    }

    // Compact summary for the Research workspace.
    function researchSummary(parent, ticker, section) {
        if (!data || String(ticker || '').toUpperCase().replace(/\.TO$/, '') !== 'TNZ') return;
        var r = scenarioRun('base');
        var d = doc.createElement('dl');
        d.className = 'rs-snapshot';
        var n = F.normalizePeriod(data.statements.data.FY2025), q = F.normalizePeriod(data.statements.data['9M2026']);
        var rows = section === 'financials'
            ? [['FY2025 sales', mm(n.sales)], ['FY2025 FFO', mm(n.ffo)], ['FY2025 capex', mm(n.capex)], ['9M 2026 FFO', mm(q.ffo)], ['9M 2026 capex', mm(q.capex)], ['Net debt Q3 2026', mm(data.debt.netDebtQ3.value)]]
            : [['Base algebraic residual per share', money(r.perShare)], ['Base common equity per share', money(r.commonPerShare)], ['Base EV', mm(r.ev)], ['NAV after tax per basic share', money(T.navTable(data, r.inputs, true).perShare)], ['Discount rate', pct(r.inputs.scalars.discountRate)]];
        rows.forEach(function (x) { d.appendChild(el('dt', '', x[0])); d.appendChild(el('dd', 'num', x[1])); });
        parent.appendChild(d);
    }

    function mount(d) {
        doc = d;
        host = d.getElementById('val-root');
        if (!host || !F || !T) return;
        fetch('model/tenaz-data.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (json) {
            data = json;
            installForwardScenario(data.ttfForwards);
            base = T.buildDefaultInputs(data);
            cat = T.catalog(data);
            catByKey = {};
            cat.forEach(function (c) { catByKey[c.key] = c; });
            keys = T.KEYS;
            st = load();
            render();
            fetch('model/baseline-stage4.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (b) { if (b && st) { st.baseline = b; render(); } }).catch(function () {});
            fetch('model/baseline-audit.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (b) { if (b && st) { st.auditBaseline = b; render(); } }).catch(function () {});
            fetch('data/private/holdings.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (h) { if (h && st) { st.holdingFile = h; render(); } }).catch(function () {});
            Promise.all([
                fetch('model/tnz-market.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('model/peer-bridges.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; })
            ]).then(function (pair) {
                if (!st) return;
                st.marketDoc = pair[0];
                st.peerDoc = pair[1];
                var filed = data && data.market && data.market.price;
                st.selectedQuote = root.KutunQuote ? root.KutunQuote.select(pair[0], filed, null, new Date().toISOString()) : null;
                render();
            });
            loadQuote();
            loadCaseLinks();
        }).catch(function (e) {
            clear(host);
            host.appendChild(el('p', 'val-bad', 'The Tenaz data file did not load (' + e.message + '). Start the app with py material_feed.py --serve 8765 from the inner folder.'));
        });
        root.addEventListener('kutun-impact-valuation', function (ev) {
            if (!st) return;
            var l = ev.detail || {};
            if (!l.driver) return;
            st.extraLinks = (st.extraLinks || []).filter(function (x) { return x.nodeId !== l.nodeId; }).concat([l]);
            st.section = 'scenarios';
            st.preview = l.magnitude ? l : null;
            if (!l.magnitude) st.section = 'assumptions';
            render();
        });
        root.addEventListener('kutun-open-valuation', function (ev) {
            if (!st) return;
            var s = (ev.detail || {}).section;
            if (s && SECTIONS.some(function (x) { return x[0] === s; })) st.section = s;
            render();
        });
    }

    root.KutunValuationSummary = researchSummary;
    function copyScenario(label, ops, note) {
        if (!st) return '';
        var id = 'review-' + Date.now().toString(36);
        st.scenarios[id] = { id: id, label: label, builtIn: false, ops: clone(ops || []), basedOn: 'base', createdAt: new Date().toISOString(), note: note || 'Assumption set, not a forecast.' };
        st.edits[id] = {};
        st.order.push(id);
        persist();
        return id;
    }
    root.KutunValuationUI = { mount: mount, _state: function () { return st; }, _run: function (id, ops) { return scenarioRun(id, ops); }, copyScenario: copyScenario, SECTIONS: SECTIONS };
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () { mount(document); });
    }
})(typeof window !== 'undefined' ? window : globalThis);
