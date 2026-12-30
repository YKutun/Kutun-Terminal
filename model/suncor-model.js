/* Suncor integrated operating cash-flow model. Not a Tenaz production DCF. Not fitted to the share price. */
(function (root, factory) {
    var api = factory(
        root.KutunCompanyOutput || (typeof require === 'function' ? require('./company-output.js') : null),
        root.KutunValuationQuality || (typeof require === 'function' ? require('./valuation-quality.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunSuncor = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Out, Quality) {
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
        var taxLevered = cashTax(data, scenario, cashBeforeTax);
        var interest = a.interestProxy;
        var tax = taxLevered + interest * scenario.taxRate;
        var affo = cashBeforeTax - tax;
        var capex = isNum(scenario.capexOverride) ? scenario.capexOverride : mid(g.capex);
        if (!scenario.includeGrowthCapex) capex = capex * (1 - g.economicInvestmentShare);
        var leasePrincipal = a.leasePrincipal;
        var ufcf = affo - capex - leasePrincipal;
        var sustainingUfcf = affo - capex * (1 - g.economicInvestmentShare) - leasePrincipal;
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
            taxLevered: taxLevered,
            interest: interest,
            tax: tax,
            affo: affo,
            capex: capex,
            sustainingCapex: capex * (1 - g.economicInvestmentShare),
            growthCapex: capex * g.economicInvestmentShare,
            leasePrincipal: leasePrincipal,
            ufcf: ufcf,
            sustainingUfcf: sustainingUfcf,
            segmentSum: oilSandsCash + epCash + rmCash + corporate
        };
    }

    function discount(cash, year, rate, valuationYear) {
        var t = year - valuationYear + 0.5;
        return cash / Math.pow(1 + rate, t);
    }

    function annuityPv(cash, rate, years) {
        var pv = 0;
        for (var i = 0; i < years; i++) pv += cash / Math.pow(1 + rate, i + 0.5);
        return pv;
    }

    function capitalCost(data, price) {
        var a = data.assumptions;
        var ke = a.riskFree + a.beta * a.erp;
        var debt = data.reported.q3_2026.totalDebt;
        var kd = debt > 0 ? a.interestProxy / debt : 0;
        var tax = data.scenarios.base.taxRate;
        if (!isNum(price) || price <= 0) {
            return { rate: ke, kind: 'cost-of-equity', ke: ke, kd: kd, wacc: null, note: 'No eligible price, so WACC weights are unavailable and the cost of equity is used.' };
        }
        var equity = data.reported.sharesLater.shares * price / 1e6;
        var total = equity + debt;
        var we = total > 0 ? equity / total : 1;
        var wacc = ke * we + kd * (1 - tax) * (1 - we);
        return { rate: wacc, kind: 'wacc', ke: ke, kd: kd, wacc: wacc, equityMarket: equity, debt: debt, equityWeight: we };
    }

    function returns(endPerShare, startPrice, dividendsPerShare, years) {
        if (!isNum(startPrice) || startPrice <= 0 || !isNum(endPerShare)) {
            return { ok: false, total: null, annualized: null, reason: 'A positive observed price is required.' };
        }
        var total = (endPerShare + (dividendsPerShare || 0)) / startPrice - 1;
        var annualized = years > 0 ? Math.pow(1 + total, 1 / years) - 1 : null;
        if (!isNum(annualized) || 1 + total <= 0) annualized = null;
        return { ok: true, total: total, annualized: annualized, dividendsPerShare: dividendsPerShare || 0 };
    }

    function cashAfterStub(data, open) {
        return open.cash + (data.assumptions.includeOffshoreProceeds ? data.reported.offshoreSale.proceedsCad : 0);
    }

    function remainingAssetPv(rows, fromIndex, rate, terminalCash, terminalLife) {
        var remain = 0;
        var startYear = fromIndex < 0 ? 2026 : rows[fromIndex].year;
        for (var i = fromIndex + 1; i < rows.length; i++) {
            remain += rows[i].ufcf / Math.pow(1 + rate, rows[i].year - startYear - 0.5);
        }
        var yearsToTerminal = rows.length - 1 - fromIndex;
        remain += annuityPv(terminalCash, rate, terminalLife) / Math.pow(1 + rate, yearsToTerminal);
        return remain;
    }

    function runScenario(data, id, price, opts) {
        opts = opts || {};
        var scenario = data.scenarios[id];
        if (!scenario) return { ok: false, reason: 'Unknown scenario.' };
        var a = data.assumptions;
        var open = q4Roll(data);
        var cash = cashAfterStub(data, open);
        var debt = open.debt;
        var shares = open.shares;
        var repurchasePrice = isNum(opts.repurchasePrice) ? opts.repurchasePrice : scenario.repurchasePrice;
        var rows = [];
        var dividendsPerShare = 0;
        YEARS.forEach(function (year, i) {
            var ops = yearOps(data, scenario, year);
            var sharesStart = shares;
            var intended = data.reported.dividend.quarterlyCad * 4 * sharesStart;
            var available = cash + ops.ufcf;
            var dividend = intended > available ? Math.max(0, available) : intended;
            var planned = i === 0 ? scenario.buyback2027 : (scenario.buybackLater || 0);
            var buyback = Math.min(planned, Math.max(0, available - dividend - a.minimumCash));
            var retired = buyback > 0 && isNum(repurchasePrice) && repurchasePrice > 0 ? buyback / repurchasePrice : 0;
            cash = available - dividend - buyback;
            if (cash < 0) { debt -= cash; cash = 0; }
            shares = Math.max(1, sharesStart - retired);
            dividendsPerShare += sharesStart > 0 ? dividend / sharesStart : 0;
            ops.sharesStart = sharesStart;
            ops.dividend = dividend;
            ops.buyback = buyback;
            ops.plannedBuyback = planned;
            ops.repurchasePrice = repurchasePrice;
            ops.available = available;
            ops.cash = cash;
            ops.debt = debt;
            ops.shares = shares;
            ops.dividendsPerShare = dividendsPerShare;
            rows.push(ops);
        });
        var cost = capitalCost(data, price);
        var rate = isNum(opts.discountRate) ? opts.discountRate : cost.rate;
        var pvExplicit = rows.reduce(function (s, r) { return s + discount(r.ufcf, r.year, rate, 2027); }, 0);
        var last = rows[rows.length - 1];
        var terminalCash = last.sustainingUfcf;
        var terminalLife = a.terminalLifeYears;
        var terminal = annuityPv(terminalCash, rate, terminalLife);
        var pvTerminal = terminal / Math.pow(1 + rate, rows.length);
        var enterprise = pvExplicit + pvTerminal;
        var equity = enterprise + cashAfterStub(data, open) - debt;
        var perShare = equity / open.shares;
        function horizon(n) {
            var row = rows[n - 1];
            var remain = remainingAssetPv(rows, n - 1, rate, terminalCash, terminalLife);
            var eq = remain + row.cash - row.debt;
            var ps = eq / row.shares;
            return {
                year: row.year,
                productionBblD: row.upstreamBblD,
                cash: row.cash,
                debt: row.debt,
                shares: row.shares,
                remainingAssetPv: remain,
                equity: eq,
                perShare: ps,
                dividendsPerShare: row.dividendsPerShare,
                returns: returns(ps, price, row.dividendsPerShare, n)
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
            terminalCash: terminalCash,
            terminalLife: terminalLife,
            pvTerminal: pvTerminal,
            enterprise: enterprise,
            equity: equity,
            perShare: perShare,
            shares: open.shares,
            discount: cost,
            rate: rate,
            repurchasePrice: repurchasePrice,
            horizons: { 1: horizon(1), 3: horizon(3), 5: horizon(5) },
            presentReturn: returns(perShare, price, 0, 0)
        };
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
            decommissioningInForecast: true,
            reportedAffoAfterInterest: true
        };
    }

    function qualityFor(run, data, price) {
        if (!Quality || !run || !run.ok) return null;
        var openingCash = cashAfterStub(data, run.opening);
        return Quality.run({
            bridge: {
                enterprise: run.enterprise,
                cash: openingCash,
                debt: run.opening.debt,
                equity: run.equity,
                tol: 1e-6
            },
            openingCash: openingCash,
            cashRows: run.rows,
            shareRows: run.rows,
            dividendRows: run.rows,
            discount: {
                unlevered: true,
                rateKind: run.discount.kind,
                rate: run.rate,
                note: data.assumptions.discountRateNote
            },
            terminal: { pv: run.pvTerminal, enterprise: run.enterprise },
            liabilities: [
                { name: 'Lease liability', duplicate: false },
                { name: 'Decommissioning provision', duplicate: false },
                { name: 'Offshore held-for-sale liabilities', duplicate: false }
            ],
            distribution: { buybackCashToRetainedHolder: 0, dividendsPerShare: run.horizons[5].dividendsPerShare },
            missing: isNum(price) && price > 0 ? [] : ['No eligible TSX:SU CAD close is loaded.'],
            sources: data.sources,
            valuationDate: data.valuationDate,
            provisional: [
                'Q4 2026 actuals are unreported.',
                'The offshore sale has not closed.',
                'Post-2027 buybacks and repurchase prices are assumptions.',
                'Terminal life uses remaining 2P reserves and omits downstream value after depletion.',
                'Share count after 29 Oct 2026 is not updated.',
                'Comparables and asset NAV are unavailable.'
            ]
        });
    }

    function cloneData(data) {
        return JSON.parse(JSON.stringify(data));
    }

    function sensitivities(data, price) {
        var base = runScenario(data, 'base', price);
        function shock(mut, opts) {
            var copy = cloneData(data);
            mut(copy);
            var run = runScenario(copy, 'base', price, opts);
            return { present: run.perShare, horizon5: run.horizons[5].perShare, return5: run.horizons[5].returns.total };
        }
        return {
            base: { present: base.perShare, horizon5: base.horizons[5].perShare, return5: base.horizons[5].returns.total },
            wtiDown: shock(function (d) { d.scenarios.base.wtiUsd -= 10; d.scenarios.base.synUsd -= 10; d.scenarios.base.wcsUsd -= 10; }),
            crackDown: shock(function (d) { d.scenarios.base.crackIndexCad -= 5; }),
            discountUp: shock(function () {}, { discountRate: base.rate + 0.01 }),
            capexUp: shock(function (d) { d.scenarios.base.capexOverride = mid(d.reported.guidance2027.capex) * 1.1; }),
            buybackPrices: [80, 100, 120, price].filter(isNum).map(function (px) {
                var run = runScenario(data, 'base', price, { repurchasePrice: px });
                return {
                    repurchasePrice: px,
                    present: run.perShare,
                    horizon5: run.horizons[5].perShare,
                    shares5: run.horizons[5].shares,
                    return5: run.horizons[5].returns.total
                };
            })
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
        packed.quality = qualityFor(scenarios.base, data, price);
        packed.sensitivities = data && data.scenarios ? sensitivities(data, price) : null;
        packed.provisional = true;
        packed.confidence = {
            label: 'Provisional',
            note: 'Q4 actuals, the offshore close, post-2027 buybacks, reserve-life terminal value and peer bridges remain unresolved.'
        };
        return packed;
    }

    return {
        runAll: runAll,
        runScenario: runScenario,
        yearOps: yearOps,
        q4Roll: q4Roll,
        reconcile: reconcile,
        returns: returns,
        capitalCost: capitalCost,
        annuityPv: annuityPv,
        qualityFor: qualityFor,
        sensitivities: sensitivities,
        YEARS: YEARS
    };
});
