/* Traceable DCF schedules built from the same engines that produce the valuations. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunDcfSchedule = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function near(a, b, tol) { return isNum(a) && isNum(b) && Math.abs(a - b) <= (tol == null ? 1e-6 : tol); }

    function yearGroups(rows) {
        var out = [];
        (rows || []).forEach(function (r) {
            var y = String(r.key || r.year).slice(0, 4);
            var last = out[out.length - 1];
            if (last && last.year === y) last.parts.push(r);
            else out.push({ year: y, parts: [r] });
        });
        return out;
    }

    function sum(parts, fn) {
        return parts.reduce(function (s, p) { return s + (fn(p) || 0); }, 0);
    }

    function tenaz(result) {
        if (!result || !result.forecast || !result.dcf || !result.bridge) {
            return { ok: false, reason: 'Tenaz forecast or bridge is missing.' };
        }
        var detailByKey = {};
        (result.dcf.detail || []).forEach(function (d) { detailByKey[d.key] = d; });
        var groups = yearGroups(result.forecast.rows.filter(function (r) { return !r.beforeValuation; }));
        var years = groups.map(function (g) {
            var included = sum(g.parts, function (r) { return detailByKey[r.key] ? detailByKey[r.key].included : 0; });
            var pv = sum(g.parts, function (r) { return detailByKey[r.key] ? detailByKey[r.key].pv : 0; });
            return {
                year: g.year,
                sales: sum(g.parts, function (r) { return r.sales; }),
                royalties: sum(g.parts, function (r) { return r.royalties; }),
                opex: sum(g.parts, function (r) { return r.opex; }),
                transport: sum(g.parts, function (r) { return r.transport; }),
                ga: sum(g.parts, function (r) { return r.ga; }),
                ebitda: sum(g.parts, function (r) { return r.ebitda; }),
                hedge: sum(g.parts, function (r) { return r.hedge; }),
                taxDep: sum(g.parts, function (r) { return r.taxDep; }),
                cashTax: sum(g.parts, function (r) { return r.cashTax; }),
                capex: sum(g.parts, function (r) { return r.capex; }),
                wcChange: sum(g.parts, function (r) { return r.wcChange; }),
                abandonment: sum(g.parts, function (r) { return r.abandonment; }),
                earnout: sum(g.parts, function (r) { return r.contingentPayment; }),
                ufcf: sum(g.parts, function (r) { return r.ufcf; }),
                included: included,
                discountFactor: included ? pv / included : null,
                pv: pv
            };
        });
        var pvExplicit = years.reduce(function (s, y) { return s + y.pv; }, 0);
        var applied = (result.bridge.lines || []).reduce(function (s, l) { return s + (l.applied || 0); }, 0);
        var equity = result.bridge.enterpriseValue + applied;
        var shares = result.bridge.dilutedShares;
        return {
            ok: true,
            companyId: 'TNZ',
            currency: 'CAD',
            unit: 'C$ thousands',
            shareUnit: 'thousands',
            note: 'Tenaz is a production forecast through remaining reserves. It has no separate terminal annuity. Tax depreciation is used in the cash-tax calculation and is not added back. Accounting EBIT and NOPAT are not model lines.',
            lines: [
                { key: 'sales', label: 'Sales' },
                { key: 'royalties', label: 'Royalties' },
                { key: 'opex', label: 'Operating expense' },
                { key: 'transport', label: 'Transportation' },
                { key: 'ga', label: 'G&A' },
                { key: 'ebitda', label: 'EBITDA' },
                { key: 'hedge', label: 'Hedge settlements' },
                { key: 'taxDep', label: 'Tax depreciation' },
                { key: 'cashTax', label: 'Cash tax' },
                { key: 'capex', label: 'Capital expenditures' },
                { key: 'wcChange', label: 'Working capital change' },
                { key: 'abandonment', label: 'Abandonment' },
                { key: 'earnout', label: 'TEN earn-out' },
                { key: 'ufcf', label: 'Unlevered free cash flow' },
                { key: 'included', label: 'UFCF included after the valuation date' },
                { key: 'discountFactor', label: 'Implied annual discount factor', digits: 4 },
                { key: 'pv', label: 'Present value of included UFCF' }
            ],
            years: years,
            bridge: {
                pvExplicit: pvExplicit,
                terminal: null,
                pvTerminal: null,
                terminalShare: null,
                enterprise: result.bridge.enterpriseValue,
                adjustments: result.bridge.lines || [],
                equity: result.bridge.commonEquity,
                residualEquity: result.bridge.equityValue,
                shares: shares,
                perShare: result.bridge.commonPerShare,
                presentNote: 'Present intrinsic value is the Base or selected-case DCF. Future horizon values are separate growth estimates.'
            },
            reconcile: {
                ufcfOk: years.every(function (y) {
                    return near(y.ufcf, y.ebitda + y.hedge - y.cashTax - y.capex - y.wcChange - y.abandonment - y.earnout, 1e-4);
                }),
                pvOk: near(pvExplicit, result.dcf.enterpriseValue, 1e-4),
                bridgeOk: near(equity, result.bridge.equityValue, 1e-4) && near(result.bridge.commonPerShare, shares ? result.bridge.commonEquity / shares : null, 1e-9)
            }
        };
    }

    function annualCash(run, discountYear) {
        return (run.rows || []).map(function (r) {
            var t = r.year - discountYear + 0.5;
            var df = 1 / Math.pow(1 + run.rate, t);
            return { row: r, t: t, df: df, pv: r.ufcf * df };
        });
    }

    function suncor(run) {
        if (!run || !run.ok) return { ok: false, reason: 'Suncor scenario is missing.' };
        var built = annualCash(run, 2027);
        var years = built.map(function (x) {
            var r = x.row;
            return {
                year: String(r.year),
                oilSandsRevenue: r.oilSandsRevenue,
                royalties: r.royalties,
                oilSandsOpex: r.oilSandsOpex,
                oilSandsCash: r.oilSandsCash,
                epCash: r.epCash,
                rmGross: r.rmGross,
                rmOpex: r.rmOpex,
                rmCash: r.rmCash,
                corporate: r.corporate,
                decommissioning: r.decommissioning,
                cashBeforeTax: r.cashBeforeTax,
                tax: r.tax,
                affo: r.affo,
                capex: r.capex,
                leasePrincipal: r.leasePrincipal,
                ufcf: r.ufcf,
                discountFactor: x.df,
                pv: x.pv
            };
        });
        var pvExplicit = years.reduce(function (s, y) { return s + y.pv; }, 0);
        var cash = run.opening.cash + 1200;
        return {
            ok: true,
            companyId: 'SU',
            currency: 'CAD',
            unit: 'C$ millions',
            shareUnit: 'millions',
            note: 'Suncor cash flow is built from Oil Sands revenue, an E&P netback and refining capture. Accounting depreciation, EBIT and NOPAT are not model lines. Unlevered tax equals levered cash tax plus interest times the tax rate.',
            lines: [
                { key: 'oilSandsRevenue', label: 'Oil Sands revenue' },
                { key: 'royalties', label: 'Oil Sands royalties' },
                { key: 'oilSandsOpex', label: 'Oil Sands operating and transport costs' },
                { key: 'oilSandsCash', label: 'Oil Sands cash' },
                { key: 'epCash', label: 'E&P cash after netback' },
                { key: 'rmGross', label: 'Refining capture' },
                { key: 'rmOpex', label: 'Refining operating costs' },
                { key: 'rmCash', label: 'Refining cash' },
                { key: 'corporate', label: 'Corporate cash' },
                { key: 'decommissioning', label: 'Decommissioning cash' },
                { key: 'cashBeforeTax', label: 'Cash before tax' },
                { key: 'tax', label: 'Unlevered cash tax' },
                { key: 'affo', label: 'Unlevered cash earnings' },
                { key: 'capex', label: 'Capital expenditures' },
                { key: 'leasePrincipal', label: 'Lease principal' },
                { key: 'ufcf', label: 'Unlevered free cash flow' },
                { key: 'discountFactor', label: 'Discount factor', digits: 4 },
                { key: 'pv', label: 'Present value of UFCF' }
            ],
            years: years,
            bridge: {
                pvExplicit: run.pvExplicit,
                terminal: run.terminal,
                pvTerminal: run.pvTerminal,
                terminalShare: run.enterprise ? run.pvTerminal / run.enterprise : null,
                enterprise: run.enterprise,
                cash: cash,
                debt: run.opening.debt,
                adjustments: [
                    { label: 'Cash after Q4 stub and offshore proceeds', amount: cash, note: 'Q4 stub cash plus C$1.2 billion offshore proceeds, added once.' },
                    { label: 'Total debt', amount: -run.opening.debt, note: 'Debt is subtracted once. Interest stays out of unlevered cash flow.' },
                    { label: 'Lease liability', amount: 0, note: 'Not deducted. Lease principal is already in UFCF.' },
                    { label: 'Decommissioning provision', amount: 0, note: 'Not deducted. Settlements are already in cash flow.' }
                ],
                equity: run.equity,
                shares: run.shares,
                perShare: run.perShare,
                presentNote: 'Present intrinsic value uses opening shares after the Q4 stub. Horizon values after buybacks are future estimates.'
            },
            reconcile: {
                ufcfOk: years.every(function (y) { return near(y.ufcf, y.affo - y.capex - y.leasePrincipal, 1e-6); }),
                pvOk: near(pvExplicit, run.pvExplicit, 1e-4) && near(run.pvExplicit + run.pvTerminal, run.enterprise, 1e-4),
                bridgeOk: near(run.enterprise + cash - run.opening.debt, run.equity, 1e-6) && near(run.equity / run.shares, run.perShare, 1e-9)
            }
        };
    }

    function cnq(run) {
        if (!run || !run.ok) return { ok: false, reason: 'Canadian Natural scenario is missing.' };
        var built = annualCash(run, 2027);
        var years = built.map(function (x) {
            var r = x.row;
            return {
                year: String(r.year),
                revenue: r.revenue,
                royalties: r.royalties,
                transport: r.transport,
                opex: r.opex,
                segmentCash: r.segmentCash,
                corporate: r.corporate,
                abandonment: r.abandonment,
                cashBeforeTax: r.cashBeforeTax,
                tax: r.tax,
                affo: r.affo,
                capex: r.capex,
                leasePrincipal: r.leasePrincipal,
                ufcf: r.ufcf,
                discountFactor: x.df,
                pv: x.pv
            };
        });
        var pvExplicit = years.reduce(function (s, y) { return s + y.pv; }, 0);
        return {
            ok: true,
            companyId: 'CNQ',
            currency: 'CAD',
            unit: 'C$ millions',
            shareUnit: 'millions',
            note: 'Canadian Natural cash flow is built from product volumes, realized prices, royalties, transport and operating costs. Accounting depreciation, EBIT and NOPAT are not model lines. Carbon compliance is treated as already inside operating costs.',
            lines: [
                { key: 'revenue', label: 'Product revenue' },
                { key: 'royalties', label: 'Royalties' },
                { key: 'transport', label: 'Transportation' },
                { key: 'opex', label: 'Operating costs' },
                { key: 'segmentCash', label: 'Product cash after royalties and costs' },
                { key: 'corporate', label: 'Corporate cash' },
                { key: 'abandonment', label: 'Abandonment cash' },
                { key: 'cashBeforeTax', label: 'Cash before tax' },
                { key: 'tax', label: 'Cash tax' },
                { key: 'affo', label: 'Unlevered cash earnings' },
                { key: 'capex', label: 'Capital expenditures' },
                { key: 'leasePrincipal', label: 'Lease principal' },
                { key: 'ufcf', label: 'Unlevered free cash flow' },
                { key: 'discountFactor', label: 'Discount factor', digits: 4 },
                { key: 'pv', label: 'Present value of UFCF' }
            ],
            years: years,
            bridge: {
                pvExplicit: run.pvExplicit,
                terminal: run.terminal,
                pvTerminal: run.pvTerminal,
                terminalShare: run.enterprise ? run.pvTerminal / run.enterprise : null,
                enterprise: run.enterprise,
                cash: run.opening.cash,
                debt: run.opening.debt,
                adjustments: [
                    { label: 'Cash after Q4 stub', amount: run.opening.cash, note: 'Opening cash after the labelled Q4 2026 stub.' },
                    { label: 'Total debt', amount: -run.opening.debt, note: 'Debt is subtracted once. Interest stays out of unlevered cash flow.' },
                    { label: 'Lease liability', amount: 0, note: 'Not deducted. Lease principal is already in UFCF.' },
                    { label: 'Asset retirement obligation', amount: 0, note: 'Not deducted. Abandonment cash is already in the forecast.' }
                ],
                equity: run.equity,
                shares: run.shares,
                perShare: run.perShare,
                presentNote: 'Present intrinsic value uses opening shares after the Q4 stub. Horizon values after buybacks are future estimates.'
            },
            reconcile: {
                ufcfOk: years.every(function (y) { return near(y.ufcf, y.affo - y.capex - y.leasePrincipal, 1e-6); }),
                pvOk: near(pvExplicit, run.pvExplicit, 1e-4) && near(run.pvExplicit + run.pvTerminal, run.enterprise, 1e-4),
                bridgeOk: near(run.enterprise + run.opening.cash - run.opening.debt, run.equity, 1e-6) && near(run.equity / run.shares, run.perShare, 1e-9)
            }
        };
    }

    function cve(run) {
        if (!run || !run.ok) return { ok: false, reason: 'Cenovus scenario is missing.' };
        var built = annualCash(run, 2027);
        var years = built.map(function (x) {
            var r = x.row;
            return {
                year: String(r.year),
                oilSandsRevenue: r.oilSandsRevenue,
                royalties: r.royalties,
                oilSandsCash: r.oilSandsCash,
                conventionalCash: r.conventionalCash,
                offshoreCash: r.offshoreCash,
                refiningCash: r.refiningCash,
                synergies: r.synergies,
                corporate: r.corporate,
                abandonment: r.abandonment,
                workingCapital: r.workingCapital,
                cashBeforeTax: r.cashBeforeTax,
                tax: r.tax,
                affo: r.affo,
                capex: r.capex,
                leasePrincipal: r.leasePrincipal,
                ufcf: r.ufcf,
                discountFactor: x.df,
                pv: x.pv
            };
        });
        var pvExplicit = years.reduce(function (s, y) { return s + y.pv; }, 0);
        return {
            ok: true,
            companyId: 'CVE',
            currency: 'CAD',
            unit: 'C$ millions',
            shareUnit: 'millions',
            note: 'Cenovus cash flow is built from oil-sands netbacks, conventional and offshore cash, and refining margins after operating costs. Accounting depreciation, EBIT and NOPAT are not model lines. MEG volumes are already in the Q3 2026 base. Athabasca cash and notes are applied once in the opening bridge.',
            lines: [
                { key: 'oilSandsRevenue', label: 'Oil Sands revenue' },
                { key: 'royalties', label: 'Oil Sands royalties' },
                { key: 'oilSandsCash', label: 'Oil Sands cash' },
                { key: 'conventionalCash', label: 'Conventional cash' },
                { key: 'offshoreCash', label: 'Offshore cash' },
                { key: 'refiningCash', label: 'Refining cash' },
                { key: 'synergies', label: 'Athabasca synergies' },
                { key: 'corporate', label: 'Corporate cash' },
                { key: 'abandonment', label: 'Decommissioning cash' },
                { key: 'workingCapital', label: 'Working capital use' },
                { key: 'cashBeforeTax', label: 'Cash before tax' },
                { key: 'tax', label: 'Cash tax' },
                { key: 'affo', label: 'Unlevered cash earnings' },
                { key: 'capex', label: 'Capital expenditures' },
                { key: 'leasePrincipal', label: 'Lease principal' },
                { key: 'ufcf', label: 'Unlevered free cash flow' },
                { key: 'discountFactor', label: 'Discount factor', digits: 4 },
                { key: 'pv', label: 'Present value of UFCF' }
            ],
            years: years,
            bridge: {
                pvExplicit: run.pvExplicit,
                terminal: run.terminal,
                pvTerminal: run.pvTerminal,
                terminalShare: run.enterprise ? run.pvTerminal / run.enterprise : null,
                enterprise: run.enterprise,
                cash: run.opening.cash,
                debt: run.opening.debt,
                adjustments: [
                    { label: 'Cash after Q4 stub and Athabasca close', amount: run.opening.cash, note: 'Estimated Q4 roll plus Athabasca cash of C$4.3 billion and C$200 million note redemption, applied once.' },
                    { label: 'Total debt', amount: -run.opening.debt, note: 'Debt is subtracted once. Interest stays out of unlevered cash flow. MEG cash is not deducted again.' },
                    { label: 'Lease liability', amount: 0, note: 'Not deducted. Lease principal is already in UFCF.' },
                    { label: 'Decommissioning provision', amount: 0, note: 'Not deducted. Settlements are already in cash flow.' }
                ],
                equity: run.equity,
                shares: run.shares,
                perShare: run.perShare,
                presentNote: 'Present intrinsic value uses listed shares after the Athabasca close. Horizon values after buybacks are future estimates.'
            },
            reconcile: {
                ufcfOk: years.every(function (y) { return near(y.ufcf, y.affo - y.capex - y.leasePrincipal, 1e-6); }),
                pvOk: near(pvExplicit, run.pvExplicit, 1e-4) && near(run.pvExplicit + run.pvTerminal, run.enterprise, 1e-4),
                bridgeOk: near(run.enterprise + run.opening.cash - run.opening.debt, run.equity, 1e-6) && near(run.equity / run.shares, run.perShare, 1e-9)
            }
        };
    }

    return { tenaz: tenaz, suncor: suncor, cnq: cnq, cve: cve };
});
