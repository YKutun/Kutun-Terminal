'use strict';
const assert = require('assert');
const C = require('../research/coverage-core.js');

const iso = '2026-12-23T20:00:00.000Z';
const nutrien = C.nutrienCandidate(iso);
assert.strictEqual(nutrien.issuerId, 'issuer:nutrien');
assert.strictEqual(nutrien.primaryListing, 'TSX:NTR');
assert.strictEqual(nutrien.listings.length, 2);
assert.strictEqual(nutrien.listings[0].quoteCurrency, 'CAD');
assert.strictEqual(nutrien.listings[1].quoteCurrency, 'USD');
assert.strictEqual(nutrien.reportingCurrency, 'USD');
assert.strictEqual(nutrien.holding, false);
assert.strictEqual(nutrien.stage, 'screening');
assert.ok(nutrien.claims.every(function (claim) { return claim.status === 'unverified' || claim.status === 'partially verified'; }));
assert.ok(nutrien.claims.filter(function (claim) { return claim.id === 'ntr-upside'; })[0].status === 'unverified');
assert.ok(!/\$[0-9]/.test(nutrien.claims.filter(function (claim) { return claim.id === 'ntr-upside'; })[0].text));

const first = C.upsertCandidate(C.emptyDoc(), nutrien, iso);
assert.strictEqual(first.ok, true);
const dup = C.upsertCandidate(first.doc, Object.assign({}, nutrien, { id: 'coverage-nutrien-nyse' }), iso);
assert.strictEqual(dup.ok, false);
assert.ok(dup.error.indexOf('already covered') >= 0);

const parsed = C.parseIntake('Cheap gas helps nitrogen.\nRetail diversifies earnings.', 'https://example.test/pitch', '2026-12-20');
assert.strictEqual(parsed.claims.length, 2);
assert.strictEqual(parsed.claims[0].status, 'unverified');
assert.ok(parsed.note.indexOf('No inference service') >= 0);

const screen = C.nutrienScreen();
assert.strictEqual(screen.reportingCurrency, 'USD');
assert.strictEqual(screen.segments.length, 4);
assert.strictEqual(C.netDebt(screen), 1972 + 1420 + 9414 + 348 + 964 - 919);
const val = C.valuationScreen(screen, null);
assert.strictEqual(val.evEbitda, null);
assert.strictEqual(val.equityCashFlowYield, null);
assert.ok(val.dividendCoverageDefinition.indexOf('Buybacks are excluded') >= 0);
assert.ok(val.equityCashFlowYieldDefinition.indexOf('Enterprise free cash flow is not used') >= 0);

const checks = C.claimChecks();
assert.ok(checks.some(function (row) { return row.claim.indexOf('4% perpetual growth') >= 0 && row.status === 'unverified'; }));
assert.ok(checks.some(function (row) { return row.claim.indexOf('price floor') >= 0 && row.status === 'rejected'; }));

const matrix = C.exposureMatrix();
assert.strictEqual(matrix.length, 9);
assert.ok(matrix.every(function (row) { return row.tenaz.source && row.nutrien.source && row.tenaz.direction && row.nutrien.mechanism; }));
assert.ok(C.comparisonNotes().offsets[0].indexOf('not labeled a hedge') >= 0);

const preview = C.allocationPreview({ holdingValue: 485.4, hypotheticalCapital: 1000, cash: null });
assert.strictEqual(preview.bookedTrade, false);
assert.strictEqual(preview.unknownSensitivity, 'unknown');
assert.strictEqual(preview.recordedCandidateWeight, 0);
assert.strictEqual(preview.afterRecordedCandidateWeight, 0);
assert.ok(preview.denominatorNote.indexOf('unknown') >= 0);
const unknownPreview = C.allocationPreview({ holdingValue: null, hypotheticalCapital: 1000, cash: null });
assert.strictEqual(unknownPreview.recordedHoldingWeight, null);
assert.strictEqual(unknownPreview.unknownSensitivity, 'unknown');

const exported = C.publicExport({ schema: C.SCHEMA, candidates: [{ id: 'x', pastedText: 'secret pitch', privateNotes: 'note' }], previews: [{ capital: 1 }] }, false);
assert.ok(!exported.candidates[0].pastedText);
assert.strictEqual(exported.previews.length, 0);

assert.strictEqual(C.isDemonstrationReview({ id: C.DEMO_REVIEW_ID }), true);
assert.strictEqual(C.isDemonstrationReview({ id: 'review-2026-12-23T17:25:08.979Z' }), false);

console.log('coverage tests passed');
