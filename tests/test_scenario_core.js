'use strict';
const assert = require('assert');
const fs = require('fs');
const S = require('../world/scenario-core.js');
const P = require('../portfolio-core.js');

const branches = [
    { id: 'a', probability: 0.4, scenarioReturn: 0.10 },
    { id: 'b', probability: 0.4, scenarioReturn: -0.05 },
    { id: 'c', probability: 0.2, scenarioReturn: -0.20 }
];
assert.strictEqual(S.validateProbabilities(branches).ok, true);
assert.strictEqual(S.validateProbabilities([{ probability: 0.4 }, { probability: 0.4 }]).ok, false);
assert.ok(Math.abs(S.expectedReturn(branches).value - (0.04 - 0.02 - 0.04)) < 1e-12);
assert.strictEqual(S.expectedReturn([{ id: 'a', probability: 1 }]).ok, false);

const shifted = S.probabilitySensitivity(branches, 'a', 0.5);
assert.ok(shifted.ok);

assert.strictEqual(S.exposureImpact({ TNZ: 1 }, null).reason, 'Exposure not modelled');
assert.strictEqual(S.exposureImpact({ TNZ: 1 }, {}).reason, 'Exposure not modelled');
assert.ok(Math.abs(S.exposureImpact({ TNZ: 1 }, { TNZ: -0.1 }).value + 0.1) < 1e-12);

const aligned = S.eventAlignment('2026-12-28', '2026-12-28', ['2026-12-24', '2026-12-28', '2026-12-29']);
assert.strictEqual(aligned.baselineDate, '2026-12-24');
const weekend = S.eventAlignment('2026-02-28', '2026-03-02', ['2026-02-27', '2026-03-02']);
assert.strictEqual(weekend.reactDate, '2026-03-02');
assert.strictEqual(weekend.baselineDate, '2026-02-27');

const doc = JSON.parse(fs.readFileSync('world/cases/cuba-2026-12.json', 'utf8'));
assert.strictEqual(S.preserveVersions(doc).ok, true);
assert.strictEqual(S.validateProbabilities(S.currentVersion(doc).branches).ok, true);
const frozen = JSON.stringify(doc.versions[0]);
doc.versions.push({ id: 'v2', branches: doc.versions[0].branches });
doc.currentVersion = 'v2';
assert.strictEqual(JSON.stringify(doc.versions[0]), frozen);
assert.strictEqual(S.preserveVersions(doc).count, 2);

assert.strictEqual(P.scenarioImpact({ TNZ: 1 }, { factor: 'oil', shock: -0.1 }, {}).reason, 'Exposure not modelled');
assert.strictEqual(P.volatility([100, 101, 102]).ok, false);

console.log('scenario core tests passed');
