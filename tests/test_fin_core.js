// Stage 4B — model/fin-core.js: conversions, reserves, decline, hedges, discounting, bridge, solver, reconciliation.
// Run: node tests/test_fin_core.js
'use strict';

const path = require('path');
const F = require(path.join(__dirname, '..', 'model', 'fin-core.js'));
const D = require(path.join(__dirname, '..', 'model', 'tenaz-data.json'));

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 1e-9 : tol); }
function throws(fn) { try { fn(); return false; } catch (e) { return true; } }
function section(name) { console.log('\n── ' + name + ' ──'); }

section('unit conversion');
{
    assert('6 mcf is 1 boe', near(F.mcfToBoe(6), 1));
    assert('boe to mcf round trip', near(F.mcfToBoe(F.boeToMcf(1234.5)), 1234.5));
    const cad = F.eurMwhToCadMcf(40, 1.6, 0.293);
    assert('EUR 40/MWh at 1.6 EURCAD and 0.293 MWh/mcf is C$18.752/mcf', near(cad, 18.752, 1e-9));
    assert('C$/mcf back to EUR/MWh', near(F.cadMcfToEurMwh(cad, 1.6, 0.293), 40));
    assert('USD 10/MMBtu at 1.10 USD per EUR is about EUR 31.02/MWh', near(F.usdMmbtuToEurMwh(10, 1.1), 10 / 1.1 / 0.293071, 1e-12));
}

section('currency');
{
    const cadPer = { CAD: 1, USD: 1.38, EUR: 1.61 };
    assert('EUR to CAD', near(F.convert(100, 'EUR', 'CAD', cadPer), 161));
    assert('CAD to USD', near(F.convert(138, 'CAD', 'USD', cadPer), 100));
    assert('EUR to USD crosses through CAD', near(F.convert(100, 'EUR', 'USD', cadPer), 161 / 1.38));
    assert('same currency is unchanged', near(F.convert(42, 'CAD', 'CAD', cadPer), 42));
}

section('reserve overlap');
{
    const inc = { pdp: 10, pdnp: 2, pud: 5, probable: 8 };
    assert('PD + PUD + probable is a valid union', F.reserveSelection(['pd', 'pud', 'probable']).ok);
    assert('proved + PDP overlaps on PDP', !F.reserveSelection(['proved', 'pdp']).ok);
    assert('2P + probable overlaps', !F.reserveSelection(['twoP', 'probable']).ok);
    assert('contingent resources are not a reserve category', !F.reserveSelection(['c2']).ok);
    assert('sumReserves refuses overlapping categories', throws(function () { F.sumReserves(inc, ['proved', 'pud']); }));
    assert('2P equals the sum of disjoint increments', F.sumReserves(inc, ['twoP']) === 25 && F.reserveTotals(inc).twoP === 25);
    const r = D.reserves;
    assert('Tenaz increments add to the reported 2P total', near(F.sumReserves(r.increments.total, ['twoP']), r.reportedTotals.twoP, 1));
}

section('decline and depletion');
{
    assert('nominal rate for 20% effective decline', near(F.nominalDecline(0.2), -Math.log(0.8)));
    assert('100% effective decline is rejected', throws(function () { F.nominalDecline(1); }));
    const q0 = 1000, eff = 0.25;
    const avg = F.avgExponentialRate(q0, eff, 0, 1);
    assert('one-year average rate times one year equals cumulative volume', near(avg * 1, F.cumulativeExponential(q0, eff, 1), 1e-9));
    // trapezoid integration of q(t) = q0 (1-eff)^t over 2..3 years
    let s = 0; const n = 20000;
    for (let i = 0; i < n; i++) { const t = 2 + (i + 0.5) / n; s += q0 * Math.pow(1 - eff, t) / n; }
    assert('average rate over years 2-3 matches numerical integration', near(F.avgExponentialRate(q0, eff, 2, 1), s, 1e-6));
    assert('rate one year later is 75% of the start', near(F.avgExponentialRate(q0, eff, 1, 0), 750, 1e-9));
    assert('zero decline gives a flat profile', near(F.cumulativeExponential(100, 0, 3), 300));
}

