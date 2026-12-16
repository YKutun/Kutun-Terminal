'use strict';
const assert = require('assert');
const Core = require('../world/timeline-core.js');
const A = require('../world/analogues.js');

const mem = { store: {}, getItem(k) { return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null; }, setItem(k, v) { this.store[k] = String(v); } };
const ev = Core.blankEvent('e1', '2026-12-16T00:00:00.000Z');
ev.title = 'Forecast';
ev.lane = 'geopolitical';
ev.type = 'user-forecast';
ev.officialDate = '2026-01-01';
ev.expectedStart = '2027-01-01';
ev.expectedEnd = '2027-01-01';
const moved = Core.moveForecast(ev, '2027-04-01', '2027-04-15', 'later', '2026-12-16T12:00:00.000Z');
assert.strictEqual(moved.ok, true);
assert.strictEqual(moved.event.officialDate, '2026-01-01');
assert.strictEqual(moved.event.expectedStart, '2027-04-01');
assert.strictEqual(moved.event.revisions[0].previousExpectedStart, '2027-01-01');
ev.type = 'observed';
assert.strictEqual(Core.moveForecast(ev, '2027-04-01', '', 'no', '2026-12-16T12:00:00.000Z').ok, false);

const book = Core.emptyBook();
const added = Core.addEvents(book, [moved.event, moved.event]);
assert.strictEqual(added.added, 1);
assert.strictEqual(Core.writeBook(mem, added.book).ok, true);

const valuation = { schema: 1, kind: 'kutun-valuation', scenarios: {}, edits: { base: { 'scalars.discountRate': 0.113 } } };
const copy = Core.scenarioCopy(valuation, { id: 'timeline-tenaz-ttf', label: 'TTF preview', ops: [{ type: 'scale', key: 'ttf', factor: 1.1 }] });
assert.strictEqual(copy.doc.edits.base['scalars.discountRate'], 0.113);
assert.strictEqual(Core.scenarioCopy(valuation, { id: 'base', label: 'no', ops: [] }).ok, false);
const packet = Core.researchPacket({ question: 'Q', events: [moved.event], includePrivate: false, privateText: 'SECRET' });
assert.ok(packet.indexOf('SECRET') < 0);
assert.ok(packet.indexOf('not established') >= 0);

const series = [
    { date: '2026-01-02', price: 10 },
    { date: '2026-01-05', price: 12 }
];
const win = A.windowReturn(series, '2026-01-03', '1W');
assert.strictEqual(win.ok, true);
assert.strictEqual(win.baseline.date, '2026-01-02');
assert.ok(Math.abs(win.rawReturn - 0.2) < 1e-12);
assert.strictEqual(win.volatility, null);
const missing = A.windowReturn([{ date: '2026-01-02', price: null }], '2026-01-03', '1M');
assert.strictEqual(missing.ok, false);
assert.notStrictEqual(missing.reason, '0');
console.log('timeline tests passed');
