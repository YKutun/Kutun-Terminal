// Stage 4B/4C — model/tenaz-model.js: forecast, TTF transmission, reserves, hedges, DCF, bridge, NAV, scenarios.
// Run: node tests/test_tenaz_model.js
'use strict';

const path = require('path');
const F = require(path.join(__dirname, '..', 'model', 'fin-core.js'));
const T = require(path.join(__dirname, '..', 'model', 'tenaz-model.js'));
const D = require(path.join(__dirname, '..', 'model', 'tenaz-data.json'));

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 1e-6 : tol); }
function section(name) { console.log('\n── ' + name + ' ──'); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }

const base = T.buildDefaultInputs(D);
const baseCopy = clone(base);
const R = T.evaluate(D, base);
const rows = R.forecast.rows;
function row(k) { return rows.find(function (r) { return r.key === k; }); }
function ps(overrides) { return T.evaluate(D, F.applyOverrides(base, overrides || {})).perShare; }

section('inputs and catalog');
{
    const cat = T.catalog(D);
    const keys = {};
    cat.forEach(function (c) { keys[c.key] = c; });
    const allKeys = Object.keys(base.series).concat(Object.keys(base.scalars));
    assert('every model input has a catalog entry', allKeys.every(function (k) { return keys[k]; }));
    assert('every catalog entry states a unit and a basis', cat.every(function (c) { return c.unit && c.basis; }));
    assert('at least 80 drivers', cat.length >= 80);
    const groups = {};
    cat.forEach(function (c) { groups[c.group] = true; });
    assert('drivers cover commodities, production, costs, capital, tax, hedges and valuation', Object.keys(groups).length >= 8);
    assert('every series has a value for every period', Object.keys(base.series).every(function (k) { return T.PERIODS.every(function (p) { return typeof base.series[k][p.key] === 'number'; }); }));
}

section('forecast horizon');
{
    assert('quarterly 2026Q4-2028Q4 then annual', rows[0].key === '2026Q4' && rows[8].key === '2028Q4' && rows[9].key === '2029');
    assert('at least ten forecast years', rows.filter(function (r) { return !r.quarterly; }).length >= 10);
    const p2027 = rows.filter(function (r) { return /^2027Q/.test(r.key); });
    const avg = p2027.reduce(function (a, r) { return a + r.totalBoe * r.days; }, 0) / p2027.reduce(function (a, r) { return a + r.days; }, 0);
    assert('2027 production inside guidance 26,000-30,000 boe/d (' + Math.round(avg) + ')', avg >= 26000 && avg <= 30000);
    assert('every cash flow is a finite number', rows.every(function (r) { return isFinite(r.ufcf); }));
}

section('TTF transmission (no double counting)');
{
    assert('direct mode uses the TTF row as is', rows.every(function (r) { return near(r.ttf, Math.min(base.series.ttf[r.key], base.series.priceCap[r.key] > 0 ? base.series.priceCap[r.key] : Infinity)); }));
    const lng = {};
    T.PERIODS.forEach(function (p) { lng['series.lngSupply.' + p.key] = 10; });
    assert('direct mode ignores macro driver rows', near(ps(lng), R.perShare));
    const macro = Object.assign({ 'scalars.ttfMode': 'macro', 'scalars.coefLng': -1 }, lng);
    const m = T.evaluate(D, F.applyOverrides(base, macro));
    assert('macro mode adds driver x coefficient to the TTF row once', near(m.forecast.rows[3].ttf, Math.max(0, base.series.ttf[rows[3].key] - 10)));
    const cap = F.applyOverrides(base, { 'series.priceCap.2027Q1': 50 });
    assert('price cap limits TTF', near(T.evaluate(D, cap).forecast.rows[1].ttf, 50));
    const r0 = rows[0];
    assert('TTF converts to C$/mcf with EURCAD and MWh per mcf', near(r0.ttfCadMcf, r0.ttf * r0.eurcad * base.scalars.mwhPerMcf));
}

