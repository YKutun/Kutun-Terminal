// Market-implied valuation, resource bridge, option payoffs and forecast records.
// Pure functions. The Tenaz engine stays the source of company values.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunDecision = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function clone(v) { return JSON.parse(JSON.stringify(v)); }

    function sampleCurve(fn, lo, hi, n) {
        n = n || 9;
        var rows = [];
        for (var i = 0; i < n; i++) {
            var x = lo + (hi - lo) * i / (n - 1);
            rows.push({ x: x, y: fn(x) });
        }
        return rows;
    }

    function curveShape(samples) {
        var dirs = [];
        for (var i = 1; i < samples.length; i++) {
            var d = samples[i].y - samples[i - 1].y;
            if (!isNum(samples[i].y) || !isNum(samples[i - 1].y)) return { ok: false, reason: 'The model did not return a number while checking the range.' };
            if (Math.abs(d) < 1e-9) continue;
            dirs.push(d > 0 ? 1 : -1);
        }
        var changes = 0;
        for (var j = 1; j < dirs.length; j++) if (dirs[j] !== dirs[j - 1]) changes++;
        return {
            ok: true,
            monotonic: changes === 0,
            directionChanges: changes,
            rising: dirs.length ? dirs[0] > 0 : null,
            flat: dirs.length === 0
        };
    }

    function solveOne(fn, target, lo, hi, opts) {
        opts = opts || {};
        if (typeof fn !== 'function' || !isNum(target) || !(hi > lo)) {
            return { ok: false, reason: 'A target and a bound are required.' };
        }
        var samples = sampleCurve(fn, lo, hi, opts.samples || 11);
        var shape = curveShape(samples);
        if (!shape.ok) return { ok: false, reason: shape.reason, samples: samples };
        var ys = samples.map(function (s) { return s.y; });
        var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
        if (target < ymin - 0.02 || target > ymax + 0.02) {
            return {
                ok: false,
                reason: 'No solution between ' + lo + ' and ' + hi + '. The model ranges from ' + ymin.toFixed(2) + ' to ' + ymax.toFixed(2) + '.' + (shape.monotonic ? '' : ' The relationship is also not monotonic in this range.'),
                samples: samples,
                shape: shape,
                atLow: samples[0].y,
                atHigh: samples[samples.length - 1].y
            };
        }
        if (!shape.monotonic) {
            return {
                ok: false,
                reason: 'The relationship is not monotonic in this range, so one implied value is not reported.',
                samples: samples,
                shape: shape,
                multipleRootsPossible: true
            };
        }
        var flo = fn(lo), fhi = fn(hi);
        if (!isNum(flo) || !isNum(fhi)) return { ok: false, reason: 'The model did not return a number at the bounds.', samples: samples, shape: shape };
        if ((flo - target) * (fhi - target) > 0 && Math.abs(flo - target) > 0.02 && Math.abs(fhi - target) > 0.02) {
            return { ok: false, reason: 'No solution between ' + lo + ' and ' + hi + '.', samples: samples, shape: shape, atLow: flo, atHigh: fhi };
        }
        var a = lo, b = hi, fa = flo;
        for (var i = 0; i < (opts.maxIter || 60); i++) {
            var m = (a + b) / 2;
            var fm = fn(m);
            if (!isNum(fm)) return { ok: false, reason: 'The model failed inside the search.', samples: samples, shape: shape };
            if (Math.abs(fm - target) < (opts.tol || 0.02) || Math.abs(b - a) < 1e-5) {
                return { ok: true, value: m, residual: fm, samples: samples, shape: shape };
            }
            if ((fa - target) * (fm - target) <= 0) b = m;
            else { a = m; fa = fm; }
        }
        var mid = (a + b) / 2;
        return { ok: true, value: mid, residual: fn(mid), samples: samples, shape: shape, note: 'Stopped at the iteration limit.' };
    }

    function resourceBook(reserves) {
        var inc = reserves && reserves.increments && reserves.increments.total;
        var c = reserves && reserves.contingent;
        if (!inc) return { ok: false, reason: 'Reserve increments are missing.' };
        var proved = inc.pdp + inc.pdnp + inc.pud;
        var twoP = proved + inc.probable;
        var reported = reserves.reportedTotals || {};
        var overlap = [];
        if (isNum(reported.proved) && Math.abs(reported.proved - proved) > 1) overlap.push('Reported proved total does not equal PDP + PDNP + PUD.');
        if (isNum(reported.twoP) && Math.abs(reported.twoP - twoP) > 1) overlap.push('Reported 2P does not equal proved plus the probable increment.');
        return {
            ok: overlap.length === 0,
            unit: reserves.unit || 'Mboe',
            effective: reserves.effective || null,
            layers: [
                { id: 'pdp', label: 'Proved developed producing', volume: inc.pdp, booked: true },
                { id: 'pdnp', label: 'Proved developed non-producing', volume: inc.pdnp, booked: true },
                { id: 'pud', label: 'Proved undeveloped', volume: inc.pud, booked: true },
                { id: 'probable', label: 'Probable increment, not inside 1P', volume: inc.probable, booked: true },
                { id: 'c1', label: 'Contingent 1C', volume: c ? c.c1 : null, booked: false },
                { id: 'c2', label: 'Contingent 2C, not booked reserves', volume: c ? c.c2 : null, booked: false },
                { id: 'c3', label: 'Contingent 3C', volume: c ? c.c3 : null, booked: false },
                { id: 'undiscovered', label: 'Undiscovered resources', volume: null, booked: false, missing: true }
            ],
            proved: proved,
            twoP: twoP,
            chanceOfDevelopment: c ? c.chanceOfDevelopment : null,
            risked2C: c ? c.risked2C : null,
            overlap: overlap,
            note: '1P is not added again inside 2P. 2C is not a booked reserve.'
        };
    }

    function conversionCase(volume, chance, extras) {
        extras = extras || {};
        var missing = [];
        ['recoverableVolume', 'developmentTiming', 'developmentCapex', 'operatingCosts', 'taxAndRoyalties', 'abandonment', 'discountRate'].forEach(function (k) {
            if (extras[k] == null || extras[k] === '') missing.push(k);
        });
        if (!isNum(volume)) missing.push('recoverableVolume');
        if (!isNum(chance)) missing.push('commercialConversionProbability');
        var infeasible = isNum(chance) && (chance < 0 || chance > 1);
        return {
            volume: volume,
            chance: chance,
            riskedVolume: isNum(volume) && isNum(chance) ? volume * chance : null,
            missing: missing,
            infeasible: infeasible,
            volumeUncertaintySeparate: true,
            note: 'Commercial-development probability is separate from uncertainty in the resource volume.'
        };
    }

    function sequentialBridge(baseValue, steps) {
        var rows = [];
        var cursor = baseValue;
        (steps || []).forEach(function (step) {
            var next = step.value;
            rows.push({
                id: step.id,
                label: step.label,
                from: cursor,
                to: next,
                change: isNum(next) && isNum(cursor) ? next - cursor : null
            });
            cursor = next;
        });
        var sum = rows.reduce(function (a, r) { return a + (r.change || 0); }, 0);
        return {
            base: baseValue,
            rows: rows,
            alternative: cursor,
            reconciled: isNum(baseValue) && isNum(cursor) && Math.abs(baseValue + sum - cursor) < 1e-8,
            order: (steps || []).map(function (s) { return s.id; }),
            note: 'Each step is recomputed after the previous change. The increments are not independent sensitivities.'
        };
    }

    function optionPayoff(kind, spot, strike) {
        if (kind === 'call') return Math.max(0, spot - strike);
        if (kind === 'put') return Math.max(0, strike - spot);
        return null;
    }

    function quoteUsable(contract, asOf, maxAgeDays) {
        if (!contract) return { ok: false, reason: 'No contract was supplied.' };
        if (!isNum(contract.bid) || !isNum(contract.ask)) return { ok: false, reason: 'Bid or ask is missing.' };
        if (contract.ask < contract.bid) return { ok: false, reason: 'Ask is below bid.' };
        if (!contract.quoteTime) return { ok: false, reason: 'Quote timestamp is missing.' };
        if (!isNum(contract.multiplier) || contract.multiplier <= 0) return { ok: false, reason: 'Contract multiplier is missing.' };
        var age = (Date.parse(asOf) - Date.parse(contract.quoteTime)) / 86400000;
        if (!isNum(age)) return { ok: false, reason: 'Quote timestamp could not be read.' };
        if (age > (maxAgeDays == null ? 1 : maxAgeDays)) return { ok: false, reason: 'Quote is stale.', ageDays: age };
        return { ok: true, ageDays: age };
    }

    function longOption(contract, contracts) {
        contracts = contracts || 1;
        var mult = contract.multiplier;
        var premium = contract.ask;
        var cost = premium * mult * contracts;
        var spreadCost = (contract.ask - contract.bid) * mult * contracts;
        return {
            side: 'long',
            kind: contract.kind,
            contracts: contracts,
            multiplier: mult,
            entry: premium,
            initialCapital: cost,
            maxLoss: cost,
            maxGain: contract.kind === 'call' ? null : Math.max(0, contract.strike - premium) * mult * contracts,
            breakeven: contract.kind === 'call' ? contract.strike + premium : contract.strike - premium,
            bidAskCost: spreadCost,
            canLoseEntirePremium: true
        };
    }

    function debitSpread(longLeg, shortLeg, contracts) {
        contracts = contracts || 1;
        var mult = longLeg.multiplier;
        var debit = longLeg.ask - shortLeg.bid;
        var width = Math.abs(shortLeg.strike - longLeg.strike);
        var cost = debit * mult * contracts;
        return {
            kind: longLeg.kind,
            debit: debit,
            initialCapital: cost,
            maxLoss: cost,
            maxGain: Math.max(0, width - debit) * mult * contracts,
            breakeven: longLeg.kind === 'call' ? longLeg.strike + debit : longLeg.strike - debit,
            bidAskCost: ((longLeg.ask - longLeg.bid) + (shortLeg.ask - shortLeg.bid)) * mult * contracts,
            canLoseEntirePremium: true
        };
    }

    function expiryPnl(strategy, spot) {
        var mult = strategy.multiplier || 100;
        var n = strategy.contracts || 1;
        if (strategy.type === 'shares') return (spot - strategy.entry) * strategy.shares;
        if (strategy.type === 'cash') return 0;
        if (strategy.type === 'long') return (optionPayoff(strategy.kind, spot, strategy.strike) - strategy.entry) * mult * n;
        if (strategy.type === 'spread') {
            var longPay = optionPayoff(strategy.kind, spot, strategy.longStrike);
            var shortPay = optionPayoff(strategy.kind, spot, strategy.shortStrike);
            return (longPay - shortPay - strategy.debit) * mult * n;
        }
        return null;
    }

    function normCdf(x) {
        return 0.5 * (1 + erf(x / Math.SQRT2));
    }
    function erf(x) {
        var sign = x < 0 ? -1 : 1;
        x = Math.abs(x);
        var t = 1 / (1 + 0.3275911 * x);
        var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
        return sign * y;
    }
    function blackScholes(kind, spot, strike, years, rate, div, vol) {
        if (!(years > 0) || !(vol > 0) || !(spot > 0) || !(strike > 0)) return { ok: false, reason: 'Price, time and volatility must be positive.' };
        var sqrtT = Math.sqrt(years);
        var d1 = (Math.log(spot / strike) + (rate - div + 0.5 * vol * vol) * years) / (vol * sqrtT);
        var d2 = d1 - vol * sqrtT;
        var df = Math.exp(-rate * years), dq = Math.exp(-div * years);
        var value = kind === 'call'
            ? spot * dq * normCdf(d1) - strike * df * normCdf(d2)
            : strike * df * normCdf(-d2) - spot * dq * normCdf(-d1);
        var delta = kind === 'call' ? dq * normCdf(d1) : dq * (normCdf(d1) - 1);
        var vega = spot * dq * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) * sqrtT / 100;
        var theta = (-spot * dq * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) * vol / (2 * sqrtT) - (kind === 'call' ? 1 : -1) * rate * strike * df * normCdf(kind === 'call' ? d2 : -d2) + (kind === 'call' ? 1 : -1) * div * spot * dq * normCdf(kind === 'call' ? d1 : -d1)) / 365;
        return {
            ok: true,
            value: value,
            delta: delta,
            vega: vega,
            theta: theta,
            assumptions: 'European Black-Scholes. Constant rate, dividend yield and volatility. No early exercise. Montreal Exchange equity options are American-style, so this is an estimate before expiry, not the expiry payoff.'
        };
    }

    function appendForecastVersion(record, next) {
        var copy = clone(record || { id: next.id, versions: [] });
        copy.versions = copy.versions || [];
        var prev = copy.versions.length ? copy.versions[copy.versions.length - 1] : null;
        var version = clone(next);
        version.version = 'v' + (copy.versions.length + 1);
        version.previousVersion = prev ? prev.version : null;
        copy.versions.push(version);
        copy.currentVersion = version.version;
        return copy;
    }

    function brierScore(forecasts) {
        var scored = [];
        var skipped = [];
        (forecasts || []).forEach(function (f) {
            if (!f || f.resolved !== true || f.ambiguous || !isNum(f.probability) || (f.outcome !== 0 && f.outcome !== 1) || !f.outcomeDefinition || !f.horizon) {
                skipped.push({ id: f && f.id, reason: 'Unresolved, ambiguous, or missing a binary outcome definition.' });
                return;
            }
            scored.push({ id: f.id, horizon: f.horizon, score: Math.pow(f.probability - f.outcome, 2) });
        });
        var byHorizon = {};
        scored.forEach(function (s) {
            byHorizon[s.horizon] = byHorizon[s.horizon] || [];
            byHorizon[s.horizon].push(s.score);
        });
        var means = {};
        Object.keys(byHorizon).forEach(function (h) {
            var xs = byHorizon[h];
            means[h] = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length;
        });
        return { scored: scored, skipped: skipped, meanByHorizon: means };
    }

    function applyOps(F, inputs, ops) {
        var x = clone(inputs);
        (ops || []).forEach(function (op) {
            if (op.type === 'scale') Object.keys(x.series[op.key]).forEach(function (k) { x.series[op.key][k] *= op.factor; });
            else if (op.type === 'add') Object.keys(x.series[op.key]).forEach(function (k) { x.series[op.key][k] += op.value; });
            else if (op.type === 'fill') Object.keys(x.series[op.key]).forEach(function (k) { x.series[op.key][k] = op.value; });
            else if (op.type === 'set') x = F.applyOverrides(x, (function () { var o = {}; o[op.path] = op.value; return o; })());
        });
        return x;
    }

    function tenazValue(T, F, data, base, ops) {
        return T.evaluate(data, applyOps(F, base, ops)).perShare;
    }

    function impliedCases(T, F, data, base, price) {
        function value(ops) { return tenazValue(T, F, data, base, ops); }
        var cases = [
            { id: 'ttf', label: 'Constant TTF shift', unit: 'EUR/MWh', base: 0, lo: -40, hi: 120, ops: function (v) { return [{ type: 'add', key: 'ttf', value: v }]; } },
            { id: 'decline', label: 'Netherlands base decline, the production-path lever', unit: 'fraction', base: base.scalars.nlBaseDecline, lo: 0.02, hi: 0.40, ops: function (v) { return [{ type: 'set', path: 'scalars.nlBaseDecline', value: v }]; } },
            { id: 'efficiency', label: 'Capital efficiency', unit: 'C$000 per boe/d', base: base.series.capitalEfficiency['2027Q1'], lo: 6, hi: 80, ops: function (v) { return [{ type: 'fill', key: 'capitalEfficiency', value: v }]; } },
            { id: 'discount', label: 'Discount rate', unit: 'fraction', base: base.scalars.discountRate, lo: 0.04, hi: 0.30, ops: function (v) { return [{ type: 'set', path: 'scalars.discountRate', value: v }]; } },
            { id: 'contingent', label: '2C commercial conversion used by the DCF', unit: 'fraction of 2C', base: 0, lo: 0, hi: 1, ops: function (v) { return [{ type: 'set', path: 'scalars.includeContingent', value: v > 0 ? 1 : 0 }, { type: 'set', path: 'scalars.contingentChance', value: v }]; } }
        ];
        return cases.map(function (c) {
            var sol = solveOne(function (v) { return value(c.ops(v)); }, price, c.lo, c.hi, { tol: 0.02 });
            return {
                id: c.id,
                label: c.label,
                unit: c.unit,
                base: c.base,
                lo: c.lo,
                hi: c.hi,
                implied: sol.ok ? sol.value : null,
                difference: sol.ok ? sol.value - c.base : null,
                ok: sol.ok,
                reason: sol.ok ? '' : sol.reason,
                shape: sol.shape || null,
                atLow: value(c.ops(c.lo)),
                atHigh: value(c.ops(c.hi)),
                infeasible: c.id === 'contingent' && sol.ok && sol.value > 1
            };
        });
    }

    return {
        isNum: isNum,
        sampleCurve: sampleCurve,
        curveShape: curveShape,
        solveOne: solveOne,
        resourceBook: resourceBook,
        conversionCase: conversionCase,
        sequentialBridge: sequentialBridge,
        optionPayoff: optionPayoff,
        quoteUsable: quoteUsable,
        longOption: longOption,
        debitSpread: debitSpread,
        expiryPnl: expiryPnl,
        blackScholes: blackScholes,
        appendForecastVersion: appendForecastVersion,
        brierScore: brierScore,
        applyOps: applyOps,
        tenazValue: tenazValue,
        impliedCases: impliedCases
    };
});