section('hedge settlements');
{
    assert('swap pays strike minus price', F.legPayoff('swap', 40, 50) === -10 && F.legPayoff('swap', 40, 30) === 10);
    assert('bought put pays only below strike', F.legPayoff('boughtPut', 30, 25) === 5 && F.legPayoff('boughtPut', 30, 35) === 0);
    assert('sold call costs only above strike', F.legPayoff('soldCall', 50, 60) === -10 && F.legPayoff('soldCall', 50, 40) === 0);
    assert('sold put costs below strike', F.legPayoff('soldPut', 20, 15) === -5);
    assert('unknown leg is rejected', throws(function () { F.legPayoff('straddle', 1, 1); }));
    const collar = { index: 'TTF', q: '2026Q4', currency: 'EUR', unit: 'MWh/d', legs: [['boughtPut', 1000, 30], ['soldPut', 500, 20], ['soldCall', 1000, 50]] };
    const s1 = F.contractSettlement(collar, 60, 92);
    assert('three-way collar above the call: -(60-50) x 1000 x 92', s1.value === -920000);
    const s2 = F.contractSettlement(collar, 15, 92);
    assert('three-way collar below the sold put: (30-15) x 1000 - (20-15) x 500, x 92', s2.value === (15000 - 2500) * 92);
    assert('protected volume counts the bought put only', s1.protectedVolume === 1000);
    const out = F.settleHedges([collar, { index: 'TTF', q: '2027Q1', currency: 'EUR', unit: 'MWh/d', legs: [['swap', 1, 1]] }], ['2026Q4'], { '2026Q4': 92 }, { TTF: { '2026Q4': 60 } });
    assert('settleHedges only settles quarters in the period', out.TTF.value === -920000);
    assert('settleHedges needs a price', throws(function () { F.settleHedges([collar], ['2026Q4'], { '2026Q4': 92 }, { TTF: {} }); }));
}

section('periods');
{
    const p = F.buildPeriods(2026, 4, 9, 2050);
    assert('nine quarters first', p.slice(0, 9).every(function (x) { return x.quarterly; }) && p[0].key === '2026Q4' && p[8].key === '2028Q4');
    assert('annual afterwards to 2050', p[9].key === '2029' && p[p.length - 1].key === '2050' && !p[9].quarterly);
    assert('at least ten forecast years', p.length - 9 >= 10);
    let contiguous = true;
    for (let i = 1; i < p.length; i++) if (F.addDays(p[i - 1].end, 1) !== p[i].start) contiguous = false;
    assert('periods are contiguous with no gaps', contiguous);
    assert('quarter days are right (Q4 2026 = 92)', p[0].days === 92 && p.find(function (x) { return x.key === '2028Q1'; }).days === 91);
}

section('discounting');
{
    assert('one year at 10%', near(F.discountFactor(1, 0.1), 1 / 1.1));
    assert('half year at 12%', near(F.discountFactor(0.5, 0.12), Math.pow(1.12, -0.5)));
    assert('present value of two flows', near(F.presentValue([{ cf: 110, t: 1 }, { cf: 121, t: 2 }], 0.1), 200));
    const fc = { rows: [{ key: 'a', label: 'a', tMid: -0.1, ufcf: 50, beforeValuation: true }, { key: 'b', label: 'b', tMid: 0.5, ufcf: 100 }, { key: 'c', label: 'c', tMid: 1.5, ufcf: 100 }] };
    const v = F.dcf(fc, { discountRate: 0.1 });
    assert('DCF skips periods before the valuation date', v.detail.length === 2);
    assert('DCF uses mid-period discounting', near(v.enterpriseValue, 100 * Math.pow(1.1, -0.5) + 100 * Math.pow(1.1, -1.5)));
}

section('equity bridge');
{
    const b = F.equityBridge(1000, [
        { label: 'debt', amount: -300 },
        { label: 'derivatives', amount: -200, inForecast: true },
        { label: 'associate', amount: 50 }
    ], 10);
    assert('items already in the forecast are not deducted again', b.lines[1].applied === 0 && b.lines[1].amount === -200);
    assert('equity = EV + applied items', b.equityValue === 750);
    assert('per share uses diluted shares', b.perShare === 75);
    assert('zero shares gives no per-share value', F.equityBridge(1, [], 0).perShare === null);
    const n = F.nav([{ label: 'PDP', value: 100, include: true }, { label: '2C', value: 40, include: false }], [{ label: 'debt', value: -30, include: true }], 7);
    assert('NAV excludes unselected layers', n.total === 70 && n.perShare === 10);
}

section('solver and sensitivity');
{
    const ok = F.bisect(function (x) { return x * x; }, 2, 0, 2);
    assert('bisect finds sqrt(2)', ok.ok && near(ok.value, Math.SQRT2, 1e-5));
    const bad = F.bisect(function (x) { return x; }, 5, 0, 2);
    assert('bisect reports an infeasible target instead of a number', !bad.ok && /does not reach/.test(bad.reason));
    const nan = F.bisect(function () { return NaN; }, 1, 0, 1);
    assert('bisect reports a non-numeric model', !nan.ok);
    const g = F.grid(function (x, y) { return x * 10 + y; }, [1, 2], [3, 4, 5]);
    assert('grid is rows of y by columns of x', g.length === 3 && g[0].length === 2 && g[2][1] === 25);
    const t = F.tornado(function (k, v) { return k === 'a' ? v * 2 : v; }, 0, [{ key: 'a', low: -1, high: 1 }, { key: 'b', low: -5, high: 5 }]);
    assert('tornado sorts by swing', t[0].key === 'b' && t[0].swing === 10 && t[1].swing === 4);
}

