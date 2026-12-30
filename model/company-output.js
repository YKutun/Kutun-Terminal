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

    function horizonBlock(row) {
        row = row || {};
        return {
            total: isNum(row.total) ? row.total : null,
            annualized: isNum(row.annualized) ? row.annualized : null,
            perShare: isNum(row.perShare) ? row.perShare : null
        };
    }

    function snapshot(spec) {
        spec = spec || {};
        var returns = spec.returns || {};
        return {
            companyId: spec.companyId || '',
            name: spec.name || '',
            currency: spec.currency || 'CAD',
            horizonUnit: 'years',
            price: spec.price || null,
            present: {
                bear: spec.present && isNum(spec.present.bear) ? spec.present.bear : null,
                base: spec.present && isNum(spec.present.base) ? spec.present.base : null,
                bull: spec.present && isNum(spec.present.bull) ? spec.present.bull : null
            },
            returns: {
                1: {
                    bear: horizonBlock(returns[1] && returns[1].bear),
                    base: horizonBlock(returns[1] && returns[1].base),
                    bull: horizonBlock(returns[1] && returns[1].bull)
                },
                3: {
                    bear: horizonBlock(returns[3] && returns[3].bear),
                    base: horizonBlock(returns[3] && returns[3].base),
                    bull: horizonBlock(returns[3] && returns[3].bull)
                },
                5: {
                    bear: horizonBlock(returns[5] && returns[5].bear),
                    base: horizonBlock(returns[5] && returns[5].base),
                    bull: horizonBlock(returns[5] && returns[5].bull)
                }
            },
            exposures: spec.exposures || [],
            assumptions: spec.assumptions || [],
            downside: spec.downside || '',
            confidence: spec.confidence || null,
            gaps: spec.gaps || [],
            readyForComparison: spec.readyForComparison !== false,
            returnsComplete: spec.returnsComplete !== false,
            methodology: spec.methodology || '',
            materialGap: spec.materialGap || '',
            priceOnly: spec.priceOnly || null,
            researchStatus: spec.researchStatus || (spec.confidence && spec.confidence.label) || 'Provisional'
        };
    }

    return { method: method, pack: pack, snapshot: snapshot, isNum: isNum };
});

