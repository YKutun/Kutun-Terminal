/* Reusable valuation checks. They do not change a company model. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunValuationQuality = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function near(a, b, tol) { return isNum(a) && isNum(b) && Math.abs(a - b) <= (tol == null ? 1 : tol); }

    function check(id, ok, detail, kind) {
        return { id: id, ok: !!ok, detail: detail || '', kind: kind || (ok ? 'pass' : 'error') };
    }

    function enterpriseToEquity(row) {
        var rebuilt = row.enterprise + (row.cash || 0) - (row.debt || 0) + (row.other || 0);
        return check('enterprise-to-equity', near(rebuilt, row.equity, row.tol || 1),
            'Equity should equal enterprise value plus cash minus debt and other bridge items.');
    }

    function cashRoll(rows, openingCash, tol) {
        var cash = openingCash;
        var bad = [];
        (rows || []).forEach(function (row) {
            var flow = isNum(row.cashFlow) ? row.cashFlow : row.ufcf;
            var expected = cash + flow - (row.dividend || 0) - (row.buyback || 0) - (row.financing || 0);
            if (expected < 0) expected = 0;
            if (row.cash < -1 || !near(row.cash, expected, tol || 1)) bad.push(String(row.year || ''));
            cash = row.cash;
        });
        return check('cash-roll', bad.length === 0, bad.length ? 'Cash roll fails in ' + bad.join(', ') + '.' : 'Cash rolls forward from cash flow, dividends and buybacks.');
    }

    function shareRoll(rows, tol) {
        var bad = [];
        (rows || []).forEach(function (row) {
            if (!isNum(row.repurchasePrice) || row.repurchasePrice <= 0) {
                if ((row.buyback || 0) > 1) bad.push(String(row.year) + ' missing price');
                return;
            }
            var expected = row.sharesStart - (row.buyback || 0) / row.repurchasePrice;
            if (!near(row.shares, expected, tol || 0.05)) bad.push(String(row.year));
        });
        return check('share-roll', bad.length === 0, bad.length ? 'Share roll fails in ' + bad.join(', ') + '.' : 'Shares fall only by buyback spending divided by the repurchase price.');
    }

    function dividendFunding(rows) {
        var bad = (rows || []).filter(function (row) {
            return (row.dividend || 0) > (row.available || 0) + 1;
        }).map(function (row) { return String(row.year); });
        return check('dividend-funding', bad.length === 0, bad.length ? 'Dividend exceeds available cash in ' + bad.join(', ') + '.' : 'Dividends are limited to cash plus cash flow.');
    }

    function discountConsistency(row) {
        var ok = false;
        if (row.unlevered === true && row.rateKind === 'wacc' && isNum(row.rate) && row.rate > 0 && row.rate < 0.25) ok = true;
        if (row.unlevered === true && row.rateKind === 'hurdle' && isNum(row.rate) && row.rate > 0) ok = true;
        if (row.unlevered === false && row.rateKind === 'cost-of-equity' && isNum(row.rate)) ok = true;
        return check('discount-consistency', ok, row.note || 'Unlevered cash flow uses WACC or a labelled hurdle. Levered cash flow uses the cost of equity.');
    }

    function terminalContribution(pvTerminal, enterprise) {
        if (!isNum(pvTerminal) || !isNum(enterprise) || enterprise === 0) {
            return check('terminal-contribution', false, 'Terminal value or enterprise value is missing.');
        }
        var share = pvTerminal / enterprise;
        return check('terminal-contribution', isFinite(share), 'Terminal value is ' + Math.round(share * 1000) / 10 + '% of enterprise value.', share > 0.7 ? 'assumption' : 'pass');
    }

    function duplicateLiabilities(flags) {
        var hits = (flags || []).filter(function (f) { return f.duplicate; });
        return check('no-duplicate-liabilities', hits.length === 0, hits.length ? hits.map(function (f) { return f.name; }).join(', ') + ' counted twice.' : 'Liabilities already in the forecast are not deducted again.');
    }

    function distributionOnce(row) {
        var buybackCashToHolder = row.buybackCashToRetainedHolder || 0;
        return check('no-double-distribution', buybackCashToHolder === 0,
            'A shareholder who keeps their shares receives dividends only. Buybacks change the share count.');
    }

    function missingAndStale(missing, sources, valuationDate) {
        var stale = (sources || []).filter(function (s) {
            return s.stale;
        });
        var missingList = missing || [];
        return check('missing-and-stale', missingList.length === 0 && stale.length === 0,
            (missingList.length ? missingList.join(' ') : 'Required inputs are present.') + (stale.length ? ' Stale: ' + stale.map(function (s) { return s.id; }).join(', ') + '.' : '') + (valuationDate ? ' Valuation date ' + valuationDate + '.' : ''));
    }

    function run(spec) {
        spec = spec || {};
        var checks = [];
        if (spec.bridge) checks.push(enterpriseToEquity(spec.bridge));
        if (spec.cashRows) checks.push(cashRoll(spec.cashRows, spec.openingCash, spec.tol));
        if (spec.shareRows) checks.push(shareRoll(spec.shareRows, spec.shareTol));
        if (spec.dividendRows) checks.push(dividendFunding(spec.dividendRows));
        if (spec.discount) checks.push(discountConsistency(spec.discount));
        if (spec.terminal) checks.push(terminalContribution(spec.terminal.pv, spec.terminal.enterprise));
        if (spec.liabilities) checks.push(duplicateLiabilities(spec.liabilities));
        if (spec.distribution) checks.push(distributionOnce(spec.distribution));
        if (spec.missing || spec.sources) checks.push(missingAndStale(spec.missing || [], spec.sources, spec.valuationDate));
        var failed = checks.filter(function (c) { return !c.ok; });
        return {
            checks: checks,
            ok: failed.length === 0,
            failed: failed,
            provisional: !!(spec.provisional && spec.provisional.length),
            provisionalReasons: spec.provisional || []
        };
    }

    return {
        run: run,
        enterpriseToEquity: enterpriseToEquity,
        cashRoll: cashRoll,
        shareRoll: shareRoll,
        dividendFunding: dividendFunding,
        discountConsistency: discountConsistency,
        terminalContribution: terminalContribution,
        duplicateLiabilities: duplicateLiabilities,
        distributionOnce: distributionOnce,
        missingAndStale: missingAndStale
    };
});
