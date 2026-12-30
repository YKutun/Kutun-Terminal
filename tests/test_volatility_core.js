'use strict';
const assert = require('assert');
const V = require('../volatility-core.js');

const labels = [];
const prices = [];
for (let i = 0; i < 80; i++) {
    labels.push('2026-01-' + String((i % 28) + 1).padStart(2, '0') + '-' + i);
    prices.push(100 * Math.pow(1.01, i));
}
// Use ISO-like unique dates.
for (let i = 0; i < 80; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    labels[i] = d.toISOString().slice(0, 10);
}

const r1 = V.sessionReturn(labels, prices, 1);
assert.ok(r1.ok && Math.abs(r1.value - 0.01) < 1e-12);
const vol = V.realizedVol(labels, prices, 20);
assert.ok(vol.ok && vol.value < 1e-10);
assert.strictEqual(V.realizedVol(labels.slice(0, 10), prices.slice(0, 10), 20).ok, false);

const gappedLabels = labels.slice();
const gappedPrices = prices.slice();
gappedPrices[70] = null;
const cleaned = V.cleanSeries(gappedLabels, gappedPrices);
assert.strictEqual(cleaned.prices.length, 79);
assert.ok(V.sessionReturn(gappedLabels, gappedPrices, 1).ok);

const vix = V.summarize('VIX', labels, prices, '2026-03-22', 'implied');
assert.strictEqual(vix.vol20.ok, false);
assert.ok(/implied/.test(vix.vol20.reason));

const pct = V.volPercentile(labels, prices, 20);
assert.ok(pct.ok && pct.value > 0 && pct.value <= 1);
assert.strictEqual(V.freshness('2026-12-01', '2026-12-29').status, 'stale');
assert.strictEqual(V.freshness('2026-12-29', '2026-12-29').status, 'dated');

console.log('volatility core tests passed');
