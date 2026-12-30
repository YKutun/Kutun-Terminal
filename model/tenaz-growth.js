// Independent Tenaz five-year growth forecast. Not the Base DCF. Not fitted to the share price.
(function (root, factory) {
    var api = factory(
        root.KutunFin || (typeof require === 'function' ? require('./fin-core.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunTenazGrowth = api;
})(typeof window !== 'undefined' ? window : globalThis, function (F) {
    'use strict';

    var DAYS = 365.25;
    var QDAYS = { Q1: 90, Q2: 91, Q3: 92, Q4: 92 };

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function yearPrice(map, year, fallback) {
        var v = map[String(year)];
        return isNum(v) ? v : fallback;
    }
    function nlCadPerBoe(spec, year) {
        var ttf = yearPrice(spec.prices.ttf, year, 35);
        return ttf * spec.prices.eurcad * spec.prices.mwhPerMcf * spec.prices.nlRealizedFactor * 6;
    }
    function caCadPerBoe(spec, year) {
        var wti = yearPrice(spec.prices.wti, year, 70) * spec.prices.usdcad;
        var aeco = yearPrice(spec.prices.aeco, year, 2.6) * 6;
        return 0.55 * wti + 0.45 * aeco;
    }
    function quarterKeys(year) {
        return ['Q1', 'Q2', 'Q3', 'Q4'].map(function (q) { return year + q; });
    }
    function hedgeCad(data, spec, year) {
        if (!F || !data.hedges) return { cad: 0, missing: 'Hedge book unavailable.' };
        var keys = quarterKeys(year);
        var days = {};
        keys.forEach(function (k) { days[k] = QDAYS[k.slice(4)]; });
        var ttf = yearPrice(spec.prices.ttf, year, 35);
        var prices = {
            TTF: {}, THE: {}, AECO: {}, WTI: {}
        };
        keys.forEach(function (k) {
            prices.TTF[k] = ttf;
            prices.THE[k] = ttf;
            prices.AECO[k] = yearPrice(spec.prices.aeco, year, 2.6);
            prices.WTI[k] = yearPrice(spec.prices.wti, year, 70);
        });
        try {
            var settled = F.settleHedges(data.hedges.contracts, keys, days, prices);
            var cad = 0;
            Object.keys(settled).forEach(function (idx) {
                var slot = settled[idx];
                var fx = slot.currency === 'EUR' ? spec.prices.eurcad : slot.currency === 'USD' ? spec.prices.usdcad : 1;
                cad += slot.value * fx / 1000;
            });
            return { cad: cad, missing: null };
        } catch (e) {
            return { cad: 0, missing: e.message };
        }
    }
    function taxOn(taxable, rate, loss) {
        if (!(taxable > 0)) return { tax: 0, loss: loss + Math.max(0, -taxable) };
        var use = Math.min(loss, taxable * 0.5 + 1600);
        return { tax: Math.max(0, taxable - use) * rate, loss: loss - use };
    }
    function layerTotal(row) {
        return (row.producing || 0) + (row.development || 0) + (row.probable || 0) + (row.contingent || 0);
    }
    function remainingCaps(spec) {
        var r = spec.reserves;
        var produced = (r.produced9M2026Mboe || 0) * 1000 + spec.q4_2026.productionBoeD * 92 / 1000;
        var pd = Math.max(0, r.pdp + r.pdnp - produced);
        return {
            producedMboe: produced,
            producing: pd,
            development: r.pud,
            probable: r.probable,
            contingent: r.c2,
            twoPRemaining: Math.max(0, r.twoP - produced)
        };
    }
    function extendTail(scenario, spec) {
        var years = {};
        Object.keys(scenario.years).forEach(function (y) { years[y] = scenario.years[y]; });
        var last = scenario.years['2031'];
        for (var i = 1; i <= spec.tailYears; i++) {
            var y = 2031 + i;
            years[String(y)] = {
                producing: Math.max(0, last.producing * Math.pow(0.82, i)),
                development: Math.max(0, last.development * Math.pow(0.88, i)),
                probable: Math.max(0, last.probable * Math.pow(0.88, i)),
                contingent: Math.max(0, last.contingent * Math.pow(0.90, i)),
                capex: 100000,
                tail: true
            };
        }
        return years;
    }
    function reconcile(spec, scenario) {
        var caps = remainingCaps(spec);
        var used = { producing: 0, development: 0, probable: 0, contingent: 0 };
        var years = extendTail(scenario, spec);
        var breaches = [];
        Object.keys(years).sort().forEach(function (y) {
            var row = years[y];
            ['producing', 'development', 'probable', 'contingent'].forEach(function (k) {
                used[k] += (row[k] || 0) * DAYS / 1000;
            });
        });
        if (used.producing > caps.producing + 1) breaches.push('Producing volumes exceed remaining PDP and PDNP.');
        if (used.development > caps.development + 1) breaches.push('Development volumes exceed booked PUD.');
        if (used.probable > caps.probable + 1) breaches.push('Probable volumes exceed the booked probable increment.');
        if (used.contingent > caps.contingent + 1) breaches.push('Contingent volumes exceed disclosed 2C.');
        var booked = used.producing + used.development + used.probable;
        if (booked > caps.twoPRemaining + 1) breaches.push('Booked-layer production exceeds remaining 2P.');
        return { caps: caps, used: used, breaches: breaches, ok: breaches.length === 0 };
    }
    function runYear(data, spec, year, row, state) {
        var boeD = layerTotal(row);
        var nlShare = spec.costs.nlShare;
        var nlBoe = boeD * nlShare * DAYS;
        var caBoe = boeD * (1 - nlShare) * DAYS;
        var nlSales = nlBoe * nlCadPerBoe(spec, year) / 1000;
        var caSales = caBoe * caCadPerBoe(spec, year) / 1000;
        var sales = nlSales + caSales;
        var royalties = nlSales * spec.costs.nlRoyalty + caSales * spec.costs.caRoyalty;
        var opex = (nlBoe * spec.costs.nlOpexPerBoe + caBoe * spec.costs.caOpexPerBoe) / 1000;
        var transport = (nlBoe * spec.costs.nlTransport + caBoe * spec.costs.caTransport) / 1000;
        var hedge = hedgeCad(data, spec, year);
        var ga = spec.costs.gaPerYear;
        var ebitda = sales - royalties - opex - transport - ga;
        var abandonment = boeD > 0 ? spec.costs.abandonmentPerYear : 0;
        var nlTaxable = (ebitda + hedge.cad) * nlShare - abandonment * nlShare;
        var caTaxable = (ebitda + hedge.cad) * (1 - nlShare) - abandonment * (1 - nlShare);
        var nl = taxOn(nlTaxable, spec.costs.nlTaxRate, state.nlLoss);
        var ca = taxOn(caTaxable, spec.costs.caTaxRate, state.caLoss);
        state.nlLoss = nl.loss;
        state.caLoss = ca.loss;
        var cashTax = nl.tax + ca.tax;
        var capex = row.capex || 0;
        var wcTarget = sales * spec.costs.wcPctSales;
        var wcChange = wcTarget - state.wc;
        state.wc = wcTarget;
        var earnout = 0;
        if (year === 2028) earnout = Math.max(0, state.earnoutBase || 0);
        if (year === 2027) state.earnoutBase = Math.max(0, (ebitda + hedge.cad - cashTax - capex) * nlShare * 0.65 * 0.25);
        var ufcf = ebitda + hedge.cad - cashTax - capex - wcChange - abandonment - earnout;
        var interest = state.notes * spec.opening.coupon;
        var fcf = ufcf - interest;
        var cash = state.cash + fcf;
        var rbl = state.rbl;
        var notes = state.notes;
        var refinance = 0;
        if (year === 2029 && notes > 0) {
            if (cash >= notes) { cash -= notes; notes = 0; }
            else { refinance = notes; }
        }
        if (cash < 0) {
            var draw = Math.min(-cash, spec.opening.rblSize - rbl);
            rbl += draw;
            cash += draw;
        }
        state.cash = cash;
        state.rbl = rbl;
        state.notes = notes;
        return {
            year: year,
            productionBoeD: boeD,
            capped: !!row.capped,
            layers: { producing: row.producing || 0, development: row.development || 0, probable: row.probable || 0, contingent: row.contingent || 0 },
            sales: sales,
            hedge: hedge.cad,
            hedgeMissing: hedge.missing,
            ebitda: ebitda,
            cashTax: cashTax,
            capex: capex,
            leaseCashInCapex: true,
            abandonment: abandonment,
            earnout: earnout,
            wcChange: wcChange,
            ufcf: ufcf,
            interest: interest,
            fcf: fcf,
            cash: cash,
            notes: notes,
            rbl: rbl,
            debt: notes + rbl,
            refinance: refinance,
            shares: spec.opening.shares,
            distributions: 0,
            tail: !!row.tail
        };
    }
    function pvFrom(rows, rate, fromYear, valuationYear) {
        var pv = 0;
        rows.forEach(function (r) {
            if (r.year <= fromYear) return;
            var t = r.year - valuationYear + 0.5;
            if (fromYear > valuationYear) t = r.year - fromYear - 0.5;
            pv += r.ufcf / Math.pow(1 + rate, Math.max(0.1, t));
        });
        return pv;
    }
    function equityAt(rows, spec, year, rate) {
        var row = rows.filter(function (r) { return r.year === year; })[0];
        if (!row) return null;
        var remain = 0;
        rows.forEach(function (r) {
            if (r.year <= year) return;
            remain += r.ufcf / Math.pow(1 + rate, r.year - year - 0.5);
        });
        var equity = remain + row.cash - row.debt - spec.opening.workingCapitalDeficit + spec.opening.associate;
        return {
            year: year,
            remainingAssetPv: remain,
            cash: row.cash,
            debt: row.debt,
            equity: equity,
            perShare: equity / spec.opening.shares,
            shares: spec.opening.shares
        };
    }
    function returns(futurePerShare, distributions, price, years) {
        if (!isNum(price) || !(price > 0)) return { ok: false, reason: 'No eligible observed price.' };
        if (!isNum(futurePerShare)) return { ok: false, reason: 'Future equity value is missing.' };
        var total = (futurePerShare + (distributions || 0)) / price - 1;
        var annual = years > 0 ? Math.pow(1 + total, 1 / years) - 1 : null;
        if (1 + total <= 0) annual = null;
        return { ok: true, total: total, annualized: annual, price: price, estimate: true };
    }
    function runScenario(data, spec, id) {
        var scenario = spec.scenarios[id];
        if (!scenario) return { ok: false, reason: 'Unknown growth scenario.' };
        var recon = reconcile(spec, scenario);
        var years = extendTail(scenario, spec);
        var left = {
            producing: recon.caps.producing,
            development: recon.caps.development,
            probable: recon.caps.probable,
            contingent: recon.caps.contingent
        };
        function capRow(row) {
            var out = { capex: row.capex, tail: row.tail, capped: false };
            ['producing', 'development', 'probable', 'contingent'].forEach(function (k) {
                var want = (row[k] || 0) * DAYS / 1000;
                var take = Math.min(want, Math.max(0, left[k]));
                if (take + 1e-9 < want) out.capped = true;
                left[k] -= take;
                out[k] = take * 1000 / DAYS;
            });
            return out;
        }
        var state = {
            cash: spec.opening.cash,
            notes: spec.opening.notesCarrying,
            rbl: spec.opening.rblDrawn,
            wc: spec.opening.workingCapitalDeficit,
            nlLoss: spec.costs.nlLossOpen,
            caLoss: spec.costs.caLossOpen,
            earnoutBase: 0
        };
        var q4 = spec.q4_2026;
        var q4Row = { producing: q4.productionBoeD, development: 0, probable: 0, contingent: 0, capex: q4.capex };
        var stub = runYear(data, spec, 2026, q4Row, state);
        stub.stub = true;
        var rows = [stub];
        Object.keys(years).sort().forEach(function (y) {
            rows.push(runYear(data, spec, Number(y), capRow(years[y]), state));
        });
        var used = { producing: 0, development: 0, probable: 0, contingent: 0 };
        rows.forEach(function (r) {
            if (r.year < 2027) return;
            ['producing', 'development', 'probable', 'contingent'].forEach(function (k) {
                used[k] += (r.layers[k] || 0) * DAYS / 1000;
            });
        });
        recon.used = used;
        recon.capped = rows.some(function (r) { return r.capped; });
        recon.ok = used.producing <= recon.caps.producing + 1
            && used.development <= recon.caps.development + 1
            && used.probable <= recon.caps.probable + 1
            && used.contingent <= recon.caps.contingent + 1
            && (used.producing + used.development + used.probable) <= recon.caps.twoPRemaining + 1;
        recon.breaches = recon.ok ? [] : ['Capped volumes still exceed a reserve layer.'];
        var rate = spec.discountRate;
        var outlook = rows.filter(function (r) { return r.year >= 2027 && r.year <= 2031; });
        var pvAssets = 0;
        rows.forEach(function (r) {
            if (r.year < 2027) return;
            pvAssets += r.ufcf / Math.pow(1 + rate, r.year - 2026 - 0.5);
        });
        var openCash = stub.cash;
        var openDebt = stub.debt;
        var equityNow = pvAssets + openCash - openDebt - spec.opening.workingCapitalDeficit + spec.opening.associate;
        var horizons = {};
        [1, 3, 5].forEach(function (n) {
            var y = 2026 + n;
            horizons[n] = equityAt(rows, spec, y, rate);
        });
        return {
            ok: true,
            reserveOk: recon.ok,
            id: id,
            label: scenario.label,
            note: scenario.note,
            reconcile: recon,
            stub: stub,
            rows: rows,
            outlook: outlook,
            present: {
                assetPv: pvAssets,
                cash: openCash,
                debt: openDebt,
                equity: equityNow,
                perShare: equityNow / spec.opening.shares,
                shares: spec.opening.shares
            },
            horizons: horizons
        };
    }
    function runAll(data, spec, price) {
        var out = { scenarios: {}, price: price, missing: [] };
        if (!spec || !spec.scenarios) {
            out.missing.push('Growth specification is missing.');
            return out;
        }
        Object.keys(spec.scenarios).forEach(function (id) {
            var run = runScenario(data, spec, id);
            [1, 3, 5].forEach(function (n) {
                var h = run.horizons[n];
                run.horizons[n].returns = returns(h && h.perShare, 0, price, n);
            });
            run.present.returns = returns(run.present.perShare, 0, price, 0);
            out.scenarios[id] = run;
        });
        if (!isNum(price)) out.missing.push('No eligible observed price. Returns are not calculated.');
        return out;
    }
    function leaseDoubleCount(capexIncludesLeaseCash, deductLeaseLiability) {
        return !!(capexIncludesLeaseCash && deductLeaseLiability);
    }

    return {
        runScenario: runScenario,
        runAll: runAll,
        reconcile: reconcile,
        returns: returns,
        leaseDoubleCount: leaseDoubleCount,
        remainingCaps: remainingCaps
    };
});
