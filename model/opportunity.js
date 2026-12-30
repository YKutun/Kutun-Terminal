/* Comparison snapshots for Tenaz, Suncor, Canadian Natural and Cenovus. No ranking dashboard. */
(function (root, factory) {
    var api = factory(
        root.KutunCompanyOutput || (typeof require === 'function' ? require('./company-output.js') : null),
        root.KutunTenaz || (typeof require === 'function' ? require('./tenaz-model.js') : null),
        root.KutunFin || (typeof require === 'function' ? require('./fin-core.js') : null),
        root.KutunTenazGrowth || (typeof require === 'function' ? require('./tenaz-growth.js') : null),
        root.KutunSuncor || (typeof require === 'function' ? require('./suncor-model.js') : null),
        root.KutunCnq || (typeof require === 'function' ? require('./cnq-model.js') : null),
        root.KutunCve || (typeof require === 'function' ? require('./cve-model.js') : null)
    );
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunOpportunity = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Out, Tenaz, Fin, Growth, Suncor, Cnq, Cve) {
    'use strict';

    var TENAZ_OPS = {
        bear: [
            { type: 'scale', key: 'ttf', factor: 0.75 },
            { type: 'fill', key: 'capitalEfficiency', value: 24 },
            { type: 'set', path: 'scalars.nlBaseDecline', value: 0.22 }
        ],
        bull: [
            { type: 'scale', key: 'ttf', factor: 1.2 },
            { type: 'fill', key: 'capitalEfficiency', value: 16 },
            { type: 'set', path: 'scalars.probableDevPct', value: 1 },
            { type: 'set', path: 'scalars.includeContingent', value: 1 }
        ]
    };

    function clone(v) { return JSON.parse(JSON.stringify(v)); }

    function applyTenazOps(inputs, ops) {
        var x = clone(inputs);
        var keys = Tenaz.KEYS || [];
        (ops || []).forEach(function (op) {
            if (op.type === 'scale') keys.forEach(function (k) { x.series[op.key][k] = x.series[op.key][k] * op.factor; });
            else if (op.type === 'fill') keys.forEach(function (k) { x.series[op.key][k] = op.value; });
            else if (op.type === 'set' && Fin && Fin.applyOverrides) {
                var o = {};
                o[op.path] = op.value;
                x = Fin.applyOverrides(x, o);
            }
        });
        return x;
    }

    function tenazPresent(data, id) {
        var inputs = Tenaz.buildDefaultInputs(data);
        if (id !== 'base') inputs = applyTenazOps(inputs, TENAZ_OPS[id]);
        return Tenaz.evaluate(data, inputs).commonPerShare;
    }

    function priceOnlyReturn(perShare, price, n) {
        if (!(typeof perShare === 'number' && isFinite(perShare) && typeof price === 'number' && isFinite(price) && price > 0 && n > 0)) {
            return { total: null, annualized: null };
        }
        var total = perShare / price - 1;
        return { total: total, annualized: Math.pow(1 + total, 1 / n) - 1 };
    }

    function growthReturns(run, n) {
        var h = run && run.horizons && run.horizons[n];
        return {
            total: null,
            annualized: null,
            perShare: h ? h.perShare : null,
            incomplete: true,
            reason: 'Tenaz shareholder dividends are not disclosed in the stored model data, so total return is incomplete.'
        };
    }

    function modelReturns(run, n) {
        var h = run && run.horizons && run.horizons[n];
        var r = h && h.returns;
        return {
            total: r && r.ok ? r.total : null,
            annualized: r && r.ok ? r.annualized : null,
            perShare: h ? h.perShare : null
        };
    }

    function tenazSnapshot(data, growthSpec, price, priceDate) {
        var growth = Growth.runAll(data, growthSpec, price);
        var map = { bear: 'shortfall', base: 'funded', bull: 'successful' };
        var returns = {};
        var priceOnly = {};
        [1, 3, 5].forEach(function (n) {
            returns[n] = {
                bear: growthReturns(growth.scenarios.shortfall, n),
                base: growthReturns(growth.scenarios.funded, n),
                bull: growthReturns(growth.scenarios.successful, n)
            };
            priceOnly[n] = {
                bear: priceOnlyReturn(growth.scenarios.shortfall.horizons[n] && growth.scenarios.shortfall.horizons[n].perShare, price, n),
                base: priceOnlyReturn(growth.scenarios.funded.horizons[n] && growth.scenarios.funded.horizons[n].perShare, price, n),
                bull: priceOnlyReturn(growth.scenarios.successful.horizons[n] && growth.scenarios.successful.horizons[n].perShare, price, n)
            };
        });
        return Out.snapshot({
            companyId: 'TNZ',
            name: 'Tenaz Energy Corp.',
            currency: 'CAD',
            price: price ? { value: price, date: priceDate || null, currency: 'CAD' } : null,
            present: {
                bear: tenazPresent(data, 'bear'),
                base: tenazPresent(data, 'base'),
                bull: tenazPresent(data, 'bull')
            },
            returns: returns,
            exposures: ['TTF', 'European gas', 'Netherlands and Central European production'],
            assumptions: [
                'Base DCF uses the hedge-anchored TTF path and guided capex.',
                'Present Bear and Bull use the Valuation scenario set.',
                'No Tenaz shareholder dividend is modelled because none is disclosed in the stored data.'
            ],
            downside: 'A weaker TTF path, faster Netherlands decline and weaker capital efficiency are the main modelled downside.',
            confidence: { label: 'Provisional', note: 'Netherlands tax base, decline rates and Q4 2026 actuals remain unresolved.' },
            gaps: [
                'Tenaz total returns are incomplete because shareholder dividends are unknown.',
                'Present Bear and Bull use the Valuation scenario set, which is not the same as the growth cases.',
                'Q4 2026 actuals are unreported.'
            ],
            readyForComparison: true,
            returnsComplete: false,
            methodology: 'Tenaz uses a 12% hurdle on unlevered cash flow and a finite reserve forecast with no terminal annuity.',
            materialGap: 'Opening Netherlands tax base is undisclosed and set to zero.',
            priceOnly: priceOnly,
            researchStatus: 'Provisional'
        });
    }

    function fromPacked(id, name, packed, price, priceDate, exposures, extraGaps) {
        var returns = {};
        [1, 3, 5].forEach(function (n) {
            returns[n] = {
                bear: modelReturns(packed.scenarios.bear, n),
                base: modelReturns(packed.scenarios.base, n),
                bull: modelReturns(packed.scenarios.bull, n)
            };
        });
        return Out.snapshot({
            companyId: id,
            name: name,
            currency: 'CAD',
            price: price ? { value: price, date: priceDate || null, currency: 'CAD' } : null,
            present: {
                bear: packed.methods.dcf.low,
                base: packed.methods.dcf.base,
                bull: packed.methods.dcf.high
            },
            returns: returns,
            exposures: exposures,
            assumptions: packed.drivers,
            downside: packed.downside,
            confidence: packed.confidence,
            gaps: (packed.quality && packed.quality.provisionalReasons) || extraGaps || packed.missing,
            readyForComparison: true,
            returnsComplete: true,
            researchStatus: 'Provisional',
            methodology: id === 'SU'
                ? 'Suncor uses WACC, a 2027-2031 explicit forecast and a 14-year sustaining-capital terminal. Dividends are modelled.'
                : id === 'CVE'
                    ? 'Cenovus uses WACC, a 2027-2031 explicit forecast and a 20-year sustaining-capital terminal. Dividends are modelled.'
                    : 'Canadian Natural uses WACC, a 2027-2031 explicit forecast and a 21-year sustaining-capital terminal. Dividends are modelled.',
            materialGap: id === 'SU'
                ? 'The offshore sale has not closed and post-2027 buybacks are assumptions.'
                : id === 'CVE'
                    ? 'No 2027 budget is published and Athabasca financing after 3 Dec 2026 is incomplete.'
                    : 'No 2027 budget is published and the share count after 3 Nov 2026 is incomplete.'
        });
    }

    function build(spec) {
        spec = spec || {};
        return {
            TNZ: tenazSnapshot(spec.tenazData, spec.tenazGrowth, spec.tenazPrice, spec.tenazDate),
            SU: fromPacked('SU', 'Suncor Energy Inc.', Suncor.runAll(spec.suncorData, spec.suncorPrice), spec.suncorPrice, spec.suncorDate, ['WTI', 'WCS', 'SYN', 'refining crack'], null),
            CNQ: fromPacked('CNQ', 'Canadian Natural Resources Limited', Cnq.runAll(spec.cnqData, spec.cnqPrice), spec.cnqPrice, spec.cnqDate, ['WTI', 'WCS differential', 'SCO premium', 'AECO'], null),
            CVE: spec.cveData && Cve ? fromPacked('CVE', 'Cenovus Energy Inc.', Cve.runAll(spec.cveData, spec.cvePrice), spec.cvePrice, spec.cveDate, ['WTI', 'WCS differential', 'refining margins', 'CAD'], null) : null
        };
    }

    return { build: build, tenazSnapshot: tenazSnapshot };
});
