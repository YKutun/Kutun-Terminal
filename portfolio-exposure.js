/* Portfolio exposure, long-call marks and scenario estimates. Missing inputs stay missing. Model values are not executable prices. */
(function (root, factory) {
    var api = factory(
        root.KutunDecision || (typeof require === 'function' ? require('./model/decision-core.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunExposure = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Decision) {
    'use strict';

    var STANDARD_MULTIPLIER = 100;

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function round2(n) { return Math.round((n + 1e-9) * 100) / 100; }

    function isOption(row) {
        var kind = row && (row.instrumentType || row.instrument_type);
        return kind === 'call' || kind === 'put';
    }

    function multiplierOf(row) {
        if (!isOption(row)) return 1;
        var m = row.multiplier != null ? row.multiplier : (row.option && row.option.multiplier);
        return isNum(m) && m > 0 ? m : STANDARD_MULTIPLIER;
    }

    function optionCost(row) {
        if (isNum(row.totalPaid) || isNum(row.total_paid)) return isNum(row.totalPaid) ? row.totalPaid : row.total_paid;
        var premium = isNum(row.premiumPerShare) ? row.premiumPerShare : (isNum(row.premium_per_share) ? row.premium_per_share : row.executionPrice || row.entry_price);
        var contracts = isNum(row.quantity) ? row.quantity : 0;
        var fees = isNum(row.fees) ? row.fees : 0;
        if (!isNum(premium)) return null;
        return round2(contracts * multiplierOf(row) * premium + fees);
    }

    function equityCost(quantity, entry) {
        if (!isNum(quantity) || !isNum(entry)) return null;
        return round2(quantity * entry);
    }

    function callBreakeven(strike, premiumPerShare) {
        if (!isNum(strike) || !isNum(premiumPerShare)) return null;
        return strike + premiumPerShare;
    }

    function callExpiryPayoff(spot, strike, contracts, multiplier, totalCost) {
        if (!isNum(spot) || !isNum(strike) || !isNum(contracts) || !isNum(multiplier) || !isNum(totalCost)) return null;
        return round2(Math.max(0, spot - strike) * multiplier * contracts - totalCost);
    }

    function callExpiryValue(spot, strike, contracts, multiplier) {
        if (!isNum(spot) || !isNum(strike) || !isNum(contracts) || !isNum(multiplier)) return null;
        return round2(Math.max(0, spot - strike) * multiplier * contracts);
    }

    function yearsBetween(fromDate, toDate) {
        var a = Date.parse(String(fromDate).slice(0, 10) + 'T00:00:00Z');
        var b = Date.parse(String(toDate).slice(0, 10) + 'T00:00:00Z');
        if (!isFinite(a) || !isFinite(b)) return null;
        return (b - a) / (365.25 * 86400000);
    }

    function quoteAgeHours(quoteTime, asOf) {
        var t = Date.parse(quoteTime);
        var now = Date.parse(asOf);
        if (!isFinite(t) || !isFinite(now)) return null;
        return (now - t) / 36e5;
    }

    function optionQuote(doc, spec, asOf) {
        if (!doc) return { ok: false, reason: 'Option quote file is missing.', freshness: 'missing' };
        if (doc.quoteStatus !== 'available') return { ok: false, reason: doc.reason || 'Option quotes are unavailable.', freshness: 'unavailable' };
        if (!doc.quoteTime) return { ok: false, reason: 'Option quotes have no timestamp.', freshness: 'undated' };
        var age = quoteAgeHours(doc.quoteTime, asOf || new Date().toISOString());
        if (age == null) return { ok: false, reason: 'Quote timestamp could not be read.', freshness: 'undated' };
        if (age < 0) return { ok: false, reason: 'Quote timestamp is in the future.', freshness: 'invalid' };
        var stale = age > (doc.maxAgeHours || 24);
        var row = (doc.contracts || []).filter(function (c) {
            return c.underlying === spec.underlying && c.kind === (spec.kind || spec.right || 'call') && c.expiry === spec.expiry && Number(c.strike) === Number(spec.strike);
        })[0];
        if (!row) return { ok: false, reason: 'No stored quote matches this contract.', freshness: stale ? 'stale' : 'missing', quoteTime: doc.quoteTime };
        if (!isNum(row.bid) || !isNum(row.ask) || row.ask < row.bid) {
            return { ok: false, reason: 'The stored contract lacks a usable bid and ask.', freshness: stale ? 'stale' : 'invalid', quoteTime: doc.quoteTime };
        }
        if (row.multiplier !== STANDARD_MULTIPLIER || row.adjusted) {
            return { ok: false, reason: 'The stored contract is not a standard unadjusted 100-share option.', freshness: 'invalid', quoteTime: doc.quoteTime };
        }
        var mid = (row.bid + row.ask) / 2;
        var quote = {
            ok: !stale,
            stale: stale,
            value: mid,
            bid: row.bid,
            ask: row.ask,
            last: isNum(row.last) ? row.last : null,
            date: String(doc.quoteTime).slice(0, 10),
            timestamp: doc.quoteTime,
            source: doc.source || 'Montreal Exchange timestamped bid and ask',
            currency: 'CAD',
            multiplier: row.multiplier,
            freshness: stale ? 'stale timestamped quote' : 'timestamped bid/ask mid, not an executable fill',
            reason: stale ? 'Quotes are older than ' + (doc.maxAgeHours || 24) + ' hours.' : '',
            underlyingLast: doc.underlyings && doc.underlyings[spec.underlying] ? doc.underlyings[spec.underlying].last : null,
            historicalVol30d: doc.underlyings && doc.underlyings[spec.underlying] ? doc.underlyings[spec.underlying].historicalVol30d : null
        };
        if (stale) quote.ok = false;
        return quote;
    }

    function markPosition(lot, market) {
        var option = isOption(lot);
        var px = market && isNum(market.value) ? market.value : null;
        var mult = multiplierOf(lot);
        var value = px == null ? null : lot.quantity * mult * px;
        var cost = isNum(lot.consideration) ? lot.consideration : (option ? optionCost(lot) : equityCost(lot.quantity, lot.executionPrice));
        var intrinsic = null;
        if (option && market && isNum(market.underlyingSpot) && isNum(lot.strike)) {
            intrinsic = Math.max(0, (lot.right === 'put' || lot.instrumentType === 'put' ? lot.strike - market.underlyingSpot : market.underlyingSpot - lot.strike));
        }
        return {
            instrumentType: option ? (lot.instrumentType || lot.right || 'call') : 'equity',
            multiplier: option ? mult : 1,
            marketPrice: px,
            marketDate: market && (market.timestamp || market.date) || '',
            marketSource: market && market.source || '',
            marketCurrency: market && market.currency || lot.currency,
            marketValue: value,
            unrealized: value == null || cost == null ? null : value - cost,
            cost: cost,
            freshness: market && market.freshness || (px == null ? 'missing' : 'dated observation'),
            valuationLabel: option
                ? (px == null ? 'Valuation unavailable' : (market && market.stale ? 'Stale option quote, not a current mark' : 'Option marked at timestamped bid/ask mid'))
                : (px == null ? 'No eligible price' : 'Eligible completed-session close'),
            intrinsicPerShare: intrinsic,
            lowerBoundValue: option && isNum(intrinsic) ? lot.quantity * mult * intrinsic : null,
            premiumAtRisk: option ? cost : null,
            breakeven: option ? callBreakeven(lot.strike, lot.premiumPerShare || lot.executionPrice) : null,
            expiry: option ? lot.expiry : '',
            strike: option ? lot.strike : null,
            delta: null,
            deltaNote: option ? 'Exchange delta is unavailable. Delta is not invented.' : ''
        };
    }

    function bookTotals(rows) {
        var priced = [];
        var missing = [];
        (rows || []).forEach(function (row) {
            if (row && isNum(row.marketValue) && row.valuationComplete !== false) priced.push(row);
            else missing.push(row);
        });
        var complete = (rows || []).length > 0 && missing.length === 0;
        var marketValue = complete ? priced.reduce(function (s, r) { return s + r.marketValue; }, 0) : null;
        var pricedOnly = priced.reduce(function (s, r) { return s + r.marketValue; }, 0);
        var cost = (rows || []).reduce(function (s, r) { return s + (isNum(r.cost) ? r.cost : 0); }, 0);
        return {
            complete: complete,
            marketValue: marketValue,
            pricedOnly: priced.length ? pricedOnly : null,
            cost: cost,
            missingCount: missing.length,
            incompleteReason: complete ? '' : (missing.length ? 'A holding has no valid current mark. Missing quotes are not treated as zero, so the portfolio total is incomplete.' : 'No holding is stored.')
        };
    }

    function exposures(rows, spots) {
        spots = spots || {};
        var totals = bookTotals(rows);
        return (rows || []).map(function (row) {
            var option = isOption(row);
            var spot = option ? spots[row.underlying || row.ticker] : (row.marketPrice);
            var notional = option && isNum(spot) ? row.quantity * multiplierOf(row) * spot : (isNum(row.marketValue) ? row.marketValue : null);
            return {
                id: row.instrumentId || row.id,
                name: row.name,
                instrumentType: option ? (row.instrumentType || 'call') : 'equity',
                marketValue: isNum(row.marketValue) ? row.marketValue : null,
                marketWeight: totals.complete && isNum(row.marketValue) && totals.marketValue ? row.marketValue / totals.marketValue : null,
                underlyingNotional: notional,
                delta: option ? null : 1,
                deltaAdjusted: option ? null : (isNum(row.marketValue) ? row.marketValue : null),
                deltaNote: option ? 'Delta-adjusted exposure is unavailable because no exchange delta is stored.' : 'Share delta is 1 by definition of the share itself, not an estimated beta.'
            };
        });
    }

    function impliedVol(kind, price, spot, strike, years, rate, div) {
        if (!Decision || !Decision.blackScholes) return { ok: false, reason: 'The option pricing module is not loaded.' };
        if (!(price > 0) || !(spot > 0) || !(strike > 0) || !(years > 0)) return { ok: false, reason: 'Price, spot, strike and time must be positive.' };
        var lo = 0.01, hi = 3, mid = 0.3, i, px;
        for (i = 0; i < 60; i++) {
            mid = (lo + hi) / 2;
            px = Decision.blackScholes(kind, spot, strike, years, rate, div, mid);
            if (!px.ok) return px;
            if (px.value > price) hi = mid;
            else lo = mid;
        }
        var check = Decision.blackScholes(kind, spot, strike, years, rate, div, mid);
        if (!check.ok || Math.abs(check.value - price) > 0.05) {
            return { ok: false, reason: 'Implied volatility could not be solved from the stored quote.' };
        }
        return { ok: true, value: mid, modelPrice: check.value, note: 'Inferred from the timestamped mid quote with European Black-Scholes. The exchange did not publish implied volatility.' };
    }

    function priceCall(spot, strike, years, rate, div, vol) {
        if (!Decision || !Decision.blackScholes) return { ok: false, reason: 'The option pricing module is not loaded.' };
        if (!(years > 0)) {
            var intrinsic = Math.max(0, spot - strike);
            return { ok: true, value: intrinsic, expiry: true, label: 'Expiry intrinsic value, not a pre-expiry model estimate.' };
        }
        var hit = Decision.blackScholes('call', spot, strike, years, rate, div, vol);
        if (!hit.ok) return hit;
        hit.label = 'European Black-Scholes estimate before expiry. Montreal Exchange equity options are American-style, so this is not an executable price.';
        hit.modelDelta = hit.delta;
        hit.delta = null;
        return hit;
    }

    function validateCallModel() {
        var base = priceCall(38.22, 45, 2.05, 0.0356, 0.023, 0.30);
        var higherSpot = priceCall(42, 45, 2.05, 0.0356, 0.023, 0.30);
        var higherVol = priceCall(38.22, 45, 2.05, 0.0356, 0.023, 0.40);
        var lessTime = priceCall(38.22, 45, 1.90, 0.0356, 0.023, 0.30);
        var expiry = priceCall(50, 45, 0, 0.0356, 0.023, 0.30);
        return {
            ok: base.ok && higherSpot.value > base.value && higherVol.value > base.value && lessTime.value < base.value && expiry.value === 5,
            base: base.value,
            higherSpot: higherSpot.value,
            higherVol: higherVol.value,
            lessTime: lessTime.value,
            expiry: expiry.value
        };
    }

    function scaleSeries(inputs, key, factor) {
        var next = clone(inputs);
        Object.keys(next.series[key] || {}).forEach(function (k) { next.series[key][k] *= factor; });
        return next;
    }

    function shiftSeries(inputs, key, amount) {
        var next = clone(inputs);
        Object.keys(next.series[key] || {}).forEach(function (k) { next.series[key][k] += amount; });
        return next;
    }

    function cveShock(data, price, patch, Cve) {
        if (!Cve || !data) return { ok: false, reason: 'Cenovus valuation engine or source data is missing.' };
        var copy = clone(data);
        Object.keys(patch || {}).forEach(function (k) { copy.scenarios.base[k] = patch[k]; });
        var run = Cve.runScenario(copy, 'base', price);
        if (!run || !run.ok) return { ok: false, reason: 'Cenovus scenario did not run.' };
        return { ok: true, perShare: run.perShare, wtiUsd: copy.scenarios.base.wtiUsd, wcsDiffUsd: copy.scenarios.base.wcsDiffUsd, usdPerCad: copy.scenarios.base.usdPerCad };
    }

    function tenazShock(data, inputs, Tenaz, nextInputs) {
        if (!Tenaz || !data || !inputs) return { ok: false, reason: 'Tenaz valuation engine or source data is missing.' };
        var run = Tenaz.evaluate(data, nextInputs || inputs);
        if (!run || !isNum(run.commonPerShare)) return { ok: false, reason: 'Tenaz scenario did not run.' };
        return { ok: true, perShare: run.commonPerShare };
    }

    function mapSpot(spot, baseValue, shockedValue) {
        if (!isNum(spot) || !isNum(baseValue) || !isNum(shockedValue) || baseValue === 0) return null;
        return spot * (shockedValue / baseValue);
    }

    function defaultScenarios() {
        return [
            { id: 'wti-down', label: 'WTI −10%', factor: 'wti', shock: -0.10, eventId: null },
            { id: 'wcs-wider', label: 'WCS differential +US$2', factor: 'wcs', shock: 2, eventId: null },
            { id: 'ttf-down', label: 'TTF −10%', factor: 'ttf', shock: -0.10, eventId: null },
            { id: 'cad-up', label: 'CAD +5% versus USD', factor: 'cadusd', shock: 0.05, eventId: null },
            { id: 'equity-down', label: 'Equity market −10%', factor: 'equity', shock: -0.10, eventId: null },
            { id: 'iv-up', label: 'Implied volatility +5 points', factor: 'iv', shock: 0.05, eventId: null },
            { id: 'time-30', label: 'Passage of 30 days', factor: 'time', shock: 30, eventId: null },
            { id: 'cuba-oil', label: 'Cuba case · WTI −10% research shock', factor: 'wti', shock: -0.10, eventId: 'cuba-2026-12' }
        ];
    }

    function positionImpact(row, scenario, ctx) {
        ctx = ctx || {};
        var option = isOption(row);
        if (scenario.factor === 'equity') {
            return { ok: false, reason: 'Not modelled. No usable equity-market beta is stored for this holding.' };
        }
        if (scenario.factor === 'iv' || scenario.factor === 'time') {
            if (!option) return { ok: false, reason: 'Not modelled. This shock applies to option value, not to the share mark.' };
        }
        if (!option && scenario.factor === 'wti' && row.ticker === 'TNZ') {
            return tenazCommodityImpact(row, scenario, ctx, 'wti');
        }
        if (!option && scenario.factor === 'ttf' && row.ticker === 'TNZ') {
            return tenazCommodityImpact(row, scenario, ctx, 'ttf');
        }
        if (!option && scenario.factor === 'wcs' && row.ticker === 'TNZ') {
            return tenazCommodityImpact(row, scenario, ctx, 'wcs');
        }
        if (!option && scenario.factor === 'cadusd' && row.ticker === 'TNZ') {
            return tenazCommodityImpact(row, scenario, ctx, 'cadusd');
        }
        if ((row.ticker === 'CVE' || row.underlying === 'CVE') && (scenario.factor === 'wti' || scenario.factor === 'wcs' || scenario.factor === 'cadusd')) {
            return cveLinkedImpact(row, scenario, ctx);
        }
        if (option && (scenario.factor === 'iv' || scenario.factor === 'time' || scenario.factor === 'ttf')) {
            if (scenario.factor === 'ttf') return { ok: false, reason: 'Not modelled. The Cenovus engine does not take TTF as an input.' };
            return optionOnlyImpact(row, scenario, ctx);
        }
        if (!option && (scenario.factor === 'iv' || scenario.factor === 'time')) {
            return { ok: false, reason: 'Not modelled. This shock applies to option value, not to the share mark.' };
        }
        if (scenario.factor === 'ttf' && row.ticker !== 'TNZ') {
            return { ok: false, reason: 'Not modelled. This holding has no TTF input in its valuation engine.' };
        }
        if ((scenario.factor === 'wti' || scenario.factor === 'wcs') && row.ticker !== 'CVE' && row.ticker !== 'TNZ' && row.underlying !== 'CVE') {
            return { ok: false, reason: 'Not modelled. No company engine is loaded for this holding.' };
        }
        return { ok: false, reason: 'Not modelled. Insufficient inputs for this holding and shock.' };
    }

    function tenazCommodityImpact(row, scenario, ctx, kind) {
        if (!ctx.Tenaz || !ctx.tenazData || !ctx.tenazInputs) return { ok: false, reason: 'Not modelled. Tenaz engine inputs are missing.' };
        var base = tenazShock(ctx.tenazData, ctx.tenazInputs, ctx.Tenaz);
        if (!base.ok) return base;
        var next = ctx.tenazInputs;
        if (kind === 'ttf') next = scaleSeries(ctx.tenazInputs, 'ttf', 1 + scenario.shock);
        else if (kind === 'wti') next = scaleSeries(ctx.tenazInputs, 'wti', 1 + scenario.shock);
        else if (kind === 'wcs') next = shiftSeries(ctx.tenazInputs, 'wcsDiffUsd', scenario.shock);
        else if (kind === 'cadusd') next = scaleSeries(ctx.tenazInputs, 'usdcad', 1 / (1 + scenario.shock));
        var shocked = tenazShock(ctx.tenazData, ctx.tenazInputs, ctx.Tenaz, next);
        if (!shocked.ok) return shocked;
        var dcfChange = (shocked.perShare - base.perShare) * row.quantity;
        var mapped = isNum(row.marketValue) && base.perShare ? row.marketValue * (shocked.perShare / base.perShare - 1) : null;
        return {
            ok: true,
            method: 'Tenaz DCF revalued after shocking the named model input. Mapped market impact scales the current share mark by the DCF ratio. This is a research estimate, not a predicted trade price.',
            dcfBase: base.perShare,
            dcfShocked: shocked.perShare,
            dcfChange: dcfChange,
            mappedImpact: mapped,
            estimate: mapped
        };
    }

    function cveLinkedImpact(row, scenario, ctx) {
        if (!ctx.Cve || !ctx.cveData || !isNum(ctx.cvePrice)) return { ok: false, reason: 'Not modelled. Cenovus engine inputs or an eligible CVE price are missing.' };
        var basePatch = {};
        var base = cveShock(ctx.cveData, ctx.cvePrice, basePatch, ctx.Cve);
        if (!base.ok) return base;
        var patch = {};
        var b = ctx.cveData.scenarios.base;
        if (scenario.factor === 'wti') patch.wtiUsd = b.wtiUsd * (1 + scenario.shock);
        if (scenario.factor === 'wcs') patch.wcsDiffUsd = b.wcsDiffUsd + scenario.shock;
        if (scenario.factor === 'cadusd') patch.usdPerCad = b.usdPerCad * (1 + scenario.shock);
        var shocked = cveShock(ctx.cveData, ctx.cvePrice, patch, ctx.Cve);
        if (!shocked.ok) return shocked;
        if (!isOption(row)) {
            var mapped = isNum(row.marketValue) && base.perShare ? row.marketValue * (shocked.perShare / base.perShare - 1) : null;
            return {
                ok: mapped != null,
                reason: mapped == null ? 'Not modelled. Current CVE share mark is missing.' : '',
                method: 'Cenovus Base DCF revalued after shocking the named model input. Mapped market impact scales the current share mark by the DCF ratio. This is a research estimate, not a predicted trade price.',
                dcfBase: base.perShare,
                dcfShocked: shocked.perShare,
                dcfChange: (shocked.perShare - base.perShare) * row.quantity,
                mappedImpact: mapped,
                estimate: mapped,
                assumptions: patch
            };
        }
        return optionFromCveMove(row, scenario, ctx, base, shocked, patch);
    }

    function optionFromCveMove(row, scenario, ctx, base, shocked, patch) {
        var priced = optionOnlyImpact(row, { factor: 'spot-map', shock: 0 }, ctx, mapSpot(ctx.optionSpot || ctx.cvePrice, base.perShare, shocked.perShare));
        if (!priced.ok) return priced;
        priced.method = 'CVE Base DCF is revalued after the commodity shock. The eligible or quote-time CVE spot is scaled by the DCF ratio, then the call is repriced with Black-Scholes. This is a labelled model estimate, not an executable option price.';
        priced.dcfBase = base.perShare;
        priced.dcfShocked = shocked.perShare;
        priced.assumptions = patch;
        priced.mappedSpot = mapSpot(ctx.optionSpot || ctx.cvePrice, base.perShare, shocked.perShare);
        return priced;
    }

    function optionOnlyImpact(row, scenario, ctx, mappedSpot) {
        var quote = ctx.optionQuote;
        if (!quote || !isNum(quote.value)) return { ok: false, reason: 'Not modelled. A valid option quote is required before a pre-expiry estimate.' };
        var spot = isNum(mappedSpot) ? mappedSpot : (ctx.optionSpot || ctx.cvePrice);
        if (!isNum(spot)) return { ok: false, reason: 'Not modelled. Underlying spot is missing.' };
        var asOf = ctx.asOfDate || new Date().toISOString().slice(0, 10);
        var years = yearsBetween(asOf, row.expiry);
        if (!(years > 0)) return { ok: false, reason: 'Not modelled. The option is at or past expiry; use the expiry payoff instead.' };
        var rate = isNum(ctx.rate) ? ctx.rate : 0.0356;
        var div = isNum(ctx.dividendYield) ? ctx.dividendYield : (isNum(ctx.cvePrice) && ctx.cvePrice > 0 ? 0.88 / ctx.cvePrice : 0.023);
        var volHit = ctx.impliedVol;
        if (!volHit || !volHit.ok) {
            volHit = impliedVol('call', quote.value, ctx.optionSpot || spot, row.strike, yearsBetween(quote.date || asOf, row.expiry) || years, rate, div);
        }
        if (!volHit.ok) return { ok: false, reason: 'Not modelled. Implied volatility is unavailable. ' + (volHit.reason || '') };
        var vol = volHit.value;
        var yearsNext = years;
        if (scenario.factor === 'iv') vol = Math.max(0.01, vol + scenario.shock);
        if (scenario.factor === 'time') yearsNext = Math.max(1 / 365.25, years - scenario.shock / 365.25);
        var nowPx = priceCall(ctx.optionSpot || spot, row.strike, years, rate, div, volHit.value);
        var nextPx = priceCall(spot, row.strike, yearsNext, rate, div, vol);
        if (!nowPx.ok || !nextPx.ok) return { ok: false, reason: 'Not modelled. The option pricing estimate failed.' };
        var mult = multiplierOf(row);
        var currentModel = nowPx.value * row.quantity * mult;
        var shockedModel = nextPx.value * row.quantity * mult;
        return {
            ok: true,
            method: nextPx.label,
            modelNow: currentModel,
            modelShocked: shockedModel,
            estimate: shockedModel - (isNum(row.marketValue) ? row.marketValue : currentModel),
            mappedImpact: shockedModel - (isNum(row.marketValue) ? row.marketValue : currentModel),
            vol: vol,
            years: yearsNext,
            rate: rate,
            dividendYield: div,
            spot: spot,
            executable: false
        };
    }

    function runScenario(rows, scenario, ctx) {
        var positions = (rows || []).map(function (row) {
            var hit = positionImpact(row, scenario, ctx);
            return {
                id: row.instrumentId || row.id,
                name: row.name,
                ticker: row.ticker,
                instrumentType: isOption(row) ? 'call' : 'equity',
                ok: !!hit.ok,
                reason: hit.ok ? '' : (hit.reason || 'Not modelled'),
                estimate: hit.ok ? hit.estimate : null,
                method: hit.method || '',
                detail: hit
            };
        });
        var modelled = positions.filter(function (p) { return p.ok && isNum(p.estimate); });
        var unmodelled = positions.filter(function (p) { return !p.ok; });
        var aggregate = modelled.length ? modelled.reduce(function (s, p) { return s + p.estimate; }, 0) : null;
        return {
            id: scenario.id,
            label: scenario.label,
            assumptions: scenario,
            positions: positions,
            aggregate: aggregate,
            complete: unmodelled.length === 0 && modelled.length === positions.length,
            limitations: [
                'Commodity shocks revalue company DCFs. They do not forecast the next trade.',
                'Mapped share impacts scale the current mark by the DCF ratio.',
                'Option figures before expiry are Black-Scholes estimates, not executable prices.',
                'Equity-market decline is not modelled without a usable beta.',
                unmodelled.length ? unmodelled.length + ' position result(s) are not modelled in this shock.' : 'Every current holding has a modelled result for this shock.'
            ]
        };
    }

    function expiryTable(row, spots) {
        var cost = isNum(row.consideration) ? row.consideration : optionCost(row);
        return (spots || []).map(function (spot) {
            return {
                spot: spot,
                payoff: callExpiryPayoff(spot, row.strike, row.quantity, multiplierOf(row), cost),
                value: callExpiryValue(spot, row.strike, row.quantity, multiplierOf(row))
            };
        });
    }

    function lastOnOrBefore(series, date) {
        if (!series || !series.labels) return null;
        var found = null;
        for (var i = 0; i < series.labels.length; i++) {
            if (series.labels[i] > date) break;
            if (isNum(series.prices[i])) found = { date: series.labels[i], value: series.prices[i] };
        }
        return found;
    }

    function firstOnOrAfter(series, date) {
        if (!series || !series.labels) return null;
        for (var i = 0; i < series.labels.length; i++) {
            if (series.labels[i] >= date && isNum(series.prices[i])) return { date: series.labels[i], value: series.prices[i] };
        }
        return null;
    }

    function observedMove(series, eventDate, firstSession) {
        var react = firstSession && firstSession >= eventDate ? firstSession : eventDate;
        var baselineDate = null;
        (series && series.labels || []).forEach(function (d) { if (d < react) baselineDate = d; });
        var base = baselineDate ? lastOnOrBefore(series, baselineDate) : null;
        var after = firstOnOrAfter(series, react);
        var later = series && series.labels && series.labels.length ? lastOnOrBefore(series, series.labels[series.labels.length - 1]) : null;
        if (!base || !after) return { ok: false, reason: 'Saved prices do not cover this event window.' };
        return {
            ok: true,
            baselineDate: base.date,
            baseline: base.value,
            firstDate: after.date,
            first: after.value,
            latestDate: later && later.date,
            latest: later && later.value,
            firstMove: after.value / base.value - 1,
            latestMove: later ? later.value / base.value - 1 : null,
            note: 'These are observed price changes around the event date. They do not establish that the event caused the move.'
        };
    }

    function decisionSummary(rows, scenarioResults, spots) {
        var totals = bookTotals(rows);
        var ranked = (rows || []).filter(function (r) { return isNum(r.marketValue); }).slice().sort(function (a, b) { return b.marketValue - a.marketValue; });
        var costRanked = (rows || []).slice().sort(function (a, b) { return (b.cost || 0) - (a.cost || 0); });
        var largest = totals.complete && ranked[0] ? ranked[0] : costRanked[0];
        var option = (rows || []).filter(isOption)[0];
        var losses = (scenarioResults || []).filter(function (s) { return isNum(s.aggregate); }).slice().sort(function (a, b) { return a.aggregate - b.aggregate; });
        var commodities = [];
        if ((rows || []).some(function (r) { return r.ticker === 'CVE' || r.underlying === 'CVE'; })) commodities.push('WTI and the WCS differential through Cenovus');
        if ((rows || []).some(function (r) { return r.ticker === 'TNZ'; })) commodities.push('TTF through Tenaz, with WTI on Alberta volumes');
        return {
            largestConcentration: largest ? {
                name: largest.name,
                basis: totals.complete ? 'market value' : 'entry cost, because the portfolio mark is incomplete',
                weight: totals.complete && totals.marketValue ? largest.marketValue / totals.marketValue : null,
                cost: largest.cost
            } : null,
            commodityExposure: commodities,
            premiumAtRisk: option ? (isNum(option.consideration) ? option.consideration : optionCost(option)) : 0,
            worstScenario: losses[0] || null,
            unmodelled: [
                'Equity-market beta is not usable, so a broad equity decline is not modelled.',
                'WCS and TTF market series are not stored, so observed commodity confirmation is incomplete.',
                'Exchange delta and implied volatility are not published.',
                'Refining-margin, hedge and tax second-order effects are not separately shocked.',
                'Share purchase fees remain unknown and are not treated as zero.'
            ],
            exposures: exposures(rows, spots),
            totals: totals
        };
    }

    function eventLink(caseDoc, rows, markets) {
        if (!caseDoc || !caseDoc.versions) return { ok: false, reason: 'Event record is missing.' };
        var version = caseDoc.versions.filter(function (v) { return v.id === caseDoc.currentVersion; })[0] || caseDoc.versions[0];
        markets = markets || {};
        var observed = [];
        [['WTI Crude', markets.wti], ['USD/CAD', markets.usdcad], ['Natural Gas', markets.natgas], ['Brent Crude', markets.brent]].forEach(function (pair) {
            if (!pair[1]) {
                observed.push({ series: pair[0], ok: false, reason: 'Series is not loaded.' });
                return;
            }
            var hit = observedMove(pair[1], version.eventDate, version.firstMarketSession);
            hit.series = pair[0];
            observed.push(hit);
        });
        if (!markets.ttf) observed.push({ series: 'TTF', ok: false, reason: 'No TTF market series is stored.' });
        if (!markets.wcs) observed.push({ series: 'WCS differential', ok: false, reason: 'No WCS differential series is stored.' });
        var affected = (rows || []).filter(function (r) {
            return r.ticker === 'TNZ' || r.ticker === 'CVE' || r.underlying === 'CVE';
        }).map(function (r) {
            return {
                name: r.name,
                ticker: r.ticker,
                instrumentType: isOption(r) ? 'call' : 'equity',
                note: r.ticker === 'TNZ'
                    ? 'Tenaz sells Netherlands gas on TTF. A Cuba shipping-risk story would matter only if later TTF or freight prices moved. No documented Cuba sensitivity is in the Tenaz model.'
                    : 'Cenovus cash flow is modelled on WTI, the WCS differential and CAD. A Cuba transit-risk story would matter only if later crude prices moved. This is a proposed channel, not a measured sensitivity.'
            };
        });
        return {
            ok: true,
            id: caseDoc.id,
            name: version.eventName,
            date: version.eventDate,
            sources: version.sources || [],
            transmission: version.transmission || [],
            invalidation: version.invalidation,
            hypotheses: version.hypotheses || [],
            affected: affected,
            observed: observed,
            causation: 'Observed moves are listed separately from the proposed transmission. Price changes alone are not treated as evidence that the event caused them.'
        };
    }

    function mergeHoldings(doc, additions) {
        var next = clone(doc || { schema: 'kutun_holdings_v1', holdings: [] });
        if (!Array.isArray(next.holdings)) next.holdings = [];
        var seen = {};
        next.holdings.forEach(function (row) { if (row && row.id) seen[row.id] = true; });
        var added = [];
        (additions || []).forEach(function (row) {
            if (!row || !row.id || seen[row.id]) return;
            seen[row.id] = true;
            next.holdings.push(clone(row));
            added.push(row.id);
        });
        return { doc: next, added: added };
    }

    return {
        STANDARD_MULTIPLIER: STANDARD_MULTIPLIER,
        isOption: isOption,
        multiplierOf: multiplierOf,
        optionCost: optionCost,
        equityCost: equityCost,
        callBreakeven: callBreakeven,
        callExpiryPayoff: callExpiryPayoff,
        callExpiryValue: callExpiryValue,
        yearsBetween: yearsBetween,
        optionQuote: optionQuote,
        markPosition: markPosition,
        bookTotals: bookTotals,
        exposures: exposures,
        impliedVol: impliedVol,
        priceCall: priceCall,
        validateCallModel: validateCallModel,
        defaultScenarios: defaultScenarios,
        runScenario: runScenario,
        expiryTable: expiryTable,
        observedMove: observedMove,
        decisionSummary: decisionSummary,
        eventLink: eventLink,
        mergeHoldings: mergeHoldings,
        cveShock: cveShock,
        tenazShock: tenazShock
    };
});
