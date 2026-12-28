// News list and event-study helpers. No DOM: rendering is checked in the browser.
'use strict';
const assert = require('assert');
const N = require('../news.js');
const E = require('../events.js');

const now = Date.parse('2026-12-27T12:00:00Z');
const at = (h) => new Date(now - h * 3600000).toISOString();
const item = (id, h, score, extra) => Object.assign({ headline: id, published_at: at(h), importance: { tier: 'Low', score }, categories: ['Energy'] }, extra);
const doc = { status: 'success', fetchedAt: at(1), providers: [{ status: 'ok' }, { status: 'empty' }, { status: 'failed' }],
    items: [item('a', 2, 3), item('b', 7.9, 9), item('c', 20, 5, { categories: ['Trade'] }), item('d', 100, 12), item('old', 169, 20), item('future', -2, 20), { headline: 'undated', importance: { score: 99 } }] };
const ids = (o) => N.select(doc, o, now).map((x) => x.headline).join('');
assert.strictEqual(ids({ window: '8h', sort: 'importance' }), 'ba');
assert.strictEqual(ids({ window: '8h', sort: 'time' }), 'ab');
assert.strictEqual(ids({ window: '24h', sort: 'importance' }), 'bca');
assert.strictEqual(ids({ window: '7d', sort: 'importance' }), 'dbca');
assert.strictEqual(ids({ window: '7d', sort: 'time', category: 'Trade' }), 'c');

// A failed provider, a failed refresh, a quiet refresh and a missing file read differently.
assert.ok(/^2 of 3 sources answered/.test(N.summary(doc, '', now).text) && N.summary(doc, '', now).tone === 'warn');
assert.strictEqual(N.summary(Object.assign({}, doc, { providers: [{ status: 'empty' }] }), '', now).tone, 'ok');
assert.ok(/no source answered/.test(N.summary(Object.assign({}, doc, { status: 'failed' }), '', now).text));
assert.strictEqual(N.summary(null, 'HTTP 404', now).tone, 'bad');
assert.strictEqual(N.summary(Object.assign({}, doc, { fetchedAt: at(40) }), '', now).tone, 'warn');
['javascript:alert(1)', 'data:text/html,x', 'not a url', '', null].forEach((u) => assert.strictEqual(N.safeUrl(u), ''));
assert.strictEqual(N.safeUrl('https://example.com/a'), 'https://example.com/a');

// Event study
const day = (i) => 1000 + i;
const view = (prices) => ({ ok: true, length: prices.length, prices, days: prices.map((_, i) => day(i)), labels: prices.map((_, i) => 'd' + i) });
const up = view(Array.from({ length: 80 }, (_, i) => 100 + i));
const flat = view(Array.from({ length: 80 }, () => 50));
const s = E.study(up, 10, flat, null);
assert.deepStrictEqual(s.cells.map((c) => c.status), ['ok', 'ok', 'ok', 'ok']);
assert.ok(Math.abs(s.cells[2].value - 21 / 110 * 100) < 1e-9);
assert.ok(Math.abs(s.cells[3].relative - 63 / 110 * 100) < 1e-9);
assert.strictEqual(s.drawdown.pct, 0);
const late = E.study(up, 60, flat, null);
assert.deepStrictEqual(late.cells.map((c) => c.status), ['ok', 'ok', 'pending', 'pending']);
assert.strictEqual(late.drawdown.complete, false);
const holed = up.prices.slice(); holed[15] = null;
assert.strictEqual(E.study(view(holed), 10, flat, null).cells[1].status, 'missing');
const dip = view([100, 100, 120, 90, 110].concat(Array(70).fill(110)));
assert.ok(Math.abs(E.study(dip, 1, null, null).drawdown.pct - -25) < 1e-9);
assert.strictEqual(E.study(dip, 1, null, null).cells[0].relative, null);
const yields = E.study(view([4, 4.1, 4.2, 4, 4, 4, 4]), 0, flat, { unit: 'bp', scale: 100 });
assert.ok(Math.abs(yields.cells[0].value - 10) < 1e-9 && yields.volatility === null && yields.cells[0].relative === null);
assert.strictEqual(E.volatility(view([1, 2, 3]), 2), null);
console.log('news and event helper tests passed');
