// Football-field and blend helpers, checked against the real Tenaz model.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const V = require('../model/valuation-core.js');
global.KutunFin = require('../model/fin-core.js');
const T = require('../model/tenaz-model.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../model/tenaz-data.json'), 'utf8'));

// Blend: weights must total 100%; a blank weight is left out and never redistributed.
const values = { dcf: 0, nav: 17.6, comps: 32.3 };
assert.strictEqual(V.blend(null, values).ok, false);
assert.strictEqual(V.blend({ dcf: 0.5, nav: 0.3, comps: '' }, values).ok, false);
assert.ok(/80%/.test(V.blend({ dcf: 0.5, nav: 0.3, comps: '' }, values).reason));
assert.ok(Math.abs(V.blend({ dcf: 0.5, nav: 0.5, comps: '' }, values).value - 8.8) < 1e-9);
assert.ok(Math.abs(V.blend({ dcf: 0.4, nav: 0.4, comps: 0.2 }, values).value - (7.04 + 6.46)) < 1e-9);
assert.strictEqual(V.blend({ dcf: 0.5, nav: 0, comps: 0.5 }, { dcf: 1, nav: 2, comps: null }).ok, false);
assert.strictEqual(V.blend({ dcf: 1, nav: 0, comps: 0 }, { dcf: 1, nav: 2, comps: null }).value, 1);
assert.strictEqual(V.blend({ dcf: 1.5, nav: -0.5, comps: '' }, values).ok, false);

// One observation is a point, not a range.
const one = V.range([32.3], null);
assert.deepStrictEqual([one.low, one.base, one.high], [null, 32.3, null]);
assert.deepStrictEqual(V.range([3, 1, 2], 2), { low: 1, base: 2, high: 3, count: 3 });
assert.strictEqual(V.range([null, NaN], null).base, null);

// Peers: only confirmed CAD figures with positive FFO.
const tenaz = { ltmFfo: 100, netDebt: 50, shares: 10 };
const peers = [
    { name: 'A', confirmed: true, currency: 'CAD', marketCap: 300, netDebt: 100, ffo: 100 },
    { name: 'B', confirmed: true, currency: 'USD', marketCap: 300, netDebt: 100, ffo: 100 },
    { name: 'C', confirmed: false, currency: 'CAD', marketCap: 300, netDebt: 100, ffo: 100 },
    { name: 'D', confirmed: true, currency: 'CAD', marketCap: 300, netDebt: null, ffo: 100 }
];
const c = V.comparables(peers, tenaz);
assert.deepStrictEqual(c.points.map((p) => p.name), ['A']);
assert.strictEqual(c.points[0].perShare, 35);

// Axis covers every value, starts at zero for positive data and has round ticks.
const ax = V.axis([0, 47.99, 31.57]);
assert.ok(ax.min === 0 && ax.max > 47.99 && ax.at(ax.max) === 100 && ax.ticks[0] === 0);
assert.ok(V.axis([-5, 10]).min <= -5);
assert.strictEqual(V.gap(24, 48), -0.5);

// Annual roll-up keeps the totals of the quarterly model.
const inputs = T.buildDefaultInputs(data);
const run = T.evaluate(data, inputs);
const rows = run.forecast.rows, years = V.years(rows);
assert.strictEqual(years[0].label, 'Q4 2026');
assert.strictEqual(years[1].label, '2027');
assert.strictEqual(years[1].parts.length, 4);
const total = (f) => years.reduce((s, y) => s + V.rollup(y.parts, f, 'sum'), 0);
['sales', 'ebitda', 'ufcf', 'cashTax'].forEach((k) => assert.ok(Math.abs(total((r) => r[k]) - rows.reduce((s, r) => s + r[k], 0)) < 1e-3, k));
const boe = V.rollup(years[1].parts, (r) => r.totalBoe, 'avg');
assert.ok(Math.abs(boe * 365 - years[1].parts.reduce((s, r) => s + r.totalBoe * r.days, 0)) < 1e-6);
assert.strictEqual(V.rollup(years[1].parts, (r) => r.nlLossClose, 'end'), years[1].parts[3].nlLossClose);

// Unchanged model outputs: the values recorded before the page was redesigned.
assert.ok(Math.abs(run.perShare - 7.545856073749895) < 1e-9);
assert.ok(Math.abs(run.bridge.commonPerShare - 7.545856073749895) < 1e-9);
assert.ok(Math.abs(T.navTable(data, inputs, true).perShare - 25.172996867248393) < 1e-9);
console.log('valuation core tests passed');
