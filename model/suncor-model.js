/* Suncor integrated operating cash-flow model. Not a Tenaz production DCF. Not fitted to the share price. */
(function (root, factory) {
    var api = factory(
        root.KutunCompanyOutput || (typeof require === 'function' ? require('./company-output.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunSuncor = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Out) {
    'use strict';

    var DAYS = 365;
    var YEARS = [2027, 2028, 2029, 2030, 2031];

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function mid(pair) { return (pair[0] + pair[1]) / 2; }
    function cadFromUsd(usd, usdPerCad) { return usd / usdPerCad; }
    function mmbbl(bblD) { return bblD * DAYS / 1e6; }

    function openingShares(data) {
        return data.reported.sharesLater.shares / 1e6;
    }

    function q4Roll(data) {
        var q = data.assumptions.q4_2026;
        var shares = openingShares(data);
        var dividend = q.dividendPerShare * shares;
        var cash = data.reported.q3_2026.cash + q.affo - q.capex - q.leasePrincipal - q.buybacks - dividend;
        var price = 91.96;
        var retired = q.buybacks / price;
        return {
            cash: cash,
            debt: data.reported.q3_2026.totalDebt,
            leases: data.reported.q3_2026.leaseCurrent + data.reported.q3_2026.leaseLongTerm,
            shares: Math.max(1, shares - retired),
            dividend: dividend,
            note: q.note
        };
    }

    function cashTax(data, scenario, cashBeforeTax) {
        var baseScenario = data.scenarios.base;
        var baseOpsCash = yearOpsBeforeTax(data, baseScenario);
        var baseTax = mid(data.reported.guidance2027.taxCad);
        if (!isNum(baseOpsCash) || baseOpsCash <= 0) return Math.max(0, cashBeforeTax * scenario.taxRate);
        return Math.max(0, baseTax * (cashBeforeTax / baseOpsCash) * (scenario.taxRate / baseScenario.taxRate));
    }

    function yearOpsBeforeTax(data, scenario) {
        var g = data.reported.guidance2027;
        var a = data.assumptions;
        var vol = scenario.volumeFactor;
        var sco = mid(g.scoBblD) * vol;
        var bitumenSales = mid(g.bitumenSalesBblD) * vol;
        var bitumenProd = mid(g.bitumenProductionBblD) * vol;
        var oilSands = sco + bitumenSales;
        var fx = scenario.usdPerCad;
        var oilSandsRevenue = mmbbl(sco) * cadFromUsd(scenario.synUsd, fx) + mmbbl(bitumenSales) * cadFromUsd(scenario.wcsUsd, fx) * a.bitumenRealizationFactor;
        var oilSandsCash = oilSandsRevenue * (1 - scenario.royaltyRate)
            - mmbbl(bitumenProd) * mid(g.bitumenCostCad) * scenario.costFactor
            - mmbbl(sco) * mid(g.upgradeCostCad) * scenario.costFactor
            - mmbbl(oilSands) * a.oilSandsTransportCadPerBbl;
        var epCash = mmbbl(mid(g.epBblD) * vol) * cadFromUsd(scenario.wtiUsd, fx) * a.epNetbackFactor;
        var sales = mid(g.refinedProductSalesBblD) * vol;
        var throughput = mid(g.refineryThroughputBblD) * vol;
        var rmCash = mmbbl(sales) * scenario.crackIndexCad * a.rmCapture
            - mmbbl(throughput) * data.reported.q3_2026.refiningOpexCadPerBbl * scenario.costFactor
            - mmbbl(sales) * a.rmOtherCashCostCadPerSaleBbl;
        return oilSandsCash + epCash + rmCash + a.corporateCash - a.decommissioningCash;
    }

    function yearOps(data, scenario, year) {
        var g = data.reported.guidance2027;
        var a = data.assumptions;
        var vol = scenario.volumeFactor;
        var sco = mid(g.scoBblD) * vol;
        var bitumenSales = mid(g.bitumenSalesBblD) * vol;
        var bitumenProd = mid(g.bitumenProductionBblD) * vol;
        var oilSands = sco + bitumenSales;
        var ep = mid(g.epBblD) * vol;
        var throughput = mid(g.refineryThroughputBblD) * vol;
        var sales = mid(g.refinedProductSalesBblD) * vol;
        var fx = scenario.usdPerCad;
        var scoPrice = cadFromUsd(scenario.synUsd, fx);
        var bitPrice = cadFromUsd(scenario.wcsUsd, fx) * a.bitumenRealizationFactor;
        var oilSandsRevenue = mmbbl(sco) * scoPrice + mmbbl(bitumenSales) * bitPrice;
        var royalties = oilSandsRevenue * scenario.royaltyRate;
        var oilSandsOpex = mmbbl(bitumenProd) * mid(g.bitumenCostCad) * scenario.costFactor
            + mmbbl(sco) * mid(g.upgradeCostCad) * scenario.costFactor
            + mmbbl(oilSands) * a.oilSandsTransportCadPerBbl;
        var oilSandsCash = oilSandsRevenue - royalties - oilSandsOpex;
        var epCash = mmbbl(ep) * cadFromUsd(scenario.wtiUsd, fx) * a.epNetbackFactor;
        var rmGross = mmbbl(sales) * scenario.crackIndexCad * a.rmCapture;
        var rmOpex = mmbbl(throughput) * data.reported.q3_2026.refiningOpexCadPerBbl * scenario.costFactor
            + mmbbl(sales) * a.rmOtherCashCostCadPerSaleBbl;
        var rmCash = rmGross - rmOpex;
        var corporate = a.corporateCash;
        var decommissioning = a.decommissioningCash;
        var cashBeforeTax = oilSandsCash + epCash + rmCash + corporate - decommissioning;
        var tax = cashTax(data, scenario, cashBeforeTax);
        var affo = cashBeforeTax - tax;
        var capex = isNum(scenario.capexOverride) ? scenario.capexOverride : mid(g.capex);
        if (!scenario.includeGrowthCapex) capex = capex * (1 - g.economicInvestmentShare);
        var leasePrincipal = a.leasePrincipal;
        var ufcf = affo - capex - leasePrincipal;
        return {
            year: year,
            scoBblD: sco,
            bitumenSalesBblD: bitumenSales,
            oilSandsBblD: oilSands,
            epBblD: ep,
            upstreamBblD: oilSands + ep,
            throughputBblD: throughput,
            productSalesBblD: sales,
            oilSandsRevenue: oilSandsRevenue,
            royalties: royalties,
            oilSandsOpex: oilSandsOpex,
            oilSandsCash: oilSandsCash,
            epCash: epCash,
            rmGross: rmGross,
            rmOpex: rmOpex,
            rmCash: rmCash,
            corporate: corporate,
            decommissioning: decommissioning,
            cashBeforeTax: cashBeforeTax,
            tax: tax,
            affo: affo,
            capex: capex,
            sustainingCapex: capex * (1 - g.economicInvestmentShare),
            growthCapex: capex * g.economicInvestmentShare,
            leasePrincipal: leasePrincipal,
            ufcf: ufcf,
            segmentSum: oilSandsCash + epCash + rmCash + corporate
        };
    }

    function discount(cash, year, rate, valuationYear) {
        var t = year - valuationYear + 0.5;
        return cash / Math.pow(1 + rate, t);
    }

    function returns(endPerShare, startPrice, dividendsPerShare, years) {
        if (!isNum(startPrice) || startPrice <= 0 || !isNum(endPerShare)) {
            return { ok: false, total: null, annualized: null, reason: 'A positive observed price is required.' };
        }
        var total = (endPerShare + (dividendsPerShare || 0)) / startPrice - 1;
        var annualized = years > 0 ? Math.pow(1 + total, 1 / years) - 1 : null;
        if (!isNum(annualized)) annualized = null;
        return { ok: true, total: total, annualized: annualized, dividendsPerShare: dividendsPerShare || 0 };
    }

    function runScenario(data, id, price) {
        var scenario = data.scenarios[id];
        if (!scenario) return { ok: false, reason: 'Unknown scenario.' };
        var a = data.assumptions;
        var open = q4Roll(data);
        var cash = open.cash;
        var debt = open.debt;
        var shares = open.shares;
        if (a.includeOffshoreProceeds) cash += data.reported.offshoreSale.proceedsCad;
        var rows = [];
        var dividendsPaid = 0;
        YEARS.forEach(function (year, i) {
            var ops = yearOps(data, scenario, year);
            var dividend = data.reported.dividend.quarterlyCad * 4 * shares;
            var available = cash + ops.ufcf;
            if (dividend > available) dividend = Math.max(0, available);
            var buyback = i === 0 ? scenario.buyback2027 : Math.max(0, ops.ufcf - dividend);
            if (available - dividend < buyback) buyback = Math.max(0, available - dividend);
            var retired = buyback > 0 && isNum(price) && price > 0 ? buyback / price : 0;
            cash = available - dividend - buyback;
            if (cash < 0) { debt -= cash; cash = 0; }
            shares = Math.max(1, shares - retired);
            dividendsPaid += data.reported.dividend.quarterlyCad * 4;
            ops.dividend = dividend;
            ops.buyback = buyback;
            ops.cash = cash;
            ops.debt = debt;
            ops.shares = shares;
            ops.dividendsPerOriginalShare = dividendsPaid;
            rows.push(ops);
        });
        var rate = a.discountRate;
        var pvExplicit = rows.reduce(function (s, r) { return s + discount(r.ufcf, r.year, rate, 2027); }, 0);
        var last = rows[rows.length - 1];
        var terminal = a.terminalGrowth >= rate ? null : last.ufcf * (1 + a.terminalGrowth) / (rate - a.terminalGrowth);
        var pvTerminal = terminal == null ? 0 : discount(terminal, 2032, rate, 2027);
        var enterprise = pvExplicit + pvTerminal;
        var equity = enterprise + cashAfterStub(data, open) - debt;
        var perShare = equity / open.shares;
        function horizon(n) {
            var row = rows[n - 1];
            var remain = 0;
            for (var i = n; i < rows.length; i++) remain += discount(rows[i].ufcf, rows[i].year, rate, rows[n].year);
            var tv = terminal == null ? 0 : terminal / Math.pow(1 + rate, rows.length - n);
            var eq = remain + tv + row.cash - row.debt;
            var ps = eq / row.shares;
            return {
                year: row.year,
                productionBblD: row.upstreamBblD,
                cash: row.cash,
                debt: row.debt,
                shares: row.shares,
                remainingAssetPv: remain + tv,
                equity: eq,
                perShare: ps,
                dividendsPerShare: row.dividendsPerOriginalShare,
                returns: returns(ps, price, row.dividendsPerOriginalShare, n)
            };
        }
        return {
            ok: true,
            id: id,
            label: scenario.label,
            note: scenario.note,
            opening: open,
            rows: rows,
            pvExplicit: pvExplicit,
            terminal: terminal,
            pvTerminal: pvTerminal,
            enterprise: enterprise,
            equity: equity,
            perShare: perShare,
            shares: open.shares,
            horizons: { 1: horizon(1), 3: horizon(3), 5: horizon(5) },
            presentReturn: returns(perShare, price, 0, 0)
        };
    }

    function cashAfterStub(data, open) {
        return open.cash + (data.assumptions.includeOffshoreProceeds ? data.reported.offshoreSale.proceedsCad : 0);
    }

    function reconcile(data) {
        var s = data.reported.q3_2026.affoBySegment;
        var sum = s.oilSands + s.ep + s.rm + s.corporate + s.tax;
        var g = data.reported.guidance2027;
        return {
            q3AffoOk: Math.abs(sum - data.reported.q3_2026.affo) < 1,
            q3AffoSum: sum,
            guidanceOilSandsOk: Math.abs(mid(g.scoBblD) + mid(g.bitumenSalesBblD) - mid(g.oilSandsBblD)) < 1,
            leasesInCapex: false,
            decommissioningInForecast: true
        };
    }

    function runAll(data, price) {
        var missing = [];
        if (!data || !data.reported) missing.push('Suncor source data is missing.');
        if (!isNum(price) || price <= 0) missing.push('No eligible TSX:SU CAD close is loaded.');
        var scenarios = {};
        ['bear', 'base', 'bull'].forEach(function (id) { scenarios[id] = runScenario(data, id, price); });
        var rec = reconcile(data);
        if (!rec.q3AffoOk) missing.push('Q3 2026 segment AFFO does not reconcile to the reported total.');
        var dcf = Out.method('DCF', scenarios.bear.perShare, scenarios.base.perShare, scenarios.bull.perShare, 'Bear to Bull operating cash-flow DCF');
        var comps = Out.method('Comparables', null, null, null, data.compsNote);
        var nav = Out.method('Asset NAV', null, null, null, data.navNote);
        var packed = Out.pack({
            companyId: 'SU',
            currency: 'CAD',
            status: scenarios.base.ok ? 'full-model' : 'unavailable',
            price: isNum(price) ? { value: price, currency: 'CAD' } : null,
            methods: { dcf: dcf, comps: comps, nav: nav },
            scenarios: scenarios,
            drivers: [
                '2027 guidance volumes and the company WTI, WCS, SYN and crack deck',
                'Oil Sands royalties, bitumen and upgrading cash costs',
                'Refining capture on the 5-2-2-1 index, sustaining versus growth capital'
            ],
            downside: 'A weaker oil and crack tape, combined with a turnaround or utilization miss, is the main modelled downside.',
            missing: missing
        });
        packed.reconcile = rec;
        return packed;
    }

    return {
        runAll: runAll,
        runScenario: runScenario,
        yearOps: yearOps,
        q4Roll: q4Roll,
        reconcile: reconcile,
        returns: returns,
        YEARS: YEARS
    };
});
