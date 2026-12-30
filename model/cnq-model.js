/* Canadian Natural product cash-flow model. Not a Suncor refining model and not a Tenaz decline DCF. Not fitted to the share price. */
(function (root, factory) {
    var api = factory(
        root.KutunCompanyOutput || (typeof require === 'function' ? require('./company-output.js') : null),
        root.KutunValuationQuality || (typeof require === 'function' ? require('./valuation-quality.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunCnq = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Out, Quality) {
    'use strict';

    var DAYS = 365;
    var YEARS = [2027, 2028, 2029, 2030, 2031];

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function cadFromUsd(usd, usdPerCad) { return usd / usdPerCad; }
    function mmbbl(bblD) { return bblD * DAYS / 1e6; }
    function mmcf(mcfD) { return mcfD * DAYS / 1e3; }

    function openingShares(data) {
        return data.reported.sharesLater.sharesThousands / 1e3;
    }

    function q4Roll(data) {
        var q = data.assumptions.q4_2026;
        var shares = openingShares(data);
        var dividend = data.reported.dividend.quarterlyCad * data.reported.q3_2026.sharesThousands / 1e3;
        var buybacks = q.buybacksThroughNov3 + q.buybacksAfterNov3;
        var cash = data.reported.q3_2026.cash + q.affo - q.capex - q.abandonment - q.leasePrincipal - buybacks - dividend;
        var retired = q.buybacksAfterNov3 / q.repurchasePrice;
        return {
            cash: cash,
            debt: data.reported.q3_2026.totalDebt,
            leases: data.reported.q3_2026.leaseLiabilities,
            shares: Math.max(1, shares - retired),
            dividend: dividend,
            buybacks: buybacks,
            note: q.note
        };
    }

    function prices(data, scenario) {
        var a = data.assumptions;
        var fx = scenario.usdPerCad;
        var wti = cadFromUsd(scenario.wtiUsd, fx);
        var wcs = cadFromUsd(scenario.wtiUsd - scenario.wcsDiffUsd, fx);
        return {
            sco: cadFromUsd(scenario.wtiUsd + scenario.scoPremiumUsd, fx),
            thermal: wcs * a.bitumenFactor,
            primaryHeavy: wcs,
            pelican: wcs * a.pelicanFactor,
            lightNgl: wti * a.lightNglFactor,
            international: wti * a.internationalPriceFactor,
            gas: scenario.aecoCadGj * a.gasRealizationFactor
        };
    }

    function streamCash(volumeMm, price, transport, royaltyRate, opex) {
        var revenue = volumeMm * price;
        return {
            revenue: revenue,
            royalty: revenue * royaltyRate,
            transport: volumeMm * transport,
            opex: volumeMm * opex,
            cash: revenue * (1 - royaltyRate) - volumeMm * (transport + opex)
        };
    }

    function yearOps(data, scenario, year) {
        var a = data.assumptions;
        var v = data.baseVolumes;
        var q = data.reported.q3_2026;
        var vol = scenario.volumeFactor;
        var cost = scenario.costFactor;
        var turnaround = year === 2029 ? 0.97 : 1;
        var px = prices(data, scenario);
        var sco = v.scoBblD * vol * turnaround;
        var thermal = v.thermalBblD * vol;
        var heavy = v.primaryHeavyBblD * vol;
        var pelican = v.pelicanBblD * vol;
        var light = v.lightNglBblD * vol;
        var intl = v.internationalBblD * vol;
        var gas = v.gasMmcfD * vol;
        var streams = {
            sco: streamCash(mmbbl(sco), px.sco, a.osmuTransportCad, scenario.scoRoyalty, a.osmuOpexCad * cost),
            thermal: streamCash(mmbbl(thermal), px.thermal, q.epLiquidsTransportCad, scenario.liquidsRoyalty, q.thermalOpexCad * cost),
            primaryHeavy: streamCash(mmbbl(heavy), px.primaryHeavy, q.epLiquidsTransportCad, scenario.liquidsRoyalty, q.primaryHeavyOpexCad * cost),
            pelican: streamCash(mmbbl(pelican), px.pelican, q.epLiquidsTransportCad, scenario.liquidsRoyalty, q.pelicanOpexCad * cost),
            lightNgl: streamCash(mmbbl(light), px.lightNgl, q.epLiquidsTransportCad, scenario.liquidsRoyalty, q.lightNglOpexCad * cost),
            international: streamCash(mmbbl(intl), px.international, 0, q.internationalRoyaltyRate, a.internationalOpexCad * cost),
            gas: streamCash(mmcf(gas), px.gas, q.gasTransportCadMcf, scenario.gasRoyalty, q.gasOpexCadMcf * cost)
        };
        var segmentCash = 0;
        var royalties = 0;
        var revenue = 0;
        var transport = 0;
        var opex = 0;
        Object.keys(streams).forEach(function (k) {
            segmentCash += streams[k].cash;
            royalties += streams[k].royalty;
            revenue += streams[k].revenue;
            transport += streams[k].transport;
            opex += streams[k].opex;
        });
        var liquidsBblD = sco + thermal + heavy + pelican + light + intl;
        var boeD = liquidsBblD + gas * 1000 / 6;
        var cashBeforeTax = segmentCash + a.corporateCash - a.abandonmentCash;
        var tax = Math.max(0, cashBeforeTax * scenario.taxRate);
        var affo = cashBeforeTax - tax;
        var capex = (isNum(scenario.capexOverride) ? scenario.capexOverride : a.capex) * (scenario.capexFactor || 1);
        var sustainingCapex = capex * a.sustainingShare;
        var growthCapex = capex - sustainingCapex;
        var ufcf = affo - capex - a.leasePrincipal;
        var sustainingUfcf = affo - sustainingCapex - a.leasePrincipal;
        return {
            year: year,
            streams: streams,
            prices: px,
            scoBblD: sco,
            thermalBblD: thermal,
            conventionalBblD: heavy + pelican + light,
            internationalBblD: intl,
            gasMmcfD: gas,
            liquidsBblD: liquidsBblD,
            boeD: boeD,
            segmentCash: segmentCash,
            revenue: revenue,
            royalties: royalties,
            transport: transport,
            opex: opex,
            corporate: a.corporateCash,
            abandonment: a.abandonmentCash,
            cashBeforeTax: cashBeforeTax,
            tax: tax,
            affo: affo,
            capex: capex,
            sustainingCapex: sustainingCapex,
            growthCapex: growthCapex,
            leasePrincipal: a.leasePrincipal,
            ufcf: ufcf,
            sustainingUfcf: sustainingUfcf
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

    function capitalCost(data, price, shares) {
        var a = data.assumptions;
        var ke = a.riskFree + a.beta * a.erp;
        var debt = data.reported.q3_2026.totalDebt;
        var kd = data.reported.q3_2026.effectiveInterestRate;
        var tax = data.scenarios.base.taxRate;
        if (!isNum(price) || price <= 0) {
            return { rate: ke, kind: 'cost-of-equity', ke: ke, kd: kd, wacc: null, note: 'No eligible price, so WACC weights are unavailable and the cost of equity is used.' };
        }
        var equity = shares * price;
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
        var cash = open.cash;
        var debt = open.debt;
        var shares = open.shares;
        var repurchasePrice = isNum(opts.repurchasePrice) ? opts.repurchasePrice : scenario.repurchasePrice;
        var rows = [];
        var dividendsPerShare = 0;
        YEARS.forEach(function (year) {
            var ops = yearOps(data, scenario, year);
            var sharesStart = shares;
            var intended = data.reported.dividend.quarterlyCad * 4 * sharesStart;
            var available = cash + ops.ufcf;
            var dividend = intended > available ? Math.max(0, available) : intended;
            var netDebt = debt - cash;
            var planned = netDebt < a.netDebtTarget ? Math.max(0, available - dividend - a.minimumCash) : 0;
            var buyback = planned;
            var retired = buyback > 0 && isNum(repurchasePrice) && repurchasePrice > 0 ? buyback / repurchasePrice : 0;
            cash = available - dividend - buyback;
            var financing = 0;
            if (cash < 0) { financing = cash; debt -= cash; cash = 0; }
            shares = Math.max(1, sharesStart - retired);
            dividendsPerShare += sharesStart > 0 ? dividend / sharesStart : 0;
            ops.sharesStart = sharesStart;
            ops.dividend = dividend;
            ops.buyback = buyback;
            ops.plannedBuyback = planned;
            ops.repurchasePrice = repurchasePrice;
            ops.available = available;
            ops.financing = financing;
            ops.cash = cash;
            ops.debt = debt;
            ops.shares = shares;
            ops.dividendsPerShare = dividendsPerShare;
            rows.push(ops);
        });
        var cost = capitalCost(data, price, open.shares);
        var rate = isNum(opts.discountRate) ? opts.discountRate : cost.rate;
        var pvExplicit = rows.reduce(function (s, r) { return s + discount(r.ufcf, r.year, rate, 2027); }, 0);
        var last = rows[rows.length - 1];
        var terminalCash = last.sustainingUfcf;
        var terminalLife = a.terminalLifeYears;
        var terminal = annuityPv(terminalCash, rate, terminalLife);
        var pvTerminal = terminal / Math.pow(1 + rate, rows.length);
        var enterprise = pvExplicit + pvTerminal;
        var equity = enterprise + open.cash - debt;
        var perShare = equity / open.shares;
        function horizon(n) {
            var row = rows[n - 1];
            var remain = remainingAssetPv(rows, n - 1, rate, terminalCash, terminalLife);
            var eq = remain + row.cash - row.debt;
            var ps = eq / row.shares;
            return {
                year: row.year,
                productionBoeD: row.boeD,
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
        var q = data.reported.q3_2026;
        var liquids = q.scoBblD + q.thermalBblD + q.primaryHeavyBblD + q.pelicanBblD + q.lightNglBblD + q.internationalBblD;
        var gas = q.naGasMmcfD + q.intlGasMmcfD;
        var boe = liquids + gas * 1000 / 6;
        var opexWeight = (q.thermalBblD * q.thermalOpexCad + q.primaryHeavyBblD * q.primaryHeavyOpexCad + q.pelicanBblD * q.pelicanOpexCad + q.lightNglBblD * q.lightNglOpexCad) / (q.thermalBblD + q.primaryHeavyBblD + q.pelicanBblD + q.lightNglBblD);
        var v = data.baseVolumes;
        var conventional = v.primaryHeavyBblD + v.pelicanBblD + v.lightNglBblD;
        return {
            q3LiquidsOk: Math.abs(liquids - q.liquidsBblD) < 1,
            q3Liquids: liquids,
            q3GasOk: gas === q.totalGasMmcfD,
            q3BoeOk: Math.abs(boe - q.boeD) < 50,
            q3Boe: boe,
            naOpexOk: Math.abs(opexWeight - 12.22) < 0.05,
            naOpex: opexWeight,
            conventionalInGuidance: conventional >= data.reported.guidance2026.conventionalLiquidsBblD[0] && conventional <= data.reported.guidance2026.conventionalLiquidsBblD[1],
            gasInGuidance: v.gasMmcfD >= data.reported.guidance2026.gasMmcfD[0] && v.gasMmcfD <= data.reported.guidance2026.gasMmcfD[1],
            leasesDeductedAgain: false,
            aroDeductedAgain: false,
            reportedAffoAfterInterest: true
        };
    }

    function qualityFor(run, data, price) {
        if (!Quality || !run || !run.ok) return null;
        return Quality.run({
            bridge: {
                enterprise: run.enterprise,
                cash: run.opening.cash,
                debt: run.opening.debt,
                equity: run.equity,
                tol: 1e-6
            },
            openingCash: run.opening.cash,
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
                { name: 'Asset retirement obligation', duplicate: false }
            ],
            distribution: { buybackCashToRetainedHolder: 0, dividendsPerShare: run.horizons[5].dividendsPerShare },
            missing: isNum(price) && price > 0 ? [] : ['No eligible TSX:CNQ CAD close is loaded.'],
            sources: data.sources,
            valuationDate: data.valuationDate,
            provisional: [
                'Q4 2026 actuals are unreported.',
                'No 2027 budget is published.',
                'Share count after 3 Nov 2026 is incomplete.',
                'Sustaining versus growth capital is only partly disclosed.',
                'North West Redwater is not separately valued.',
                'Carbon cash is not isolated from production expense.',
                'Terminal life uses remaining 2P BOE and is not a company NAV.',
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
            wtiDown: shock(function (d) { d.scenarios.base.wtiUsd -= 10; }),
            wcsWider: shock(function (d) { d.scenarios.base.wcsDiffUsd += 5; }),
            gasDown: shock(function (d) { d.scenarios.base.aecoCadGj -= 0.50; }),
            discountUp: shock(function () {}, { discountRate: base.rate + 0.01 }),
            capexUp: shock(function (d) { d.scenarios.base.capexOverride = d.assumptions.capex * 1.1; }),
            buybackPrices: [55, 70, 85, price].filter(isNum).map(function (px) {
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
        if (!data || !data.reported) missing.push('Canadian Natural source data is missing.');
        if (!isNum(price) || price <= 0) missing.push('No eligible TSX:CNQ CAD close is loaded.');
        var scenarios = {};
        ['bear', 'base', 'bull'].forEach(function (id) { scenarios[id] = runScenario(data, id, price); });
        var rec = reconcile(data);
        if (!rec.q3LiquidsOk || !rec.q3GasOk || !rec.q3BoeOk) missing.push('Q3 2026 production streams do not reconcile to the reported total.');
        var dcf = Out.method('DCF', scenarios.bear.perShare, scenarios.base.perShare, scenarios.bull.perShare, 'Bear to Bull operating cash-flow DCF');
        var comps = Out.method('Comparables', null, null, null, data.compsNote);
        var nav = Out.method('Asset NAV', null, null, null, data.navNote);
        var packed = Out.pack({
            companyId: 'CNQ',
            currency: 'CAD',
            status: scenarios.base.ok ? 'full-model' : 'unavailable',
            price: isNum(price) ? { value: price, currency: 'CAD' } : null,
            methods: { dcf: dcf, comps: comps, nav: nav },
            scenarios: scenarios,
            drivers: [
                'SCO and WCS differentials on mining and thermal volumes',
                'Conventional crude, NGL and AECO gas netbacks, which are not equal to SCO',
                'Sustaining capital, royalties and the post-target buyback policy'
            ],
            downside: 'A wider WCS discount, weaker SCO pricing and a Horizon-style operating miss are the main modelled downside.',
            missing: missing
        });
        packed.reconcile = rec;
        packed.quality = qualityFor(scenarios.base, data, price);
        packed.sensitivities = data && data.scenarios ? sensitivities(data, price) : null;
        packed.provisional = true;
        packed.confidence = {
            label: 'Provisional',
            note: 'No 2027 budget, incomplete post-November share count, unvalued midstream and reserve-life terminal value remain unresolved.'
        };
        packed.comparison = Out.snapshot ? Out.snapshot({
            companyId: 'CNQ',
            name: 'Canadian Natural Resources Limited',
            currency: 'CAD',
            price: isNum(price) ? { value: price, date: null, currency: 'CAD' } : null,
            present: { bear: scenarios.bear.perShare, base: scenarios.base.perShare, bull: scenarios.bull.perShare },
            returns: {
                1: horizonReturns(scenarios, 1),
                3: horizonReturns(scenarios, 3),
                5: horizonReturns(scenarios, 5)
            },
            exposures: ['WTI', 'WCS differential', 'SCO premium', 'AECO'],
            assumptions: packed.drivers,
            downside: packed.downside,
            confidence: packed.confidence,
            gaps: packed.quality ? packed.quality.provisionalReasons : missing
        }) : null;
        return packed;
    }

    function horizonReturns(scenarios, n) {
        var out = {};
        ['bear', 'base', 'bull'].forEach(function (id) {
            var r = scenarios[id].horizons[n].returns;
            out[id] = { total: r.total, annualized: r.annualized, perShare: scenarios[id].horizons[n].perShare };
        });
        return out;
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
        prices: prices,
        YEARS: YEARS
    };
});
