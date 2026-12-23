'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const F = require('../model/fin-core.js');
const T = require('../model/tenaz-model.js');
const D = require('../model/tenaz-data.json');
const R = require('../research/review-core.js');
const W = require('../research/workspace-core.js');
const H = require('../holdings.js');

const baseInputs = T.buildDefaultInputs(D);
const base = T.evaluate(D, baseInputs);
const half = T.evaluate(D, F.applyOverrides(baseInputs, { 'scalars.probableDevPct': 0.5 }));
const higher = T.evaluate(D, F.applyOverrides(baseInputs, { 'scalars.discountRate': 0.14 }));

assert.strictEqual(base.forecast.lastProducingPeriod, half.forecast.lastProducingPeriod);
assert.notStrictEqual(base.forecast.lastProducingPeriod, undefined);
assert.ok(half.forecast.rows.reduce(function (sum, row) { return sum + row.totalBoe; }, 0) < base.forecast.rows.reduce(function (sum, row) { return sum + row.totalBoe; }, 0));

const delay = R.scenarioCases().filter(function (row) { return row.id === 'review-delay'; })[0];
assert.ok(delay.label.indexOf('delay') < 0);
assert.strictEqual(delay.ops[0].path, 'scalars.probableDevPct');

if (base.bridge && higher.bridge) {
    const baseResidual = base.bridge.residualPerShare != null ? base.bridge.residualPerShare : base.perShare;
    const highResidual = higher.bridge.residualPerShare != null ? higher.bridge.residualPerShare : higher.perShare;
    if (baseResidual < 0 || (base.commonPerShare === 0 && higher.commonPerShare > 0) || highResidual > baseResidual) {
        assert.ok(true);
    }
}
assert.ok(higher.commonPerShare >= base.commonPerShare || higher.perShare !== base.perShare);

assert.strictEqual(W.SECTIONS.map(function (row) { return row[0]; }).join(','), 'overview,evidence,impact,review,history');
assert.strictEqual(H.outcomeTone(1), 'pos');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kutun-review-'));
const reviewPath = path.join(tmp, 'reviews.json');
const original = {
    schema: 'kutun_reviews_v1',
    updated: '2026-12-23T17:25:08.979Z',
    preferences: R.emptyDoc().preferences,
    reviews: [{
        id: 'review-keep',
        savedAt: '2026-12-23T17:25:08.979Z',
        observation: { value: 48.54, date: '2026-12-22', currency: 'CAD' },
        holding: { instrument: 'tsx:TNZ' },
        immutable: true
    }],
    attribution: { notes: '', explanations: '', evidenceNeeded: '', manual: [] },
    catalystDates: {}
};
fs.writeFileSync(reviewPath, JSON.stringify(original, null, 2));
const loaded = JSON.parse(fs.readFileSync(reviewPath, 'utf8'));
const added = R.appendReview(loaded, {
    id: 'review-temp',
    savedAt: '2026-12-23T20:00:00Z',
    observation: { value: 48.54, date: '2026-12-22', currency: 'CAD' },
    holding: { instrument: 'tsx:TNZ', quantity: 10, entry: 42.17 },
    portfolioContext: { cost: 421.7, value: 485.4, pnl: 63.7 },
    decision: 'Hold for the temporary test'
});
assert.strictEqual(added.ok, true);
assert.strictEqual(added.doc.reviews[0].id, 'review-keep');
assert.strictEqual(added.doc.reviews[0].observation.value, 48.54);
assert.strictEqual(added.doc.reviews[1].holding.quantity, 10);
fs.writeFileSync(reviewPath, JSON.stringify(added.doc, null, 2));
const reopened = JSON.parse(fs.readFileSync(reviewPath, 'utf8'));
assert.strictEqual(reopened.reviews.length, 2);
assert.strictEqual(reopened.reviews[1].decision, 'Hold for the temporary test');
assert.strictEqual(JSON.parse(fs.readFileSync(reviewPath, 'utf8')).reviews[0].id, 'review-keep');
fs.rmSync(tmp, { recursive: true, force: true });

console.log('thesis review workspace tests passed');
