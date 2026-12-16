'use strict';
const assert = require('assert');
const H = require('../holdings.js');

const buy = { id: 'lot-a', owner: 'Me', account: 'Personal', company: 'Example', ticker: 'ABC', exchange: 'TSX', quantity: 2, purchase_date: '2026-01-02', entry_price: 10, currency: 'CAD', fees: null, source: 'user-reported' };
const doc = { schema: 'kutun_holdings_v1', holdings: [buy, Object.assign({}, buy, { id: 'lot-b', quantity: 1, entry_price: 12, purchase_date: '2026-02-02' })] };
const checked = H.validatePrivate(doc);
assert.strictEqual(checked.ok, true, checked.errors.join('; '));
const lots = H.fileToLots(checked.rows);
assert.strictEqual(H.fileToLots(checked.rows).length, lots.length);
const grouped = H.aggregate(lots, function () { return { value: 11, date: '2026-01-03', source: 'test', currency: 'CAD' }; });
assert.strictEqual(grouped.length, 1);
assert.strictEqual(grouped[0].quantity, 3);
assert.strictEqual(grouped[0].feesUnknown, true);
assert.strictEqual(H.costBeforeFees(10, 42.17), 421.7);
assert.ok(Math.abs(H.priceChange(42.17, 42.11) * 100 + 0.142281) < 0.000001);

const other = Object.assign({}, buy, { id: 'lot-c', owner: 'Other', ticker: 'ZZZ' });
const split = H.aggregate(H.fileToLots([buy, other]), function () { return null; });
assert.strictEqual(split.length, 2);

assert.ok(H.validatePrivate({ holdings: [] }).errors[0].indexOf('schema') >= 0);
assert.ok(!H.validatePrivate({ schema: 'kutun_holdings_v1', holdings: [Object.assign({}, buy, { purchase_date: '2026-13-40' })] }).ok);
assert.ok(!H.validatePrivate({ schema: 'kutun_holdings_v1', holdings: [Object.assign({}, buy, { currency: 'cad' })] }).ok);
assert.ok(!H.validatePrivate({ schema: 'kutun_holdings_v1', holdings: [buy, Object.assign({}, buy)] }).ok);
assert.strictEqual(H.fileToLots(H.validatePrivate({ schema: 'kutun_holdings_v1', holdings: [buy, Object.assign({}, buy)] }).rows).length, 1);

const legacy = { lots: [{ id: 'old', ownerId: 'me', name: 'Example', ticker: 'ABC', listing: 'TSX', quantity: 2, purchaseDate: '2026-01-02', executionPrice: 10, currency: 'CAD', fees: null, source: 'user-reported' }] };
assert.strictEqual(H.mergeImport({ schema: 'kutun_holdings_v1', holdings: [buy] }, legacy).ok, false);
const imported = H.mergeImport({ schema: 'kutun_holdings_v1', holdings: [] }, legacy);
assert.strictEqual(imported.ok, true);
assert.strictEqual(imported.doc.holdings.length, 1);
assert.strictEqual(imported.doc.holdings[0].fees, null);
assert.strictEqual(H.publicExport('10 shares', false).indexOf('10 shares'), -1);
assert.strictEqual(H.quoteStatus(null, '2026-12-16'), 'unavailable');
assert.strictEqual(H.quoteStatus({ value: 1, date: '2026-01-01' }, '2026-12-16'), 'stale');
console.log('private holdings tests passed');
