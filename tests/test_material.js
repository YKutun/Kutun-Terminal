// Material news date bounds and saved-quote status.
// Run: node tests/test_material.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'material.js'), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'material.js' });
const M = sandbox.KutunMaterial;

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const zone = 'America/Toronto';
const items = [
    { headline: 'Late UTC item', url: 'https://example.com/a', time: '2026-12-15T03:00:00Z', tickers: ['SAMPLE'], categories: ['earnings'], publisher: 'Example' },
    { headline: 'Late UTC item', url: 'https://example.com/a', time: '2026-12-15T03:00:00Z', tickers: ['SAMPLE'], categories: ['earnings'], publisher: 'Example' },
    { headline: 'Toronto morning', url: 'https://example.com/b', time: '2026-12-15T15:00:00Z', tickers: [], categories: ['macro'], publisher: 'Example' },
    { headline: 'January item', url: 'https://example.com/c', time: '2026-01-02T15:00:00Z', tickers: ['OTHER'], categories: [], publisher: 'Example' }
];

assert('a UTC instant before Toronto midnight stays on the previous local date', M.calendarDate('2026-12-15T03:00:00Z', zone) === '2026-12-14');
const today = M.filterItems(items, { range: 'today', today: '2026-12-15', timeZone: zone });
assert('today excludes the previous Toronto date and drops the duplicate', today.items.length === 1 && today.items[0].url === 'https://example.com/b');
const week = M.filterItems(items, { range: '7d', today: '2026-12-15', timeZone: zone });
assert('last 7 days includes both December items', week.items.length === 2 && week.start === '2026-12-09' && week.end === '2026-12-15');
const ytd = M.filterItems(items, { range: 'ytd', today: '2026-12-15', timeZone: zone });
assert('year to date starts on January 1 and sorts latest first', ytd.start === '2026-01-01' && ytd.items[0].url === 'https://example.com/b' && ytd.items.length === 3);
const custom = M.filterItems(items, { range: 'custom', today: '2026-12-15', customStart: '2026-12-01', timeZone: zone });
assert('custom stops at today', custom.start === '2026-12-01' && custom.items.length === 2);
const material = M.filterItems(items, { range: 'ytd', today: '2026-12-15', timeZone: zone, materialOnly: true });
assert('material filter drops an uncategorized item', material.items.length === 2 && material.items.every(item => item.categories.length > 0));
const ticker = M.filterItems(items, { range: 'ytd', today: '2026-12-15', timeZone: zone, ticker: 'sample' });
assert('ticker filter keeps the matching item', ticker.items.length === 1 && ticker.items[0].tickers[0] === 'SAMPLE');

const quote = M.quoteFromSaved({ SAMPLE: { historical_prices: { '2026-11-01': 10, '2026-12-01': 12 } } }, 'sample');
assert('saved quote uses the latest dated close and names the file', quote.status === 'ok' && quote.price === 12 && quote.timestamp === '2026-12-01' && quote.timing === 'end-of-day' && quote.currency.indexOf('not recorded') >= 0);
const missing = M.quoteFromSaved({}, 'ZZZZ');
assert('a missing symbol is unavailable', missing.status === 'unavailable');

console.log('\nResults: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
