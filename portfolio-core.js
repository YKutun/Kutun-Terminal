// Portfolio performance and risk. Pure calculations. Missing inputs stay missing; they are not treated as zero.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunPortfolio = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var MIN_VOL_RETURNS = 20;
    var MIN_CORR_RETURNS = 20;

    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function round2(n) { return Math.round((n + 1e-9) * 100) / 100; }

    function lastOnOrBefore(labels, prices, date) {
        if (!labels || !prices || !date) return null;
        var found = null;
        for (var i = 0; i < labels.length; i++) {
            if (labels[i] > date) break;
            if (isNum(prices[i])) found = { date: labels[i], value: prices[i] };
        }
        return found;
    }

    function seriesFromMap(map) {
        var labels = Object.keys(map || {}).sort();
        return { labels: labels, prices: labels.map(function (d) { return map[d]; }) };
    }

    // Convert one amount into CAD. CAD passes through. A missing rate stays missing.
    function toCad(amount, currency, date, fx) {
        if (!isNum(amount)) return { ok: false, reason: 'amount missing' };
        var ccy = String(currency || '').toUpperCase();
        if (ccy === 'CAD') return { ok: true, value: amount, rate: 1, rateDate: date };
        var pair = fx && fx[ccy + '/CAD'] ? ccy + '/CAD' : (fx && fx['USD/CAD'] && ccy === 'USD' ? 'USD/CAD' : '');
        if (!pair) return { ok: false, reason: 'no CAD rate for ' + (ccy || 'unknown currency') };
        var hit = lastOnOrBefore(fx[pair].labels, fx[pair].prices, date);
        if (!hit) return { ok: false, reason: 'no ' + pair + ' rate on or before ' + date };
        return { ok: true, value: amount * hit.value, rate: hit.value, rateDate: hit.date, pair: pair };
    }

    function flowSign(type) {
        if (type === 'deposit' || type === 'dividend') return 1;
        if (type === 'withdrawal' || type === 'fee') return -1;
        return 0;
    }

    // External flows change contributed capital. Buys and sells move cash into positions and are not contributions.
    function contributions(flows) {
        var rows = flows || [];
        if (!rows.length) return { ok: false, reason: 'No deposits or withdrawals are recorded.' };
        var net = 0;
        for (var i = 0; i < rows.length; i++) {
            var f = rows[i];
            if (f.type !== 'deposit' && f.type !== 'withdrawal') continue;
            if (!isNum(f.amountCad)) return { ok: false, reason: 'A cash flow has no CAD amount.' };
            net += f.type === 'deposit' ? f.amountCad : -f.amountCad;
        }
        return { ok: true, value: round2(net) };
    }

    function applyLedger(startCash, flows) {
        var cash = startCash;
        var invested = 0;
        var income = 0;
        var fees = 0;
        var unknownFee = false;
        (flows || []).forEach(function (f) {
            if (f.type === 'fee' && f.amountCad == null) { unknownFee = true; return; }
            if (!isNum(f.amountCad) && f.type !== 'buy' && f.type !== 'sell') return;
            if (f.type === 'deposit') cash += f.amountCad;
            else if (f.type === 'withdrawal') cash -= f.amountCad;
            else if (f.type === 'dividend') { cash += f.amountCad; income += f.amountCad; }
            else if (f.type === 'fee') { cash -= f.amountCad; fees += f.amountCad; }
            else if (f.type === 'buy') { cash -= f.amountCad; invested += f.amountCad; }
            else if (f.type === 'sell') { cash += f.amountCad; invested -= f.costCad; }
        });
        return { cash: cash, invested: invested, income: income, fees: fees, unknownFee: unknownFee };
    }

    function buySell(lots) {
        var qty = 0, cost = 0, realized = 0;
        (lots || []).forEach(function (lot) {
            var q = Number(lot.quantity);
            var px = Number(lot.price);
            if (!(q > 0) || !isNum(px)) return;
            if (lot.side === 'sell') {
                var avg = qty ? cost / qty : null;
                if (avg == null || q > qty + 1e-9) return;
                realized += q * (px - avg);
                cost -= q * avg;
                qty -= q;
            } else {
                qty += q;
                cost += q * px + (isNum(lot.fee) ? lot.fee : 0);
            }
        });
        return { quantity: qty, cost: round2(cost), realized: round2(realized), averageCost: qty ? cost / qty : null };
    }

    function drawdown(values) {
        if (!values || values.length < 2) return { ok: false, reason: 'Need at least two portfolio values.' };
        var peak = values[0], maxDd = 0, troughAt = 0, peakAt = 0, recoveredAt = null;
        var peakIndex = 0;
        for (var i = 1; i < values.length; i++) {
            if (!isNum(values[i])) return { ok: false, reason: 'A portfolio value is missing.' };
            if (values[i] > peak) { peak = values[i]; peakIndex = i; }
            var dd = peak ? values[i] / peak - 1 : 0;
            if (dd < maxDd) { maxDd = dd; troughAt = i; peakAt = peakIndex; recoveredAt = null; }
            if (maxDd < 0 && recoveredAt == null && i > troughAt && values[i] >= values[peakAt]) recoveredAt = i;
        }
        return {
            ok: true,
            maxDrawdown: maxDd,
            peakIndex: peakAt,
            troughIndex: troughAt,
            recoverySteps: recoveredAt == null ? null : recoveredAt - troughAt,
            recovered: recoveredAt != null
        };
    }

    function volatility(values) {
        if (!values || values.length < MIN_VOL_RETURNS + 1) {
            return { ok: false, reason: 'Need at least ' + MIN_VOL_RETURNS + ' daily returns. This window has ' + Math.max(0, (values || []).length - 1) + '.' };
        }
        var rets = [];
        for (var i = 1; i < values.length; i++) {
            if (!isNum(values[i]) || !isNum(values[i - 1]) || values[i - 1] === 0) return { ok: false, reason: 'A daily value is missing.' };
            rets.push(values[i] / values[i - 1] - 1);
        }
        var mean = rets.reduce(function (s, r) { return s + r; }, 0) / rets.length;
        var varSum = rets.reduce(function (s, r) { return s + (r - mean) * (r - mean); }, 0) / (rets.length - 1);
        return { ok: true, value: Math.sqrt(varSum) * Math.sqrt(252), n: rets.length };
    }

    function alignReturns(a, b) {
        var map = {};
        (b.labels || []).forEach(function (d, i) { if (isNum(b.prices[i])) map[d] = b.prices[i]; });
        var left = [], right = [];
        for (var i = 1; i < (a.labels || []).length; i++) {
            var d0 = a.labels[i - 1], d1 = a.labels[i];
            if (!isNum(a.prices[i]) || !isNum(a.prices[i - 1]) || !isNum(map[d0]) || !isNum(map[d1]) || a.prices[i - 1] === 0 || map[d0] === 0) continue;
            left.push(a.prices[i] / a.prices[i - 1] - 1);
            right.push(map[d1] / map[d0] - 1);
        }
        return { left: left, right: right };
    }

    function correlation(a, b) {
        var aligned = alignReturns(a, b);
        if (aligned.left.length < MIN_CORR_RETURNS) {
            return { ok: false, reason: 'Need at least ' + MIN_CORR_RETURNS + ' aligned daily returns. This pair has ' + aligned.left.length + '.' };
        }
        var n = aligned.left.length;
        var mx = aligned.left.reduce(function (s, v) { return s + v; }, 0) / n;
        var my = aligned.right.reduce(function (s, v) { return s + v; }, 0) / n;
        var num = 0, dx = 0, dy = 0;
        for (var i = 0; i < n; i++) {
            var x = aligned.left[i] - mx, y = aligned.right[i] - my;
            num += x * y; dx += x * x; dy += y * y;
        }
        if (!dx || !dy) return { ok: false, reason: 'One series has no variation.' };
        return { ok: true, value: num / Math.sqrt(dx * dy), n: n };
    }

    function benchmarkReturn(bench, startDate, endDate) {
        var start = lastOnOrBefore(bench.labels, bench.prices, startDate);
        var end = lastOnOrBefore(bench.labels, bench.prices, endDate);
        if (!start || !end) return { ok: false, reason: 'Benchmark prices do not cover this window.' };
        if (start.value === 0) return { ok: false, reason: 'Benchmark start price is zero.' };
        return { ok: true, value: end.value / start.value - 1, startDate: start.date, endDate: end.date, start: start.value, end: end.value };
    }

    // Time-weighted return. values[i] is the account value at the end of dates[i].
    // flowsOn[date] is the external flow on that date, positive for a deposit. A deposit is removed from the day's gain.
    function timeWeighted(dates, values, flowsOn) {
        if (!dates || dates.length < 2 || dates.length !== values.length) return { ok: false, reason: 'Need a dated account value on at least two dates.' };
        var growth = 1;
        for (var i = 1; i < dates.length; i++) {
            if (!isNum(values[i]) || !isNum(values[i - 1])) return { ok: false, reason: 'An account value is missing.' };
            var flow = flowsOn && isNum(flowsOn[dates[i]]) ? flowsOn[dates[i]] : 0;
            if (values[i - 1] === 0) {
                if (values[i] === flow) continue;
                return { ok: false, reason: 'An account value is zero before a market move.' };
            }
            growth *= (values[i] - flow) / values[i - 1];
        }
        return { ok: true, value: growth - 1 };
    }

    // Money-weighted return. flows are investor cash flows: deposits negative, withdrawals and ending value positive.
    function moneyWeighted(flows) {
        if (!flows || flows.length < 2) return { ok: false, reason: 'Need dated cash flows and an ending value.' };
        var r = 0.1;
        for (var n = 0; n < 40; n++) {
            var f = 0, df = 0;
            var t0 = Date.parse(flows[0].date + 'T00:00:00Z');
            flows.forEach(function (row) {
                var years = (Date.parse(row.date + 'T00:00:00Z') - t0) / (365.25 * 86400000);
                var den = Math.pow(1 + r, years);
                f += row.amount / den;
                df += -years * row.amount / (den * (1 + r));
            });
            if (Math.abs(df) < 1e-12) break;
            var next = r - f / df;
            if (!isFinite(next) || next <= -0.99) return { ok: false, reason: 'The cash flows do not support a money-weighted return.' };
            if (Math.abs(next - r) < 1e-10) { r = next; break; }
            r = next;
        }
        return { ok: true, value: r };
    }

    function scenarioImpact(weights, scenario, exposures) {
        var key = scenario.factor;
        var mapped = exposures && exposures[key];
        if (!mapped) return { ok: false, reason: 'Exposure not modelled' };
        var impact = 0;
        var missing = false;
        Object.keys(weights).forEach(function (id) {
            if (!isNum(mapped[id])) missing = true;
            else impact += weights[id] * scenario.shock * mapped[id];
        });
        if (missing) return { ok: false, reason: 'Exposure not modelled' };
        return { ok: true, value: impact };
    }

    return {
        MIN_VOL_RETURNS: MIN_VOL_RETURNS,
        lastOnOrBefore: lastOnOrBefore,
        seriesFromMap: seriesFromMap,
        toCad: toCad,
        contributions: contributions,
        applyLedger: applyLedger,
        buySell: buySell,
        drawdown: drawdown,
        volatility: volatility,
        correlation: correlation,
        benchmarkReturn: benchmarkReturn,
        timeWeighted: timeWeighted,
        moneyWeighted: moneyWeighted,
        scenarioImpact: scenarioImpact,
        flowSign: flowSign
    };
});
