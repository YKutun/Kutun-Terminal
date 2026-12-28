// The browser quote rule and market_calendar.py must agree on TSX closures.
'use strict';
const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');
const Q = require('../model/quote-rule.js');
const code = 'import json,market_calendar as m;print(json.dumps({y:sorted(d.isoformat() for d in m.holidays("TSX",y)) for y in range(2020,2036)}))';
const py = JSON.parse(execFileSync('py', ['-c', code], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
Object.keys(py).forEach((y) => assert.deepStrictEqual(Q.holidays(+y), py[y], 'TSX holidays differ in ' + y));
assert.ok(Q.holidays(2026).includes('2026-12-28') && Q.holidays(2027).includes('2027-01-01'));
console.log('calendar parity passed');
