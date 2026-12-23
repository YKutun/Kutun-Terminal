/* Peer bridge display. Medians are per metric, not one table for every company. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.KutunPeers = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function subsets(doc) {
        var companies = (doc && doc.companies) || [];
        function has(name) { return companies.filter(function (c) { return c.name === name; })[0]; }
        var vermilion = has('Vermilion Energy');
        var harbour = has('Harbour Energy');
        var ffo = [];
        if (vermilion && vermilion.enterpriseValue && vermilion.ffoLtm && vermilion.ffoLtm.value > 0) {
            ffo.push({ name: vermilion.name, multiple: vermilion.enterpriseValue.value / vermilion.ffoLtm.value, currency: 'CAD' });
        }
        var ebitdax = [];
        if (harbour && harbour.enterpriseValue && harbour.ebitdaxLtmDerived && harbour.confirmed) {
            ebitdax.push({ name: harbour.name, multiple: harbour.enterpriseValue.value / harbour.ebitdaxLtmDerived.value, currency: 'USD' });
        }
        return {
            ffo: { metric: 'EV/FFO LTM', currency: 'CAD', peers: ffo, count: ffo.length, median: ffo.length ? ffo[0].multiple : null, excluded: 'Harbour, Ithaca, Serica, and Kistos do not report LTM FFO.' },
            ebitdax: { metric: 'EV / derived LTM EBITDAX', currency: 'USD', peers: ebitdax, count: ebitdax.length, median: ebitdax.length ? ebitdax[0].multiple : null, excluded: 'Harbour EBITDAX inferred from a rounded 0.6x leverage ratio is an approximate cross-check, not exact reported LTM earnings. This multiple is not applied to Tenaz FFO. Ithaca, Serica, and Kistos are not eligible. Vermilion does not report EBITDAX.' }
        };
    }

    function penceToPounds(pence) { return pence / 100; }

    return { subsets: subsets, penceToPounds: penceToPounds };
});
