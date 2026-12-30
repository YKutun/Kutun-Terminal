/* Shared valuation output shape so later company models can be compared without copying Tenaz. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunCompanyOutput = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function method(name, low, base, high, note) {
        return {
            name: name,
            low: isNum(low) ? low : null,
            base: isNum(base) ? base : null,
            high: isNum(high) ? high : null,
            available: isNum(base),
            note: note || ''
        };
    }

    function pack(spec) {
        spec = spec || {};
        return {
            companyId: spec.companyId || '',
            currency: spec.currency || 'CAD',
            status: spec.status || 'unavailable',
            price: spec.price || null,
            methods: spec.methods || {},
            scenarios: spec.scenarios || {},
            drivers: spec.drivers || [],
            downside: spec.downside || '',
            missing: spec.missing || []
        };
    }

    return { method: method, pack: pack, isNum: isNum };
});