section('scenario helpers');
{
    const base = { series: { ttf: { q1: 40, q2: 40 } }, scalars: { rate: 0.1 } };
    const o = F.applyOverrides(base, { 'series.ttf.q1': 60, 'scalars.rate': 0.12 });
    assert('overrides apply to a copy', o.series.ttf.q1 === 60 && o.scalars.rate === 0.12);
    assert('base inputs are untouched', base.series.ttf.q1 === 40 && base.scalars.rate === 0.1);
    assert('unknown scalar is rejected', throws(function () { F.applyOverrides(base, { 'scalars.nope': 1 }); }));
    assert('unknown series is rejected', throws(function () { F.applyOverrides(base, { 'series.nope.q1': 1 }); }));
    const keys = ['a', 'b', 'c', 'd', 'e', 'f'];
    const s = { a: 10, b: 10, c: 10, d: 10, e: 10, f: 10 };
    const abs = F.shockSeries(s, keys, { start: 'b', duration: 2, normalize: 2, magnitude: 6, mode: 'abs' });
    assert('absolute shock: before start unchanged', abs.a === 10);
    assert('absolute shock: full magnitude for the duration', abs.b === 16 && abs.c === 16);
    assert('absolute shock: linear normalization', near(abs.d, 14) && near(abs.e, 12) && abs.f === 10);
    const pct = F.shockSeries(s, keys, { start: 'a', duration: 1, normalize: 0, magnitude: -0.25, mode: 'pct' });
    assert('percentage shock', pct.a === 7.5 && pct.b === 10);
    assert('shock does not mutate the input series', s.b === 10);
    const br = F.valuationBridge(function (ov) { return 10 + (ov.x || 0) * 2 + (ov.y || 0); }, {}, [{ label: 'x', overrides: { x: 1 } }, { label: 'y', overrides: { y: 3 } }]);
    assert('valuation bridge steps add up to the end value', br.start === 10 && br.steps[0].delta === 2 && br.steps[1].delta === 3 && br.end === 15);
}

section('comparables');
{
    assert('median of odd and even lists', F.median([3, 1, 2]) === 2 && F.median([4, 1, 3, 2]) === 2.5);
    assert('median ignores missing values', F.median([null, 5, undefined, 7]) === 6 && F.median([]) === null);
    const m = F.peerMultiples({ marketCap: 900, netDebt: 100, ebitda: 250, ffo: 300, productionBoed: 20, reserves2PMboe: 50, fcf: 90 });
    assert('EV = market cap + net debt', m.ev === 1000);
    assert('EV/EBITDA, P/FFO, EV per flowing, EV/2P, FCF yield', m.evEbitda === 4 && m.priceFfo === 3 && m.evPerFlowing === 50 && m.evPer2P === 20 && m.fcfYield === 0.1);
    assert('missing denominators give null, not infinity', F.peerMultiples({ marketCap: 1, netDebt: 0, ebitda: 0 }).evEbitda === null);
}

section('statement reconciliation');
{
    const checks = F.reconcileAll(D.statements.data);
    const bad = checks.filter(function (c) { return !c.ok; });
    assert('every statement check passes (' + checks.length + ' checks)', checks.length >= 150 && bad.length === 0);
    if (bad.length) bad.slice(0, 5).forEach(function (c) { console.error('     ' + c.id + ' ' + c.label + ' diff ' + c.diff); });
    assert('balance sheets balance in every period', checks.filter(function (c) { return /:bs$/.test(c.id); }).every(function (c) { return c.ok; }));
    assert('cash flow closes to balance sheet cash', checks.filter(function (c) { return /:cashbs$/.test(c.id); }).length >= 5);
    const periods = Object.keys(D.statements.data);
    const capexOk = periods.every(function (k) {
        const n = F.normalizePeriod(D.statements.data[k]);
        return n.capexReported == null || near(n.capex, n.capexReported, 1);
    });
    assert('cash-flow capex (PP&E + E&E) equals reported capex in every period', capexOk);
    const n25 = F.normalizePeriod(D.statements.data.FY2025);
    assert('FY2025 capex is 117,430', n25.capex === 117430);
    const ltm = F.ltm({ sales: 100, cash: 5 }, { sales: 80, cash: 9 }, { sales: 60, cash: 7 });
    assert('LTM = annual + YTD - prior YTD; balances are not summed', ltm.sales === 120 && ltm.cash === null);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
