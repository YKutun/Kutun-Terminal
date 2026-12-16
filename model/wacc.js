/* Tenaz WACC worksheet. Filed inputs are dated. A missing beta keeps the result provisional. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunWacc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var FILED = {
        valuationDate: '2026-12-15',
        cashFlowCurrency: 'CAD',
        riskFree: {
            value: 0.0356,
            date: '2026-12-15',
            label: 'Government of Canada 10-year benchmark bond yield',
            url: 'https://www.bankofcanada.ca/rates/interest-rates/canadian-bonds/'
        },
        erp: {
            value: 0.0423,
            countryPremium: 0,
            date: '2026-01-05',
            label: 'Damodaran total equity risk premium for Canada (Aaa, country premium zero)',
            url: 'https://pages.stern.nyu.edu/adamodar/New_Home_Page/datafile/ctryprem.html',
            limitation: 'January 2026 update. It is not an implied premium computed on the 15 Dec 2026 valuation date.'
        },
        betaAssumptionRange: [0.8, 1.2],
        borrowingCoupon: {
            value: 0.12,
            date: '2026-09-30',
            label: 'Coupon on the 12% notes',
            limitation: 'A coupon is not a current yield to maturity. No note price is filed, so the market borrowing cost is a proxy.'
        },
        statutoryTax: 0.258,
        userHurdle: { savedModel: 0.12, proposedLow: 0.095, proposedHigh: 0.102 },
        reserveEvaluatorRate: 0.10
    };

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function costOfEquity(rf, beta, erp, extra) {
        return rf + beta * erp + (extra || 0);
    }

    function capitalWeights(equityValue, debtValue) {
        if (!isNum(equityValue) || !isNum(debtValue) || equityValue < 0 || debtValue < 0) {
            return { ok: false, reason: 'equity and debt market values must be non-negative numbers' };
        }
        var total = equityValue + debtValue;
        if (!(total > 0)) return { ok: false, reason: 'equity plus debt is zero' };
        return { ok: true, equity: equityValue / total, debt: debtValue / total, total: total };
    }

    function wacc(costEquity, costDebt, taxShield, equityWeight) {
        var debtWeight = 1 - equityWeight;
        return costEquity * equityWeight + costDebt * (1 - taxShield) * debtWeight;
    }

    function point(beta, taxShield, weights, extra, rf, erp, kd) {
        var ke = costOfEquity(rf, beta, erp, extra);
        if (!weights || !weights.ok) {
            return { costOfEquity: ke, wacc: null, reason: weights ? weights.reason : 'weights missing' };
        }
        return {
            beta: beta,
            taxShield: taxShield,
            costOfEquity: ke,
            wacc: wacc(ke, kd, taxShield, weights.equity),
            equityWeight: weights.equity,
            debtWeight: weights.debt
        };
    }

    function estimate(overrides) {
        var o = overrides || {};
        var rf = isNum(o.riskFree) ? o.riskFree : FILED.riskFree.value;
        var erp = isNum(o.erp) ? o.erp : FILED.erp.value;
        var extra = isNum(o.extraPremium) ? o.extraPremium : 0;
        var kd = isNum(o.costOfDebt) ? o.costOfDebt : FILED.borrowingCoupon.value;
        var tax = isNum(o.taxShield) ? o.taxShield : 0;
        var weights = capitalWeights(o.equityValue, o.debtValue);
        var gaps = [];
        if (!isNum(o.beta)) gaps.push('Equity beta is not estimated. No regression sample, period, or peer beta is on file.');
        if (!weights.ok) gaps.push('Market-value weights are missing. ' + weights.reason + '.');
        if (tax === 0) gaps.push('The tax shield is set to zero while loss pools absorb cash tax. The 25.8% statutory rate is shown only as a sensitivity.');
        if (!isNum(o.costOfDebt)) gaps.push('Borrowing cost uses the 12% coupon, not a traded yield.');
        gaps.push('The equity risk premium is the January 2026 Damodaran figure, not a premium observed on the valuation date.');
        if (extra === 0) gaps.push('No size or company-specific premium is added. Zero means omitted.');

        var betas = isNum(o.beta) ? [o.beta] : FILED.betaAssumptionRange.slice();
        var taxes = [tax];
        if (!isNum(o.taxShield)) taxes.push(FILED.statutoryTax);
        var rows = [];
        betas.forEach(function (b) {
            taxes.forEach(function (t) {
                rows.push(point(b, t, weights, extra, rf, erp, kd));
            });
        });
        var waccs = rows.map(function (r) { return r.wacc; }).filter(isNum);
        var kes = rows.map(function (r) { return r.costOfEquity; }).filter(isNum);
        var accurate = gaps.length === 0 && isNum(o.beta) && weights.ok && isNum(o.costOfDebt) && o.costOfDebtIsYield === true;
        return {
            status: accurate ? 'calculated' : 'provisional',
            accurate: accurate,
            label: accurate ? 'Calculated WACC' : 'Provisional range, not an accurate WACC',
            currency: FILED.cashFlowCurrency,
            valuationDate: FILED.valuationDate,
            formulas: {
                costOfEquity: 'risk-free + beta × equity risk premium + extra premium',
                wacc: 'cost of equity × equity weight + cost of debt × (1 − tax shield) × debt weight'
            },
            inputs: { riskFree: rf, erp: erp, extraPremium: extra, costOfDebt: kd, taxShield: tax, beta: isNum(o.beta) ? o.beta : null },
            weights: weights.ok ? weights : null,
            gaps: gaps,
            rows: rows,
            costOfEquityRange: kes.length ? [Math.min.apply(null, kes), Math.max.apply(null, kes)] : null,
            waccRange: waccs.length ? [Math.min.apply(null, waccs), Math.max.apply(null, waccs)] : null,
            userHurdle: FILED.userHurdle,
            reserveEvaluatorRate: FILED.reserveEvaluatorRate,
            filed: FILED
        };
    }

    function compareToProposal(result) {
        var band = FILED.userHurdle;
        var range = result.waccRange;
        if (!range) return { overlapsProposal: null, note: 'No WACC range until weights are supplied.' };
        var overlaps = range[0] <= band.proposedHigh && range[1] >= band.proposedLow;
        return {
            overlapsProposal: overlaps,
            note: 'The user proposed 9.5%–10.2%. The saved model uses 12%. The reserve evaluator column is 10%. None of those is this worksheet unless the calculated range lands on it.'
        };
    }

    return {
        FILED: FILED,
        costOfEquity: costOfEquity,
        capitalWeights: capitalWeights,
        wacc: wacc,
        estimate: estimate,
        compareToProposal: compareToProposal
    };
});
