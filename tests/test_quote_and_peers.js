'use strict';
const assert = require('assert');
const Q = require('../model/quote-rule.js');
const P = require('../model/peer-screen.js');
const peers = require('../model/peer-bridges.json');

const filed = { value: 42.11, date: '2026-12-15', currency: 'CAD', source: 'filed' };
const fixture = {
    instrument: 'tsx:TNZ',
    currency: 'CAD',
    providerSymbol: 'TNZ.TO',
    retrievedAt: '2026-12-16T19:56:25Z',
    sessions: [
        { date: '2026-12-15', rawClose: 42.11, adjustedClose: 42.11 },
        { date: '2026-12-16', rawClose: 44.41, adjustedClose: 44.41 }
    ]
};
const chosen = Q.select(fixture, filed, null, '2026-12-16T19:56:25Z');
assert.strictEqual(chosen.eligible, true);
assert.strictEqual(chosen.fallback, false);
assert.strictEqual(chosen.value, 42.11);
assert.strictEqual(chosen.date, '2026-12-15');
assert.strictEqual(chosen.currency, 'CAD');
assert.ok(chosen.rejectedIncomplete);
assert.notStrictEqual(chosen.rejectedIncomplete.rawClose, 42.11);

const broken = Q.select({ instrument: 'other', currency: 'USD' }, filed, null, '2026-12-16T19:56:25Z');
assert.strictEqual(broken.fallback, true);
assert.strictEqual(broken.value, 42.11);

assert.strictEqual(P.penceToPounds(239.2), 2.392);
const sets = P.subsets(peers);
assert.strictEqual(sets.ffo.count, 1);
assert.ok(Math.abs(sets.ffo.median - (4061.7 / 941.2)) < 1e-9);
assert.strictEqual(sets.ebitdax.count, 1);
assert.ok(sets.ebitdax.median > 1 && sets.ebitdax.median < 1.2);
assert.ok(sets.ebitdax.excluded.indexOf('approximate cross-check') >= 0);
const serica = peers.companies.filter(function (c) { return c.name === 'Serica Energy'; })[0];
assert.strictEqual(serica.eligible.length, 0);
assert.ok(serica.sharesAfterPlacing.value > serica.sharesBeforePlacing.value);
const harbour = peers.companies.filter(function (c) { return c.name === 'Harbour Energy'; })[0];
assert.ok(Math.abs(harbour.marketCap.value - (harbour.shares.value * harbour.price.gbp / 1e6)) < 0.2);

const tenaz = { quantity: 10, entry: 42.17, market: chosen.value };
const pnl = (tenaz.market - tenaz.entry) * tenaz.quantity;
assert.ok(Math.abs(pnl - (-0.60)) < 0.02);
assert.ok(Math.abs((tenaz.market / tenaz.entry - 1) * 100 + 0.142281) < 0.01);

console.log('quote and peer tests passed');