section('reserves and depletion');
{
    const caps = R.forecast.caps;
    assert('base production never exceeds PD reserves less 2026 production', R.forecast.cumulative.base <= caps.base + 1e-6);
    assert('development production never exceeds the development cap', R.forecast.cumulative.dev <= caps.dev + 1e-6);
    const inc = D.reserves.increments.total;
    assert('base cap = PDP + PDNP - Jan-Sep 2026 production', near(caps.base, inc.pdp + inc.pdnp - T.producedBeforeBase(D), 1e-6));
    assert('development cap = PUD + probable x share (no 2C by default)', near(caps.dev, inc.pud + inc.probable * base.scalars.probableDevPct, 1e-6) && caps.contingentIncluded === 0);
    const last = rows.findIndex(function (r) { return r.label === R.forecast.lastProducingPeriod; });
    assert('nothing is produced after the last producing period', rows.slice(last + 1).every(function (r) { return r.totalBoe === 0; }));
    assert('no capital is spent after production stops', rows.slice(last + 1).every(function (r) { return r.capex === 0; }));
    const cheap = T.evaluate(D, F.applyOverrides(base, Object.fromEntries(T.PERIODS.map(function (p) { return ['series.capitalEfficiency.' + p.key, 2]; }))));
    const halted = cheap.forecast.rows.findIndex(function (r) { return r.devCapexHalted; });
    assert('development capex halts once the development cap is used up', halted > 0 && cheap.forecast.rows.slice(halted).every(function (r) { return r.capexDev === 0; }));
    assert('cheap wells cannot produce more than booked reserves', cheap.forecast.cumulative.dev <= cheap.forecast.caps.dev + 1e-6);
}

section('abandonment');
{
    const total = rows.reduce(function (a, r) { return a + r.abandonment; }, 0);
    assert('abandonment spending equals the undiscounted plan', near(total, base.scalars.abandonmentTotal, 1e-3));
    const last = rows.findIndex(function (r) { return r.label === R.forecast.lastProducingPeriod; });
    const tail = rows.slice(last + 1, last + 1 + base.scalars.abandonmentTailYears);
    assert('remaining abandonment is spread over the tail years after production', tail.every(function (r) { return r.abandonment > 0; }) && rows.slice(last + 1 + base.scalars.abandonmentTailYears).every(function (r) { return r.abandonment === 0; }));
}

section('hedge settlements');
{
    const r = rows[0];
    const contracts = D.hedges.contracts.filter(function (c) { return c.q === '2026Q4' && (base.scalars.includeAfterQ3Hedges || !c.after); });
    const px = { TTF: r.ttf, THE: r.ttf + base.series.theSpread['2026Q4'], AECO: r.aeco, WTI: r.wti };
    const fx = { EUR: r.eurcad, USD: r.usdcad, CAD: 1 };
    let manual = 0;
    contracts.forEach(function (c) {
        c.legs.forEach(function (l) {
            const p = px[c.index];
            let pay;
            if (l[0] === 'swap') pay = l[2] - p;
            else if (l[0] === 'boughtPut') pay = Math.max(l[2] - p, 0);
            else if (l[0] === 'soldPut') pay = -Math.max(l[2] - p, 0);
            else if (l[0] === 'soldCall') pay = -Math.max(p - l[2], 0);
            else pay = Math.max(p - l[2], 0);
            manual += pay * l[1] * 92 * fx[c.currency] / 1000;
        });
    });
    assert('Q4 2026 settlement matches a leg-by-leg recalculation (C$' + Math.round(manual) + 'k)', near(r.hedge, manual, 1e-3));
    assert('hedges lose money when TTF is above the strikes', r.hedge < 0);
    const noAfter = T.evaluate(D, F.applyOverrides(base, { 'scalars.includeAfterQ3Hedges': 0 }));
    function sumHedge(list) { return list.slice(0, 9).reduce(function (a, x) { return a + x.hedge; }, 0); }
    assert('switching off post-Q3 hedges changes 2027-2028 settlements', !near(sumHedge(noAfter.forecast.rows), sumHedge(rows), 1));
    assert('an out-of-the-money put adds nothing (Q1 2027 EUR 75 put with TTF at EUR 85)', near(noAfter.forecast.rows[1].hedge, rows[1].hedge, 1e-6));
}

section('discounting and DCF');
{
    let ev = 0;
    const val = base.scalars.valuationDate;
    rows.forEach(function (r) {
        if (r.beforeValuation) return;
        let frac = 1, t;
        if (Date.parse(r.start) < Date.parse(val) && Date.parse(r.end) >= Date.parse(val)) {
            const remain = F.daysBetween(val, r.end) + 1;
            frac = remain / r.days;
            const mid = F.addDays(val, Math.floor(remain / 2));
            t = Math.max(0, (Date.parse(mid) - Date.parse(val)) / 86400000 / 365.25);
        } else {
            const mid = F.addDays(r.start, Math.floor(r.days / 2));
            t = Math.max(0, (Date.parse(mid) - Date.parse(val)) / 86400000 / 365.25);
        }
        ev += r.ufcf * frac / Math.pow(1 + base.scalars.discountRate, t);
    });
    assert('EV equals the sum of mid-period discounted cash flows', near(ev, R.dcf.enterpriseValue, 1e-3));
    const dearer = T.evaluate(D, F.applyOverrides(base, { 'scalars.discountRate': 0.15 }));
    assert('a higher discount rate uses a smaller factor in every period', dearer.dcf.detail.every(function (d, i) { return d.df <= R.dcf.detail[i].df + 1e-12; }));
    assert('discount-rate value effect is reported, including when the abandonment tail dominates', isFinite(dearer.perShare - R.perShare));
    assert('UFCF = EBITDA + hedges - tax - capex - working capital - abandonment - earn-out', rows.every(function (r) { return near(r.ufcf, r.ebitda + r.hedge - r.cashTax - r.capex - r.wcChange - r.abandonment - r.contingentPayment, 1e-6); }));
}

