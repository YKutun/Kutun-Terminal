/* Defined-risk options research math. Uses only stored timestamped quotes. Never invents prices, IV or delta. No execution. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunOptionsResearch = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function quoteAgeHours(quoteTime, asOf) {
        var t = Date.parse(quoteTime);
        var now = Date.parse(asOf);
        if (!isFinite(t) || !isFinite(now)) return null;
        return (now - t) / 36e5;
    }

    function usable(doc, asOf) {
        if (!doc) return { ok: false, reason: 'Options quote file is missing.' };
        if (doc.quoteStatus !== 'available') return { ok: false, reason: doc.reason || 'Options quotes are unavailable.' };
        if (!doc.quoteTime) return { ok: false, reason: 'Quotes have no timestamp.' };
        var age = quoteAgeHours(doc.quoteTime, asOf || new Date().toISOString());
        if (age == null) return { ok: false, reason: 'Quote timestamp could not be read.' };
        if (age < 0) return { ok: false, reason: 'Quote timestamp is in the future.' };
        if (age > (doc.maxAgeHours || 24)) return { ok: false, reason: 'Quotes are stale. Fresh timestamped bid and ask quotes are required.' };
        var bad = (doc.contracts || []).some(function (c) {
            return !isNum(c.bid) || !isNum(c.ask) || c.ask < c.bid || c.multiplier !== 100 || c.adjusted;
        });
        if (bad) return { ok: false, reason: 'One or more contracts lack a usable bid/ask, multiplier or standard adjustment flag.' };
        if (!(doc.contracts || []).length) return { ok: false, reason: 'No contracts are stored.' };
        return { ok: true, ageHours: age };
    }

    function find(doc, underlying, kind, expiry, strike) {
        return (doc.contracts || []).filter(function (c) {
            return c.underlying === underlying && c.kind === kind && c.expiry === expiry && c.strike === strike;
        })[0] || null;
    }

    function mid(c) { return (c.bid + c.ask) / 2; }

    function sharePayoff(spot, price) { return price - spot; }

    function longCall(contract, spot) {
        var debit = contract.ask;
        var intrinsic = Math.max(0, spot - contract.strike);
        return {
            kind: 'long-call',
            initialCapital: debit * contract.multiplier,
            maxLoss: debit * contract.multiplier,
            maxProfit: null,
            breakeven: contract.strike + debit,
            bidAskCost: (contract.ask - contract.bid) * contract.multiplier,
            payoff: (intrinsic - debit) * contract.multiplier,
            assignment: 'Exercise or assignment delivers 100 shares per contract at the strike. American style can be exercised before expiry.',
            settlement: 'Physical settlement. The buyer must be able to pay strike times 100.'
        };
    }

    function bullCallSpread(longC, shortC, spot) {
        var debit = longC.ask - shortC.bid;
        var width = shortC.strike - longC.strike;
        var intrinsic = Math.max(0, Math.min(spot, shortC.strike) - longC.strike);
        return {
            kind: 'bull-call-spread',
            initialCapital: debit * longC.multiplier,
            maxLoss: debit * longC.multiplier,
            maxProfit: (width - debit) * longC.multiplier,
            breakeven: longC.strike + debit,
            bidAskCost: ((longC.ask - longC.bid) + (shortC.ask - shortC.bid)) * longC.multiplier,
            payoff: (intrinsic - debit) * longC.multiplier,
            assignment: 'The short call can be assigned. The long call is the cover. This is defined-risk and is not a naked short.',
            settlement: 'Physical settlement on either leg if exercised or assigned.'
        };
    }

    function cashSecuredPut(contract, spot) {
        var credit = contract.bid;
        var cash = contract.strike * contract.multiplier;
        var intrinsic = Math.max(0, contract.strike - spot);
        return {
            kind: 'cash-secured-put',
            initialCapital: cash,
            maxLoss: cash - credit * contract.multiplier,
            maxProfit: credit * contract.multiplier,
            breakeven: contract.strike - credit,
            bidAskCost: (contract.ask - contract.bid) * contract.multiplier,
            payoff: (credit - intrinsic) * contract.multiplier,
            assignment: 'Assignment buys 100 shares per contract at the strike. Cash equal to strike times 100 must already be reserved. No margin loan is used.',
            settlement: 'Physical settlement. Naked put selling is not enabled.'
        };
    }

    function sharesPosition(price, contracts) {
        var n = (contracts || 1) * 100;
        return {
            kind: 'shares',
            initialCapital: price * n,
            maxLoss: price * n,
            maxProfit: null,
            breakeven: price,
            bidAskCost: 0,
            assignment: 'Share ownership has no option assignment.',
            settlement: 'Cash purchase of shares. No margin loan.'
        };
    }

    function payoffAt(structure, spot) {
        if (structure.kind === 'shares') return (spot - structure.breakeven) * 100;
        if (structure.kind === 'long-call') return (Math.max(0, spot - (structure.breakeven - structure.maxLoss / 100)) - structure.maxLoss / 100) * 100;
        return structure._payoffFn ? structure._payoffFn(spot) : null;
    }

    function buildStructure(doc, spec, spot) {
        if (spec.kind === 'shares') {
            var sh = sharesPosition(spot, 1);
            sh.payoffs = spec.spots.map(function (px) { return { spot: px, payoff: (px - spot) * 100 }; });
            sh.leverage = 1;
            sh.delta = 100;
            return sh;
        }
        if (spec.kind === 'long-call') {
            var call = find(doc, spec.underlying, 'call', spec.expiry, spec.strike);
            if (!call) return { ok: false, reason: 'Required call quote is missing.' };
            var lc = longCall(call, spot);
            lc.ok = true;
            lc.payoffs = spec.spots.map(function (px) { return { spot: px, payoff: (Math.max(0, px - call.strike) - call.ask) * call.multiplier }; });
            lc.leverage = lc.initialCapital > 0 ? (spot * call.multiplier) / lc.initialCapital : null;
            lc.delta = null;
            lc.deltaNote = 'Delta is unavailable because the exchange page did not publish greeks.';
            return lc;
        }
        if (spec.kind === 'bull-call-spread') {
            var longC = find(doc, spec.underlying, 'call', spec.expiry, spec.longStrike);
            var shortC = find(doc, spec.underlying, 'call', spec.expiry, spec.shortStrike);
            if (!longC || !shortC) return { ok: false, reason: 'Required spread quotes are missing.' };
            var sp = bullCallSpread(longC, shortC, spot);
            sp.ok = true;
            var debit = longC.ask - shortC.bid;
            sp.payoffs = spec.spots.map(function (px) {
                var intrinsic = Math.max(0, Math.min(px, shortC.strike) - longC.strike);
                return { spot: px, payoff: (intrinsic - debit) * longC.multiplier };
            });
            sp.leverage = sp.initialCapital > 0 ? (spot * longC.multiplier) / sp.initialCapital : null;
            sp.delta = null;
            sp.deltaNote = 'Delta is unavailable because the exchange page did not publish greeks.';
            return sp;
        }
        if (spec.kind === 'cash-secured-put') {
            var put = find(doc, spec.underlying, 'put', spec.expiry, spec.strike);
            if (!put) return { ok: false, reason: 'Required put quote is missing.' };
            var cs = cashSecuredPut(put, spot);
            cs.ok = true;
            cs.payoffs = spec.spots.map(function (px) { return { spot: px, payoff: (put.bid - Math.max(0, put.strike - px)) * put.multiplier }; });
            cs.leverage = cs.initialCapital > 0 ? (spot * put.multiplier) / cs.initialCapital : null;
            cs.delta = null;
            cs.deltaNote = 'Delta is unavailable because the exchange page did not publish greeks.';
            return cs;
        }
        return { ok: false, reason: 'Unknown structure.' };
    }

    function contractCount(premiumBudget, maxLossPerContract) {
        if (!isNum(premiumBudget) || premiumBudget <= 0 || !isNum(maxLossPerContract) || maxLossPerContract <= 0) {
            return { ok: false, count: null, reason: 'A positive portfolio value and premium-loss budget are required before contract counts are suggested.' };
        }
        return { ok: true, count: Math.floor(premiumBudget / maxLossPerContract) };
    }

    function compare(doc, asOf, prices) {
        var gate = usable(doc, asOf);
        if (!gate.ok) {
            return {
                ok: false,
                available: false,
                reason: gate.reason,
                required: 'Fresh timestamped Montreal Exchange bid and ask quotes for standard CVE and CNQ contracts, with multiplier and adjustment status.'
            };
        }
        prices = prices || {};
        var cveSpot = prices.CVE || (doc.underlyings.CVE && doc.underlyings.CVE.last);
        var cnqSpot = prices.CNQ || (doc.underlyings.CNQ && doc.underlyings.CNQ.last);
        function pack(underlying, spot, specs) {
            return specs.map(function (spec) {
                spec.underlying = underlying;
                spec.spots = spec.spots || [spot * 0.7, spot * 0.9, spot, spot * 1.1, spot * 1.3];
                return buildStructure(doc, spec, spot);
            });
        }
        return {
            ok: true,
            available: true,
            quoteTime: doc.quoteTime,
            sessionNote: doc.sessionNote,
            multiplier: doc.standardMultiplier,
            adjustedNote: doc.adjustedNote,
            deltaAvailable: false,
            impliedVolatilityAvailable: false,
            execution: false,
            nakedSelling: false,
            marginLoans: false,
            CVE: pack('CVE', cveSpot, [
                { kind: 'shares' },
                { kind: 'long-call', expiry: '2028-01-21', strike: 40 },
                { kind: 'bull-call-spread', expiry: '2028-01-21', longStrike: 35, shortStrike: 45 },
                { kind: 'cash-secured-put', expiry: '2028-01-21', strike: 35 }
            ]),
            CNQ: pack('CNQ', cnqSpot, [
                { kind: 'shares' },
                { kind: 'long-call', expiry: '2028-01-21', strike: 70 },
                { kind: 'bull-call-spread', expiry: '2028-01-21', longStrike: 60, shortStrike: 70 },
                { kind: 'cash-secured-put', expiry: '2028-01-21', strike: 65 }
            ]),
            scenarios: [
                { id: 'oil-down', label: 'Oil falls sharply', note: 'Share prices can fall below put strikes. Long calls and spreads can expire worthless. Cash-secured puts can be assigned.' },
                { id: 'modest-up', label: 'Shares rise modestly', note: 'A modest rise can leave long calls below breakeven while shares still gain.' },
                { id: 'large-up', label: 'Shares rise substantially', note: 'Long calls keep unlimited upside. Bull call spreads cap profit at the short strike.' },
                { id: 'after-expiry', label: 'Thesis works after option expiration', note: 'A later recovery does not restore an expired option. Shares keep the exposure; expired options do not.' }
            ]
        };
    }

    return {
        usable: usable,
        compare: compare,
        longCall: longCall,
        bullCallSpread: bullCallSpread,
        cashSecuredPut: cashSecuredPut,
        sharesPosition: sharesPosition,
        contractCount: contractCount,
        find: find,
        mid: mid,
        sharePayoff: sharePayoff,
        payoffAt: payoffAt
    };
});
