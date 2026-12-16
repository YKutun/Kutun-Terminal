// Company-neutral calculations for the Valuation & Credit workspace.
// No DOM access. Amounts are in the reporting currency's thousands unless a function says otherwise.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunFin = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var DAY_MS = 86400000;

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function sum(list) { return list.reduce(function (a, b) { return a + (Number(b) || 0); }, 0); }
    function lineSum(lines) { return sum((lines || []).map(function (l) { return l[1]; })); }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    // ── Units and currency ──
    function mcfToBoe(mcf, ratio) { return mcf / (ratio || 6); }
    function boeToMcf(boe, ratio) { return boe * (ratio || 6); }
    function eurMwhToCadMcf(eurPerMwh, eurcad, mwhPerMcf) { return eurPerMwh * eurcad * mwhPerMcf; }
    function cadMcfToEurMwh(cadPerMcf, eurcad, mwhPerMcf) { return cadPerMcf / (eurcad * mwhPerMcf); }
    function usdMmbtuToEurMwh(usdPerMmbtu, usdPerEur, mwhPerMmbtu) { return usdPerMmbtu / usdPerEur / (mwhPerMmbtu || 0.293071); }
    function impliedMwhPerMcf(pairs, eurcad) {
        var ratios = pairs.map(function (p) { return p[1] / p[0] / eurcad; });
        return sum(ratios) / ratios.length;
    }
    // cadPer maps a currency code to the number of CAD per one unit.
    function convert(amount, from, to, cadPer) {
        if (!isNum(cadPer[from]) || !isNum(cadPer[to])) throw new Error('No rate for ' + from + ' or ' + to);
        return amount * cadPer[from] / cadPer[to];
    }

    // ── Periods ──
    function isoDate(y, m, d) { return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10); }
    function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS); }
    function yearFrac(a, b) { return daysBetween(a, b) / 365.25; }
    function addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10); }

    // Quarterly periods from (startYear, startQuarter) for quarterCount quarters, then annual periods through endYear.
    function buildPeriods(startYear, startQuarter, quarterCount, endYear) {
        var out = [];
        var y = startYear, q = startQuarter;
        for (var i = 0; i < quarterCount; i++) {
            var start = isoDate(y, (q - 1) * 3 + 1, 1);
            var end = addDays(q === 4 ? isoDate(y + 1, 1, 1) : isoDate(y, q * 3 + 1, 1), -1);
            out.push({ key: y + 'Q' + q, label: 'Q' + q + ' ' + y, start: start, end: end, days: daysBetween(start, end) + 1, quarterly: true, year: y, quarters: [y + 'Q' + q] });
            q++;
            if (q > 4) { q = 1; y++; }
        }
        var firstAnnual = q === 1 ? y : y + 1;
        if (q !== 1) {
            // finish the partial year quarterly so annual periods start on January 1
            while (q <= 4) {
                var s2 = isoDate(y, (q - 1) * 3 + 1, 1);
                var e2 = addDays(q === 4 ? isoDate(y + 1, 1, 1) : isoDate(y, q * 3 + 1, 1), -1);
                out.push({ key: y + 'Q' + q, label: 'Q' + q + ' ' + y, start: s2, end: e2, days: daysBetween(s2, e2) + 1, quarterly: true, year: y, quarters: [y + 'Q' + q] });
                q++;
            }
        }
        for (var yr = firstAnnual; yr <= endYear; yr++) {
            var s = isoDate(yr, 1, 1), e = isoDate(yr, 12, 31);
            out.push({ key: String(yr), label: String(yr), start: s, end: e, days: daysBetween(s, e) + 1, quarterly: false, year: yr, quarters: [yr + 'Q1', yr + 'Q2', yr + 'Q3', yr + 'Q4'] });
        }
        return out;
    }

    // ── Decline ──
    function nominalDecline(effectiveAnnual) {
        if (!(effectiveAnnual < 1)) throw new Error('Effective decline must be below 100%');
        return -Math.log(1 - effectiveAnnual);
    }
    // Average rate over [t0, t0 + dt] years for exponential decline from q0 at t = 0.
    function avgExponentialRate(q0, effectiveAnnual, t0, dt) {
        var D = nominalDecline(effectiveAnnual);
        if (D === 0 || dt <= 0) return q0 * Math.exp(-D * t0);
        return q0 * Math.exp(-D * t0) * (1 - Math.exp(-D * dt)) / (D * dt);
    }
    function cumulativeExponential(q0PerYear, effectiveAnnual, t) {
        var D = nominalDecline(effectiveAnnual);
        if (D === 0) return q0PerYear * t;
        return q0PerYear * (1 - Math.exp(-D * t)) / D;
    }

    // ── Reserves ──
    // Booked categories are disjoint increments. Aggregates are unions of increments.
    var RESERVE_INCREMENTS = ['pdp', 'pdnp', 'pud', 'probable'];
    var RESERVE_GROUPS = {
        pdp: ['pdp'], pdnp: ['pdnp'], pud: ['pud'], probable: ['probable'],
        pd: ['pdp', 'pdnp'], proved: ['pdp', 'pdnp', 'pud'], twoP: ['pdp', 'pdnp', 'pud', 'probable']
    };
    function reserveSelection(keys) {
        var seen = {}, errors = [];
        keys.forEach(function (k) {
            var parts = RESERVE_GROUPS[k];
            if (!parts) { errors.push('Unknown reserve category "' + k + '". Contingent resources are not booked reserves.'); return; }
            parts.forEach(function (p) {
                if (seen[p]) errors.push('"' + k + '" overlaps "' + seen[p] + '" on ' + p + '. Overlapping categories cannot be added.');
                else seen[p] = k;
            });
        });
        return { ok: !errors.length, errors: errors, increments: Object.keys(seen) };
    }
    function sumReserves(increments, keys) {
        var sel = reserveSelection(keys);
        if (!sel.ok) throw new Error(sel.errors[0]);
        return sum(sel.increments.map(function (p) { return increments[p] || 0; }));
    }
    function reserveTotals(inc) {
        return { pdp: inc.pdp, pd: inc.pdp + inc.pdnp, proved: inc.pdp + inc.pdnp + inc.pud, probable: inc.probable, twoP: inc.pdp + inc.pdnp + inc.pud + inc.probable };
    }

    // ── Hedges ──
    // Positive settlement is a gain to the producer.
    function legPayoff(kind, strike, price) {
        if (kind === 'swap') return strike - price;
        if (kind === 'boughtPut') return Math.max(strike - price, 0);
        if (kind === 'soldPut') return -Math.max(strike - price, 0);
        if (kind === 'soldCall') return -Math.max(price - strike, 0);
        if (kind === 'boughtCall') return Math.max(price - strike, 0);
        throw new Error('Unknown hedge leg ' + kind);
    }
    function contractSettlement(contract, price, days) {
        var value = 0, protectedVolume = 0;
        contract.legs.forEach(function (leg) {
            value += legPayoff(leg[0], leg[2], price) * leg[1] * days;
            if (leg[0] === 'swap' || leg[0] === 'boughtPut') protectedVolume += leg[1];
        });
        return { value: value, protectedVolume: protectedVolume };
    }
    // quarterDays maps quarter keys to day counts; prices maps index -> quarter key -> price in contract currency.
    function settleHedges(contracts, quarterKeys, quarterDays, prices) {
        var out = {};
        contracts.forEach(function (c) {
            if (quarterKeys.indexOf(c.q) < 0) return;
            var price = prices[c.index] && prices[c.index][c.q];
            if (!isNum(price)) throw new Error('No ' + c.index + ' price for ' + c.q);
            var days = quarterDays[c.q];
            var res = contractSettlement(c, price, days);
            var slot = out[c.index] || (out[c.index] = { currency: c.currency, unit: c.unit, value: 0, protectedVolumeDays: 0 });
            slot.value += res.value;
            slot.protectedVolumeDays += res.protectedVolume * days;
        });
        return out;
    }

    // ── Discounting ──
    function discountFactor(years, rate) { return Math.pow(1 + rate, -years); }
    function presentValue(flows, rate) {
        return sum(flows.map(function (f) { return f.cf * discountFactor(f.t, rate); }));
    }

    // ── Solver ──
    function bisect(fn, target, lo, hi, opts) {
        opts = opts || {};
        var tol = opts.tol || 1e-6, maxIter = opts.maxIter || 100;
        var flo = fn(lo) - target, fhi = fn(hi) - target;
        if (!isNum(flo) || !isNum(fhi)) return { ok: false, reason: 'The model did not return a number at the search bounds.' };
        if (flo === 0) return { ok: true, value: lo, iterations: 0 };
        if (fhi === 0) return { ok: true, value: hi, iterations: 0 };
        if (flo * fhi > 0) {
            return { ok: false, reason: 'No solution between ' + lo + ' and ' + hi + '. The output ranges from ' + (flo + target).toFixed(2) + ' to ' + (fhi + target).toFixed(2) + ', which does not reach ' + Number(target).toFixed(2) + '.', bounds: [flo + target, fhi + target] };
        }
        var a = lo, b = hi, fa = flo;
        for (var i = 1; i <= maxIter; i++) {
            var m = (a + b) / 2, fm = fn(m) - target;
            if (Math.abs(fm) < tol || (b - a) / 2 < tol) return { ok: true, value: m, iterations: i };
            if (fa * fm < 0) { b = m; } else { a = m; fa = fm; }
        }
        return { ok: true, value: (a + b) / 2, iterations: maxIter, note: 'Stopped at the iteration limit.' };
    }

    // ── Sensitivity ──
    function grid(fn, xs, ys) {
        return ys.map(function (y) { return xs.map(function (x) { return fn(x, y); }); });
    }
    function tornado(fn, base, items) {
        return items.map(function (it) {
            var lo = fn(it.key, it.low), hi = fn(it.key, it.high);
            return { key: it.key, label: it.label, low: it.low, high: it.high, outLow: lo, outHigh: hi, swing: Math.abs(hi - lo), base: base };
        }).sort(function (a, b) { return b.swing - a.swing; });
    }

    // ── Reported statement checks ──
    function check(id, label, expected, actual, tol) {
        var diff = actual - expected;
        return { id: id, label: label, expected: expected, actual: actual, diff: diff, ok: Math.abs(diff) <= (tol == null ? 1 : tol) };
    }
    function reconcilePeriod(key, p) {
        var out = [];
        var inc = p.income, bal = p.balance, cf = p.cashflow, eq = p.equityChanges, ffo = p.ffo, op = p.operating;
        if (inc) {
            out.push(check(key + ':rev', 'Sales plus royalties equal revenue', inc.revenueTotal, lineSum(inc.revenue)));
            out.push(check(key + ':exp', 'Expense lines equal total expenses', inc.expensesTotal, lineSum(inc.expenses)));
            out.push(check(key + ':pretax', 'Revenue less expenses equals pre-tax income', inc.pretax, inc.revenueTotal - inc.expensesTotal));
            out.push(check(key + ':tax', 'Current plus deferred tax equals total tax', inc.taxTotal, lineSum(inc.taxes)));
            out.push(check(key + ':ni', 'Pre-tax income less tax equals net income', inc.netIncome, inc.pretax - inc.taxTotal));
        }
        if (bal) {
            out.push(check(key + ':ca', 'Current assets add to their total', bal.currentAssetsTotal, lineSum(bal.currentAssets)));
            out.push(check(key + ':ta', 'Assets add to total assets', bal.assetsTotal, bal.currentAssetsTotal + lineSum(bal.nonCurrentAssets)));
            out.push(check(key + ':cl', 'Current liabilities add to their total', bal.currentLiabilitiesTotal, lineSum(bal.currentLiabilities)));
            out.push(check(key + ':tl', 'Liabilities add to total liabilities', bal.liabilitiesTotal, bal.currentLiabilitiesTotal + lineSum(bal.nonCurrentLiabilities)));
            out.push(check(key + ':eq', 'Equity lines add to total equity', bal.equityTotal, lineSum(bal.equity)));
            out.push(check(key + ':bs', 'Total assets equal liabilities plus equity', bal.assetsTotal, bal.liabilitiesTotal + bal.equityTotal));
        }
        if (cf) {
            out.push(check(key + ':cfo', 'Net income plus non-cash items equals operating cash flow', cf.cfo, cf.netIncome + lineSum(cf.adjustments)));
            out.push(check(key + ':cfi', 'Investing lines equal investing cash flow', cf.cfi, lineSum(cf.investing)));
            out.push(check(key + ':cff', 'Financing lines equal financing cash flow', cf.cff, lineSum(cf.financing)));
            out.push(check(key + ':dcash', 'Operating, investing, financing and FX equal the change in cash', cf.changeInCash, cf.cfo + cf.cfi + cf.cff + (cf.fx || 0)));
            out.push(check(key + ':cashroll', 'Opening cash plus the change equals closing cash', cf.cashEnd, cf.cashBegin + cf.changeInCash));
            if (bal) out.push(check(key + ':cashbs', 'Closing cash equals balance sheet cash', bal.currentAssets[0][1], cf.cashEnd));
            if (inc) out.push(check(key + ':nicf', 'Cash flow net income equals reported net income', inc.netIncome, cf.netIncome));
        }
        if (eq) {
            out.push(check(key + ':eqroll', 'Opening equity plus movements equals closing equity', eq.close, eq.open + lineSum(eq.movements)));
            if (bal) out.push(check(key + ':eqbs', 'Closing equity equals balance sheet equity', bal.equityTotal, eq.close));
            if (inc) {
                var niMove = (eq.movements.filter(function (m) { return /^Net (income|loss)/.test(m[0]); })[0] || [null, null])[1];
                if (niMove != null) out.push(check(key + ':nieq', 'Equity statement net income equals reported net income', inc.netIncome, niMove));
            }
        }
        if (ffo) out.push(check(key + ':ffo', 'Operating cash flow plus company reconciling items equals reported FFO', ffo.reported, ffo.cfo + lineSum(ffo.items)));
        if (ffo && cf) out.push(check(key + ':ffocfo', 'FFO reconciliation starts from reported operating cash flow', cf.cfo, ffo.cfo));
        if (op) out.push(check(key + ':prod', 'Oil, NGL and gas / 6 equal total boe/d (rounding tolerance 2)', op.totalBoe, (op.heavyOil || 0) + (op.lightOil || 0) + (op.ngl || 0) + mcfToBoe(op.gas), 2));
        return out;
    }
    function reconcileAll(data) {
        var all = [];
        Object.keys(data).forEach(function (k) { all = all.concat(reconcilePeriod(k, data[k])); });
        return all;
    }

    // ── Normalized metrics from reported lines ──
    function pick(lines, re) {
        var hit = (lines || []).filter(function (l) { return re.test(l[0]); });
        return hit.length ? sum(hit.map(function (l) { return l[1]; })) : null;
    }
    function normalizePeriod(p) {
        var inc = p.income || {}, cf = p.cashflow || {}, op = p.operating || {}, ffo = p.ffo || {}, bal = p.balance;
        var capexPpe = pick(cf.investing, /^Property.*equipment/);
        var capexEa = pick(cf.investing, /^Exploration and evaluation/);
        var capex = (capexPpe == null && capexEa == null) ? null : -((capexPpe || 0) + (capexEa || 0));
        var dda = pick(inc.expenses, /^Depletion/);
        var interest = pick(inc.expenses, /^Interest/);
        var out = {
            sales: inc.revenue ? inc.revenue[0][1] : null,
            royalties: pick(inc.revenue, /^Royalties/),
            operating: pick(inc.expenses, /^Operating$/),
            transportation: pick(inc.expenses, /^Transportation/),
            ga: pick(inc.expenses, /^General and administrative/),
            netIncome: inc.netIncome != null ? inc.netIncome : null,
            cfo: cf.cfo != null ? cf.cfo : null,
            ffo: ffo.reported != null ? ffo.reported : null,
            capex: capex,
            capexReported: op.capex != null ? op.capex : null,
            dda: dda,
            interest: interest,
            totalBoe: op.totalBoe != null ? op.totalBoe : null,
            netDebt: op.netDebt != null ? op.netDebt : null,
            sharesDilutedWtd: op.sharesDilutedWtd != null ? op.sharesDilutedWtd : null
        };
        out.fcfCompany = out.ffo != null && out.capex != null ? out.ffo - out.capex : null;
        out.fcfCash = out.cfo != null && out.capex != null ? out.cfo - out.capex : null;
        if (out.sales != null && out.royalties != null && out.operating != null && out.transportation != null) {
            out.fieldEbitda = out.sales + out.royalties - out.operating - out.transportation;
        } else out.fieldEbitda = null;
        if (bal) {
            out.cash = bal.currentAssets[0][1];
            out.totalAssets = bal.assetsTotal;
            out.totalEquity = bal.equityTotal;
            out.longTermDebt = pick(bal.nonCurrentLiabilities, /^Long-term debt/) || 0;
        }
        return out;
    }
    // LTM = latest annual + current year-to-date - prior year-to-date for flow items.
    function ltm(annual, ytd, priorYtd) {
        var out = {};
        Object.keys(ytd).forEach(function (k) {
            if (['cash', 'totalAssets', 'totalEquity', 'longTermDebt', 'netDebt', 'totalBoe', 'sharesDilutedWtd'].indexOf(k) >= 0) { out[k] = null; return; }
            var a = annual[k], b = ytd[k], c = priorYtd[k];
            out[k] = isNum(a) && isNum(b) && isNum(c) ? a + b - c : null;
        });
        return out;
    }

    // Immediate-deduction tax. Kept so a taxCapexDeduction of 1 reproduces the frozen C$7.07 case.
    // Interest is not deducted: unlevered cash flow is taxed as if the assets were unlevered.
    function jurisdictionTax(S, r) {
        var cit = isNum(S.nlCitRate) ? S.nlCitRate : 0;
        var spsRate = isNum(S.nlSpsRate) ? S.nlSpsRate : 0;
        var upCost = isNum(S.spsUpliftCost) ? S.spsUpliftCost : 0;
        var upCap = isNum(S.spsUpliftCapex) ? S.spsUpliftCapex : 0;
        var caRate = isNum(S.caCashTaxRate) ? S.caCashTaxRate : 0;
        var ded = isNum(S.taxCapexDeduction) ? S.taxCapexDeduction : 0;
        var share = r.totalBoe > 0 ? r.nlBoe / r.totalBoe : (isNum(S.nlCostShare) ? S.nlCostShare : 0);
        var nlCapex = r.capex * share;
        var caCapex = r.capex - nlCapex;
        var nlGa = (r.ga || 0) * share;
        var nlAb = (r.abandonment || 0) * share;
        var nlField = (r.salesNl || 0) - (r.royaltiesNl || 0) - (r.nlOpex || 0) - (r.nlTransport || 0) + (r.hedgeNl || 0) - nlGa;
        var caField = (r.salesCa || 0) - (r.royaltiesCa || 0) - (r.caOpex || 0) - (r.caTransport || 0) + (r.hedgeCa || 0) - ((r.ga || 0) - nlGa);
        var citProfit = nlField - ded * nlCapex - nlAb;
        var uplift = upCost * ((r.nlOpex || 0) + nlGa + nlAb) + upCap * nlCapex;
        var spsProfit = citProfit - uplift;
        var sps = 0, citTax = 0;
        if (spsProfit > 0 && spsRate > 0 && cit < 1) {
            sps = spsProfit * (spsRate - cit) / (1 - cit);
            citTax = cit * Math.max(0, citProfit - sps);
        } else citTax = cit * Math.max(0, citProfit);
        var caTax = caRate * Math.max(0, caField - ded * caCapex - (r.abandonment || 0) * (1 - share));
        return { cit: citTax, sps: sps, ca: caTax, total: citTax + sps + caTax };
    }

    function taxShare(S, r) {
        return r.totalBoe > 0 ? r.nlBoe / r.totalBoe : (isNum(S.nlCostShare) ? S.nlCostShare : 0);
    }
    function nlTaxOnProfit(citProfit, uplift, S) {
        var cit = isNum(S.nlCitRate) ? S.nlCitRate : 0;
        var spsRate = isNum(S.nlSpsRate) ? S.nlSpsRate : 0;
        if (!(citProfit > 0)) return { cit: 0, sps: 0, total: 0 };
        var spsProfit = citProfit - uplift;
        var sps = 0, citTax = 0;
        if (spsProfit > 0 && spsRate > 0 && cit < 1) {
            sps = spsProfit * (spsRate - cit) / (1 - cit);
            citTax = cit * Math.max(0, citProfit - sps);
        } else citTax = cit * citProfit;
        return { cit: citTax, sps: sps, total: citTax + sps };
    }
    function initTaxState(S) {
        var life = S.nlTaxLifeYears > 0 ? S.nlTaxLifeYears : 10;
        var opening = isNum(S.nlOpeningTaxBase) && S.nlOpeningTaxBase > 0 ? S.nlOpeningTaxBase : 0;
        return {
            vintages: opening > 0 ? [{ bal0: opening, bal: opening, life: life }] : [],
            nlLoss: isNum(S.nlLossOpen) ? Math.max(0, S.nlLossOpen) : 0,
            caPool: isNum(S.caOpeningPool) ? Math.max(0, S.caOpeningPool) : 0,
            caLoss: isNum(S.caLossOpen) ? Math.max(0, S.caLossOpen) : 0,
            nlByYear: {},
            caByYear: {}
        };
    }
    // A new loss offsets tax already accrued in the same calendar year, then prior years
    // up to the carry-back window, and only the remainder is carried forward.
    function absorbLoss(loss, year, book, carryYears) {
        var refund = 0;
        var yb = book[year];
        if (yb && yb.profit > 0 && yb.tax > 0) {
            var offset = Math.min(loss, yb.profit);
            var slice = yb.tax * (offset / yb.profit);
            yb.profit -= offset;
            yb.tax -= slice;
            refund += slice;
            loss -= offset;
        }
        var yNum = Number(year);
        var n = isNum(carryYears) ? carryYears : 0;
        for (var i = 1; i <= n && loss > 0; i++) {
            var prev = book[String(yNum - i)];
            if (!prev || prev.profit <= 0 || prev.tax <= 0) continue;
            var off = Math.min(loss, prev.profit);
            var sl = prev.tax * (off / prev.profit);
            prev.profit -= off;
            prev.tax -= sl;
            refund += sl;
            loss -= off;
        }
        return { refund: refund, carried: loss };
    }
    function settleTax(S, r, state) {
        var share = taxShare(S, r);
        var year = String(r.key).slice(0, 4);
        if ((isNum(S.taxCapexDeduction) ? S.taxCapexDeduction : 0) >= 0.999) {
            var old = jurisdictionTax(S, r);
            return {
                cit: old.cit, sps: old.sps, ca: old.ca, total: old.total, refund: 0,
                dep: S.taxCapexDeduction * (r.capex || 0) * share, immediate: 0, lossUsed: 0,
                nlLossClose: state.nlLoss, caLossClose: state.caLoss, nlBaseClose: 0, caPoolClose: state.caPool,
                uplift: 0, citProfit: 0, mode: 'immediate'
            };
        }
        var yf = r.days / 365.25;
        var nlCapex = (r.capex || 0) * share;
        var expl = (r.capexExpl || 0) * share * (isNum(S.explImmediate) ? S.explImmediate : 1);
        var immediate = Math.min(nlCapex, Math.max(0, expl));
        var capitalized = nlCapex - immediate;
        var life = S.nlTaxLifeYears > 0 ? S.nlTaxLifeYears : 10;
        if (capitalized > 0) state.vintages.push({ bal0: capitalized, bal: capitalized, life: life });
        var dep = 0;
        state.vintages.forEach(function (v) {
            if (v.bal <= 0 || v.life <= 0) return;
            var d = Math.min(v.bal, v.bal0 * yf / v.life);
            v.bal -= d;
            dep += d;
        });
        var nlGa = (r.ga || 0) * share;
        var nlAb = (r.abandonment || 0) * share;
        var nlField = (r.salesNl || 0) - (r.royaltiesNl || 0) - (r.nlOpex || 0) - (r.nlTransport || 0) + (r.hedgeNl || 0) - nlGa;
        var before = nlField - dep - immediate - nlAb;
        var depUplift = S.spsDepletionOn === 0 ? 0 : dep;
        var uplift = (isNum(S.spsUpliftCost) ? S.spsUpliftCost : 0) * ((r.nlOpex || 0) + nlGa + nlAb + depUplift)
            + (isNum(S.spsUpliftCapex) ? S.spsUpliftCapex : 0) * nlCapex;
        var band = isNum(S.nlLossBand) ? S.nlLossBand : 1600;
        var lim = isNum(S.nlLossLimit) ? S.nlLossLimit : 0.5;
        if (!state.nlByYear[year]) state.nlByYear[year] = { profit: 0, tax: 0 };
        var lossUsed = 0, refund = 0, citProfit = before;
        if (before > 0 && state.nlLoss > 0) {
            var room = band + lim * Math.max(0, before - band);
            lossUsed = Math.min(state.nlLoss, room, before);
            state.nlLoss -= lossUsed;
            citProfit = before - lossUsed;
        } else if (before < 0) {
            var absorbed = absorbLoss(-before, year, state.nlByYear, S.nlCarrybackYears);
            refund += absorbed.refund;
            if (absorbed.carried > 0) state.nlLoss += absorbed.carried;
            citProfit = 0;
        }
        var nl = nlTaxOnProfit(citProfit, uplift, S);
        state.nlByYear[year].profit += Math.max(0, citProfit);
        state.nlByYear[year].tax += nl.total;
        var poolRate = S.caPoolRate > 0 ? S.caPoolRate : 0.30;
        var caCapex = (r.capex || 0) - nlCapex;
        state.caPool += caCapex;
        var caDed = Math.min(state.caPool, state.caPool * poolRate * yf);
        state.caPool -= caDed;
        var caBefore = (r.salesCa || 0) - (r.royaltiesCa || 0) - (r.caOpex || 0) - (r.caTransport || 0) + (r.hedgeCa || 0)
            - ((r.ga || 0) - nlGa) - caDed - ((r.abandonment || 0) - nlAb);
        if (!state.caByYear[year]) state.caByYear[year] = { profit: 0, tax: 0 };
        var caRate = isNum(S.caCashTaxRate) ? S.caCashTaxRate : 0;
        var caProfit = caBefore;
        if (caBefore > 0 && state.caLoss > 0) {
            var used = Math.min(state.caLoss, caBefore);
            state.caLoss -= used;
            caProfit = caBefore - used;
        } else if (caBefore < 0) {
            var caAbs = absorbLoss(-caBefore, year, state.caByYear, S.caCarrybackYears);
            refund += caAbs.refund;
            if (caAbs.carried > 0) state.caLoss += caAbs.carried;
            caProfit = 0;
        }
        var caTax = caRate * Math.max(0, caProfit);
        state.caByYear[year].profit += Math.max(0, caProfit);
        state.caByYear[year].tax += caTax;
        return {
            cit: nl.cit, sps: nl.sps, ca: caTax, total: nl.total + caTax, refund: refund,
            dep: dep, immediate: immediate, lossUsed: lossUsed, nlLossClose: state.nlLoss, caLossClose: state.caLoss,
            nlBaseClose: state.vintages.reduce(function (a, v) { return a + v.bal; }, 0),
            caPoolClose: state.caPool, uplift: uplift, citProfit: citProfit, mode: 'schedule'
        };
    }
    function extraAbandonmentRelief(S, r, extra, state) {
        if (!(extra > 0) || (isNum(S.taxCapexDeduction) ? S.taxCapexDeduction : 0) >= 0.999) return 0;
        var share = taxShare(S, r);
        var year = String(r.key).slice(0, 4);
        var nl = absorbLoss(extra * share, year, state.nlByYear, S.nlCarrybackYears);
        if (nl.carried > 0) state.nlLoss += nl.carried;
        var ca = absorbLoss(extra * (1 - share), year, state.caByYear, S.caCarrybackYears);
        if (ca.carried > 0) state.caLoss += ca.carried;
        return nl.refund + ca.refund;
    }

    // ── Upstream forecast engine ──
    // inputs.series[key][periodKey] holds every time-varying driver; inputs.scalars holds the rest.
    function seriesAt(inputs, key, period) {
        var s = inputs.series[key];
        if (!s || !isNum(s[period.key])) throw new Error('Missing input ' + key + ' for ' + period.label);
        return s[period.key];
    }
    function runForecast(config, inputs) {
        var periods = config.periods;
        var S = inputs.scalars;
        var valuationDate = S.valuationDate;
        var rows = [];
        var t0 = config.baseDate; // date the base production rates refer to
        var cum = { base: 0, dev: 0, contingent: 0 };
        var caps = config.reserveCaps(inputs);
        var priorRevenue = null;
        var devCohorts = []; // {startYears, rateBoe}
        var econLimitHit = false;
        var abandonPlan = S.abandonmentTotal; // undiscounted remaining, reporting currency thousands
        var abandonSpent = 0;
        var econEndIndex = null;
        var taxState = initTaxState(S);

        periods.forEach(function (p, idx) {
            var r = { key: p.key, label: p.label, quarterly: p.quarterly, days: p.days, start: p.start, end: p.end };
            var tStart = yearFrac(t0, p.start), dt = p.days / 365.25;
            r.tMid = yearFrac(valuationDate, addDays(p.start, Math.floor(p.days / 2)));
            r.beforeValuation = Date.parse(p.end) < Date.parse(valuationDate);

            // prices and FX
            r.eurcad = seriesAt(inputs, 'eurcad', p);
            r.usdcad = seriesAt(inputs, 'usdcad', p);
            r.ttf = config.ttfFor(inputs, p); // EUR/MWh after the chosen transmission mode
            r.brent = seriesAt(inputs, 'brent', p);
            r.wti = seriesAt(inputs, 'wti', p);
            r.aeco = seriesAt(inputs, 'aeco', p);
            r.ttfCadMcf = eurMwhToCadMcf(r.ttf, r.eurcad, S.mwhPerMcf);

            // production
            var downtime = seriesAt(inputs, 'downtime', p);
            var baseNl = avgExponentialRate(S.nlBaseRate, S.nlBaseDecline, tStart, dt);
            var baseCa = avgExponentialRate(S.caBaseRate, S.caBaseDecline, tStart, dt);
            var devCapex = seriesAt(inputs, 'capexDev', p);
            // no development spending once the developable reserve cap is exhausted
            r.devCapexHalted = devCapex > 0 && caps.dev - cum.dev <= 0;
            if (r.devCapexHalted) devCapex = 0;
            var eff = seriesAt(inputs, 'capitalEfficiency', p); // thousands per flowing boe/d added
            var success = seriesAt(inputs, 'drillSuccess', p);
            var newAdds = eff > 0 && !econLimitHit ? devCapex / eff * success : 0;
            devCohorts.push({ start: tStart + dt * S.rampLagFraction, rate: newAdds * seriesAt(inputs, 'workingInterestFactor', p) });
            var dev = 0;
            devCohorts.forEach(function (c) {
                if (c.start >= tStart + dt) return;
                var from = Math.max(tStart, c.start);
                var frac = (tStart + dt - from) / dt;
                dev += avgExponentialRate(c.rate, S.newWellDecline, from - c.start, tStart + dt - from) * frac;
            });
            var uptime = 1 - downtime;
            var baseBoe = (baseNl + baseCa) * uptime;
            var devBoe = dev * uptime;
            // reserve caps (Mboe -> boe/d over the period)
            var capBase = Math.max(0, caps.base - cum.base) * 1000 / p.days;
            var capDev = Math.max(0, caps.dev - cum.dev) * 1000 / p.days;
            var baseScale = baseBoe > 0 ? Math.min(1, capBase / baseBoe) : 0;
            var devScale = devBoe > 0 ? Math.min(1, capDev / devBoe) : 0;
            baseBoe *= baseScale; devBoe *= devScale;
            var nlCapacity = seriesAt(inputs, 'nlCapacity', p);
            var nlShareBase = baseNl / Math.max(baseNl + baseCa, 1e-9);
            var nlBase = baseBoe * nlShareBase, caBase = baseBoe - nlBase;
            var nlDev = devBoe * S.devNlShare, caDev = devBoe - nlDev;
            if (nlBase + nlDev > nlCapacity && nlBase + nlDev > 0) {
                var k = nlCapacity / (nlBase + nlDev);
                nlBase *= k; nlDev *= k;
            }
            if (econLimitHit) { nlBase = 0; nlDev = 0; caBase = 0; caDev = 0; }
            baseBoe = nlBase + caBase; devBoe = nlDev + caDev;
            r.nlBoe = nlBase + nlDev; r.caBoe = caBase + caDev; r.totalBoe = baseBoe + devBoe;
            r.baseBoe = baseBoe; r.devBoe = devBoe;
            cum.base += baseBoe * p.days / 1000;
            cum.dev += devBoe * p.days / 1000;
            r.cumBaseMboe = cum.base; r.cumDevMboe = cum.dev;
            r.nlGasMcfd = boeToMcf(r.nlBoe * (1 - S.nlNglShare));
            r.nlNgl = r.nlBoe * S.nlNglShare;
            r.caOil = r.caBoe * S.caOilShare;
            r.caNgl = r.caBoe * S.caNglShare;
            r.caGasMcfd = boeToMcf(r.caBoe * (1 - S.caOilShare - S.caNglShare));
            r.gasMcfd = r.nlGasMcfd + r.caGasMcfd;

            // realized prices, CAD
            var nlGasPrice = r.ttfCadMcf * seriesAt(inputs, 'nlRealizedFactor', p);
            var nglPrice = r.wti * r.usdcad * S.nglPctWti;
            var oilPrice = (r.wti - seriesAt(inputs, 'wcsDiffUsd', p)) * r.usdcad * S.caOilRealizedFactor;
            var caGasPrice = r.aeco * S.gjPerMcf * S.caGasRealizedFactor;
            r.nlGasPrice = nlGasPrice;
            var days = p.days;
            r.salesNl = (r.nlGasMcfd * nlGasPrice + r.nlNgl * nglPrice) * days / 1000;
            r.salesCa = (r.caOil * oilPrice + r.caNgl * nglPrice + r.caGasMcfd * caGasPrice) * days / 1000;
            r.sales = r.salesNl + r.salesCa;

            // costs
            var infl = Math.pow(1 + S.inflation, Math.max(0, tStart));
            r.royaltiesNl = r.salesNl * S.nlRoyaltyRate;
            r.royaltiesCa = r.salesCa * S.caRoyaltyRate;
            r.royalties = r.royaltiesNl + r.royaltiesCa;
            r.nlOpex = ((S.nlFixedOpexPerYear * (r.nlBoe > 0 ? 1 : 0)) * dt + r.nlBoe * S.nlVarOpex * days / 1000) * infl;
            r.caOpex = ((S.caFixedOpexPerYear * (r.caBoe > 0 ? 1 : 0)) * dt + r.caBoe * S.caVarOpex * days / 1000) * infl;
            r.opex = r.nlOpex + r.caOpex;
            r.nlTransport = r.nlBoe * S.nlTransport * days / 1000 * infl;
            r.caTransport = r.caBoe * S.caTransport * days / 1000 * infl;
            r.transport = r.nlTransport + r.caTransport;
            r.ga = r.totalBoe > 0 ? S.gaPerYear * dt * infl : 0;
            r.fieldNetback = r.sales - r.royalties - r.opex - r.transport;
            r.ebitda = r.fieldNetback - r.ga;

            // hedges, converted to CAD
            var quarterDays = {};
            var qPrices = { TTF: {}, THE: {}, AECO: {}, WTI: {} };
            p.quarters.forEach(function (qk) {
                quarterDays[qk] = p.quarterly ? p.days : p.days / 4;
                qPrices.TTF[qk] = r.ttf;
                qPrices.THE[qk] = r.ttf + seriesAt(inputs, 'theSpread', p);
                qPrices.AECO[qk] = r.aeco;
                qPrices.WTI[qk] = r.wti;
            });
            var settled = settleHedges(config.hedges(inputs), p.quarters, quarterDays, qPrices);
            var cadPer = { CAD: 1, USD: r.usdcad, EUR: r.eurcad };
            r.hedge = 0;
            r.hedgeNl = 0;
            r.hedgeCa = 0;
            r.hedgedMwhDays = 0;
            Object.keys(settled).forEach(function (ix) {
                var cad = convert(settled[ix].value, settled[ix].currency, 'CAD', cadPer) / 1000;
                r.hedge += cad;
                if (ix === 'TTF' || ix === 'THE') r.hedgeNl += cad; else r.hedgeCa += cad;
                if (ix === 'TTF' || ix === 'THE') r.hedgedMwhDays += settled[ix].protectedVolumeDays;
            });
            var nlMwhDays = r.nlGasMcfd * S.mwhPerMcf * days;
            r.ttfHedgedPct = nlMwhDays > 0 ? Math.min(1, r.hedgedMwhDays / nlMwhDays) : 0;
            r.realizedGasAfterHedge = r.nlGasMcfd > 0 ? nlGasPrice + (r.hedge * 1000 / days) / r.nlGasMcfd : 0;

            // capital, abandonment, tax, working capital
            r.capexMaint = seriesAt(inputs, 'capexMaint', p) * (r.totalBoe > 0 ? 1 : 0);
            r.capexDev = econLimitHit ? 0 : devCapex;
            r.capexExpl = econLimitHit ? 0 : seriesAt(inputs, 'capexExpl', p);
            r.capex = r.capexMaint + r.capexDev + r.capexExpl;
            r.windfallTax = Math.max(0, r.salesNl - seriesAt(inputs, 'windfallThreshold', p) * r.nlGasMcfd * days / 1000) * seriesAt(inputs, 'windfallRate', p);
            r.cashTax = 0;
            // working capital is a level proportional to annualized sales; the cash flow is its change
            var wcLevel = (r.sales / dt) * S.workingCapitalPct;
            r.wcChange = priorRevenue == null ? 0 : wcLevel - priorRevenue;
            priorRevenue = wcLevel;
            r.abandonment = (econLimitHit || (idx > 0 && r.totalBoe <= 0)) ? 0 : Math.min(abandonPlan - abandonSpent, seriesAt(inputs, 'abandonmentSpend', p) * infl);
            r.contingentPayment = config.contingentPayment(inputs, p, rows, r);
            var tax = settleTax(S, r, taxState);
            var legacy = seriesAt(inputs, 'cashTaxRate', p);
            var legacyBase = r.ebitda + r.hedge - (isNum(S.taxCapexDeduction) ? S.taxCapexDeduction : 0) * r.capex;
            r.taxCit = tax.cit; r.taxSps = tax.sps; r.taxCa = tax.ca;
            r.taxDep = tax.dep; r.taxImmediate = tax.immediate; r.taxLossUsed = tax.lossUsed;
            r.taxRefund = tax.refund; r.taxMode = tax.mode; r.taxUplift = tax.uplift; r.citProfit = tax.citProfit;
            r.nlLossClose = tax.nlLossClose; r.caLossClose = tax.caLossClose;
            r.nlTaxBaseClose = tax.nlBaseClose; r.caPoolClose = tax.caPoolClose;
            r.cashTax = tax.total - tax.refund + r.windfallTax + (legacy > 0 ? Math.max(0, legacyBase) * legacy : 0);
            r.ufcf = r.ebitda + r.hedge - r.cashTax - r.capex - r.wcChange - r.abandonment - r.contingentPayment;

            // economic limit: stop after the first full period with negative field cash flow after capital
            if (!econLimitHit && r.totalBoe > 0 && (r.fieldNetback + r.hedge - r.capexMaint) < 0 && idx > 0) {
                econLimitHit = true;
                econEndIndex = idx;
            }
            abandonSpent += r.abandonment;
            rows.push(r);
        });
        // remaining abandonment spread over the periods after the economic limit or the horizon
        var remaining = Math.max(0, abandonPlan - abandonSpent);
        var depleted = null;
        rows.forEach(function (r, i) { if (depleted == null && i > 0 && r.totalBoe <= 0 && rows[i - 1].totalBoe > 0) depleted = i - 1; });
        var endIndex = econEndIndex != null ? econEndIndex : depleted;
        if (remaining > 0) {
            var from = endIndex != null ? endIndex + 1 : rows.length - S.abandonmentTailYears;
            var tail = rows.slice(Math.max(0, from), Math.max(0, from) + S.abandonmentTailYears);
            if (!tail.length) tail = rows.slice(-1);
            var each = remaining / tail.length;
            tail.forEach(function (r) {
                var refund = extraAbandonmentRelief(S, r, each, taxState);
                r.abandonment += each;
                r.taxRefund = (r.taxRefund || 0) + refund;
                r.cashTax -= refund;
                r.ufcf -= each - refund;
                r.nlLossClose = taxState.nlLoss;
                r.caLossClose = taxState.caLoss;
            });
        }
        return {
            rows: rows, cumulative: cum, caps: caps,
            economicLimitPeriod: econEndIndex != null ? rows[econEndIndex].label : null,
            lastProducingPeriod: endIndex != null ? rows[endIndex].label : rows[rows.length - 1].label,
            abandonmentRemaining: remaining
        };
    }

    // ── Valuation ──
    function dcf(forecast, opts) {
        var rate = opts.discountRate;
        var val = opts.valuationDate || null;
        var rows = forecast.rows.filter(function (r) { return !r.beforeValuation; });
        var pv = 0, detail = [];
        rows.forEach(function (r) {
            var t = Math.max(0, r.tMid);
            var frac = 1;
            // A period that starts before the valuation date and ends on or after it contributes only the remaining days.
            if (val && r.start && Date.parse(r.start) < Date.parse(val) && Date.parse(r.end) >= Date.parse(val)) {
                var remain = daysBetween(val, r.end) + 1;
                frac = r.days > 0 ? remain / r.days : 0;
                var mid = addDays(val, Math.floor(remain / 2));
                t = Math.max(0, yearFrac(val, mid));
            }
            var included = r.ufcf * frac;
            var df = discountFactor(t, rate);
            var value = included * df;
            pv += value;
            detail.push({ key: r.key, label: r.label, t: t, df: df, frac: frac, ufcf: r.ufcf, included: included, pv: value });
        });
        return { enterpriseValue: pv, detail: detail, rate: rate };
    }
    // Bridge items carry a flag saying whether the forecast already includes the cash flow.
    function equityBridge(ev, items, dilutedShares) {
        var lines = [], equity = ev;
        items.forEach(function (it) {
            var applied = it.inForecast ? 0 : it.amount;
            equity += applied;
            lines.push({ label: it.label, amount: it.amount, applied: applied, inForecast: !!it.inForecast, note: it.note || '' });
        });
        var common = equity > 0 ? equity : 0;
        var shortfall = equity < 0 ? equity : 0;
        return {
            enterpriseValue: ev, lines: lines, equityValue: equity,
            commonEquity: common, shortfall: shortfall, dilutedShares: dilutedShares,
            perShare: dilutedShares > 0 ? equity / dilutedShares : null,
            commonPerShare: dilutedShares > 0 ? common / dilutedShares : null
        };
    }
    function nav(layers, adjustments, shares) {
        var total = 0, rows = [];
        layers.concat(adjustments).forEach(function (l) {
            if (!l.include) { rows.push({ label: l.label, value: l.value, included: false, note: l.note || '' }); return; }
            total += l.value;
            rows.push({ label: l.label, value: l.value, included: true, cumulative: total, note: l.note || '' });
        });
        return { rows: rows, total: total, perShare: shares > 0 ? total / shares : null };
    }

    // ── Scenarios ──
    function applyOverrides(baseInputs, overrides) {
        var out = clone(baseInputs);
        Object.keys(overrides || {}).forEach(function (path) {
            var parts = path.split('.');
            var v = overrides[path];
            if (parts[0] === 'series') {
                if (!out.series[parts[1]]) throw new Error('Unknown series ' + parts[1]);
                out.series[parts[1]][parts[2]] = v;
            } else if (parts[0] === 'scalars') {
                if (!(parts[1] in out.scalars)) throw new Error('Unknown scalar ' + parts[1]);
                out.scalars[parts[1]] = v;
            } else throw new Error('Bad override path ' + path);
        });
        return out;
    }
    // Shock a series: magnitude from start for duration periods, then linear normalization over normalizePeriods.
    function shockSeries(series, periodKeys, opts) {
        var out = clone(series);
        var i0 = periodKeys.indexOf(opts.start);
        if (i0 < 0) throw new Error('Start period ' + opts.start + ' is not in the forecast');
        periodKeys.forEach(function (k, i) {
            var rel = i - i0;
            var w = 0;
            if (rel >= 0 && rel < opts.duration) w = 1;
            else if (rel >= opts.duration && rel < opts.duration + opts.normalize) w = 1 - (rel - opts.duration + 1) / (opts.normalize + 1);
            if (w <= 0) return;
            out[k] = opts.mode === 'pct' ? series[k] * (1 + opts.magnitude * w) : series[k] + opts.magnitude * w;
        });
        return out;
    }
    // Sequential attribution: apply each change in order and record the value step.
    function valuationBridge(valueFn, baseOverrides, steps) {
        var acc = clone(baseOverrides || {});
        var prev = valueFn(acc);
        var start = prev;
        var out = [];
        steps.forEach(function (s) {
            Object.keys(s.overrides).forEach(function (k) { acc[k] = s.overrides[k]; });
            var next = valueFn(acc);
            out.push({ label: s.label, delta: next - prev, value: next });
            prev = next;
        });
        return { start: start, steps: out, end: prev };
    }

    // ── Comparables ──
    function median(values) {
        var v = values.filter(isNum).slice().sort(function (a, b) { return a - b; });
        if (!v.length) return null;
        var m = Math.floor(v.length / 2);
        return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
    }
    function peerMultiples(peer) {
        var ev = peer.marketCap != null && peer.netDebt != null ? peer.marketCap + peer.netDebt : null;
        function ratio(a, b) { return isNum(a) && isNum(b) && b !== 0 ? a / b : null; }
        return {
            ev: ev,
            evEbitda: ratio(ev, peer.ebitda),
            evFfo: ratio(ev, peer.ffo),
            evFcf: ratio(ev, peer.fcf),
            evDacf: ratio(ev, peer.dacf),
            priceFfo: ratio(peer.marketCap, peer.ffo),
            evPerFlowing: ratio(ev, peer.productionBoed),
            evPer2P: ratio(ev, peer.reserves2PMboe),
            fcfYield: ratio(peer.fcf, peer.marketCap),
            netDebtEbitda: ratio(peer.netDebt, peer.ebitda)
        };
    }

    return {
        clone: clone, sum: sum, lineSum: lineSum,
        mcfToBoe: mcfToBoe, boeToMcf: boeToMcf, eurMwhToCadMcf: eurMwhToCadMcf, cadMcfToEurMwh: cadMcfToEurMwh,
        usdMmbtuToEurMwh: usdMmbtuToEurMwh, impliedMwhPerMcf: impliedMwhPerMcf, convert: convert,
        buildPeriods: buildPeriods, yearFrac: yearFrac, daysBetween: daysBetween, addDays: addDays,
        nominalDecline: nominalDecline, avgExponentialRate: avgExponentialRate, cumulativeExponential: cumulativeExponential,
        RESERVE_INCREMENTS: RESERVE_INCREMENTS, RESERVE_GROUPS: RESERVE_GROUPS, reserveSelection: reserveSelection, sumReserves: sumReserves, reserveTotals: reserveTotals,
        legPayoff: legPayoff, contractSettlement: contractSettlement, settleHedges: settleHedges,
        discountFactor: discountFactor, presentValue: presentValue, bisect: bisect, grid: grid, tornado: tornado,
        reconcilePeriod: reconcilePeriod, reconcileAll: reconcileAll, normalizePeriod: normalizePeriod, ltm: ltm,
        runForecast: runForecast, dcf: dcf, equityBridge: equityBridge, nav: nav,
        initTaxState: initTaxState, settleTax: settleTax, jurisdictionTax: jurisdictionTax,
        applyOverrides: applyOverrides, shockSeries: shockSeries, valuationBridge: valuationBridge,
        median: median, peerMultiples: peerMultiples
    };
});