section('equity bridge (no double counting)');
{
    const b = R.bridge;
    const applied = b.lines.reduce(function (a, l) { return a + l.applied; }, 0);
    assert('equity = EV + applied bridge items', near(b.equityValue, R.dcf.enterpriseValue + applied, 1e-6));
    const deriv = b.lines.find(function (l) { return /^Net derivative/.test(l.label); });
    const decom = b.lines.find(function (l) { return /Decommissioning/.test(l.label); });
    const earn = b.lines.find(function (l) { return /contingent consideration/.test(l.label); });
    assert('derivative liability is not deducted (settlements are in the cash flows)', deriv.inForecast && deriv.applied === 0);
    assert('decommissioning liability is not deducted (abandonment is in the cash flows)', decom.inForecast && decom.applied === 0);
    assert('earn-out balance is not deducted (paid in Q1 2028 in the forecast)', earn.inForecast && earn.applied === 0);
    const d2 = clone(D);
    d2.debt.derivativesNetLiabilityQ3 *= 3;
    d2.debt.decommissioningLiabilityQ3 *= 3;
    assert('changing liabilities already in the forecast does not change value', near(T.evaluate(d2, base).perShare, R.perShare, 1e-9));
    const d3 = clone(D);
    d3.debt.notes.carrying += 34861;
    assert('C$34.9M more debt lowers value by about C$1.00 per share', near(R.perShare - T.evaluate(d3, base).perShare, 34861 / base.scalars.dilutedShares, 1e-9));
    const pay = rows.filter(function (r) { return r.contingentPayment !== 0; });
    assert('earn-out is paid once, in Q1 2028, and is not negative', pay.length <= 1 && (!pay.length || (pay[0].key === '2028Q1' && pay[0].contingentPayment > 0)));
}

section('reserve NAV');
{
    const before = T.navTable(D, base, false), after = T.navTable(D, base, true);
    assert('NAV before tax exceeds NAV after tax', before.total > after.total);
    assert('NAV total is the sum of included rows', near(before.total, before.rows.filter(function (r) { return r.included; }).reduce(function (a, r) { return a + r.value; }, 0), 1e-6));
    assert('2C contingent is excluded by default', before.rows.some(function (r) { return /2C/.test(r.label) && !r.included; }));
    assert('NAV converts EUR reserve values at the NAV EURCAD input', near(before.rows[0].value, D.reserves.npv.beforeTax.pdp[base.scalars.navRateIndex] * base.scalars.navEurcad, 1e-6));
}

section('scenario independence and reverse DCF');
{
    const shocked = F.applyOverrides(base, { 'scalars.discountRate': 0.2, 'series.ttf.2027Q1': 10 });
    T.evaluate(D, shocked);
    assert('running a scenario does not mutate the base inputs', JSON.stringify(base) === JSON.stringify(baseCopy));
    assert('base value is unchanged after other scenarios run', near(T.evaluate(D, base).perShare, R.perShare, 1e-12));
    function shiftTtf(x) {
        const ov = {};
        T.PERIODS.forEach(function (p) { ov['series.ttf.' + p.key] = Math.max(0, base.series.ttf[p.key] + x); });
        return ps(ov);
    }
    const target = R.perShare + 5;
    const sol = F.bisect(shiftTtf, target, -30, 60, { tol: 1e-4 });
    assert('reverse DCF finds the TTF shift for a target price', sol.ok && near(shiftTtf(sol.value), target, 0.01));
    const none = F.bisect(shiftTtf, 10000, -30, 60);
    assert('reverse DCF reports an unreachable price instead of a number', !none.ok && /does not reach/.test(none.reason));
    const hist = T.historicalComparison(D, R);
    const tgt = hist.find(function (h) { return /Base-case value/.test(h.item); });
    assert('the model is not fitted to the C$85 historical target', tgt.note === 85 && Math.abs(tgt.now - 85) > 1);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
