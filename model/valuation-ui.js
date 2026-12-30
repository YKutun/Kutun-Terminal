/* Kutun Valuation & Credit workspace. Rendering and interaction only; all numbers come from fin-core and tenaz-model. */
(function (root) {
    'use strict';
    var F = root.KutunFin, T = root.KutunTenaz;
    var STORE = 'kutun.valuation.v1';
    var V = root.KutunValuationCore;
    var SECTIONS = [['overview', 'Overview'], ['details', 'Model details']];
    // Older section names still open the matching place.
    var OLD_SECTIONS = { summary: 'overview', historical: 'details', operating: 'details', forecast: 'details', financials: 'details', assumptions: 'details', scenarios: 'details', models: 'details', dcf: 'details', nav: 'details', comps: 'details', sens: 'details', sources: 'details', implied: 'details', decision: 'overview', options: 'details', valuation: 'overview' };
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
    function cad(v, d) { var t = fmt(v, d); return t.charAt(0) === '-' ? '-C$' + t.slice(1) : 'C$' + t; }
    function money(v) { return isNum(v) ? cad(v, 2) : '—'; }
    function mm(v) { return isNum(v) ? cad(v / 1000, 1) + 'M' : '—'; }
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
        return { section: 'overview', view: 'landing', open: {}, active: 'base', scenarios: clone(BUILT_IN), order: order, edits: {}, price: null, peers: {}, compareA: 'base', compareB: 'bull', extraLinks: [], reviewQuestion: 'What has to be true for the observed price?', company: 'TNZ', growthHorizon: 3, suncorCase: 'base', cnqCase: 'base', cveCase: 'base', portfolioValue: null, premiumBudget: null, queue: { schema: 'kutun_research_queue_v1', updated: '', items: {} } };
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
            if (d.company) s.company = d.company;
            if (d.growthHorizon === 1 || d.growthHorizon === 3 || d.growthHorizon === 5) s.growthHorizon = d.growthHorizon;
            if (d.suncorCase === 'bear' || d.suncorCase === 'base' || d.suncorCase === 'bull') s.suncorCase = d.suncorCase;
            if (d.cnqCase === 'bear' || d.cnqCase === 'base' || d.cnqCase === 'bull') s.cnqCase = d.cnqCase;
            if (d.cveCase === 'stress' || d.cveCase === 'bear' || d.cveCase === 'base' || d.cveCase === 'bull') s.cveCase = d.cveCase;
            s.view = 'landing';
            s.loadNote = '';
        } catch (e) { s.loadNote = 'Saved valuation workspace could not be read; defaults are shown and nothing was overwritten.'; s.readOnlyStore = true; }
        return s;
    }
    function persist() {
        if (st.readOnlyStore) return;
        var user = {};
        st.order.forEach(function (id) { if (!BUILT_IN[id]) user[id] = st.scenarios[id]; });
        try {
            root.localStorage.setItem(STORE, JSON.stringify({ schema: 1, kind: 'kutun-valuation', model: 'tenaz', savedAt: new Date().toISOString(), active: st.active, scenarios: user, edits: st.edits, price: st.price, peers: st.peers, weights: st.weights || null, company: st.company || 'TNZ', growthHorizon: st.growthHorizon || 3, suncorCase: st.suncorCase || 'base', cnqCase: st.cnqCase || 'base', cveCase: st.cveCase || 'base' }));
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

    function forecastCols(r) { return st.quarterly ? r.result.forecast.rows.map(function (x) { return x.label; }) : V.years(r.result.forecast.rows).map(function (g) { return g.label; }); }
    // Annual by default. opts.agg says how quarters combine: flows are summed, prices and rates are day-weighted, balances take the last quarter.
    function seriesRow(r, label, fn, opts) {
        opts = opts || {};
        var groups = st.quarterly ? r.result.forecast.rows.map(function (x) { return { parts: [x] }; }) : V.years(r.result.forecast.rows);
        return { label: label, type: opts.type, cells: groups.map(function (g) {
            var note = g.parts.length > 1 ? { avg: 'day-weighted average of the quarters', end: 'last quarter' }[opts.agg] || 'sum of the quarters' : '';
            return { v: V.rollup(g.parts, fn, opts.agg || 'sum'), cls: 'calc', d: opts.d || 0, formula: [opts.formula, note].filter(Boolean).join('; ') || undefined };
        }) };
    }

    // ── building blocks ──
    // Sections that start closed are built the first time they open, so a closed table costs nothing.
    function fold(pane, id, title, build, open, hint) {
        var d = el('details', 'val-fold');
        d.dataset.fold = id;
        var sum = el('summary', '', title);
        if (hint) sum.appendChild(el('span', 'val-hint', hint));
        d.appendChild(sum);
        var body = el('div', 'val-fold-body'), built = false;
        d.appendChild(body);
        function fill() { if (!built) { built = true; try { build(body); } catch (e) { body.appendChild(el('p', 'val-bad', 'This part failed to render: ' + e.message)); } } }
        var isOpen = st.open[id] == null ? !!open : st.open[id];
        if (isOpen) { d.open = true; fill(); }
        d.addEventListener('toggle', function () { st.open[id] = d.open; if (d.open) fill(); });
        pane.appendChild(d);
        return d;
    }
    function num(text, cls) { return { text: text, cls: 'num' + (cls ? ' ' + cls : '') }; }
    function tone(v) { return !isNum(v) || Math.abs(v) < 0.0005 ? '' : v > 0 ? 'pos' : 'neg'; }
    function signedPct(v, d) { return isNum(v) ? (v > 0 ? '+' : '') + pct(v, d) : 'n/a'; }
    function gapCell(v) { return num(signedPct(v, 1), tone(v)); }
    function numHead(label) { return { label: label, cls: 'num' }; }

    // ── method values ──
    function tenazMetrics() {
        var S = data.statements.data;
        var l = F.ltm(F.normalizePeriod(S.FY2025), F.normalizePeriod(S['9M2026']), F.normalizePeriod(S['9M2025']));
        return { ltmFfo: l.ffo / 1000, netDebt: data.debt.netDebtQ3.value / 1000, shares: base.scalars.dilutedShares / 1000 };
    }
    // Filed peer figures, replaced by anything edited under Valuation Models.
    function peerInputs() {
        return T.PEERS.map(function (p) {
            var filed = (data.peerObservations || []).filter(function (o) { return o.name === p.name; })[0] || {};
            var mine = st.peers[p.name];
            return Object.assign({ name: p.name }, filed, mine && mine.touched ? mine : {});
        });
    }
    function navAt(inputs, index, afterTax) { return T.navTable(data, F.applyOverrides(inputs, { 'scalars.navRateIndex': index }), afterTax); }
    function methods() {
        var core = ['bear', 'base', 'bull'], price = currentPrice(), baseRun = scenarioRun('base');
        var values = core.map(function (id) { return scenarioRun(id).commonPerShare; });
        var nav = T.navTable(data, baseRun.inputs, true);
        var comps = V.comparables(peerInputs(), tenazMetrics());
        var other = core.indexOf(st.active) < 0 ? scenarioRun(st.active) : null;
        var out = {
            price: price,
            dcf: V.range(values, baseRun.commonPerShare),
            nav: V.range([navAt(baseRun.inputs, 3, true).perShare, nav.perShare, navAt(baseRun.inputs, 1, true).perShare], nav.perShare),
            comps: comps.range, points: comps.points, navRate: nav.rate,
            active: other ? { label: st.scenarios[st.active].label, dcf: other.commonPerShare, nav: T.navTable(data, other.inputs, true).perShare } : null
        };
        out.values = { dcf: out.dcf.base, nav: out.nav.base, comps: out.comps.base };
        out.blend = V.blend(st.weights, out.values);
        return out;
    }

    // ── overview ──
    function footballField(pane, m, customRows) {
        var p = m.price ? m.price.value : null;
        var rows = customRows || [
            { key: 'dcf', name: 'DCF', r: m.dcf, how: 'Bear to Bull scenario', active: m.active && m.active.dcf },
            { key: 'nav', name: 'Reserve NAV', r: m.nav, how: 'After tax, evaluator rates 15% to 5%', active: m.active && m.active.nav },
            { key: 'comps', name: 'Comparables', r: m.comps, how: m.points.length === 1 ? 'One eligible peer: ' + m.points[0].name + ', EV/FFO ' + fmt(m.points[0].multiple, 2) + 'x' : m.points.length ? m.points.length + ' eligible peers, EV/FFO' : 'No eligible peer' }
        ];
        var axis = V.axis(rows.reduce(function (a, x) { return a.concat([x.r.low, x.r.base, x.r.high, x.active]); }, [p, m.blend.value]));
        var box = el('div', 'ff');
        box.id = 'val-football';
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', 'Valuation football field, CAD per share');
        var head = el('div', 'ff-row ff-head');
        head.appendChild(el('div', 'ff-name', 'CAD per share'));
        var top = el('div', 'ff-track');
        if (isNum(p)) { var tag = el('span', 'ff-price-tag', 'Price ' + money(p)); tag.style.left = axis.at(p) + '%'; top.appendChild(tag); }
        head.appendChild(top);
        ['Base', 'vs price', 'Weight %'].forEach(function (t) { head.appendChild(el('div', 'ff-num', t)); });
        box.appendChild(head);
        rows.forEach(function (x) {
            var row = el('div', 'ff-row');
            row.dataset.method = x.key;
            var name = el('div', 'ff-name');
            name.appendChild(el('b', '', x.name));
            name.appendChild(el('span', '', x.how));
            row.appendChild(name);
            var track = el('div', 'ff-track');
            axis.ticks.forEach(function (t) { var g = el('i', 'ff-grid'); g.style.left = axis.at(t) + '%'; track.appendChild(g); });
            if (isNum(x.r.low) && isNum(x.r.high)) {
                var bar = el('div', 'ff-bar');
                bar.style.left = axis.at(x.r.low) + '%';
                bar.style.width = Math.max(0.3, axis.at(x.r.high) - axis.at(x.r.low)) + '%';
                bar.title = x.name + ': ' + money(x.r.low) + ' to ' + money(x.r.high) + '. ' + x.how + '.';
                track.appendChild(bar);
                [['lo', x.r.low], ['hi', x.r.high]].forEach(function (e) { var t = el('span', 'ff-end ' + e[0], money(e[1])); t.style.left = axis.at(e[1]) + '%'; track.appendChild(t); });
            }
            if (isNum(p)) { var line = el('i', 'ff-price'); line.style.left = axis.at(p) + '%'; track.appendChild(line); }
            if (isNum(x.active)) { var a = el('span', 'ff-active'); a.style.left = axis.at(x.active) + '%'; a.title = m.active.label + ': ' + money(x.active); track.appendChild(a); }
            if (isNum(x.r.base)) {
                var mark = el('span', x.r.low == null ? 'ff-point' : 'ff-base');
                mark.style.left = axis.at(x.r.base) + '%';
                mark.title = 'Base: ' + money(x.r.base);
                track.appendChild(mark);
            }
            row.appendChild(track);
            row.appendChild(el('div', 'ff-num ff-value', isNum(x.r.base) ? money(x.r.base) : 'n/a'));
            var g = V.gap(x.r.base, p);
            row.appendChild(el('div', 'ff-num ' + tone(g), signedPct(g, 1)));
            var cell = el('div', 'ff-num');
            if (!isNum(x.r.base)) {
                cell.textContent = '—';
                cell.title = x.name + ' is unavailable and has no blend weight.';
            } else {
                var saved = st.weights && st.weights[x.key];
                var input = numInput(saved === '' || saved == null ? '' : Math.round(Number(saved) * 10000) / 100, '5');
                input.min = 0; input.max = 100;
                input.id = 'val-weight-' + x.key;
                input.setAttribute('aria-label', x.name + ' weight, percent');
                input.addEventListener('change', function () {
                    st.weights = Object.assign({ dcf: '', nav: '', comps: '' }, st.weights);
                    var v = parseFloat(input.value);
                    st.weights[x.key] = isNum(v) ? v / 100 : '';
                    persist();
                    render();
                });
                cell.appendChild(input);
            }
            row.appendChild(cell);
            box.appendChild(row);
        });
        var foot = el('div', 'ff-row ff-foot');
        foot.appendChild(el('div', 'ff-name', m.blend.ok ? 'Blended' : ''));
        var scale = el('div', 'ff-track');
        axis.ticks.forEach(function (t) { var s = el('span', 'ff-tick', fmt(t, axis.step < 1 ? 2 : 0)); s.style.left = axis.at(t) + '%'; scale.appendChild(s); });
        foot.appendChild(scale);
        foot.appendChild(el('div', 'ff-num ff-value', m.blend.ok ? money(m.blend.value) : ''));
        var bg = m.blend.ok ? V.gap(m.blend.value, p) : null;
        foot.appendChild(el('div', 'ff-num ' + tone(bg), m.blend.ok ? signedPct(bg, 1) : ''));
        foot.appendChild(el('div', 'ff-num', pct(m.blend.sum, m.blend.sum % 0.01 ? 1 : 0)));
        box.appendChild(foot);
        var key = el('div', 'ff-key');
        [['ff-k-bar', 'Range'], ['ff-k-base', 'Base value'], ['ff-k-point', 'Single observation'], ['ff-k-price', 'Observed price']].concat(m.active ? [['ff-k-active', 'Active scenario: ' + m.active.label]] : [])
            .forEach(function (k) { key.appendChild(el('span', k[0], k[1])); });
        box.appendChild(key);
        pane.appendChild(box);
    }

    function impliedTable(id, price) {
        var cur = scenarioRun(id);
        var cases = [
            ['TTF gas price, every period', '', -40, 120, function (v) { return [{ type: 'add', key: 'ttf', value: v }]; }, function (v) { return (v > 0 ? '+' : '') + fmt(v, 1) + ' EUR/MWh'; }, fmt(cur.inputs.series.ttf['2027Q1'], 1) + ' EUR/MWh in Q1 2027'],
            ['Capital efficiency', '', 6, 80, function (v) { return [{ type: 'fill', key: 'capitalEfficiency', value: v }]; }, function (v) { return 'C$' + fmt(v, 1) + 'k per boe/d'; }, 'C$' + fmt(cur.inputs.series.capitalEfficiency['2027Q1'], 1) + 'k per boe/d'],
            ['Netherlands base decline', '', 0.02, 0.4, function (v) { return [{ type: 'set', path: 'scalars.nlBaseDecline', value: v }]; }, function (v) { return pct(v); }, pct(cur.inputs.scalars.nlBaseDecline)]
        ];
        return table(['One change that would match the price', numHead('Model input'), numHead('Needed')], cases.map(function (c) {
            var sol = F.bisect(function (v) { return perShareWith(id, c[4](v)); }, price.value, c[2], c[3], { tol: 0.02, maxIter: 30 });
            return { cells: [c[0], num(c[6]), sol.ok ? num(c[5](sol.value)) : num('No value in range', 'warn')] };
        }));
    }

    function coverageCompany(id) {
        var list = (st.coverage && st.coverage.companies) || [];
        return list.filter(function (c) { return c.id === id; })[0] || list[0] || null;
    }
    function companySelect() {
        var sel = el('select', 'k-select');
        sel.id = 'val-company';
        sel.setAttribute('aria-label', 'Coverage company');
        ((st.coverage && st.coverage.companies) || [{ id: 'TNZ', name: 'Tenaz Energy Corp.' }]).forEach(function (c) {
            var o = el('option', '', c.name);
            o.value = c.id;
            sel.appendChild(o);
        });
        if (st.view !== 'company') {
            var blank = el('option', '', 'Open a company');
            blank.value = '';
            sel.insertBefore(blank, sel.firstChild);
            sel.value = '';
        } else sel.value = st.company || 'TNZ';
        sel.addEventListener('change', function () { if (sel.value) openCompany(sel.value, 'overview'); });
        return sel;
    }
    function growthRun() {
        if (!root.KutunTenazGrowth || !st.growthSpec) return null;
        var price = currentPrice();
        return root.KutunTenazGrowth.runAll(data, st.growthSpec, price && price.value);
    }
    function growthOutlook(pane, price) {
        pane.appendChild(el('h3', '', 'Growth outlook'));
        var all = growthRun();
        if (!all) {
            pane.appendChild(el('p', 'val-warn', 'The growth forecast did not load.'));
            return;
        }
        var horizon = st.growthHorizon || 3;
        var bar = el('div', 'val-row');
        [1, 3, 5].forEach(function (n) {
            var b = btn(n + '-year', function () { st.growthHorizon = n; persist(); render(); }, horizon === n ? 'on' : '');
            bar.appendChild(b);
        });
        pane.appendChild(bar);
        var ids = ['shortfall', 'funded', 'successful', 'exceptional'];
        var maxEq = 1;
        ids.forEach(function (id) {
            var h = all.scenarios[id] && all.scenarios[id].horizons[horizon];
            if (h && isNum(h.perShare)) maxEq = Math.max(maxEq, Math.abs(h.perShare));
        });
        var chart = el('div', 'val-growth-chart');
        ids.forEach(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var row = el('div', 'val-growth-row');
            row.appendChild(el('span', 'val-growth-name', run.label));
            var track = el('span', 'val-growth-track');
            var fill = el('span', 'val-growth-fill');
            fill.style.width = Math.max(2, Math.abs(h.perShare) / maxEq * 100) + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(el('span', 'num', money(h.perShare)));
            chart.appendChild(row);
        });
        pane.appendChild(chart);
        pane.appendChild(table(['Scenario', numHead('Production'), numHead('Equity / share'), numHead('Price-only return')], ids.map(function (id) {
            var run = all.scenarios[id];
            var year = 2026 + horizon;
            var row = run.rows.filter(function (r) { return r.year === year; })[0];
            var h = run.horizons[horizon];
            var ret = h.returns && h.returns.ok ? signedPct(h.returns.total, 1) : 'n/a';
            return { cells: [run.label, num(fmt(row.productionBoeD) + ' boe/d'), num(money(h.perShare)), num(ret)] };
        })));
        pane.appendChild(el('p', 'val-note', 'Estimates, not observed results. Horizon equity is remaining asset cash flows plus cash, minus debt, at that date. Accumulated cash is not counted twice. Tenaz total returns stay incomplete because shareholder dividends are unknown. The figures above are price-only changes from the latest eligible close' + (price ? ' of ' + money(price.value) + ' on ' + price.date : '') + '. The forecast is independent of that price.'));
        if (all.missing.length) pane.appendChild(el('p', 'val-warn', all.missing.join(' ')));
    }
    function growthDetails(body) {
        var spec = st.growthSpec;
        if (!spec) { body.appendChild(el('p', 'val-warn', 'Growth specification is missing.')); return; }
        body.appendChild(el('p', '', spec.note));
        body.appendChild(el('p', 'val-note', spec.q4_2026.note));
        body.appendChild(el('p', 'val-note', spec.prices.note));
        body.appendChild(el('p', 'val-note', spec.costs.basis));
        body.appendChild(el('p', 'val-note', spec.reserves.note));
        body.appendChild(el('p', 'val-note', spec.tailNote || ''));
        body.appendChild(el('p', '', 'Present value discounts unlevered free cash flow from 2027 onward, then adds estimated cash after the Q4 2026 stub and subtracts notes and the working-capital deficit. Lease cash is inside capex and is not deducted again. Future equity at year t uses remaining unlevered cash flow after t plus cash at t minus debt at t.'));
        var all = growthRun();
        if (!all) return;
        Object.keys(spec.scenarios).forEach(function (id) {
            var run = all.scenarios[id];
            fold(body, 'growth-' + id, run.label, function (inner) {
                inner.appendChild(el('p', 'val-note', run.note));
                inner.appendChild(table(['Year', numHead('boe/d'), numHead('Sales'), numHead('Hedge'), numHead('Capex'), numHead('UFCF'), numHead('Cash'), numHead('Debt')], run.outlook.map(function (r) {
                    return { cells: [String(r.year), num(fmt(r.productionBoeD)), num(mm(r.sales)), num(mm(r.hedge)), num(mm(r.capex)), num(mm(r.ufcf)), num(mm(r.cash)), num(mm(r.debt))] };
                })));
                inner.appendChild(el('p', 'val-note', 'Reserve check: ' + (run.reserveOk ? 'production stays inside remaining booked layers and disclosed 2C.' : run.reconcile.breaches.join(' '))));
            });
        });
        (spec.sources || []).forEach(function (s) {
            var p = el('p', 'val-note');
            if (s.url) {
                var a = el('a', '', s.title + ' · ' + s.date);
                a.href = s.url;
                a.target = '_blank';
                a.rel = 'noopener';
                p.appendChild(a);
            } else p.textContent = s.title + (s.date ? ' · ' + s.date : '');
            body.appendChild(p);
        });
    }
    function coverageOverview(pane) {
        var c = coverageCompany(st.company);
        if (!c) { pane.appendChild(el('p', 'val-bad', 'Coverage file is missing.')); return; }
        pane.appendChild(el('p', 'val-note', 'Research profile. Full valuation model not implemented. No target price.'));
        if (c.observation && isNum(c.observation.value)) {
            pane.appendChild(el('p', '', 'Observed price ' + (c.observation.currency === 'USD' ? 'US$' : 'C$') + fmt(c.observation.value, 2) + ' on ' + c.observation.date + '. ' + (c.observation.source || '')));
        }
        pane.appendChild(el('p', '', c.listings.map(function (l) { return l.exchange + ' ' + l.ticker + ' · ' + l.currency; }).join(' · ') + ' · reports in ' + (c.reportingCurrency || c.listings[0].currency)));
        pane.appendChild(el('p', 'val-sum', 'Latest reporting period · Company disclosure: ' + c.reportingPeriod));
        if (c.profile) {
            pane.appendChild(el('p', 'val-sum', 'Business exposure · Company disclosure: ' + c.profile.exposure));
            pane.appendChild(el('p', 'val-sum', 'Principal risks · Analyst assumption: ' + c.profile.risks));
        }
        (c.sources || []).forEach(function (s) {
            var a = el('a', '', s.title + (s.date ? ' · ' + s.date : ''));
            a.href = s.url;
            a.target = '_blank';
            a.rel = 'noopener';
            pane.appendChild(a);
            pane.appendChild(el('br'));
        });
    }
    function coverageDetails(pane) {
        var c = coverageCompany(st.company);
        if (!c) { pane.appendChild(el('p', 'val-bad', 'Coverage file is missing.')); return; }
        pane.appendChild(el('p', 'val-note', 'Quality-focused research fields. Each line is labelled by evidence type.'));
        var labels = {
            assetQuality: 'Asset quality and durability',
            capitalAllocation: 'Management and capital allocation',
            cashAfterSustaining: 'Cash generation after sustaining investment',
            growthInvestment: 'Growth investment and expected returns',
            balanceSheet: 'Balance sheet and jurisdiction risk',
            valuation: 'Valuation and downside'
        };
        Object.keys(labels).forEach(function (k) {
            var row = c.research && c.research[k];
            pane.appendChild(el('p', 'val-sum', labels[k] + ' · ' + (row ? row.kind + ': ' + row.text : 'Unknown')));
        });
        if (c.nextModel && st.suncorArch) {
            fold(pane, 'su-arch', 'Suncor model architecture', function (body) {
                body.appendChild(el('p', '', st.suncorArch.whyNext));
                st.suncorArch.plannedModules.forEach(function (m) { body.appendChild(el('p', 'val-note', m)); });
                body.appendChild(el('p', 'val-note', 'Missing before a valuation: ' + st.suncorArch.missingBeforeValuation.join('; ') + '.'));
            }, true);
        }
    }

    function sectionOverview(pane) {
        var m = methods(), p = m.price;
        var cards = el('div', 'val-cards');
        function card(k, v, s, g) {
            var c = el('div', 'val-card');
            c.appendChild(el('div', 'k', k));
            c.appendChild(el('div', 'v', v));
            var line = el('div', 's', s || '');
            if (isNum(g)) { line.textContent = ''; line.appendChild(el('span', tone(g), signedPct(g, 1))); line.appendChild(doc.createTextNode(' vs price')); }
            c.appendChild(line);
            cards.appendChild(c);
        }
        card('Observed price', p ? money(p.value) : 'None', p ? p.date + ' · ' + (p.currency || 'CAD') : 'No eligible close');
        card('DCF range', money(m.dcf.low) + ' to ' + money(m.dcf.high), 'Provisional Bear to Bull, Base ' + money(m.values.dcf), V.gap(m.values.dcf, p && p.value));
        card('NAV range', money(m.nav.low) + ' to ' + money(m.nav.high), 'After tax, Base ' + money(m.values.nav), V.gap(m.values.nav, p && p.value));
        card('Comparables', isNum(m.values.comps) ? money(m.values.comps) : 'n/a', m.points.length === 1 ? 'One eligible peer' : 'Eligible peers', V.gap(m.values.comps, p && p.value));
        pane.appendChild(cards);
        confidenceLine(pane, { label: 'Provisional', note: 'Opening Netherlands tax base and the IFRS versus MD&A lease presentation remain unresolved.' }, true);
        footballField(pane, m);
        growthOutlook(pane, p);
        pane.appendChild(el('p', 'val-warn', 'Main limitation · Opening Netherlands tax base is undisclosed and set to zero. Model values are estimates, not predicted market prices.'));
        if (m.blend.ok) pane.appendChild(el('p', 'val-note', 'A weighted blend is shown only because weights were entered. It is not a better estimate than the separate methods.'));
    }
    function justifyPrice(pane, price) {
        pane.appendChild(el('h3', '', 'What would justify the price?'));
        if (!price || !root.KutunDecision) {
            pane.appendChild(el('p', 'val-warn', 'Needs an eligible price and the reverse-valuation engine.'));
            return;
        }
        var rows = root.KutunDecision.impliedCases(T, F, data, inputsFor('base'), price.value).filter(function (r) {
            return r.id === 'ttf' || r.id === 'decline' || r.id === 'efficiency';
        });
        pane.appendChild(table(['Driver', 'Current', 'Required', 'In tested range'], rows.map(function (r) {
            var current = r.id === 'ttf' ? '0 shift on the Base path' : r.id === 'decline' ? pct(r.base) : 'C$' + fmt(r.base, 1) + 'k per boe/d';
            var required = !r.ok ? 'No solution' : r.id === 'ttf' ? ((r.implied > 0 ? '+' : '') + fmt(r.implied, 1) + ' EUR/MWh') : r.id === 'decline' ? pct(r.implied) : 'C$' + fmt(r.implied, 1) + 'k';
            return { cells: [r.id === 'ttf' ? 'Sustained TTF price' : r.id === 'decline' ? 'Production path, Netherlands decline' : 'Development economics, capital efficiency', current, required, r.ok ? 'Yes' : 'No'] };
        })));
        var solved = rows.filter(function (r) { return r.ok; }).length;
        if (solved < rows.length) pane.appendChild(el('p', 'val-note', 'A single change in decline or capital efficiency does not reach the price on the tested ranges. More than one factor would have to change together. 2P reserves and contingent resources stay separate. The company 63% chance of development is not a guaranteed conversion rate.'));
        fold(pane, 'justify-more', 'Other reverse calculations', function (body) {
            root.KutunDecisionUI.renderImplied(doc, body, decisionContext());
        });
    }
    function investmentSummary(pane, m, price) {
        var t = tenazThesis();
        var brief = st.brief || {};
        pane.appendChild(el('h3', '', 'Investment summary'));
        function item(label, kind, text) {
            var p = el('p', 'val-sum');
            p.appendChild(el('b', '', label + ' · ' + kind + ': '));
            p.appendChild(doc.createTextNode(text));
            pane.appendChild(p);
        }
        item('Thesis', 'Personal assumption', brief.thesis || ((t && t.beneficiaries) ? t.beneficiaries : 'No thesis recorded.'));
        item('Strongest supporting evidence', 'Reported fact', 'Q3 2026 production 22,122 boe/d and FFO C$131.3 million, published 2026-11-04. 2P reserves 91,729 Mboe at 31 Dec 2025.');
        item('Biggest risk', 'Model result', 'Base DCF common equity is ' + money(m.values.dcf) + '. Hedges, tax and abandonment absorb much of the cash flow on the Base path.');
        item('Next catalyst', 'Unknown', brief.catalyst || 'Year-end 2026 reserve report.');
        item('Invalidation', 'Personal assumption', (t && t.invalidateConditions) || brief.invalidate || 'Not recorded.');
        item('Model valuation gap', 'Model result', price ? 'Base DCF ' + money(m.values.dcf) + ' versus ' + money(price.value) + ' on ' + price.date + '.' : 'No eligible price.');
    }
    function sectionDetails(pane) {
        fold(pane, 'fin', 'Financial statements', sectionFinancials);
        fold(pane, 'assumptions', 'Assumptions', function (body) {
            body.appendChild(el('p', 'val-sum', 'Personal assumption · Base TTF starts at EUR 85/MWh and then falls toward the mid-30s. That path is a hypothesis, not the forward screen.'));
            body.appendChild(el('p', 'val-sum', 'Reported fact · Q4 2026 TTF volume is about 72% hedged at EUR 35.70/MWh, so a high spot price does not flow through in full.'));
            body.appendChild(el('p', 'val-sum', 'Unknown · Opening Netherlands tax base is undisclosed and set to zero. Lease cash is treated as already inside guided capex, so the C$249.8M liability is not deducted again.'));
            sectionAssumptions(body);
        });
        fold(pane, 'dcf', 'DCF', function (body) { modelDcf(body); });
        fold(pane, 'nav', 'Reserve NAV', modelNav);
        fold(pane, 'comps', 'Comparables', modelComps);
        fold(pane, 'implied', 'Market-implied calculations', function (body) {
            justifyPrice(body, methods().price);
            if (root.KutunDecisionUI) root.KutunDecisionUI.renderImplied(doc, body, decisionContext());
        });
        fold(pane, 'growth', 'Growth forecast', growthDetails);
        fold(pane, 'checks', 'Valuation checks', tenazChecks);
        fold(pane, 'sources', 'Sources and reconciliation', sectionSources);
        var quotes = st.options || {};
        var fresh = (quotes.contracts || []).filter(function (c) { return root.KutunDecision && root.KutunDecision.quoteUsable(c, new Date().toISOString(), quotes.maxAgeDays).ok; });
        if (quotes.quoteStatus === 'available' && fresh.length && root.KutunDecisionUI) {
            fold(pane, 'options', 'Options comparison', function (body) { root.KutunDecisionUI.renderOptions(doc, body, decisionContext()); });
        } else {
            pane.appendChild(el('p', 'val-note', 'Options comparison is hidden because sufficient valid quote data is not loaded.'));
        }
    }

    function tenazThesis() { return (st.thesisFile && st.thesisFile.theses || []).filter(function (t) { return t.id === 'personal-tenaz-2026-12-16'; })[0] || null; }
    function personalNotes(pane) {
        var t = tenazThesis();
        if (!t) pane.appendChild(el('p', 'val-note', 'No private Tenaz notes were found.'));
        else [['Thesis', t.development], ['In the price', t.marketExpectations], ['Would support it', t.supportConditions], ['Would invalidate it', t.invalidateConditions], ['Watch', t.catalysts], ['Counterargument', ((t.counterevidence || [])[0] || {}).text]].forEach(function (r) {
            if (!r[1]) return;
            var line = el('p');
            line.appendChild(el('b', '', r[0] + ': '));
            line.appendChild(doc.createTextNode(r[1]));
            pane.appendChild(line);
        });
        if (root.switchTab) pane.appendChild(btn('Open company notes', function () { root.switchTab('research'); }));
    }

    // ── financials ──
    function statementSheets(pane) {
        var h = historicalRows(), parts = [], cur = null;
        h.rows.forEach(function (r) { if (r.type === 'head') { cur = { title: r.label, rows: [] }; parts.push(cur); } else cur.rows.push(r); });
        parts.forEach(function (p, i) {
            fold(pane, 'fin-' + i, p.title.replace(/ \(.*/, ''), function (body) { sheet(body, { label: p.title, corner: 'C$ thousands', cols: h.cols, rows: p.rows, onEdit: function () {} }); }, i === 0);
        });
    }
    function sectionFinancials(pane) {
        pane.appendChild(el('h2', '', 'Reported'));
        legend(pane);
        statementSheets(pane);
        var head = el('div', 'val-row val-h2row');
        head.appendChild(el('h2', '', 'Forecast: ' + st.scenarios[st.active].label));
        [['Annual', false], ['Quarterly', true]].forEach(function (x) {
            var b = btn(x[0], function () { st.quarterly = x[1]; render(); }, !!st.quarterly === x[1] ? 'on' : '');
            b.id = 'val-' + x[0].toLowerCase();
            head.appendChild(b);
        });
        pane.appendChild(head);
        if (st.quarterly) pane.appendChild(el('p', 'val-note', 'The model is quarterly to 2028 and annual after that.'));
        fold(pane, 'fc-cash', 'Income and cash flow', forecastCash, true);
        fold(pane, 'fc-ops', 'Prices, production and hedging', forecastOperations);
        fold(pane, 'fc-res', 'Reserve roll-forward', reserveRoll);
    }

    // ── assumptions ──
    var MAIN_SERIES = ['ttf', 'eurcad', 'wti', 'capexDev', 'capexMaint', 'capitalEfficiency'];
    var MAIN_SCALARS = ['discountRate', 'valuationDate', 'nlBaseRate', 'nlBaseDecline', 'probableDevPct', 'nlFixedOpexPerYear', 'gaPerYear', 'abandonmentTotal', 'nlOpeningTaxBase'];
    function seriesInputs(pane, list, label) {
        var r = scenarioRun(st.active), e = st.edits[st.active] || {};
        sheet(pane, { label: label, corner: 'Driver', cols: T.PERIODS.map(function (p) { return p.label; }), rows: list.map(function (c) {
            return { label: c.label + ' (' + c.unit + ')', title: c.note, key: c.key, cells: keys.map(function (k) {
                var path = 'series.' + c.key + '.' + k, v = r.inputs.series[c.key][k];
                return { v: v, cls: c.basis === 'guidance' ? 'guidance' : 'input', d: Math.abs(v) < 10 && v % 1 !== 0 ? 3 : (Math.abs(v) < 1000 ? 1 : 0), path: path, edited: path in e, source: (c.basis + (c.source ? ' · ' + c.source : '')) + (c.note ? ' · ' + c.note : '') };
            }) };
        }), onEdit: setEdits, onInspect: function (g, insp) {
            var key = g.row.key;
            if (!key) return;
            insp.appendChild(doc.createTextNode(' '));
            insp.appendChild(btn('Reset ' + g.row.label, function () { resetDriver(key); }));
        } });
    }
    function scalarInputs(pane, list) {
        var r = scenarioRun(st.active), e = st.edits[st.active] || {};
        pane.appendChild(table(['Input', 'Value', 'Unit', 'Basis', 'Note and source', ''], list.map(function (c) {
            var v = r.inputs.scalars[c.key], path = 'scalars.' + c.key, input;
            if (typeof v === 'string') {
                input = textInput(v);
                if (c.key === 'ttfMode') { input = el('select', 'k-select'); ['direct', 'macro'].forEach(function (m) { var o = el('option', '', m); o.value = m; input.appendChild(o); }); input.value = v; }
            } else input = numInput(v, 'any');
            input.setAttribute('aria-label', c.label);
            input.dataset.driver = c.key;
            input.addEventListener('change', function () {
                var val = typeof v === 'string' ? input.value : parseFloat(input.value);
                if (typeof v !== 'string' && !isNum(val)) return;
                if (c.key === 'valuationDate' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                setEdits([{ path: path, value: val }]);
            });
            return { cells: [c.label, { node: input }, c.unit, c.basis + (path in e ? ' (edited)' : ''), { text: (c.note || '') + (c.source ? ' Source: ' + c.source : ''), cls: 'val-src' }, { node: path in e ? btn('Reset', function () { resetDriver(c.key); }) : el('span') }] };
        }), 'val-inputs'));
    }
    function sectionAssumptions(pane) {
        var sc = st.scenarios[st.active], byKey = function (k) { return catByKey[k]; };
        pane.appendChild(el('h2', '', 'Scenarios'));
        pane.appendChild(scenarioTable(true));
        pane.appendChild(el('h2', '', 'Main drivers: ' + sc.label));
        pane.appendChild(el('p', 'val-note', 'Edits apply to this scenario only and are saved in this browser.' + (sc.ops.length ? ' Built-in changes: ' + sc.ops.slice(0, 6).map(function (o) { return o.label || o.type; }).join('; ') + (sc.ops.length > 6 ? '; and more' : '') + '.' : '')));
        legend(pane);
        seriesInputs(pane, MAIN_SERIES.map(byKey).filter(Boolean), 'Main drivers by period');
        scalarInputs(pane, MAIN_SCALARS.map(byKey).filter(Boolean));
        pane.appendChild(el('h2', '', 'Discount rate and WACC'));
        discountRate(pane);
        pane.appendChild(el('h2', '', 'Advanced'));
        var groups = [];
        cat.forEach(function (c) { if (groups.indexOf(c.group) < 0) groups.push(c.group); });
        groups.forEach(function (g) {
            var rest = cat.filter(function (c) { return c.group === g && MAIN_SERIES.indexOf(c.key) < 0 && MAIN_SCALARS.indexOf(c.key) < 0; });
            if (!rest.length) return;
            var edited = rest.filter(function (c) { return Object.keys(st.edits[st.active] || {}).some(function (p) { return p === 'scalars.' + c.key || p.indexOf('series.' + c.key + '.') === 0; }); }).length;
            fold(pane, 'adv-' + g, g, function (body) {
                var series = rest.filter(function (c) { return c.kind === 'series'; }), scalars = rest.filter(function (c) { return c.kind === 'scalar'; });
                if (series.length) seriesInputs(body, series, g);
                if (scalars.length) scalarInputs(body, scalars);
            }, false, rest.length + ' inputs' + (edited ? ', ' + edited + ' edited' : ''));
        });
        fold(pane, 'compare', 'Compare two scenarios', compareScenarios);
        fold(pane, 'events', 'Shocks from the Impact Map', geoEvents);
    }
    function discountRate(pane) {
        var W = root.KutunWacc, price = currentPrice(), cur = scenarioRun(st.active), saved = cur.inputs.scalars.discountRate;
        if (!W || !price) { pane.appendChild(el('p', 'val-warn', 'Capital weights need a dated price.')); return; }
        var est = W.estimate({ equityValue: price.value * cur.inputs.scalars.dilutedShares / 1000, debtValue: data.debt.notes.carrying / 1000 });
        var cols = el('div', 'val-cols'), left = el('div'), right = el('div');
        var beta = st.marketDoc && st.marketDoc.beta;
        var rows = [
            ['Used in the DCF', pct(saved), 'Your saved judgment. Not replaced by the estimate below.', 'sub'],
            ['Risk-free rate', pct(est.inputs.riskFree, 2), W.FILED.riskFree.label + ', ' + W.FILED.riskFree.date],
            ['Equity risk premium', pct(est.inputs.erp, 2), 'Damodaran, Canada, ' + W.FILED.erp.date],
            ['Beta', W.FILED.betaAssumptionRange.join(' to '), 'Assumed range.' + (beta ? ' Weekly regression ' + beta.weekly.beta + ', standard error ' + beta.weekly.standardError + ', too noisy to use.' : '')],
            ['Cost of equity', est.costOfEquityRange ? est.costOfEquityRange.map(function (v) { return pct(v); }).join(' to ') : 'n/a', 'Risk-free + beta x premium. No size premium added.'],
            ['Cost of debt', pct(est.inputs.costOfDebt), '12% note coupon. The notes have no traded yield on file.'],
            ['Weights', est.weights ? pct(est.weights.equity, 0) + ' equity, ' + pct(est.weights.debt, 0) + ' debt' : 'n/a', 'Market value at ' + money(price.value) + ' and note carrying amount'],
            ['WACC estimate', est.waccRange ? est.waccRange.map(function (v) { return pct(v); }).join(' to ') : 'n/a', 'Provisional. Beta and debt yield are unverified.', 'sub']
        ];
        left.appendChild(table(['Component', numHead('Value'), 'Basis'], rows.map(function (r) { return { cls: r[3] || '', cells: [r[0], num(r[1]), r[2]] }; })));
        right.appendChild(table(['Discount rate', numHead('DCF per share'), numHead('Before the zero floor')], [0.08, 0.095, 0.10, 0.102, 0.12, 0.14].concat([0.08, 0.095, 0.10, 0.102, 0.12, 0.14].indexOf(saved) < 0 ? [saved] : []).sort().map(function (rate) {
            var x = scenarioRun(st.active, [{ type: 'set', path: 'scalars.discountRate', value: rate }]);
            return { cls: Math.abs(rate - saved) < 1e-9 ? 'sub' : '', cells: [pct(rate) + (Math.abs(rate - saved) < 1e-9 ? ' (saved)' : ''), num(money(x.commonPerShare)), num(money(x.perShare), tone(x.perShare))] };
        })));
        cols.appendChild(left);
        cols.appendChild(right);
        pane.appendChild(cols);
    }

    // ── valuation models ──
    function modelBlock(pane, id, title) {
        var s = el('section', 'val-model');
        s.id = 'val-model-' + id;
        s.appendChild(el('h2', '', title));
        pane.appendChild(s);
        return s;
    }
    function sectionModels(pane) {
        var jump = el('div', 'val-row');
        [['dcf', 'DCF'], ['nav', 'Reserve NAV'], ['comps', 'Comparables']].forEach(function (x) { jump.appendChild(btn(x[1], function () { doc.getElementById('val-model-' + x[0]).scrollIntoView({ block: 'start' }); })); });
        pane.appendChild(jump);
        modelDcf(modelBlock(pane, 'dcf', 'DCF: ' + st.scenarios[st.active].label));
        modelNav(modelBlock(pane, 'nav', 'Reserve NAV'));
        modelComps(modelBlock(pane, 'comps', 'Comparables'));
    }
    function heatmap(pane, title, xs, ys, xl, yl, fn, isBase) {
        pane.appendChild(el('h3', '', title));
        var grid = ys.map(function (y) { return xs.map(function (x) { return fn(x.v, y.v); }); });
        var all = grid.reduce(function (a, r) { return a.concat(r); }, []).filter(isNum);
        var lo = Math.min.apply(null, all.concat([0])), hi = Math.max.apply(null, all.concat([0]));
        var t = el('table', 'val-table val-grid-sens'), h = el('tr');
        h.appendChild(el('th', '', yl + ' \\ ' + xl));
        xs.forEach(function (x) { h.appendChild(el('th', 'num', x.label)); });
        t.appendChild(h);
        ys.forEach(function (y, i) {
            var tr = el('tr');
            tr.appendChild(el('th', '', y.label));
            xs.forEach(function (x, j) {
                var v = grid[i][j], td = el('td', 'c' + (isBase(x.v, y.v) ? ' base' : ''), money(v));
                if (isNum(v)) td.style.background = v >= 0 ? 'rgba(47,150,90,' + (0.55 * v / (hi || 1)).toFixed(3) + ')' : 'rgba(190,60,60,' + (0.55 * v / (lo || -1)).toFixed(3) + ')';
                tr.appendChild(td);
            });
            t.appendChild(tr);
        });
        pane.appendChild(t);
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
    }
    function scenarioTable(actions, ids) {
        var price = currentPrice();
        var rows = (ids || st.order).map(function (id) {
            var r = scenarioRun(id);
            var nav = T.navTable(data, r.inputs, true);
            var cells = [
                { text: st.scenarios[id].label + (id === st.active ? ' (active)' : '') + (Object.keys(st.edits[id] || {}).length ? ' · edited' : '') },
                { text: mm(r.ev), cls: 'num' }, { text: mm(r.equity), cls: 'num' }, { text: money(r.commonPerShare), cls: 'num' },
                { text: money(nav.perShare), cls: 'num' },
                price ? gapCell(r.commonPerShare / price.value - 1) : num('Needs price')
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
        var heads = ['Scenario', { label: 'EV', cls: 'num' }, { label: 'Equity', cls: 'num' }, { label: 'DCF / share', cls: 'num' }, { label: 'NAV / share', cls: 'num' }, { label: 'DCF vs price', cls: 'num' }];
        if (actions) heads.push('');
        return table(heads, rows);
    }
    function legend(pane) {
        var l = el('div', 'sheet-legend');
        [['l-actual', 'Actual'], ['l-input', 'Input'], ['l-guidance', 'Guidance-based input'], ['l-calc', 'Calculated'], ['l-na', 'Unavailable']].forEach(function (x) { l.appendChild(el('span', x[0], x[1])); });
        pane.appendChild(l);
    }
    function reserveRoll(pane) {
        var r = scenarioRun(st.active);
        var roll = T.reserveRollforward(data, r.result);
        pane.appendChild(el('p', 'val-note', roll.endpoint + ' ' + roll.grossNote + ' ' + roll.pdnpNote));
        pane.appendChild(table(['Year', { label: 'Opening', cls: 'num' }, { label: 'Production', cls: 'num' }, { label: 'Additions', cls: 'num' }, { label: 'Revisions', cls: 'num' }, { label: 'Closing', cls: 'num' }, 'Kind'], roll.rows.map(function (x) {
            return { cells: [x.year, { text: fmt(x.opening, 0), cls: 'num' }, { text: fmt(x.production, 0), cls: 'num' }, { text: fmt(x.additions, 0), cls: 'num' }, { text: 'n/a', cls: 'num' }, { text: fmt(x.closing, 0), cls: 'num' }, x.kind] };
        })));
        var c = roll.classifications;
        pane.appendChild(el('p', 'val-note', 'Opening at ' + roll.effective + ', company interest, Mboe. Netherlands PDP ' + fmt(c.netherlands.pdp, 0) + ', PDNP ' + fmt(c.netherlands.pdnp, 0) + ', PUD ' + fmt(c.netherlands.pud, 0) + ', probable ' + fmt(c.netherlands.probable, 0) + '. Canada PDP ' + fmt(c.canada.pdp, 0) + ', PDNP ' + fmt(c.canada.pdnp, 0) + ', PUD ' + fmt(c.canada.pud, 0) + ', probable ' + fmt(c.canada.probable, 0) + '. Total 2P ' + fmt(c.total.twoP, 0) + '. The model develops ' + pct(r.inputs.scalars.probableDevPct, 0) + ' of probable and none of 2C unless that switch is on. Capital efficiency is calibrated, not disclosed, and every developed barrel carries its development capex and operating costs.'));
    }
    function forecastOperations(pane) {
        var r = scenarioRun(st.active);
        var S = r.inputs.scalars;
        var rows = [
            { label: 'Prices', type: 'head', cells: forecastCols(r).map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'TTF (EUR/MWh)', function (x) { return x.ttf; }, { agg: 'avg', d: 1, formula: S.ttfMode === 'macro' ? 'Base path + macro driver transmission' : 'Direct TTF path' }),
            seriesRow(r, 'EUR/CAD', function (x) { return x.eurcad; }, { agg: 'avg', d: 3 }),
            seriesRow(r, 'TTF (C$/Mcf)', function (x) { return x.ttfCadMcf; }, { agg: 'avg', d: 2, formula: 'TTF x EUR/CAD x ' + S.mwhPerMcf.toFixed(4) + ' MWh/Mcf' }),
            seriesRow(r, 'Netherlands realized gas (C$/Mcf)', function (x) { return x.nlGasPrice; }, { agg: 'avg', d: 2, formula: 'TTF C$/Mcf x realized factor' }),
            seriesRow(r, 'WTI (US$/bbl)', function (x) { return x.wti; }, { agg: 'avg', d: 1 }),
            { label: 'Production (boe/d)', type: 'head', cells: forecastCols(r).map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'Base (existing wells)', function (x) { return x.baseBoe; }, { agg: 'avg', formula: 'Exponential decline from Q3 2026 rates, capped by base reserves' }),
            seriesRow(r, 'Development adds', function (x) { return x.devBoe; }, { agg: 'avg', formula: 'Cohorts: dev capex / capital efficiency x success x WI, then new-well decline' }),
            seriesRow(r, 'Netherlands', function (x) { return x.nlBoe; }, { agg: 'avg' }),
            seriesRow(r, 'Canada', function (x) { return x.caBoe; }, { agg: 'avg' }),
            seriesRow(r, 'Total', function (x) { return x.totalBoe; }, { agg: 'avg', type: 'sub' }),
            seriesRow(r, 'Gas (Mcf/d)', function (x) { return x.gasMcfd; }, { agg: 'avg' }),
            seriesRow(r, 'Cumulative base (Mboe)', function (x) { return x.cumBaseMboe; }, { agg: 'end', d: 0 }),
            seriesRow(r, 'Cumulative development (Mboe)', function (x) { return x.cumDevMboe; }, { agg: 'end', d: 0 }),
            { label: 'Hedging', type: 'head', cells: forecastCols(r).map(function () { return { text: '', cls: 'na' }; }) },
            seriesRow(r, 'TTF volume hedged (%)', function (x) { return x.ttfHedgedPct * 100; }, { agg: 'avg', d: 0, formula: 'Hedged MWh / Netherlands gas MWh' }),
            seriesRow(r, 'Realized gas after hedges (C$/Mcf)', function (x) { return x.realizedGasAfterHedge; }, { agg: 'avg', d: 2 })
        ];
        sheet(pane, { label: 'Operating model', corner: 'Period', cols: forecastCols(r), rows: rows, onEdit: function () {} });
    }
    function forecastCash(pane) {
        var r = scenarioRun(st.active);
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
            seriesRow(r, 'Netherlands loss pool, end', function (x) { return x.nlLossClose; }, { agg: 'end' }),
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
    function modelDcf(pane) {
        var id = st.active, r = scenarioRun(id), b = r;
        var S = r.inputs.scalars;
        pane.appendChild(el('p', '', 'The selected case updates this forecast, the bridge and the per-share value. Overview keeps the full Bear to Bull range. Saved custom cases stay here.'));
        caseButtons(pane, st.order.map(function (sid) { return { id: sid, label: st.scenarios[sid].label }; }), id, function (next) { st.active = next; persist(); render(); });
        if (r.shortfall < 0) pane.appendChild(el('p', 'val-warn', 'Claims exceed asset value by ' + mm(-r.shortfall) + '. Common equity is shown as zero.'));
        renderSchedule(pane, root.KutunDcfSchedule ? root.KutunDcfSchedule.tenaz(r.result) : null);
        var row = el('div', 'val-row');
        var rate = numInput(S.discountRate * 100, '0.25');
        rate.addEventListener('change', function () { var v = parseFloat(rate.value); if (isNum(v) && v > 0 && v < 50) setEdits([{ path: 'scalars.discountRate', value: v / 100 }]); });
        var date = textInput(S.valuationDate);
        date.addEventListener('change', function () { if (/^\d{4}-\d{2}-\d{2}$/.test(date.value)) setEdits([{ path: 'scalars.valuationDate', value: date.value }]); });
        row.appendChild(field('Discount rate %', rate));
        row.appendChild(field('Valuation date', date));
        pane.appendChild(row);
        pane.appendChild(el('h3', '', 'Equity bridge'));
        var br = r.result.bridge;
        var brows = [{ cells: ['Enterprise value (sum of PV)', { text: fmt(br.enterpriseValue), cls: 'num' }, { text: fmt(br.enterpriseValue), cls: 'num' }, ''], cls: 'sub' }];
        br.lines.forEach(function (l) { brows.push({ cls: l.inForecast ? 'off' : '', cells: [l.label, { text: fmt(l.amount), cls: 'num' }, { text: fmt(l.applied), cls: 'num' }, (l.inForecast ? 'Not deducted: already in the forecast. ' : '') + l.note] }); });
        brows.push({ cls: 'sub', cells: ['Residual equity (can be negative)', '', { text: fmt(br.equityValue), cls: 'num' }, 'Enterprise value plus applied bridge items.'] });
        brows.push({ cells: ['Common equity (limited liability)', '', { text: fmt(br.commonEquity), cls: 'num' }, 'Zero when the residual is negative. Option value is excluded.'] });
        brows.push({ cells: ['Residual shortfall', '', { text: fmt(br.shortfall), cls: 'num' }, 'Shown only as a diagnostic. Not a share price.'] });
        brows.push({ cells: ['Shares used (thousands)', '', { text: fmt(br.dilutedShares), cls: 'num' }, 'Basic shares outstanding at 2026-09-30. The Q3 diluted weighted average of ' + fmt(S.dilutedProxy) + ' thousand is not applied.'] });
        brows.push({ cls: 'sub', cells: ['Common equity per share', '', { text: money(br.commonPerShare), cls: 'num' }, 'Residual per share, if different, is ' + money(br.perShare) + '.'] });
        pane.appendChild(table(['Item', { label: 'Balance', cls: 'num' }, { label: 'Applied', cls: 'num' }, 'Treatment'], brows));
        var ttfShifts = [-20, -10, 0, 10, 20].map(function (v) { return { v: v, label: (v > 0 ? '+' : '') + v + ' EUR' }; });
        var dr = b.inputs.scalars.discountRate;
        heatmap(pane, 'DCF per share before the zero floor: gas price and discount rate', ttfShifts, [dr - 0.04, dr - 0.02, dr, dr + 0.02, dr + 0.04].map(function (v) { return { v: v, label: pct(v) }; }), 'TTF', 'Discount rate', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'set', path: 'scalars.discountRate', value: y }]);
        }, function (x, y) { return x === 0 && Math.abs(y - dr) < 1e-9; });
        fold(pane, 'dcf-sched', 'Discounting schedule', dcfSchedule);
        fold(pane, 'dcf-sens', 'More sensitivities', dcfSensitivities);
        fold(pane, 'dcf-tornado', 'One input at a time', dcfTornado);
        fold(pane, 'dcf-reverse', 'What the observed price requires', function (body) { reverseDcf(body, id, b); });
        fold(pane, 'dcf-stub', 'Cash roll-forward to the valuation date', dcfStub);
    }
    function dcfSchedule(pane) {
        var r = scenarioRun(st.active), S = r.inputs.scalars;
        var det = r.result.dcf.detail;
        if (!st.quarterly) {
            var groups = V.years(det);
            sheet(pane, { label: 'DCF by year', corner: 'C$ thousands', cols: groups.map(function (g) { return g.label; }), onEdit: function () {}, rows: [
                ['Unlevered FCF (full period)', 'ufcf', ''], ['Included in the DCF', 'included', ''], ['Present value', 'pv', 'sub']].map(function (x) {
                return { label: x[0], type: x[2], cells: groups.map(function (g) { return { v: V.rollup(g.parts, function (p) { return p[x[1]]; }, 'sum'), cls: 'calc' }; }) };
            }) });
            pane.appendChild(el('p', 'val-note', 'Switch Financials to Quarterly to see each period\u2019s discount factor.'));
            return;
        }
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
    }
    function dcfStub(pane) {
        var r = scenarioRun(st.active);
        if (r.result.stubRoll) {
            pane.appendChild(el('p', 'val-note', 'The unlevered piece is ' + mm(r.result.stub.amount) + '. Financing lines sit outside it. Reported items are marked; the operating lines are a proration of the Q4 model, not a filed quarter.'));
            pane.appendChild(table(['Movement', { label: 'C$ thousands', cls: 'num' }, 'Kind', 'Basis'], r.result.stubRoll.lines.map(function (l) {
                return { cells: [l.label, { text: fmt(l.amount), cls: 'num' }, l.kind, l.note] };
            }).concat([{ cls: 'sub', cells: ['Net cash effect', { text: fmt(r.result.stubRoll.netCash), cls: 'num' }, '', 'Unlevered portion plus financing. Lease principal is excluded so it is not deducted twice.'] }])));
        }
    }
    function dcfSensitivities(pane) {
        var id = st.active, b = scenarioRun(id);
        var ttfShifts = [-20, -10, 0, 10, 20].map(function (v) { return { v: v, label: (v > 0 ? '+' : '') + v + ' EUR' }; });
        var dr = b.inputs.scalars.discountRate;
        heatmap(pane, 'TTF shift vs production (base rates and capital efficiency scaled)', ttfShifts, [0.9, 0.95, 1, 1.05, 1.1].map(function (v) { return { v: v, label: 'x' + v.toFixed(2) }; }), 'TTF', 'Production', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'scaleScalar', key: 'nlBaseRate', factor: y }, { type: 'scaleScalar', key: 'caBaseRate', factor: y }, { type: 'scale', key: 'capitalEfficiency', factor: 1 / y }]);
        }, function (x, y) { return x === 0 && y === 1; });
        heatmap(pane, 'Reserve development vs development capex', [0.4, 0.6, 0.8, 1].map(function (v) { return { v: v, label: pct(v, 0) + ' probable' }; }), [0.8, 0.9, 1, 1.1, 1.2].map(function (v) { return { v: v, label: 'capex x' + v.toFixed(1) }; }), 'Probable developed', 'Dev capex', function (x, y) {
            return perShareWith(id, [{ type: 'set', path: 'scalars.probableDevPct', value: x }, { type: 'scale', key: 'capexDev', factor: y }]);
        }, function (x, y) { return Math.abs(x - b.inputs.scalars.probableDevPct) < 1e-9 && y === 1; });
        heatmap(pane, 'EUR/CAD vs TTF', ttfShifts, [1.45, 1.53, 1.61, 1.69, 1.77].map(function (v) { return { v: v, label: v.toFixed(2) }; }), 'TTF', 'EUR/CAD', function (x, y) {
            return perShareWith(id, [{ type: 'add', key: 'ttf', value: x }, { type: 'fill', key: 'eurcad', value: y }]);
        }, function (x, y) { return x === 0 && Math.abs(y - 1.61) < 1e-9; });
    }
    function dcfTornado(pane) {
        var id = st.active, b = scenarioRun(id);
        var dr = b.inputs.scalars.discountRate;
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
    }
    function reverseDcf(pane, id, b) {
        var price = currentPrice();
        if (!price) { pane.appendChild(el('p', 'val-warn', 'Needs a sourced market price. Enter one in Overview. Nothing is solved against an unverified price.')); return; }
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
    function navBox(pane, inputs, afterTax) {
        var n = T.navTable(data, inputs, afterTax);
        pane.appendChild(table(['Layer or adjustment', numHead('C$ thousands'), numHead('Cumulative')], n.rows.map(function (x) {
            return { cls: x.included ? '' : 'off', cells: [x.label + (x.included ? '' : ' (excluded)'), num(fmt(x.value)), num(x.included ? fmt(x.cumulative) : '')] };
        }).concat([{ cls: 'sub', cells: ['NAV', num(fmt(n.total)), ''] }, { cls: 'sub', cells: ['NAV per basic share', num(money(n.perShare)), ''] }])));
    }
    function modelNav(pane) {
        var r = scenarioRun(st.active), index = r.inputs.scalars.navRateIndex;
        pane.appendChild(el('p', 'val-warn', 'Reserve values are the evaluator\u2019s at 31 Dec 2025 prices. They do not move with the scenario gas price.'));
        var cols = el('div', 'val-cols'), left = el('div'), right = el('div');
        left.appendChild(el('h3', '', 'Reconciliation, after tax at ' + pct(T.navTable(data, r.inputs, true).rate, 0)));
        navBox(left, r.inputs, true);
        var rates = data.reserves.npv.rates.map(function (v, i) { return { v: i, label: pct(v, 0) }; });
        heatmap(right, 'NAV per share by evaluator discount rate', rates, [{ v: true, label: 'After tax' }, { v: false, label: 'Before tax' }], 'Rate', 'Basis', function (i, at) { return navAt(r.inputs, i, at).perShare; }, function (i, at) { return i === index && at; });
        fold(right, 'nav-bt', 'Before-tax reconciliation', function (body) { navBox(body, r.inputs, false); });
        cols.appendChild(left); cols.appendChild(right);
        pane.appendChild(cols);
    }
    function navVersusDcf(pane) {
        var r = scenarioRun(st.active);
        var at10 = run(F.applyOverrides(r.inputs, { 'scalars.discountRate': 0.10 }));
        var ul = el('ul');
        ['Price deck: NAV uses the January 2026 consultant deck; the DCF uses the scenario TTF path (' + fmt(r.result.forecast.rows[0].ttf, 1) + ' EUR/MWh in Q4 2026).',
            'Discount rate: NAV is at 10%; the DCF is at ' + pct(r.inputs.scalars.discountRate) + '. At 10% the DCF gives ' + money(at10.perShare) + ' per share.',
            'Hedges: NAV deducts the C$' + fmt(data.debt.derivativesNetLiabilityQ3 / 1000, 1) + 'M mark-to-market liability; the DCF pays settlements at the scenario prices.',
            'Volumes and timing: the evaluator schedules 2P development over a longer life; the DCF develops booked reserves as fast as guided capital allows, then stops.',
            'Tax: the before-tax NAV ignores tax; the DCF applies cash tax each period.'].forEach(function (s) { ul.appendChild(el('li', '', s)); });
        pane.appendChild(ul);
    }
    function modelComps(pane) {
        var peer = {};
        peerInputs().forEach(function (p) { if (p.currency == null || p.currency === 'CAD') peer[p.name] = p; });
        var points = V.comparables(peerInputs(), tenazMetrics()).points;
        pane.appendChild(el('p', 'val-warn', points.length === 1 ? 'Only ' + points[0].name + ' has matching C$ figures, so each multiple is a single observation, not a peer range.' : points.length ? points.length + ' eligible peers.' : 'No peer is eligible.'));
        impliedByMultiple(pane, peer);
        fold(pane, 'peer-inputs', 'Peer inputs (C$ millions)', peerForm);
        fold(pane, 'peer-cover', 'Peer coverage and exclusions', peerCoverage);
    }
    function impliedByMultiple(pane, peer) {
        var used = T.PEERS.filter(function (p) { var d = peer[p.name]; return d && d.confirmed && isNum(d.marketCap) && isNum(d.netDebt); });
        var metrics = [['evEbitda', 'EV/EBITDA', 'x'], ['evFfo', 'EV/FFO', 'x'], ['evFcf', 'EV/FCF', 'x'], ['priceFfo', 'P/FFO', 'x'], ['evPerFlowing', 'EV per flowing boe/d', 'C$M'], ['evPer2P', 'EV per 2P boe', 'C$'], ['fcfYield', 'FCF yield', '%']];
        if (!used.length) { pane.appendChild(el('p', 'val-warn', 'No confirmed peer has a market cap and net debt, so no implied value is shown.')); return; }
        var mult = used.map(function (p) { var d = peer[p.name]; return F.peerMultiples({ marketCap: d.marketCap, netDebt: d.netDebt, ebitda: d.ebitda, ffo: d.ffo, productionBoed: d.productionBoed ? d.productionBoed / 1000 : null, reserves2PMboe: d.reserves2PMboe, fcf: d.fcf }); });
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
        pane.appendChild(el('p', 'val-note', 'Tenaz metrics: LTM EBITDA (field EBITDA less G&A) ' + mm(ltmEbitda * 1000) + ', LTM FFO ' + mm(ltmFfo * 1000) + ', Q3 2026 YTD production ' + fmt(n9.totalBoe) + ' boe/d, 2P ' + fmt(tz.twoP, 1) + ' MMboe, net debt ' + mm(netDebt * 1000) + ', ' + fmt(shares * 1000) + 'k basic shares.'));
    }
    function peerForm(pane) {
        pane.appendChild(el('p', 'val-note', 'Only confirmed peers with a date, a source and C$ figures are used. Convert at a stated date before entering.'));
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
    }
    function peerCoverage(pane) {
        if (!st.peerDoc) { pane.appendChild(el('p', 'val-note', 'The peer file did not load.')); return; }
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
    function saveCopy(pane) {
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
    }
    function compareScenarios(pane) {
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
    }
    function linkToOp(link) {
        return { type: 'shock', key: link.driver, mode: link.mode, magnitude: link.magnitude, start: link.start, duration: link.duration, normalize: link.normalize || 0, label: link.label, trace: { caseId: link.caseId, nodeId: link.nodeId } };
    }
    function geoEvents(pane) {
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
        var checkFold = el('details', 'val-fold');
        checkFold.appendChild(el('summary', '', 'Show all checks'));
        checkFold.appendChild(table(['Check', 'Description', { label: 'Expected', cls: 'num' }, { label: 'Calculated', cls: 'num' }, { label: 'Difference', cls: 'num' }, 'Result'], checks.map(function (c) {
            return { cls: c.ok ? '' : 'sub', cells: [c.id, c.label, { text: fmt(c.expected, 1), cls: 'num' }, { text: fmt(c.actual, 1), cls: 'num' }, { text: fmt(c.diff, 1), cls: 'num' }, c.ok ? 'pass' : 'FAIL'] };
        })));
        pane.appendChild(checkFold);
        fold(pane, 'src-method', 'Method notes', methodNotes);
        fold(pane, 'src-gaps', 'Restatements, coverage, tax and missing data', sourceNotes);
        fold(pane, 'src-frozen', 'Change from the frozen C$7.07 case', frozenBridge);
        fold(pane, 'src-review', 'Research review packet', researchReview);
    }
    function sourceNotes(pane) {
        pane.appendChild(el('h3', '', 'Restatements and discrepancies'));
        var ul = el('ul');
        ['Net debt definition changed in Q3 2026 (current leases excluded): FY2025 C$334.8M restated vs C$345.2M originally reported. Both are shown in Financials.',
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
        pane.appendChild(el('p', 'val-note', TAX_NOTE));
        pane.appendChild(el('p', 'val-note', 'Cash tax is Netherlands corporate tax at 25.8% (Belastingdienst 2026, profit above EUR 200,000) plus state profit share at 50% (Mijnbouwwet article 69), with a 10% cost uplift and a 40% capital uplift. The Article 69 credit makes the combined charge 50% of the SPS base, and CIT still applies to profit the uplift removes from that base. Q3 2026 current tax was entirely Netherlands and SPS was nil that quarter. Canada cash tax defaults to zero because pools are not in the source set. Abandonment after shutdown gets no tax refund: loss carry-back is not modelled. Capex is deducted in the year it is spent, which is simpler than tax depreciation.'));
        pane.appendChild(el('h3', '', 'Missing or unverified'));
        var ul2 = el('ul');
        [st.selectedQuote && st.selectedQuote.ok ? ('TNZ close: C$' + st.selectedQuote.value + ' on ' + st.selectedQuote.date + '. ' + st.selectedQuote.source + ' Basis ' + st.selectedQuote.basis + '. Retrieved ' + st.selectedQuote.retrievedAt + '.') : 'TNZ close: no eligible completed observation.',
            'TTF: a 15 Dec 2026 ICE Endex screen republished by Elexys is the "TTF forwards" scenario. It is not an exchange settlement file. The Base path remains the hedge-anchored hypothesis. Years after 2032 are extrapolation.',
            'Peer data: only Vermilion has C$ figures that match Tenaz\u2019s periods.',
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
    var TAX_NOTE = 'FY2025 current tax expense was C$5.3M, all Netherlands, while taxes paid were C$38.0M. Nine-month 2026 current tax was C$20.5M and taxes paid were C$15.4M. The forecast books cash tax when income is earned. It does not force those two reported figures to match. Opening loss balances are the 31 Dec 2025 gross amounts. The recognized deferred-tax asset on losses, C$23.5M, is smaller than 50% of the Netherlands losses and is not used as the pool.';
    function methodNotes(pane) {
        var cur = scenarioRun(st.active), res = cur.result;
        ['The DCF has a finite life and no terminal value. A period that straddles the valuation date counts only the days still ahead.',
            'Common equity is floored at zero when claims exceed asset value. The unfloored figure is shown where it matters. No option value is added.',
            'The football field uses the Bear, Base and Bull scenarios for the DCF, and the reserve evaluator\u2019s 15%, 10% and 5% after-tax values for NAV. NAV per share at other rates is under Valuation Models.',
            'Comparable value = (peer EV/FFO x Tenaz last-twelve-month FFO - net debt) / basic shares.',
            'DCF and NAV value the same booked reserves in two ways. A blend is a judgment about method error, not a sum of assets and not a probability.',
            'Bear, Base and Bull are assumption sets, not forecasts. A gap to the price is not an expected return.',
            'Interest is not deducted in the forecast tax schedule; the note coupon sits in the equity bridge. Production is base decline plus new wells from capital, capped by booked reserves.',
            'Debt in the WACC weights is the notes only. Lease cash is treated as already inside guided capital expenditures.'
        ].forEach(function (s) { pane.appendChild(el('p', 'val-note', s)); });
        pane.appendChild(el('h3', '', 'Why NAV, DCF and price differ'));
        ['Effective dates: reserve NAV is the evaluator schedule at 31 Dec 2025. The DCF valuation date is ' + cur.inputs.scalars.valuationDate + '. The balance sheet is 30 Sep 2026.',
            'Price deck and FX: NAV uses the consultant deck in euros, converted at the NAV EUR/CAD. The DCF uses the scenario TTF path in CAD.',
            'Inventory and timing: NAV follows the evaluator life. The DCF develops booked reserves only as fast as the capital schedule allows.',
            'Capital, costs, hedges, and abandonment are inside one schedule or the other, not both as an extra deduction.',
            'Share count: per-share figures use basic shares at 30 Sep 2026 (' + fmt(cur.inputs.scalars.dilutedShares) + ' thousand). The diluted average (' + fmt(cur.inputs.scalars.dilutedProxy) + ' thousand) is disclosed and not used.',
            'A primary tax-pool continuity schedule would resolve the opening base. The deferred-tax balance is not that pool.'
        ].forEach(function (s) { pane.appendChild(el('p', 'val-note', s)); });
        navVersusDcf(pane);
        pane.appendChild(el('h3', '', 'What drives the DCF'));
        var ufcf = res.dcf.detail;
        var near = ufcf.filter(function (d) { return d.t < 2.25; }).reduce(function (a, d) { return a + d.pv; }, 0);
        var tail = ufcf.filter(function (d) { return d.ufcf < 0; }).reduce(function (a, d) { return a + d.pv; }, 0);
        var hedge = res.forecast.rows.reduce(function (a, x) { return a + (x.beforeValuation ? 0 : x.hedge); }, 0);
        pane.appendChild(el('p', '', 'Present value through 2028: ' + mm(near) + '. Negative late-life cash flows, mostly abandonment: ' + mm(tail) + '. Undiscounted hedge settlements in the forecast: ' + mm(hedge) + '. Production is capped by booked reserves (base ' + fmt(res.forecast.caps.base / 1000, 1) + ' MMboe, development ' + fmt(res.forecast.caps.dev / 1000, 1) + ' MMboe), so the last producing period is ' + res.forecast.lastProducingPeriod + '.'));
        if (st.baseline) pane.appendChild(el('p', 'val-note', 'Frozen Stage 4 baseline (read-only): C$' + fmt(st.baseline.base.perShare, 2) + ' per share at ' + pct(st.baseline.discountRate) + ', valuation date ' + st.baseline.valuationDate + '. The same frozen model at 11.3% is C$' + fmt(st.baseline.at11_3pct.perShare, 2) + '. That 11.3% figure is a saved discount-rate edit.'));
        if (st.auditBaseline) pane.appendChild(el('p', 'val-note', 'Frozen audit baseline (read-only, ' + st.auditBaseline.git + '): common equity C$' + fmt(st.auditBaseline.base.commonPerShare, 2) + ' per share. Immediate capex deduction, Canada tax rate zero, diluted average ' + fmt(st.auditBaseline.dilutedShares) + ' thousand, valuation date ' + st.auditBaseline.valuationDate + '.'));
        if (st.selectedQuote && st.selectedQuote.rejectedIncomplete) pane.appendChild(el('p', 'val-note', 'Rejected incomplete bar: ' + st.selectedQuote.rejectedIncomplete.date + ' raw close ' + st.selectedQuote.rejectedIncomplete.rawClose + '. ' + st.selectedQuote.rejectedIncomplete.reason));
        if (st.marketDoc && st.marketDoc.beta) pane.appendChild(el('p', 'val-note', 'Beta regression against the S&P/TSX Composite: weekly ' + st.marketDoc.beta.weekly.beta + ' (standard error ' + st.marketDoc.beta.weekly.standardError + ', n=' + st.marketDoc.beta.weekly.n + '), daily ' + st.marketDoc.beta.daily.beta + '. ' + st.marketDoc.beta.note));
    }
    function frozenBridge(pane) {
        if (!st.changeBridge) st.changeBridge = T.changeFromFrozen(data);
        var cb = st.changeBridge;
        pane.appendChild(el('p', 'val-note', 'Steps are sequential and use the algebraic residual per share, so a negative residual is not shown as zero. Depreciation is applied before the loss pool. Reversing that order would assign more of the net change to depreciation, because the loss pool would absorb income that immediate expensing had already sheltered.'));
        pane.appendChild(table(['Step', { label: 'Change C$/share', cls: 'num' }, { label: 'Residual C$/share', cls: 'num' }], [{ cells: ['Frozen audit case', '', { text: money(cb.start), cls: 'num' }] }].concat(cb.steps.map(function (s) {
            return { cells: [s.label, { text: (s.delta > 0 ? '+' : '') + fmt(s.delta, 2), cls: 'num' }, { text: money(s.value), cls: 'num' }] };
        }))));
    }
    function backupTools(pane) {
        var exp = btn('Save valuation backup', exportJson);
        exp.id = 'val-export';
        exp.setAttribute('data-explicit-download', 'valuation');
        var imp = el('input');
        imp.type = 'file';
        imp.accept = 'application/json,.json';
        imp.id = 'val-import';
        imp.setAttribute('aria-label', 'Import valuation JSON');
        imp.addEventListener('change', importJson);
        var row = el('div', 'val-row');
        row.appendChild(exp);
        row.appendChild(field('Restore', imp));
        pane.appendChild(row);
        pane.appendChild(el('p', 'val-note', 'Scenarios, edits, weights, price observations and peer inputs are kept in this browser. A restore is checked before it replaces anything.'));
    }
    // Copy a research packet out, and bring a written review back in as a dated draft. Neither changes the model.
    function researchReview(pane) {
        var C = root.KutunCase, W = root.KutunWacc;
        if (!C) return;
        var cur = scenarioRun(st.active), price = currentPrice();
        var quote = C.eligibleQuote(data.market);
        if (price && price.value) { quote.value = price.value; quote.date = price.date; quote.source = price.source; quote.currency = price.currency || quote.currency || 'CAD'; }
        var navAT = T.navTable(data, cur.inputs, true);
        var holding = (st.holdingFile && st.holdingFile.holdings || []).filter(function (h) { return String(h.ticker || '').toUpperCase() === 'TNZ'; })[0];
        var saved = root.KutunThesis && root.localStorage ? root.KutunThesis.readStored(root.localStorage) : null;
        var live = saved && saved.ok ? saved.theses.filter(function (t) { return t.id === 'personal-tenaz-2026-12-16'; })[0] : null;
        var shown = live || tenazThesis();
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
                entry: holding ? holding.currency + ' ' + fmt(holding.entry_price, 2) + ' on ' + holding.purchase_date + ' is the reported entry and is not the market observation.' : 'No holding is recorded.',
                investigation: C.investigation(shown || {}),
                valuation: 'Common equity ' + money(cur.commonPerShare) + '. Algebraic residual ' + money(cur.perShare) + '. NAV after tax ' + money(navAT.perShare) + '.',
                wacc: wtxt,
                peers: peerTxt,
                implied: 'One-variable searches are on the Valuation page. A feasible TTF shift is not a belief.',
                since: (live && live.reviews && live.reviews.length) ? (live.reviews.length + ' prior draft review(s).') : 'No previous accepted review is stored.',
                includePrivate: false
            });
            var box = el('textarea', 'val-text');
            box.value = text;
            box.readOnly = true;
            pane.appendChild(box);
            if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(text).catch(function () {});
        }));
        var review = el('textarea', 'val-text');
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
                if (!KT && root.loadPage) { root.loadPage('research').then(render); st.message = 'Company notes were loaded. Accept the draft again to save it.'; st.messageKind = 'ok'; return; }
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
    function decisionContext() {
        return {
            data: data,
            baseInputs: inputsFor('base'),
            price: currentPrice(),
            asOf: new Date().toISOString(),
            run: function (ops) { return scenarioRun('base', ops); },
            scenario: function (id) { return scenarioRun(id); },
            exposure: st.exposure,
            options: st.options,
            forecasts: st.forecasts,
            brief: st.brief
        };
    }
    function sectionImplied(pane) {
        if (!root.KutunDecisionUI) { pane.appendChild(el('p', 'val-bad', 'The decision module did not load.')); return; }
        root.KutunDecisionUI.renderImplied(doc, pane, decisionContext());
    }
    function sectionDecision(pane) {
        if (!root.KutunDecisionUI) { pane.appendChild(el('p', 'val-bad', 'The decision module did not load.')); return; }
        root.KutunDecisionUI.renderDecision(doc, pane, decisionContext());
    }
    function sectionOptions(pane) {
        if (!root.KutunDecisionUI) { pane.appendChild(el('p', 'val-bad', 'The decision module did not load.')); return; }
        root.KutunDecisionUI.renderOptions(doc, pane, decisionContext());
    }

    // ── shell ──
    function routeHash(view, company, section) {
        if (view !== 'company') return '#valuation';
        return '#valuation/' + company + (section === 'details' ? '/details' : '');
    }
    function writeRoute(view, company, section, push) {
        var hash = routeHash(view, company, section);
        if (!root.history) { root.location.hash = hash; return; }
        if (push) root.history.pushState({ valuation: view, company: company, section: section }, '', hash);
        else root.history.replaceState({ valuation: view, company: company, section: section }, '', hash);
    }
    function parseRoute(hash) {
        var raw = String(hash || '').replace(/^#/, '');
        var parts = raw.split('/');
        if (parts[0] !== 'valuation') return { view: 'landing' };
        if (!parts[1] || parts[1] === 'compare') return { view: 'landing' };
        return { view: 'company', company: parts[1].toUpperCase(), section: parts[2] === 'details' ? 'details' : 'overview' };
    }
    function showLanding(push) {
        if (!st) return;
        st.view = 'landing';
        st.section = 'overview';
        st.keepScroll = false;
        writeRoute('landing', null, null, push !== false);
        render();
    }
    function openCompany(id, section, push) {
        if (!st) return;
        st.view = 'company';
        st.company = id;
        st.section = section === 'details' ? 'details' : 'overview';
        st.keepScroll = false;
        persist();
        writeRoute('company', id, st.section, push !== false);
        render();
    }
    function applyRoute(hash) {
        if (!st) return;
        var route = parseRoute(hash);
        if (route.view === 'landing') showLanding(false);
        else openCompany(route.company, route.section, false);
    }
    function openSection(name) {
        var id = OLD_SECTIONS[name] || name;
        if (!SECTIONS.some(function (x) { return x[0] === id; })) return;
        st.view = 'company';
        st.section = id;
        st.keepScroll = false;
        if (name === 'scenarios') st.open.events = true;
        if (name === 'sens') st.open['dcf-sens'] = true;
        writeRoute('company', st.company || 'TNZ', id, true);
        render();
        var target = doc.getElementById('val-model-' + name);
        if (target) target.scrollIntoView({ block: 'start' });
    }
    function confidenceLine(pane, confidence, provisional) {
        if (!confidence) return;
        var text = 'Valuation confidence · ' + (confidence.label || (provisional ? 'Provisional' : 'Checks passed')) + '. ' + (confidence.note || '');
        pane.appendChild(el('p', provisional ? 'val-warn' : 'val-note', text));
    }
    function caseButtons(pane, ids, active, onPick) {
        var bar = el('div', 'val-row');
        ids.forEach(function (item) {
            bar.appendChild(btn(item.label, function () { onPick(item.id); }, active === item.id ? 'on' : ''));
        });
        pane.appendChild(bar);
    }
    function renderSchedule(pane, schedule) {
        if (!schedule || !schedule.ok) {
            pane.appendChild(el('p', 'val-warn', schedule && schedule.reason ? schedule.reason : 'The DCF schedule did not load.'));
            return;
        }
        pane.appendChild(el('p', 'val-note', schedule.note + ' Figures are ' + schedule.unit + ', ' + schedule.currency + '.'));
        pane.appendChild(table(['Line'].concat(schedule.years.map(function (y) { return numHead(y.year); })), schedule.lines.map(function (line) {
            return { cells: [line.label].concat(schedule.years.map(function (y) {
                var v = y[line.key];
                return num(isNum(v) ? fmt(v, line.digits == null ? 0 : line.digits) : '—');
            })) };
        })));
        var b = schedule.bridge;
        pane.appendChild(el('h3', '', 'Enterprise to equity'));
        var rows = [
            { cells: ['PV of explicit forecast cash flows', num(fmt(b.pvExplicit))] },
            { cells: ['Terminal or remaining asset value before discounting', b.terminal == null ? 'None. The forecast runs through remaining reserves.' : num(fmt(b.terminal))] },
            { cells: ['PV of terminal or remaining asset value', b.pvTerminal == null ? 'None' : num(fmt(b.pvTerminal))] },
            { cells: ['Terminal contribution to enterprise value', b.terminalShare == null ? 'None' : pct(b.terminalShare)] },
            { cells: ['Enterprise value', num(fmt(b.enterprise))] }
        ];
        (b.adjustments || []).forEach(function (adj) {
            rows.push({ cells: [adj.label + (adj.note ? ' · ' + adj.note : ''), num(fmt(adj.applied != null ? adj.applied : adj.amount))] });
        });
        rows.push({ cells: ['Equity value', num(fmt(b.equity))] });
        rows.push({ cells: ['Shares outstanding, ' + schedule.shareUnit, num(fmt(b.shares, 1))] });
        rows.push({ cells: ['Implied value per share', num(money(b.perShare))] });
        pane.appendChild(table(['Item', numHead(schedule.unit)], rows));
        pane.appendChild(el('p', 'val-note', b.presentNote));
    }
    function opportunityComparison(pane) {
        var Opp = root.KutunOpportunity;
        if (!Opp || !data || !st.suncorData || !st.cnqData || !st.growthSpec) return;
        var tnzPrice = st.selectedQuote && st.selectedQuote.ok ? st.selectedQuote : null;
        var suPrice = st.suncorQuote && st.suncorQuote.ok ? st.suncorQuote : null;
        var cnqPrice = st.cnqQuote && st.cnqQuote.ok ? st.cnqQuote : null;
        var cvePrice = st.cveQuote && st.cveQuote.ok ? st.cveQuote : null;
        var snaps = Opp.build({
            tenazData: data,
            tenazGrowth: st.growthSpec,
            tenazPrice: tnzPrice && tnzPrice.value,
            tenazDate: tnzPrice && tnzPrice.date,
            suncorData: st.suncorData,
            suncorPrice: suPrice && suPrice.value,
            suncorDate: suPrice && suPrice.date,
            cnqData: st.cnqData,
            cnqPrice: cnqPrice && cnqPrice.value,
            cnqDate: cnqPrice && cnqPrice.date,
            cveData: st.cveData,
            cvePrice: cvePrice && cvePrice.value,
            cveDate: cvePrice && cvePrice.date
        });
        pane.appendChild(el('h3', '', 'Opportunity comparison'));
        pane.appendChild(el('p', 'val-note', 'Present DCF values and future returns are shown separately. This is not a buy or sell recommendation.'));
        var ids = ['TNZ', 'SU', 'CNQ', 'CVE'].filter(function (id) { return snaps[id]; });
        var rows = ids.map(function (id) {
            var s = snaps[id];
            var price = s.price && isNum(s.price.value) ? money(s.price.value) + ' · ' + (s.price.date || '') : 'None';
            var gap = s.price && isNum(s.present.base) ? signedPct(V.gap(s.present.base, s.price.value), 1) : 'n/a';
            var r5 = s.returnsComplete && s.returns[5].base.annualized != null ? num(signedPct(s.returns[5].base.annualized, 1)) : { text: 'Incomplete', cls: 'num wrap' };
            if (!s.returnsComplete && s.priceOnly && s.priceOnly[5] && s.priceOnly[5].base && s.priceOnly[5].base.annualized != null) {
                var ret = el('span', 'val-return');
                ret.appendChild(el('span', '', 'Incomplete'));
                ret.appendChild(el('span', 'val-sub', 'price-only ' + signedPct(s.priceOnly[5].base.annualized, 1)));
                r5 = { node: ret, cls: 'num wrap' };
            }
            var nameBtn = el('button', 'val-link', s.name.replace(/ Corp\.| Inc\.| Limited/, ''));
            nameBtn.type = 'button';
            nameBtn.addEventListener('click', function () { openCompany(id, 'overview'); });
            return {
                cells: [
                    { node: nameBtn },
                    price,
                    num(money(s.present.base)),
                    num(gap),
                    num(money(s.present.bear) + ' to ' + money(s.present.bull)),
                    r5,
                    (s.exposures || [])[0] || '',
                    s.researchStatus || 'Provisional'
                ]
            };
        });
        pane.appendChild(table(['Company', 'Price', 'Base DCF', 'Gap', 'Bear to Bull', '5y return', 'Exposure', 'Status'], rows, 'val-compare'));
        fold(pane, 'compare-notes', 'Comparison limits', function (body) {
            body.appendChild(el('p', 'val-note', 'All four full models are provisional. Scenarios are not equally probable. Companies are not ranked by Bull upside.'));
            ids.forEach(function (id) {
                var s = snaps[id];
                body.appendChild(el('p', 'val-note', s.name.replace(/ Corp\.| Inc\.| Limited/, '') + ' · ' + (s.materialGap || '') + ' ' + (s.methodology || '')));
            });
            body.appendChild(el('p', 'val-note', 'Comparability is limited by different commodities, forecast horizons, discount rates, terminal methods and dividend treatment. Tenaz total returns stay incomplete while shareholder dividends are unknown. A price-only Tenaz figure is not a dividend-inclusive total return.'));
        });
    }
    function queueDoc() {
        var Q = root.KutunResearchQueue;
        return Q ? Q.normalize(st.queue) : { items: {} };
    }
    function saveQueue(next) {
        st.queue = next;
        try { root.localStorage.setItem(root.KutunResearchQueue.STORE, JSON.stringify(next)); } catch (e) { /* session still works */ }
        if (root.fetch) {
            root.fetch('/save-private-research-queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) }).catch(function () {});
        }
    }
    function researchQueue(pane) {
        var Q = root.KutunResearchQueue;
        if (!Q) return;
        pane.appendChild(el('h3', '', 'Research queue'));
        pane.appendChild(el('p', 'val-note', 'Open questions for the current coverage list. Dates are labelled confirmed, estimated or unknown. This is not a recommendation.'));
        var box = el('div', 'val-queue');
        var docu = queueDoc();
        Q.items.forEach(function (item) {
            var saved = docu.items[item.id] || { reviewed: false, note: '' };
            var card = el('div', 'val-queue-item');
            card.appendChild(el('h4', '', item.name + (saved.reviewed ? ' · Reviewed' : '')));
            card.appendChild(el('p', '', item.question));
            card.appendChild(el('p', 'val-note', 'Evidence needed · ' + item.evidence));
            card.appendChild(el('p', 'val-note', 'Next action · ' + item.action));
            card.appendChild(el('p', 'val-note', Q.catalystText(item.catalyst) + (item.catalyst && item.catalyst.note ? ' · ' + item.catalyst.note : '')));
            var row = el('div', 'val-row');
            row.appendChild(btn(saved.reviewed ? 'Mark unreviewed' : 'Mark reviewed', function () {
                saveQueue(Q.setItem(queueDoc(), item.id, { reviewed: !saved.reviewed }, new Date().toISOString()));
                render();
            }));
            row.appendChild(btn('Open valuation', function () { openCompany(item.id, 'overview'); }));
            card.appendChild(row);
            var note = textInput(saved.note, true);
            note.setAttribute('aria-label', item.name + ' research note');
            function persistNote() {
                saveQueue(Q.setItem(queueDoc(), item.id, { note: note.value }, new Date().toISOString()));
            }
            note.addEventListener('change', persistNote);
            note.addEventListener('blur', persistNote);
            card.appendChild(field('Note', note));
            box.appendChild(card);
        });
        pane.appendChild(box);
    }
    function coverageScreen(pane) {
        var Q = root.KutunResearchQueue;
        if (!Q) return;
        fold(pane, 'coverage-screen', 'Cameco and Cheniere screen', function (body) {
            body.appendChild(el('p', '', Q.screen.recommendation));
            ['LNG', 'CCO'].forEach(function (id) {
                var c = Q.screen.candidates[id];
                body.appendChild(el('h3', '', c.name));
                if (c.price) body.appendChild(el('p', 'val-note', 'Observed price ' + (c.currency === 'USD' ? 'US$' : 'C$') + fmt(c.price.value, 2) + ' on ' + c.price.date + '. ' + c.price.note));
                body.appendChild(el('p', '', c.business));
                body.appendChild(el('p', 'val-note', 'Exposure · ' + c.exposure));
                body.appendChild(el('p', 'val-note', 'Drivers · ' + c.drivers));
                body.appendChild(el('p', 'val-note', 'Risks · ' + c.risks));
                body.appendChild(el('p', 'val-note', 'Difference · ' + c.difference));
                body.appendChild(el('p', 'val-note', 'Catalyst · ' + c.catalyst));
                body.appendChild(el('p', 'val-note', 'Valuation support · ' + c.valuationSupport));
                (c.facts || []).forEach(function (f) { body.appendChild(el('p', 'val-note', f)); });
                body.appendChild(btn('Open ' + c.name.replace(/ Corp\.| Inc\.| Corporation/, ''), function () { openCompany(id, 'overview'); }));
            });
        });
    }
    function landingPage(pane) {
        opportunityComparison(pane);
        cveCnqLanding(pane);
        researchQueue(pane);
        coverageScreen(pane);
    }
    function tenazChecks(body) {
        var Ql = root.KutunValuationQuality;
        if (!Ql) { body.appendChild(el('p', 'val-warn', 'Quality checks did not load.')); return; }
        var packed = scenarioRun(st.active);
        var run = packed.result;
        if (!run || !run.bridge) { body.appendChild(el('p', 'val-warn', 'The Tenaz bridge did not load.')); return; }
        var applied = run.bridge.lines.reduce(function (s, l) { return s + l.applied; }, 0);
        var lease = run.bridge.lines.filter(function (l) { return l.label === 'Lease liabilities'; })[0];
        var growth = growthRun();
        var funded = growth && growth.scenarios.funded;
        var spec = {
            bridge: { enterprise: run.dcf.enterpriseValue, cash: 0, debt: 0, other: applied, equity: run.bridge.equityValue, tol: 1e-4 },
            discount: { unlevered: true, rateKind: 'hurdle', rate: run.inputs.scalars.discountRate, note: 'Tenaz Base uses a labelled hurdle on unlevered cash flow. It is not the Suncor WACC.' },
            liabilities: [
                { name: 'Lease liability', duplicate: !!(lease && lease.applied && lease.inForecast) },
                { name: 'Decommissioning liability', duplicate: false },
                { name: 'Derivative liability', duplicate: false }
            ],
            distribution: { buybackCashToRetainedHolder: 0 },
            missing: methods().price ? [] : ['No eligible observed price is loaded.'],
            valuationDate: '2026-12-15',
            provisional: [
                'Opening Netherlands tax base is undisclosed and set to zero.',
                'IFRS lease presentation and the MD&A capex treatment remain a disclosure conflict.',
                'Q4 2026 actuals are unreported.'
            ]
        };
        if (funded) {
            spec.openingCash = funded.stub.cash;
            var priorDebt = funded.stub.debt;
            spec.cashRows = funded.rows.filter(function (r) { return r.year >= 2027; }).map(function (r) {
                var financing = priorDebt - r.debt;
                priorDebt = r.debt;
                return { year: r.year, cashFlow: r.fcf, dividend: 0, buyback: 0, financing: financing > 0 ? financing : 0, cash: r.cash };
            });
            spec.shareRows = funded.rows.filter(function (r) { return r.year >= 2027; }).map(function (r) {
                return { year: r.year, sharesStart: GSShares(), shares: r.shares, buyback: 0, repurchasePrice: 1 };
            });
        }
        var q = Ql.run(spec);
        body.appendChild(el('p', '', q.ok ? 'Relevant Tenaz checks passed.' : 'One or more Tenaz checks failed.'));
        body.appendChild(table(['Check', 'Result', 'Detail'], q.checks.map(function (c) {
            return { cells: [c.id, c.ok ? 'Pass' : 'Fail', c.detail] };
        })));
        body.appendChild(el('p', 'val-note', 'These checks reuse the shared framework. They do not convert Tenaz into the Suncor operating model. Tenaz Base assumptions and frozen baselines are unchanged.'));
        (q.provisionalReasons || []).forEach(function (r) { body.appendChild(el('p', 'val-note', r)); });
    }
    function GSShares() {
        return st.growthSpec && st.growthSpec.opening ? st.growthSpec.opening.shares : null;
    }
    function suncorPrice() {
        if (st.suncorQuote && st.suncorQuote.ok && isNum(st.suncorQuote.value)) return st.suncorQuote;
        return null;
    }
    function suncorRun() {
        if (!root.KutunSuncor || !st.suncorData) return null;
        var price = suncorPrice();
        return root.KutunSuncor.runAll(st.suncorData, price && price.value);
    }
    function suncorOverview(pane) {
        var all = suncorRun();
        var p = suncorPrice();
        if (!all) {
            pane.appendChild(el('p', 'val-warn', 'The Suncor model did not load.'));
            return;
        }
        var cards = el('div', 'val-cards');
        function card(k, v, s, g) {
            var c = el('div', 'val-card');
            c.appendChild(el('div', 'k', k));
            c.appendChild(el('div', 'v', v));
            var line = el('div', 's', s || '');
            if (isNum(g)) { line.textContent = ''; line.appendChild(el('span', tone(g), signedPct(g, 1))); line.appendChild(doc.createTextNode(' vs price')); }
            c.appendChild(line);
            cards.appendChild(c);
        }
        card('Observed price', p ? money(p.value) : 'None', p ? p.date + ' · CAD · TSX:SU' : 'No eligible close');
        card('Base valuation', money(all.methods.dcf.base), all.provisional ? 'Provisional operating cash-flow DCF' : 'Operating cash-flow DCF', V.gap(all.methods.dcf.base, p && p.value));
        card('Bear to Bull', money(all.methods.dcf.low) + ' to ' + money(all.methods.dcf.high), all.provisional ? 'Provisional independent operating cases' : 'Independent operating cases');
        card('Potential return', p && all.scenarios.base.presentReturn.ok ? signedPct(all.scenarios.base.presentReturn.total, 1) : 'n/a', 'Present Base DCF versus observed price');
        pane.appendChild(cards);
        confidenceLine(pane, all.confidence, all.provisional);
        footballField(pane, {
            price: p,
            dcf: { low: all.methods.dcf.low, base: all.methods.dcf.base, high: all.methods.dcf.high },
            nav: { low: null, base: null, high: null },
            comps: { low: null, base: null, high: null },
            points: [],
            blend: { ok: false, value: null, sum: 0 },
            active: null
        }, [
            { key: 'dcf', name: 'DCF', r: { low: all.methods.dcf.low, base: all.methods.dcf.base, high: all.methods.dcf.high }, how: 'Bear to Bull operating cash flow' },
            { key: 'nav', name: 'Asset NAV', r: { low: null, base: null, high: null }, how: 'Not used: GLJ reserves exclude downstream' },
            { key: 'comps', name: 'Comparables', r: { low: null, base: null, high: null }, how: 'No confirmed integrated peer bridge' }
        ]);
        suncorGrowth(pane, all, p);
        pane.appendChild(el('p', 'val-warn', 'Main limitation · ' + (all.downside || 'The offshore sale has not closed and post-2027 buybacks are assumptions.') + ' Model values are estimates, not predicted market prices.'));
        if (all.missing.length) pane.appendChild(el('p', 'val-warn', all.missing.join(' ')));
    }
    function suncorGrowth(pane, all, price) {
        pane.appendChild(el('h3', '', 'Growth outlook'));
        var horizon = st.growthHorizon || 3;
        var bar = el('div', 'val-row');
        [1, 3, 5].forEach(function (n) {
            bar.appendChild(btn(n + '-year', function () { st.growthHorizon = n; persist(); render(); }, horizon === n ? 'on' : ''));
        });
        pane.appendChild(bar);
        var ids = ['bear', 'base', 'bull'];
        var maxEq = 1;
        ids.forEach(function (id) {
            var h = all.scenarios[id].horizons[horizon];
            if (h && isNum(h.perShare)) maxEq = Math.max(maxEq, Math.abs(h.perShare));
        });
        var chart = el('div', 'val-growth-chart');
        ids.forEach(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var row = el('div', 'val-growth-row');
            row.appendChild(el('span', 'val-growth-name', run.label));
            var track = el('span', 'val-growth-track');
            var fill = el('span', 'val-growth-fill');
            fill.style.width = Math.max(2, Math.abs(h.perShare) / maxEq * 100) + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(el('span', 'num', money(h.perShare)));
            chart.appendChild(row);
        });
        pane.appendChild(chart);
        pane.appendChild(table(['Scenario', numHead('Production'), numHead('Equity / share'), numHead('Total return')], ids.map(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var ret = h.returns && h.returns.ok ? signedPct(h.returns.total, 1) : 'n/a';
            return { cells: [run.label, num(fmt(h.productionBblD) + ' bbl/d'), num(money(h.perShare)), num(ret)] };
        })));
        pane.appendChild(el('p', 'val-note', 'Estimates, not observed results. Present intrinsic value is separate from these future estimates. Horizon equity is remaining asset cash flows plus cash, minus debt, divided by shares at that date. Total return includes dividends received by a holder who keeps their shares. Buybacks change the share count and are not also paid as cash to that holder.' + (price ? ' Returns use ' + money(price.value) + ' on ' + price.date + '.' : '')));
    }
    function suncorDetails(pane) {
        var all = suncorRun();
        var data = st.suncorData;
        if (!all || !data) {
            pane.appendChild(el('p', 'val-warn', 'The Suncor model did not load.'));
            return;
        }
        fold(pane, 'su-statements', 'Financial statements', function (body) {
            var q = data.reported.q3_2026;
            body.appendChild(el('p', '', 'Q3 2026, published 2026-11-03. Amounts in C$ millions.'));
            body.appendChild(table(['Item', numHead('Q3 2026'), numHead('Nine months')], [
                { cells: ['Adjusted funds from operations', num(fmt(q.affo)), num(fmt(q.nineMonthAffo))] },
                { cells: ['Oil Sands AFFO', num(fmt(q.affoBySegment.oilSands)), num(fmt(q.nineMonthAffoBySegment.oilSands))] },
                { cells: ['E&P AFFO', num(fmt(q.affoBySegment.ep)), num(fmt(q.nineMonthAffoBySegment.ep))] },
                { cells: ['Refining and Marketing AFFO', num(fmt(q.affoBySegment.rm)), num(fmt(q.nineMonthAffoBySegment.rm))] },
                { cells: ['Corporate AFFO', num(fmt(q.affoBySegment.corporate)), num(fmt(q.nineMonthAffoBySegment.corporate))] },
                { cells: ['Cash tax in AFFO', num(fmt(q.affoBySegment.tax)), num(fmt(q.nineMonthAffoBySegment.tax))] },
                { cells: ['Cash', num(fmt(q.cash)), '—'] },
                { cells: ['Total debt', num(fmt(q.totalDebt)), '—'] },
                { cells: ['Lease liabilities', num(fmt(q.leaseCurrent + q.leaseLongTerm)), '—'] }
            ]));
            body.appendChild(el('p', 'val-note', 'Segment AFFO plus corporate and cash tax equals reported AFFO. These are company non-GAAP figures.'));
        });
        fold(pane, 'su-assumptions', 'Assumptions', function (body) {
            body.appendChild(el('p', '', data.assumptions.note));
            body.appendChild(el('p', 'val-note', data.assumptions.q4_2026.note));
            body.appendChild(el('p', 'val-note', data.assumptions.discountRateNote));
            body.appendChild(el('p', 'val-note', data.assumptions.terminalNote));
            body.appendChild(el('p', 'val-note', data.assumptions.post2027Production));
            body.appendChild(el('p', 'val-note', data.assumptions.buybackAfter2027));
            body.appendChild(el('p', 'val-note', data.assumptions.affoNote));
            body.appendChild(el('p', 'val-note', 'Lease principal is deducted in cash flow because 2027 capital guidance excludes lease payments. The lease liability is not deducted again. Decommissioning settlements are in cash flow, so the provision is not deducted again. Offshore production is already excluded from 2027 guidance; C$1.2 billion of proceeds are added once and contingent consideration is excluded.'));
            ['bear', 'base', 'bull'].forEach(function (id) {
                var s = data.scenarios[id];
                body.appendChild(el('p', 'val-sum', s.label + ' · WTI US$' + s.wtiUsd + ', crack C$' + s.crackIndexCad + '/bbl. ' + s.note));
            });
            (all.drivers || []).forEach(function (d) { body.appendChild(el('p', 'val-sum', d)); });
        });
        fold(pane, 'su-dcf', 'DCF', function (body) {
            var id = st.suncorCase || 'base';
            var run = all.scenarios[id] || all.scenarios.base;
            body.appendChild(el('p', '', 'Unlevered free cash flow is unlevered cash earnings minus capital expenditures and lease principal. Present value discounts 2027-2031 cash flow and a finite sustaining-capital terminal value at WACC, then adds cash after the Q4 stub and offshore proceeds and subtracts debt. Future horizon values are estimates after buybacks and are not the present intrinsic value. Overview keeps the full Bear to Bull range.'));
            caseButtons(body, [{ id: 'bear', label: 'Bear' }, { id: 'base', label: 'Base' }, { id: 'bull', label: 'Bull' }], id, function (next) { st.suncorCase = next; persist(); render(); });
            body.appendChild(el('p', 'val-note', run.label + ' · ' + run.note + ' Discount rate ' + pct(run.rate) + '. Present value ' + money(run.perShare) + '.'));
            renderSchedule(body, root.KutunDcfSchedule ? root.KutunDcfSchedule.suncor(run) : null);
        });
        fold(pane, 'su-checks', 'Valuation checks', function (body) {
            var q = all.quality;
            if (!q) { body.appendChild(el('p', 'val-warn', 'Quality checks did not load.')); return; }
            body.appendChild(el('p', '', q.ok ? 'Base checks passed.' : 'One or more Base checks failed.'));
            body.appendChild(table(['Check', 'Result', 'Detail'], q.checks.map(function (c) {
                return { cells: [c.id, c.ok ? 'Pass' : 'Fail', c.detail] };
            })));
            body.appendChild(el('p', 'val-note', 'Verified items are arithmetic or definition errors. Remaining items below are assumptions, not confirmed errors.'));
            (q.provisionalReasons || []).forEach(function (r) { body.appendChild(el('p', 'val-note', r)); });
            if (all.sensitivities) {
                body.appendChild(el('p', '', 'Base sensitivities. Present value is independent of the repurchase price.'));
                body.appendChild(table(['Case', numHead('Present / share'), numHead('5-year / share'), numHead('5-year return')], [
                    { cells: ['Base', num(money(all.sensitivities.base.present)), num(money(all.sensitivities.base.horizon5)), num(signedPct(all.sensitivities.base.return5, 1))] },
                    { cells: ['WTI, SYN and WCS −US$10', num(money(all.sensitivities.wtiDown.present)), num(money(all.sensitivities.wtiDown.horizon5)), num(signedPct(all.sensitivities.wtiDown.return5, 1))] },
                    { cells: ['Crack −C$5/bbl', num(money(all.sensitivities.crackDown.present)), num(money(all.sensitivities.crackDown.horizon5)), num(signedPct(all.sensitivities.crackDown.return5, 1))] },
                    { cells: ['Discount rate +1%', num(money(all.sensitivities.discountUp.present)), num(money(all.sensitivities.discountUp.horizon5)), num(signedPct(all.sensitivities.discountUp.return5, 1))] },
                    { cells: ['Capex +10%', num(money(all.sensitivities.capexUp.present)), num(money(all.sensitivities.capexUp.horizon5)), num(signedPct(all.sensitivities.capexUp.return5, 1))] }
                ]));
                body.appendChild(table(['Repurchase price', numHead('Present / share'), numHead('5-year shares m'), numHead('5-year / share'), numHead('5-year return')], all.sensitivities.buybackPrices.map(function (r) {
                    return { cells: [num(money(r.repurchasePrice)), num(money(r.present)), num(fmt(r.shares5, 1)), num(money(r.horizon5)), num(signedPct(r.return5, 1))] };
                })));
            }
        });
        fold(pane, 'su-bridge', 'Enterprise to equity', function (body) {
            var run = all.scenarios.base;
            body.appendChild(table(['Item', numHead('C$ millions')], [
                { cells: ['PV of explicit UFCF', num(fmt(run.pvExplicit))] },
                { cells: ['PV of terminal value', num(fmt(run.pvTerminal))] },
                { cells: ['Enterprise value', num(fmt(run.enterprise))] },
                { cells: ['Cash after Q4 stub and offshore proceeds', num(fmt(run.opening.cash + 1200))] },
                { cells: ['Total debt', num(fmt(-run.opening.debt))] },
                { cells: ['Lease liability', 'Not deducted; principal is in UFCF'] },
                { cells: ['Decommissioning provision', 'Not deducted; settlements are in AFFO'] },
                { cells: ['Equity value', num(fmt(run.equity))] },
                { cells: ['Shares after Q4 stub, millions', num(fmt(run.shares, 1))] },
                { cells: ['Equity per share', num(money(run.perShare))] }
            ]));
        });
        fold(pane, 'su-comps', 'Comparables and asset value', function (body) {
            body.appendChild(el('p', '', data.compsNote));
            body.appendChild(el('p', '', data.navNote));
        });
        fold(pane, 'su-sources', 'Sources and reconciliation', function (body) {
            body.appendChild(el('p', '', all.reconcile.q3AffoOk ? 'Q3 2026 segment AFFO reconciles to the reported total.' : 'Q3 AFFO does not reconcile.'));
            (data.sources || []).forEach(function (s) {
                var a = el('a', '', s.title + ' · ' + s.date);
                a.href = s.url;
                a.target = '_blank';
                a.rel = 'noopener';
                body.appendChild(a);
                body.appendChild(el('br'));
            });
        });
        coverageDetails(pane);
    }
    function cnqPrice() {
        if (st.cnqQuote && st.cnqQuote.ok && isNum(st.cnqQuote.value)) return st.cnqQuote;
        return null;
    }
    function cnqRun() {
        if (!root.KutunCnq || !st.cnqData) return null;
        var price = cnqPrice();
        return root.KutunCnq.runAll(st.cnqData, price && price.value);
    }
    function cnqOverview(pane) {
        var all = cnqRun();
        var p = cnqPrice();
        if (!all) {
            pane.appendChild(el('p', 'val-warn', 'The Canadian Natural model did not load.'));
            return;
        }
        var cards = el('div', 'val-cards');
        function card(k, v, s, g) {
            var c = el('div', 'val-card');
            c.appendChild(el('div', 'k', k));
            c.appendChild(el('div', 'v', v));
            var line = el('div', 's', s || '');
            if (isNum(g)) { line.textContent = ''; line.appendChild(el('span', tone(g), signedPct(g, 1))); line.appendChild(doc.createTextNode(' vs price')); }
            c.appendChild(line);
            cards.appendChild(c);
        }
        card('Observed price', p ? money(p.value) : 'None', p ? p.date + ' · CAD · TSX:CNQ' : 'No eligible close');
        card('Base valuation', money(all.methods.dcf.base), all.provisional ? 'Provisional operating cash-flow DCF' : 'Operating cash-flow DCF', V.gap(all.methods.dcf.base, p && p.value));
        card('Bear to Bull', money(all.methods.dcf.low) + ' to ' + money(all.methods.dcf.high), all.provisional ? 'Provisional independent operating cases' : 'Independent operating cases');
        card('Potential return', p && all.scenarios.base.presentReturn.ok ? signedPct(all.scenarios.base.presentReturn.total, 1) : 'n/a', 'Present Base DCF versus observed price');
        pane.appendChild(cards);
        confidenceLine(pane, all.confidence, all.provisional);
        footballField(pane, {
            price: p,
            dcf: { low: all.methods.dcf.low, base: all.methods.dcf.base, high: all.methods.dcf.high },
            nav: { low: null, base: null, high: null },
            comps: { low: null, base: null, high: null },
            points: [],
            blend: { ok: false, value: null, sum: 0 },
            active: null
        }, [
            { key: 'dcf', name: 'DCF', r: { low: all.methods.dcf.low, base: all.methods.dcf.base, high: all.methods.dcf.high }, how: 'Bear to Bull operating cash flow' },
            { key: 'nav', name: 'Asset NAV', r: { low: null, base: null, high: null }, how: 'Not used: reserve NPV is not a company NAV' },
            { key: 'comps', name: 'Comparables', r: { low: null, base: null, high: null }, how: 'No confirmed peer bridge' }
        ]);
        cnqGrowth(pane, all, p);
        pane.appendChild(el('p', 'val-warn', 'Main limitation · ' + (all.downside || 'No 2027 budget is published and the share count after 3 Nov 2026 is incomplete.') + ' Model values are estimates, not predicted market prices.'));
        if (all.missing.length) pane.appendChild(el('p', 'val-warn', all.missing.join(' ')));
    }
    function cnqGrowth(pane, all, price) {
        pane.appendChild(el('h3', '', 'Growth outlook'));
        var horizon = st.growthHorizon || 3;
        var bar = el('div', 'val-row');
        [1, 3, 5].forEach(function (n) {
            bar.appendChild(btn(n + '-year', function () { st.growthHorizon = n; persist(); render(); }, horizon === n ? 'on' : ''));
        });
        pane.appendChild(bar);
        var ids = ['bear', 'base', 'bull'];
        var maxEq = 1;
        ids.forEach(function (id) {
            var h = all.scenarios[id].horizons[horizon];
            if (h && isNum(h.perShare)) maxEq = Math.max(maxEq, Math.abs(h.perShare));
        });
        var chart = el('div', 'val-growth-chart');
        ids.forEach(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var row = el('div', 'val-growth-row');
            row.appendChild(el('span', 'val-growth-name', run.label));
            var track = el('span', 'val-growth-track');
            var fill = el('span', 'val-growth-fill');
            fill.style.width = Math.max(2, Math.abs(h.perShare) / maxEq * 100) + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(el('span', 'num', money(h.perShare)));
            chart.appendChild(row);
        });
        pane.appendChild(chart);
        pane.appendChild(table(['Scenario', numHead('Production'), numHead('Equity / share'), numHead('Total return')], ids.map(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var ret = h.returns && h.returns.ok ? signedPct(h.returns.total, 1) : 'n/a';
            return { cells: [run.label, num(fmt(h.productionBoeD) + ' BOE/d'), num(money(h.perShare)), num(ret)] };
        })));
        pane.appendChild(el('p', 'val-note', 'Estimates, not observed results. Present intrinsic value is separate from these future estimates. Horizon equity is remaining asset cash flows plus cash, minus debt, divided by shares at that date. Total return includes dividends received by a holder who keeps their shares. Buybacks change the share count and are not also paid as cash to that holder.' + (price ? ' Returns use ' + money(price.value) + ' on ' + price.date + '.' : '')));
    }
    function cnqDetails(pane) {
        var all = cnqRun();
        var data = st.cnqData;
        if (!all || !data) {
            pane.appendChild(el('p', 'val-warn', 'The Canadian Natural model did not load.'));
            return;
        }
        fold(pane, 'cnq-statements', 'Financial statements', function (body) {
            var q = data.reported.q3_2026;
            body.appendChild(el('p', '', 'Q3 2026, published 2026-11-05. Amounts in C$ millions unless noted.'));
            body.appendChild(table(['Item', numHead('Q3 2026')], [
                { cells: ['SCO production, bbl/d', num(fmt(q.scoBblD))] },
                { cells: ['Thermal bitumen, bbl/d', num(fmt(q.thermalBblD))] },
                { cells: ['Primary heavy, bbl/d', num(fmt(q.primaryHeavyBblD))] },
                { cells: ['Pelican Lake, bbl/d', num(fmt(q.pelicanBblD))] },
                { cells: ['Light crude and NGLs, bbl/d', num(fmt(q.lightNglBblD))] },
                { cells: ['International crude, bbl/d', num(fmt(q.internationalBblD))] },
                { cells: ['Natural gas, MMcf/d', num(fmt(q.totalGasMmcfD))] },
                { cells: ['Adjusted funds flow', num(fmt(q.affo))] },
                { cells: ['Cash', num(fmt(q.cash))] },
                { cells: ['Total debt', num(fmt(q.totalDebt))] },
                { cells: ['Lease liabilities', num(fmt(q.leaseLiabilities))] },
                { cells: ['Asset retirement obligation', num(fmt(q.aro))] }
            ]));
            body.appendChild(el('p', 'val-note', 'Reported adjusted funds flow is after interest. The forecast is unlevered. BOE uses 6 Mcf per barrel and is not a value equivalency.'));
        });
        fold(pane, 'cnq-assumptions', 'Assumptions', function (body) {
            body.appendChild(el('p', '', data.assumptions.note));
            body.appendChild(el('p', 'val-note', data.assumptions.q4_2026.note));
            body.appendChild(el('p', 'val-note', data.assumptions.discountRateNote));
            body.appendChild(el('p', 'val-note', data.assumptions.terminalNote));
            body.appendChild(el('p', 'val-note', data.assumptions.post2027Production));
            body.appendChild(el('p', 'val-note', data.assumptions.buybackNote));
            body.appendChild(el('p', 'val-note', data.assumptions.royaltyNote));
            body.appendChild(el('p', 'val-note', data.assumptions.carbonNote));
            body.appendChild(el('p', 'val-note', data.assumptions.affoNote));
            body.appendChild(el('p', 'val-note', data.baseVolumes.note));
            ['bear', 'base', 'bull'].forEach(function (id) {
                var s = data.scenarios[id];
                body.appendChild(el('p', 'val-sum', s.label + ' · WTI US$' + s.wtiUsd + ', WCS discount US$' + s.wcsDiffUsd + ', SCO premium US$' + s.scoPremiumUsd + ', AECO C$' + s.aecoCadGj + '/GJ. ' + s.note));
            });
            (all.drivers || []).forEach(function (d) { body.appendChild(el('p', 'val-sum', d)); });
        });
        fold(pane, 'cnq-dcf', 'DCF', function (body) {
            var id = st.cnqCase || 'base';
            var run = all.scenarios[id] || all.scenarios.base;
            body.appendChild(el('p', '', 'Unlevered free cash flow is product cash after royalties, operating costs, cash tax, capital and lease principal. Present value discounts 2027-2031 cash flow and a finite sustaining-capital terminal value at WACC, then adds cash after the Q4 stub and subtracts debt. Future horizon values are estimates after buybacks and are not the present intrinsic value. Overview keeps the full Bear to Bull range.'));
            caseButtons(body, [{ id: 'bear', label: 'Bear' }, { id: 'base', label: 'Base' }, { id: 'bull', label: 'Bull' }], id, function (next) { st.cnqCase = next; persist(); render(); });
            body.appendChild(el('p', 'val-note', run.label + ' · ' + run.note + ' Discount rate ' + pct(run.rate) + '. Present value ' + money(run.perShare) + '.'));
            renderSchedule(body, root.KutunDcfSchedule ? root.KutunDcfSchedule.cnq(run) : null);
        });
        fold(pane, 'cnq-checks', 'Valuation checks', function (body) {
            var q = all.quality;
            if (!q) { body.appendChild(el('p', 'val-warn', 'Quality checks did not load.')); return; }
            body.appendChild(el('p', '', q.ok ? 'Base checks passed.' : 'One or more Base checks failed.'));
            body.appendChild(table(['Check', 'Result', 'Detail'], q.checks.map(function (c) {
                return { cells: [c.id, c.ok ? 'Pass' : 'Fail', c.detail] };
            })));
            (q.provisionalReasons || []).forEach(function (r) { body.appendChild(el('p', 'val-note', r)); });
            if (all.sensitivities) {
                body.appendChild(el('p', '', 'Base sensitivities. Present value is independent of the repurchase price.'));
                body.appendChild(table(['Case', numHead('Present / share'), numHead('5-year / share'), numHead('5-year return')], [
                    { cells: ['Base', num(money(all.sensitivities.base.present)), num(money(all.sensitivities.base.horizon5)), num(signedPct(all.sensitivities.base.return5, 1))] },
                    { cells: ['WTI −US$10', num(money(all.sensitivities.wtiDown.present)), num(money(all.sensitivities.wtiDown.horizon5)), num(signedPct(all.sensitivities.wtiDown.return5, 1))] },
                    { cells: ['WCS discount +US$5', num(money(all.sensitivities.wcsWider.present)), num(money(all.sensitivities.wcsWider.horizon5)), num(signedPct(all.sensitivities.wcsWider.return5, 1))] },
                    { cells: ['AECO −C$0.50/GJ', num(money(all.sensitivities.gasDown.present)), num(money(all.sensitivities.gasDown.horizon5)), num(signedPct(all.sensitivities.gasDown.return5, 1))] },
                    { cells: ['Discount rate +1%', num(money(all.sensitivities.discountUp.present)), num(money(all.sensitivities.discountUp.horizon5)), num(signedPct(all.sensitivities.discountUp.return5, 1))] },
                    { cells: ['Capex +10%', num(money(all.sensitivities.capexUp.present)), num(money(all.sensitivities.capexUp.horizon5)), num(signedPct(all.sensitivities.capexUp.return5, 1))] }
                ]));
                body.appendChild(table(['Repurchase price', numHead('Present / share'), numHead('5-year shares m'), numHead('5-year / share'), numHead('5-year return')], all.sensitivities.buybackPrices.map(function (r) {
                    return { cells: [num(money(r.repurchasePrice)), num(money(r.present)), num(fmt(r.shares5, 1)), num(money(r.horizon5)), num(signedPct(r.return5, 1))] };
                })));
            }
        });
        fold(pane, 'cnq-bridge', 'Enterprise to equity', function (body) {
            var run = all.scenarios.base;
            body.appendChild(table(['Item', numHead('C$ millions')], [
                { cells: ['PV of explicit UFCF', num(fmt(run.pvExplicit))] },
                { cells: ['PV of terminal value', num(fmt(run.pvTerminal))] },
                { cells: ['Enterprise value', num(fmt(run.enterprise))] },
                { cells: ['Cash after Q4 stub', num(fmt(run.opening.cash))] },
                { cells: ['Total debt', num(fmt(-run.opening.debt))] },
                { cells: ['Lease liability', 'Not deducted; principal is in UFCF'] },
                { cells: ['Asset retirement obligation', 'Not deducted; abandonment cash is in the forecast'] },
                { cells: ['Equity value', num(fmt(run.equity))] },
                { cells: ['Shares after Q4 stub, millions', num(fmt(run.shares, 1))] },
                { cells: ['Equity per share', num(money(run.perShare))] }
            ]));
        });
        fold(pane, 'cnq-comps', 'Comparables and asset value', function (body) {
            body.appendChild(el('p', '', data.compsNote));
            body.appendChild(el('p', '', data.navNote));
        });
        fold(pane, 'cnq-sources', 'Sources and reconciliation', function (body) {
            body.appendChild(el('p', '', all.reconcile.q3LiquidsOk && all.reconcile.q3BoeOk ? 'Q3 2026 product streams reconcile to reported liquids and BOE.' : 'Q3 production does not reconcile.'));
            (data.sources || []).forEach(function (s) {
                var a = el('a', '', s.title + ' · ' + s.date);
                a.href = s.url;
                a.target = '_blank';
                a.rel = 'noopener';
                body.appendChild(a);
                body.appendChild(el('br'));
            });
        });
        coverageDetails(pane);
    }
    function cvePrice() {
        if (st.cveQuote && st.cveQuote.ok && isNum(st.cveQuote.value)) return st.cveQuote;
        return null;
    }
    function cveRun() {
        if (!root.KutunCve || !st.cveData) return null;
        var price = cvePrice();
        return root.KutunCve.runAll(st.cveData, price && price.value);
    }
    function cveOverview(pane) {
        var all = cveRun();
        var p = cvePrice();
        if (!all) {
            pane.appendChild(el('p', 'val-warn', 'The Cenovus model did not load.'));
            return;
        }
        var cards = el('div', 'val-cards');
        function card(k, v, s, g) {
            var c = el('div', 'val-card');
            c.appendChild(el('div', 'k', k));
            c.appendChild(el('div', 'v', v));
            var line = el('div', 's', s || '');
            if (isNum(g)) { line.textContent = ''; line.appendChild(el('span', tone(g), signedPct(g, 1))); line.appendChild(doc.createTextNode(' vs price')); }
            c.appendChild(line);
            cards.appendChild(c);
        }
        card('Observed price', p ? money(p.value) : 'None', p ? p.date + ' · CAD · TSX:CVE' : 'No eligible close');
        card('Base valuation', money(all.methods.dcf.base), all.provisional ? 'Provisional operating cash-flow DCF' : 'Operating cash-flow DCF', V.gap(all.methods.dcf.base, p && p.value));
        card('Stress to Bull', money(all.scenarios.stress.perShare) + ' to ' + money(all.scenarios.bull.perShare), 'Independent WTI cases US$50 / 65 / 80 / 95');
        card('Potential return', p && all.scenarios.base.presentReturn.ok ? signedPct(all.scenarios.base.presentReturn.total, 1) : 'n/a', 'Present Base DCF versus observed price');
        pane.appendChild(cards);
        confidenceLine(pane, all.confidence, all.provisional);
        footballField(pane, {
            price: p,
            dcf: { low: all.scenarios.stress.perShare, base: all.methods.dcf.base, high: all.methods.dcf.high },
            nav: { low: null, base: null, high: null },
            comps: { low: null, base: null, high: null },
            points: [],
            blend: { ok: false, value: null, sum: 0 },
            active: null
        }, [
            { key: 'dcf', name: 'DCF', r: { low: all.scenarios.stress.perShare, base: all.methods.dcf.base, high: all.methods.dcf.high }, how: 'Stress to Bull operating cash flow' },
            { key: 'nav', name: 'Asset NAV', r: { low: null, base: null, high: null }, how: 'Not used: reserve NPV is not a company NAV' },
            { key: 'comps', name: 'Comparables', r: { low: null, base: null, high: null }, how: 'No confirmed peer bridge' }
        ]);
        cveGrowth(pane, all, p);
        pane.appendChild(el('p', 'val-warn', 'Main limitation · ' + (all.downside || 'No 2027 budget is published and Athabasca financing is incomplete.') + ' Model values are estimates, not predicted market prices.'));
        if (all.missing.length) pane.appendChild(el('p', 'val-warn', all.missing.join(' ')));
    }
    function cveGrowth(pane, all, price) {
        pane.appendChild(el('h3', '', 'Growth outlook'));
        var horizon = st.growthHorizon || 3;
        var bar = el('div', 'val-row');
        [1, 3, 5].forEach(function (n) {
            bar.appendChild(btn(n + '-year', function () { st.growthHorizon = n; persist(); render(); }, horizon === n ? 'on' : ''));
        });
        pane.appendChild(bar);
        var ids = ['stress', 'bear', 'base', 'bull'];
        var maxEq = 1;
        ids.forEach(function (id) {
            var h = all.scenarios[id].horizons[horizon];
            if (h && isNum(h.perShare)) maxEq = Math.max(maxEq, Math.abs(h.perShare));
        });
        var chart = el('div', 'val-growth-chart');
        ids.forEach(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var row = el('div', 'val-growth-row');
            row.appendChild(el('span', 'val-growth-name', run.label));
            var track = el('span', 'val-growth-track');
            var fill = el('span', 'val-growth-fill');
            fill.style.width = Math.max(2, Math.abs(h.perShare) / maxEq * 100) + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(el('span', 'num', money(h.perShare)));
            chart.appendChild(row);
        });
        pane.appendChild(chart);
        pane.appendChild(table(['Scenario', numHead('Production'), numHead('Equity / share'), numHead('Total return')], ids.map(function (id) {
            var run = all.scenarios[id];
            var h = run.horizons[horizon];
            var ret = h.returns && h.returns.ok ? signedPct(h.returns.total, 1) : 'n/a';
            return { cells: [run.label, num(fmt(h.productionBoeD) + ' BOE/d'), num(money(h.perShare)), num(ret)] };
        })));
        pane.appendChild(el('p', 'val-note', 'Estimates, not observed results. Present intrinsic value is separate from these future estimates. Horizon equity is remaining asset cash flows plus cash, minus debt, divided by shares at that date. Total return includes dividends received by a holder who keeps their shares. Buybacks change the share count and are not also paid as cash to that holder. A negative modelled equity residual is treated as zero in the shareholder return.' + (price ? ' Returns use ' + money(price.value) + ' on ' + price.date + '.' : '')));
    }
    function cveDetails(pane) {
        var all = cveRun();
        var data = st.cveData;
        if (!all || !data) {
            pane.appendChild(el('p', 'val-warn', 'The Cenovus model did not load.'));
            return;
        }
        fold(pane, 'cve-statements', 'Financial statements', function (body) {
            var q = data.reported.q3_2026;
            body.appendChild(el('p', '', 'Q3 2026, published 2026-11-04. Amounts in C$ millions unless noted.'));
            body.appendChild(table(['Item', numHead('Q3 2026')], [
                { cells: ['Upstream production, BOE/d', num(fmt(q.upstreamBoeD))] },
                { cells: ['Oil Sands, BOE/d', num(fmt(q.oilSandsBoeD))] },
                { cells: ['Conventional, BOE/d', num(fmt(q.conventionalBoeD))] },
                { cells: ['Offshore, BOE/d', num(fmt(q.offshoreBoeD))] },
                { cells: ['Downstream throughput, bbl/d', num(fmt(q.downstreamThroughputBblD))] },
                { cells: ['Adjusted funds flow', num(fmt(q.affo))] },
                { cells: ['Cash', num(fmt(q.cash))] },
                { cells: ['Long-term debt', num(fmt(q.totalDebt))] },
                { cells: ['Lease liabilities', num(fmt(q.leaseCurrent + q.leaseLongTerm))] },
                { cells: ['Decommissioning', num(fmt(q.decommissioning))] },
                { cells: ['Shares outstanding, millions', num(fmt(q.sharesMillions, 3))] },
                { cells: ['Diluted weighted-average shares, thousands', num(fmt(q.dilutedWeightedAverageThousands))] }
            ]));
            body.appendChild(el('p', 'val-note', 'Reported adjusted funds flow is after interest. The forecast is unlevered. Athabasca closed on 2026-12-03, after this balance sheet. MEG closed on 2025-11-13 and is already in Q3 volumes.'));
        });
        fold(pane, 'cve-assumptions', 'Assumptions', function (body) {
            body.appendChild(el('p', '', data.assumptions.note));
            body.appendChild(el('p', 'val-note', data.assumptions.q4_2026.note));
            body.appendChild(el('p', 'val-note', data.assumptions.discountRateNote));
            body.appendChild(el('p', 'val-note', data.assumptions.terminalNote));
            body.appendChild(el('p', 'val-note', data.assumptions.athabascaIntegration));
            body.appendChild(el('p', 'val-note', data.assumptions.buybackNote));
            body.appendChild(el('p', 'val-note', data.assumptions.taxNote));
            body.appendChild(el('p', 'val-note', data.assumptions.wcNote));
            body.appendChild(el('p', 'val-note', data.assumptions.leaseNote));
            body.appendChild(el('p', 'val-note', data.baseVolumes.note));
            ['stress', 'bear', 'base', 'bull'].forEach(function (id) {
                var s = data.scenarios[id];
                body.appendChild(el('p', 'val-sum', s.label + ' · WTI US$' + s.wtiUsd + ', WCS discount US$' + s.wcsDiffUsd + ', FX ' + s.usdPerCad + ', refining margin C$' + s.refiningMarginCad + '/bbl, capex factor ' + s.capexFactor + '. ' + s.duration + ' ' + s.note));
            });
            (all.drivers || []).forEach(function (d) { body.appendChild(el('p', 'val-sum', d)); });
        });
        fold(pane, 'cve-dcf', 'DCF', function (body) {
            var id = st.cveCase || 'base';
            var run = all.scenarios[id] || all.scenarios.base;
            body.appendChild(el('p', '', 'Unlevered free cash flow is oil-sands, conventional, offshore and refining cash after royalties, costs, cash tax, working capital, capital and lease principal. Present value discounts 2027-2031 cash flow and a finite sustaining-capital terminal value, then adds cash after the labelled Q4 and Athabasca stub and subtracts debt. Future horizon values are estimates after buybacks and are not the present intrinsic value.'));
            caseButtons(body, [{ id: 'stress', label: 'Stress' }, { id: 'bear', label: 'Bear' }, { id: 'base', label: 'Base' }, { id: 'bull', label: 'Bull' }], id, function (next) { st.cveCase = next; persist(); render(); });
            body.appendChild(el('p', 'val-note', run.label + ' · ' + run.note + ' Discount rate ' + pct(run.rate) + '. Present value ' + money(run.perShare) + '.'));
            renderSchedule(body, root.KutunDcfSchedule ? root.KutunDcfSchedule.cve(run) : null);
            if (all.rates) {
                body.appendChild(el('p', '', 'Values at 8%, 10%, 12% and WACC ' + pct(all.rates.wacc) + '.'));
                body.appendChild(table(['Case', numHead('8%'), numHead('10%'), numHead('12%'), numHead('WACC')], all.rates.rows.map(function (r) {
                    return { cells: [r.label, num(money(r['8'])), num(money(r['10'])), num(money(r['12'])), num(money(r.wacc))] };
                })));
            }
            body.appendChild(el('p', 'val-note', data.assumptions.terminalNote));
            if (all.terminalSensitivity) {
                body.appendChild(table(['Terminal life, years', numHead('Base present / share')], all.terminalSensitivity.map(function (r) {
                    return { cells: [String(r.life), num(money(r.perShare))] };
                })));
            }
        });
        fold(pane, 'cve-external', 'External research comparison', function (body) {
            body.appendChild(el('p', '', data.externalResearch.note));
            body.appendChild(table(['WTI', numHead('Kutun at 10%'), numHead('External at 10%'), numHead('Difference')], (all.external || []).map(function (r) {
                return { cells: ['US$' + r.wti, num(money(r.kutun)), num(money(r.external)), num(money(r.difference))] };
            })));
            body.appendChild(el('p', 'val-note', 'Kutun commodity assumptions are independent. External WCS, FX, refining margins, sustaining capital, terminal method, Athabasca treatment, share count and tax rate are unknown and are not used to fit this model.'));
            (all.external || []).forEach(function (r) {
                body.appendChild(el('p', 'val-note', 'US$' + r.wti + ' · Kutun WCS US$' + r.commodity.wcsDiffUsd + ', FX ' + r.commodity.usdPerCad + ', refining margin C$' + r.commodity.refiningMarginCad + '/bbl, 2027 unlevered cash earnings C$' + fmt(r.operatingCash) + ' million, sustaining capital C$' + fmt(r.sustainingCapex) + ' million, terminal share ' + pct(r.terminalShare) + ', opening cash C$' + fmt(r.openingCash) + ' million, debt C$' + fmt(r.openingDebt) + ' million, shares ' + fmt(r.shares, 3) + ' million.'));
            });
        });
        fold(pane, 'cve-checks', 'Valuation checks', function (body) {
            var q = all.quality;
            if (!q) { body.appendChild(el('p', 'val-warn', 'Quality checks did not load.')); return; }
            body.appendChild(el('p', '', q.ok ? 'Base checks passed.' : 'One or more Base checks failed.'));
            body.appendChild(table(['Check', 'Result', 'Detail'], q.checks.map(function (c) {
                return { cells: [c.id, c.ok ? 'Pass' : 'Fail', c.detail] };
            })));
            (q.provisionalReasons || []).forEach(function (r) { body.appendChild(el('p', 'val-note', r)); });
            if (all.sensitivities) {
                body.appendChild(el('p', '', 'Base sensitivities. Present value is independent of the repurchase price.'));
                body.appendChild(table(['Case', numHead('Present / share'), numHead('5-year / share'), numHead('5-year return')], [
                    { cells: ['Base', num(money(all.sensitivities.base.present)), num(money(all.sensitivities.base.horizon5)), num(signedPct(all.sensitivities.base.return5, 1))] },
                    { cells: ['WTI −US$10', num(money(all.sensitivities.wtiDown.present)), num(money(all.sensitivities.wtiDown.horizon5)), num(signedPct(all.sensitivities.wtiDown.return5, 1))] },
                    { cells: ['WCS discount +US$5', num(money(all.sensitivities.wcsWider.present)), num(money(all.sensitivities.wcsWider.horizon5)), num(signedPct(all.sensitivities.wcsWider.return5, 1))] },
                    { cells: ['Refining margin −C$8/bbl', num(money(all.sensitivities.refiningDown.present)), num(money(all.sensitivities.refiningDown.horizon5)), num(signedPct(all.sensitivities.refiningDown.return5, 1))] },
                    { cells: ['Discount rate +1%', num(money(all.sensitivities.discountUp.present)), num(money(all.sensitivities.discountUp.horizon5)), num(signedPct(all.sensitivities.discountUp.return5, 1))] },
                    { cells: ['Capex +10%', num(money(all.sensitivities.capexUp.present)), num(money(all.sensitivities.capexUp.horizon5)), num(signedPct(all.sensitivities.capexUp.return5, 1))] }
                ]));
            }
        });
        fold(pane, 'cve-bridge', 'Enterprise to equity', function (body) {
            var run = all.scenarios.base;
            body.appendChild(table(['Item', numHead('C$ millions')], [
                { cells: ['PV of explicit UFCF', num(fmt(run.pvExplicit))] },
                { cells: ['PV of terminal value', num(fmt(run.pvTerminal))] },
                { cells: ['Enterprise value', num(fmt(run.enterprise))] },
                { cells: ['Cash after Q4 stub and Athabasca', num(fmt(run.opening.cash))] },
                { cells: ['Total debt', num(fmt(-run.opening.debt))] },
                { cells: ['Lease liability', 'Not deducted; principal is in UFCF'] },
                { cells: ['Decommissioning provision', 'Not deducted; settlements are in the forecast'] },
                { cells: ['MEG purchase price', 'Not deducted; MEG cash flows are already in the forecast'] },
                { cells: ['Athabasca purchase price', 'Not deducted again; cash and shares are in the opening bridge'] },
                { cells: ['Equity value', num(fmt(run.equity))] },
                { cells: ['Listed shares, millions', num(fmt(run.shares, 3))] },
                { cells: ['Equity per share', num(money(run.perShare))] }
            ]));
        });
        fold(pane, 'cve-comps', 'Comparables and asset value', function (body) {
            body.appendChild(el('p', '', data.compsNote));
            body.appendChild(el('p', '', data.navNote));
        });
        fold(pane, 'cve-sources', 'Sources and reconciliation', function (body) {
            body.appendChild(el('p', '', all.reconcile.q3StreamsOk ? 'Q3 2026 upstream streams reconcile to 1,023,500 BOE/d.' : 'Q3 production does not reconcile.'));
            body.appendChild(el('p', 'val-note', 'Opening cash C$' + fmt(all.reconcile.openingCash) + ' million, debt C$' + fmt(all.reconcile.openingDebt) + ' million, net debt C$' + fmt(all.reconcile.openingNetDebt) + ' million, listed shares ' + fmt(all.reconcile.openingShares, 3) + ' million. These opening figures are estimated after the labelled Q4 stub and Athabasca close.'));
            (data.sources || []).forEach(function (s) {
                var a = el('a', '', s.title + ' · ' + s.date);
                a.href = s.url;
                a.target = '_blank';
                a.rel = 'noopener';
                body.appendChild(a);
                body.appendChild(el('br'));
            });
        });
        coverageDetails(pane);
    }
    function cveCnqLanding(pane) {
        var Cmp = root.KutunCveCnqCompare;
        var Opt = root.KutunOptionsResearch;
        if (!Cmp || !st.cveData || !st.cnqData) return;
        var cveP = cvePrice();
        var cnqP = cnqPrice();
        var cmp = Cmp.compare({
            cveData: st.cveData,
            cnqData: st.cnqData,
            cvePrice: cveP && cveP.value,
            cnqPrice: cnqP && cnqP.value
        });
        fold(pane, 'cve-cnq', 'Cenovus and Canadian Natural', function (body) {
            body.appendChild(el('p', 'val-note', 'Both companies are run at the same WTI, WCS and FX assumptions. Canadian Natural’s original Base case of WTI US$70 is unchanged. This is not a recommendation.'));
            body.appendChild(table(['Case', 'WTI', numHead('CVE value'), numHead('CVE gap'), numHead('CNQ value'), numHead('CNQ gap'), numHead('CVE FCF yield'), numHead('CNQ FCF yield')], cmp.identical.map(function (r) {
                return { cells: [r.id, 'US$' + r.wtiUsd, num(money(r.CVE.present)), num(signedPct(r.CVE.gap, 1)), num(money(r.CNQ.present)), num(signedPct(r.CNQ.gap, 1)), num(pct(r.CVE.fcfYield)), num(pct(r.CNQ.fcfYield))] };
            })));
            body.appendChild(table(['Case', numHead('CVE 5y'), numHead('CNQ 5y'), numHead('CVE net debt'), numHead('CNQ net debt'), numHead('CVE buyback'), numHead('CNQ buyback')], cmp.identical.map(function (r) {
                return { cells: [r.id, num(signedPct(r.CVE.return5, 1)), num(signedPct(r.CNQ.return5, 1)), num(fmt(r.CVE.netDebt)), num(fmt(r.CNQ.netDebt)), num(fmt(r.CVE.buybackCapacity)), num(fmt(r.CNQ.buybackCapacity))] };
            })));
            cmp.identical.forEach(function (r) { body.appendChild(el('p', 'val-note', r.id + ' · ' + r.conclusion)); });
            body.appendChild(el('p', 'val-note', cmp.risks.CVE));
            body.appendChild(el('p', 'val-note', cmp.risks.CNQ));
            body.appendChild(el('p', 'val-note', cmp.shared));
            body.appendChild(el('p', 'val-note', 'Original Canadian Natural Base remains ' + money(cmp.originalCnqBase) + ' at WTI US$' + cmp.originalCnqWti + '.'));
        });
        fold(pane, 'cve-cnq-options', 'Options research', function (body) {
            if (!Opt) { body.appendChild(el('p', 'val-warn', 'Options research did not load.')); return; }
            var pack = Opt.compare(st.cveOptions, new Date().toISOString(), {
                CVE: st.cveOptions && st.cveOptions.underlyings && st.cveOptions.underlyings.CVE.last,
                CNQ: st.cveOptions && st.cveOptions.underlyings && st.cveOptions.underlyings.CNQ.last
            });
            if (!pack.ok) {
                body.appendChild(el('p', 'val-warn', 'Options analysis is unavailable. ' + pack.reason));
                body.appendChild(el('p', 'val-note', pack.required));
                return;
            }
            body.appendChild(el('p', 'val-note', 'Montreal Exchange quotes at ' + pack.quoteTime + '. ' + pack.sessionNote + ' Multiplier ' + pack.multiplier + '. ' + pack.adjustedNote + ' Delta and implied volatility are unavailable. No execution, naked selling or margin loans.'));
            function show(name, rows, spot) {
                body.appendChild(el('p', '', name + ' research structures. Payoffs are per contract at expiry.'));
                body.appendChild(table(['Structure', numHead('Capital'), numHead('Max loss'), numHead('Max profit'), numHead('Breakeven'), numHead('Bid/ask cost')], rows.map(function (s) {
                    return { cells: [s.kind, num(money(s.initialCapital)), num(money(s.maxLoss)), s.maxProfit == null ? 'Uncapped' : num(money(s.maxProfit)), num(money(s.breakeven)), num(money(s.bidAskCost))] };
                })));
                rows.forEach(function (s) {
                    body.appendChild(el('p', 'val-note', s.kind + ' · ' + (s.payoffs || []).map(function (p) { return money(p.spot) + ' → ' + money(p.payoff); }).join('; ') + '. Leverage ' + (s.leverage == null ? 'n/a' : fmt(s.leverage, 2)) + '. ' + (s.deltaNote || '') + ' ' + s.assignment));
                });
            }
            show('CVE', pack.CVE, pack);
            show('CNQ', pack.CNQ, pack);
            pack.scenarios.forEach(function (s) { body.appendChild(el('p', 'val-note', s.label + ' · ' + s.note)); });
            body.appendChild(el('p', '', 'Contract counts need your portfolio value and an optional maximum-premium-loss budget. Private holdings are not used.'));
            var pv = textInput(st.portfolioValue == null ? '' : String(st.portfolioValue), false);
            pv.setAttribute('aria-label', 'Portfolio value');
            var bud = textInput(st.premiumBudget == null ? '' : String(st.premiumBudget), false);
            bud.setAttribute('aria-label', 'Maximum premium-loss budget');
            body.appendChild(el('p', 'val-note', 'Portfolio value, CAD'));
            body.appendChild(pv);
            body.appendChild(el('p', 'val-note', 'Optional maximum premium-loss budget, CAD'));
            body.appendChild(bud);
            body.appendChild(btn('Use these research limits', function () {
                st.portfolioValue = Number(pv.value);
                st.premiumBudget = bud.value === '' ? null : Number(bud.value);
                render();
            }));
            if (!(st.portfolioValue > 0)) body.appendChild(el('p', 'val-warn', 'Enter a portfolio value before any contract count is suggested.'));
            else {
                var budget = st.premiumBudget > 0 ? st.premiumBudget : null;
                if (!budget) body.appendChild(el('p', 'val-note', 'No premium-loss budget is set, so no option contract count is suggested. Share research can still use the portfolio value.'));
                else {
                    pack.CVE.concat(pack.CNQ).forEach(function (s) {
                        if (s.kind === 'shares') return;
                        var n = Opt.contractCount(budget, s.maxLoss);
                        body.appendChild(el('p', 'val-note', s.kind + ' · ' + (n.ok ? n.count + ' contracts within the premium-loss budget' : n.reason)));
                    });
                }
            }
        });
        fold(pane, 'cve-cnq-alloc', 'Research allocations', function (body) {
            body.appendChild(el('p', 'val-note', 'Hypothetical mixes only. No transactions are created. Shared WTI and WCS exposure means the combination is not treated as meaningful diversification.'));
            var rows = Cmp.allocations(cmp);
            body.appendChild(table(['Mix', numHead('Base 5y'), numHead('Bear 5y'), numHead('Stress 5y'), numHead('Bull 5y')], rows.map(function (r) {
                return { cells: [r.label, num(signedPct(r.scenarios.base.return5, 1)), num(signedPct(r.scenarios.bear.return5, 1)), num(signedPct(r.scenarios.stress.return5, 1)), num(signedPct(r.scenarios.bull.return5, 1))] };
            })));
        });
    }

    function render() {
        if (!host) return;
        var old = host.querySelector('.val-pane');
        var scrollKeep = old ? old.scrollTop : 0;
        clear(host);
        var head = el('div', 'val-head');
        if (st.view !== 'company') {
            head.appendChild(el('h1', 'val-title', 'Opportunity comparison'));
            head.appendChild(companySelect());
            host.appendChild(head);
            if (st.loadNote) host.appendChild(el('p', 'val-warn', st.loadNote));
            if (st.message) host.appendChild(el('p', st.messageKind === 'bad' ? 'val-bad' : 'val-ok', st.message));
            var land = el('section', 'val-pane');
            land.id = 'val-pane';
            host.appendChild(land);
            try { landingPage(land); }
            catch (e) { land.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
            if (st.keepScroll !== false) land.scrollTop = scrollKeep;
            st.keepScroll = true;
            return;
        }
        var cov = coverageCompany(st.company || 'TNZ');
        head.appendChild(el('h1', 'val-title', cov ? cov.name.replace(/,? (Corp\.|Inc\.|Limited|Corporation)$/, '') : 'Tenaz Energy'));
        head.appendChild(el('span', 'val-kpi', cov ? (cov.listings[0].exchange + ': ' + cov.listings[0].ticker) : 'TSX: TNZ'));
        head.appendChild(btn('All valuations', function () { showLanding(); }));
        head.appendChild(companySelect());
        var nav = el('div', 'val-nav');
        nav.setAttribute('role', 'navigation');
        nav.setAttribute('aria-label', 'Valuation sections');
        SECTIONS.forEach(function (s) {
            var b = el('button', st.section === s[0] ? 'on' : '', s[1]);
            b.type = 'button';
            b.dataset.section = s[0];
            b.addEventListener('click', function () { openSection(s[0]); });
            nav.appendChild(b);
        });
        head.appendChild(nav);
        host.appendChild(head);
        if (st.loadNote) host.appendChild(el('p', 'val-warn', st.loadNote));
        if (st.message) host.appendChild(el('p', st.messageKind === 'bad' ? 'val-bad' : 'val-ok', st.message));
        var pane = el('section', 'val-pane');
        pane.id = 'val-pane';
        host.appendChild(pane);
        if ((st.company || 'TNZ') === 'SU') {
            try { st.section === 'details' ? suncorDetails(pane) : suncorOverview(pane); }
            catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
            if (st.keepScroll !== false) pane.scrollTop = scrollKeep;
            st.keepScroll = true;
            return;
        }
        if ((st.company || 'TNZ') === 'CNQ') {
            try { st.section === 'details' ? cnqDetails(pane) : cnqOverview(pane); }
            catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
            if (st.keepScroll !== false) pane.scrollTop = scrollKeep;
            st.keepScroll = true;
            return;
        }
        if ((st.company || 'TNZ') === 'CVE') {
            try { st.section === 'details' ? cveDetails(pane) : cveOverview(pane); }
            catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
            if (st.keepScroll !== false) pane.scrollTop = scrollKeep;
            st.keepScroll = true;
            return;
        }
        if ((st.company || 'TNZ') !== 'TNZ') {
            try { st.section === 'details' ? coverageDetails(pane) : coverageOverview(pane); }
            catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
            if (st.keepScroll !== false) pane.scrollTop = scrollKeep;
            st.keepScroll = true;
            return;
        }
        try { scenarioRun(st.active); } catch (e) {
            pane.appendChild(el('p', 'val-bad', 'The model could not run with these inputs: ' + e.message + '. Reset the scenario or the last edited input.'));
            pane.appendChild(btn('Reset this scenario', function () { delete st.edits[st.active]; persist(); render(); }));
            return;
        }
        try { ({ overview: sectionOverview, details: sectionDetails })[st.section](pane); }
        catch (e) { pane.appendChild(el('p', 'val-bad', 'This section failed to render: ' + e.message)); }
        if (st.keepScroll !== false) pane.scrollTop = scrollKeep;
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
            var keep = st;
            st = load();
            ['marketDoc', 'peerDoc', 'holdingFile', 'thesisFile', 'caseLinks', 'baseline', 'auditBaseline', 'selectedQuote', 'open'].forEach(function (k) { st[k] = keep[k]; });
            st.section = keep.section;
            st.message = 'Backup imported.';
            st.messageKind = 'ok';
            render();
        };
        reader.readAsText(file);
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

    function read(url) {
        return fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }
    // Resolves after the first render, so a link that opens this page can then pick a section.
    function mount(d) {
        doc = d;
        host = d.getElementById('val-root');
        if (!host || !F || !T || !V) return null;
        root.addEventListener('kutun-impact-valuation', function (ev) {
            var l = ev.detail || {};
            if (!st || !l.driver) return;
            st.extraLinks = (st.extraLinks || []).filter(function (x) { return x.nodeId !== l.nodeId; }).concat([l]);
            st.preview = l.magnitude ? l : null;
            openSection(l.magnitude ? 'scenarios' : 'assumptions');
        });
        root.addEventListener('kutun-open-valuation', function (ev) { if (st) openSection((ev.detail || {}).section || 'overview'); });
        return Promise.all(['model/tenaz-data.json', 'model/tnz-market.json', 'model/peer-bridges.json', 'data/private/holdings.json', 'data/private/thesis.json', 'world/tenaz-gas-case.json', 'model/baseline-stage4.json', 'model/baseline-audit.json', 'model/exposure-matrix.json', 'model/options-quotes.json', 'model/forecasts.json', 'model/tenaz-decision.json', 'model/tenaz-growth-data.json', 'model/coverage.json', 'model/suncor-architecture.json', 'model/suncor-data.json', 'model/suncor-market.json', 'model/cnq-data.json', 'model/cnq-market.json', 'data/private/research-queue.json', 'model/cve-data.json', 'model/cve-market.json', 'model/cve-options-quotes.json'].map(read)).then(function (f) {
            if (!f[0]) throw new Error('model/tenaz-data.json is missing');
            data = f[0];
            installForwardScenario(data.ttfForwards);
            base = T.buildDefaultInputs(data);
            cat = T.catalog(data);
            catByKey = {};
            cat.forEach(function (c) { catByKey[c.key] = c; });
            keys = T.KEYS;
            st = load();
            st.marketDoc = f[1];
            st.peerDoc = f[2];
            st.holdingFile = f[3];
            st.thesisFile = f[4];
            st.caseLinks = (f[5] && f[5].nodes || []).filter(function (n) { return n.valuationLink; }).map(function (n) {
                return Object.assign({ nodeId: n.id, nodeLabel: n.label, caseId: f[5].id, epistemic: n.epistemic }, n.valuationLink);
            });
            st.baseline = f[6];
            st.auditBaseline = f[7];
            st.selectedQuote = root.KutunQuote ? root.KutunQuote.select(f[1], data.market && data.market.price, null, new Date().toISOString()) : null;
            st.exposure = f[8];
            st.options = f[9];
            st.forecasts = f[10];
            st.brief = f[11];
            st.growthSpec = f[12];
            st.coverage = f[13];
            st.suncorArch = f[14];
            st.suncorData = f[15];
            st.suncorMarket = f[16];
            st.suncorQuote = root.KutunQuote && root.KutunQuote.selectListing ? root.KutunQuote.selectListing(f[16], { instrument: 'tsx:SU', currency: 'CAD', providerSymbol: 'SU.TO' }, null, null, new Date().toISOString()) : null;
            st.cnqData = f[17];
            st.cnqMarket = f[18];
            st.cnqQuote = root.KutunQuote && root.KutunQuote.selectListing ? root.KutunQuote.selectListing(f[18], { instrument: 'tsx:CNQ', currency: 'CAD', providerSymbol: 'CNQ.TO' }, null, null, new Date().toISOString()) : null;
            st.cveData = f[20];
            st.cveMarket = f[21];
            st.cveOptions = f[22];
            st.cveQuote = root.KutunQuote && root.KutunQuote.selectListing ? root.KutunQuote.selectListing(f[21], { instrument: 'tsx:CVE', currency: 'CAD', providerSymbol: 'CVE.TO' }, null, null, new Date().toISOString()) : null;
            var storedQueue = null;
            try { storedQueue = JSON.parse(root.localStorage.getItem(root.KutunResearchQueue && root.KutunResearchQueue.STORE) || 'null'); } catch (e) { storedQueue = null; }
            st.queue = root.KutunResearchQueue ? root.KutunResearchQueue.merge(f[19], storedQueue) : (f[19] || storedQueue);
            applyRoute(root.location && root.location.hash);
        }).catch(function (e) {
            clear(host);
            host.appendChild(el('p', 'val-bad', 'The Tenaz data file did not load (' + e.message + '). Start the app with py material_feed.py --serve 8765 from the inner folder.'));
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
    root.KutunValuationUI = { mount: mount, _state: function () { return st; }, _run: function (id, ops) { return scenarioRun(id, ops); }, copyScenario: copyScenario, SECTIONS: SECTIONS, OLD_SECTIONS: OLD_SECTIONS, methods: methods, showLanding: showLanding, openCompany: openCompany, applyRoute: applyRoute };
})(typeof window !== 'undefined' ? window : globalThis);
