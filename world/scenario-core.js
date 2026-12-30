// Geopolitical scenario checks. Probabilities are estimates. Missing returns stay missing.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunScenario = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function validateProbabilities(branches) {
        if (!branches || !branches.length) return { ok: false, reason: 'No branches.' };
        var sum = 0;
        for (var i = 0; i < branches.length; i++) {
            if (!isNum(branches[i].probability) || branches[i].probability < 0) return { ok: false, reason: 'A branch probability is missing.' };
            sum += branches[i].probability;
        }
        if (Math.abs(sum - 1) > 1e-9) return { ok: false, reason: 'Mutually exclusive branches must sum to 100%. This set sums to ' + (sum * 100).toFixed(1) + '%.' };
        return { ok: true, sum: sum };
    }

    function expectedReturn(branches) {
        var check = validateProbabilities(branches);
        if (!check.ok) return check;
        var missing = branches.filter(function (b) { return !isNum(b.scenarioReturn); });
        if (missing.length) return { ok: false, reason: 'A scenario return is missing for ' + missing.map(function (b) { return b.id || b.name; }).join(', ') + '.' };
        var value = branches.reduce(function (s, b) { return s + b.probability * b.scenarioReturn; }, 0);
        return { ok: true, value: value };
    }

    function probabilitySensitivity(branches, id, nextProbability) {
        var copy = branches.map(function (b) { return { id: b.id, name: b.name, probability: b.probability, scenarioReturn: b.scenarioReturn }; });
        var target = copy.filter(function (b) { return b.id === id; })[0];
        if (!target) return { ok: false, reason: 'Unknown branch.' };
        var others = copy.filter(function (b) { return b.id !== id; });
        var rest = 1 - nextProbability;
        var oldRest = others.reduce(function (s, b) { return s + b.probability; }, 0);
        if (!(nextProbability >= 0) || nextProbability > 1 || oldRest <= 0) return { ok: false, reason: 'The revised probability is not usable.' };
        target.probability = nextProbability;
        others.forEach(function (b) { b.probability = b.probability / oldRest * rest; });
        return expectedReturn(copy);
    }

    function preserveVersions(doc) {
        if (!doc || !Array.isArray(doc.versions) || !doc.versions.length) return { ok: false, reason: 'No scenario versions are stored.' };
        var ids = {};
        for (var i = 0; i < doc.versions.length; i++) {
            var v = doc.versions[i];
            if (!v || !v.id) return { ok: false, reason: 'A version has no id.' };
            if (ids[v.id]) return { ok: false, reason: 'Duplicate version ' + v.id + '.' };
            ids[v.id] = true;
        }
        if (!ids[doc.currentVersion]) return { ok: false, reason: 'The current version is not in the version list.' };
        return { ok: true, count: doc.versions.length, current: doc.currentVersion };
    }

    function exposureImpact(weights, mapping) {
        if (!mapping) return { ok: false, reason: 'Exposure not modelled' };
        var impact = 0, missing = false;
        Object.keys(weights || {}).forEach(function (id) {
            if (!isNum(mapping[id])) missing = true;
            else impact += weights[id] * mapping[id];
        });
        if (missing) return { ok: false, reason: 'Exposure not modelled' };
        return { ok: true, value: impact };
    }

    // First session that can react, and the last close strictly before it.
    function eventAlignment(eventDate, firstSession, labels) {
        var react = firstSession && firstSession >= eventDate ? firstSession : eventDate;
        var baseline = null;
        (labels || []).forEach(function (d) { if (d < react) baseline = d; });
        if (!baseline) return { ok: false, reason: 'No close before the first session that could react.' };
        return { ok: true, reactDate: react, baselineDate: baseline };
    }

    function currentVersion(doc) {
        if (!doc || !Array.isArray(doc.versions)) return null;
        return doc.versions.filter(function (v) { return v.id === doc.currentVersion; })[0] || doc.versions[doc.versions.length - 1];
    }

    return {
        validateProbabilities: validateProbabilities,
        expectedReturn: expectedReturn,
        probabilitySensitivity: probabilitySensitivity,
        preserveVersions: preserveVersions,
        exposureImpact: exposureImpact,
        eventAlignment: eventAlignment,
        currentVersion: currentVersion
    };
});
