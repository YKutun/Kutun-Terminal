// Tenaz Energy configuration for the generic engine in fin-core.js.
// Every default carries a basis: sourced, guidance, calibrated (fitted to a sourced figure) or assumption.
(function (root, factory) {
    var api = factory(root.KutunFin || (typeof require === 'function' ? require('./fin-core.js') : null));
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunTenaz = api;
})(typeof window !== 'undefined' ? window : globalThis, function (F) {
    'use strict';

    var PERIODS = F.buildPeriods(2026, 4, 9, 2050);
    var KEYS = PERIODS.map(function (p) { return p.key; });
    var BASE_DATE = '2026-10-01';

    function byYear(map, fallback) {
        return function (p) {
            if (p.key in map) return map[p.key];
            if (String(p.year) in map) return map[String(p.year)];
            return typeof fallback === 'function' ? fallback(p) : fallback;
        };
    }
    function perPeriodAnnual(annual) {
        // annual amount -> quarterly share for quarterly periods
        return function (p) { var a = annual(p); return p.quarterly ? a * p.days / 365.25 : a; };
    }

    // Consultant average deck (AIF 2025) converted to EUR/MWh; escalated 2%/yr after 2032 (assumption).
    function deckTtfEurMwh(data, year) {
        var d = data.reserves.priceDeck;
        var i = d.years.indexOf(year);
        if (i >= 0) return F.usdMmbtuToEurMwh(d.ttfUsdMmbtu[i], d.usdPerEur[i]);
        var last = d.years.length - 1;
        return F.usdMmbtuToEurMwh(d.ttfUsdMmbtu[last], d.usdPerEur[last]) * Math.pow(1.02, year - d.years[last]);
    }
    function deckValue(data, field, year, escalate) {
        var d = data.reserves.priceDeck;
        var i = d.years.indexOf(year);
        if (i >= 0) return d[field][i];
        var last = d.years.length - 1;
        return escalate ? d[field][last] * Math.pow(1.02, year - d.years[last]) : d[field][last];
    }

    // Driver catalogue. kind: series (one value per period) or scalar.
    function catalog(data) {
        var seg = data.segmentQ3_2026;
        var nlOpexAnnual = seg.netherlands.opex * 365.25 / seg.days;
        var caOpexAnnual = seg.canada.opex * 365.25 / seg.days;
        var ttfPath = { '2026Q4': 85, '2027Q1': 85, '2027Q2': 70, '2027Q3': 65, '2027Q4': 65, '2028Q1': 43.5, '2028Q2': 43, '2028Q3': 43, '2028Q4': 43, '2029': 35.5, '2030': 33.5 };
        var wtiPath = { '2026Q4': 88.5, '2027Q1': 85, '2027Q2': 80, '2027Q3': 75, '2027Q4': 70 };
        var capexTotals = { '2026Q4': 312500 - 249149, '2027': 325000, '2028': 300000, '2029': 260000, '2030': 230000, '2031': 190000, '2032': 150000, '2033': 110000, '2034': 70000 };
        function capexShare(share) {
            return function (p) {
                var annual = capexTotals[String(p.year)];
                if (p.key in capexTotals) return capexTotals[p.key] * share;
                if (annual == null) return 0;
                return (p.quarterly ? annual * p.days / 365.25 : annual) * share;
            };
        }
        return [
            // Commodity and FX
            { key: 'ttf', group: 'Commodity prices', label: 'TTF', unit: 'EUR/MWh', kind: 'series', basis: 'assumption', value: byYear(ttfPath, function (p) { return deckTtfEurMwh(data, p.year); }), note: 'Hypothesis path, not a quoted forward curve. Q4 2026 uses the company-reported spot of about EUR 85/MWh (2026-11-04). Q4 2027 to 2029 follow the swap and collar strikes Tenaz entered between 2026-10-01 and 2026-11-04 (EUR 65.25 Q4 2027, about EUR 43 in 2028, about EUR 35.5 in 2029), which indicate forward levels at execution. 2031 onward is the January 2026 consultant-average deck converted from US$/MMBtu, escalated 2%/yr after 2032.', source: 'q3-2026 pp. 6, 20; aif2025 price forecasts' },
            { key: 'brent', group: 'Commodity prices', label: 'Brent', unit: 'US$/bbl', kind: 'series', basis: 'assumption', value: function (p) { return wtiPath[p.key] != null ? wtiPath[p.key] + 4 : deckValue(data, 'brentUsd', p.year, true); }, note: 'WTI path plus US$4 near term, then the consultant-average deck. Display only; no Tenaz revenue is priced off Brent in this model.', source: 'aif2025 price forecasts' },
            { key: 'wti', group: 'Commodity prices', label: 'WTI', unit: 'US$/bbl', kind: 'series', basis: 'assumption', value: function (p) { return wtiPath[p.key] != null ? wtiPath[p.key] : deckValue(data, 'wtiUsd', p.year, true); }, note: 'Company-reported US$88.50 at 2026-11-04, then the consultant-average deck.', source: 'q3-2026 p. 6; aif2025' },
            { key: 'aeco', group: 'Commodity prices', label: 'AECO', unit: 'C$/GJ', kind: 'series', basis: 'assumption', value: function (p) { return p.key === '2026Q4' ? 2.0 : deckValue(data, 'aecoCadMmbtu', p.year, true) / 1.055; }, note: 'Consultant-average deck in C$/MMBtu divided by 1.055 GJ/MMBtu. Q4 2026 set to C$2.00/GJ (Q3 averaged C$1.57/Mcf).', source: 'aif2025; q3-2026 p. 14' },
            { key: 'eurcad', group: 'Commodity prices', label: 'EUR/CAD', unit: 'C$ per EUR', kind: 'series', basis: 'assumption', value: function () { return seg.benchmarks.eurcad; }, note: 'Held at the Q3 2026 average of 1.61.', source: 'q3-2026 p. 14' },
            { key: 'usdcad', group: 'Commodity prices', label: 'USD/CAD', unit: 'C$ per US$', kind: 'series', basis: 'assumption', value: function () { return seg.benchmarks.usdcad; }, note: 'Held at the Q3 2026 average of 1.38.', source: 'q3-2026 p. 14' },
            { key: 'nlRealizedFactor', group: 'Commodity prices', label: 'Netherlands gas realized / TTF', unit: 'ratio', kind: 'series', basis: 'calibrated', value: function () { return 0.83; }, note: 'Q3 2026 implied about 0.80 and nine-month 2026 about 0.86 (realized Netherlands $/boe over reported TTF C$/Mcf). Captures quality, timing and hub differentials before hedges.', source: 'q3-2026 p. 14' },
            { key: 'theSpread', group: 'Commodity prices', label: 'THE minus TTF', unit: 'EUR/MWh', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'German hub spread used only to settle THE collars.', source: '' },
            { key: 'wcsDiffUsd', group: 'Commodity prices', label: 'WTI-WCS differential', unit: 'US$/bbl', kind: 'series', basis: 'calibrated', value: function () { return 13; }, note: 'Q3 2026: WTI US$85.79 at 1.38 against WCS C$100.56 is about US$12.9.', source: 'q3-2026 p. 14' },
            // European gas transmission
            { key: 'lngSupply', group: 'European gas drivers', label: 'LNG supply vs baseline', unit: 'bcm/yr', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Used only when the TTF mode is "macro". Positive means more LNG.', source: '' },
            { key: 'storageGap', group: 'European gas drivers', label: 'EU storage vs 5-yr average', unit: 'percentage points', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Company reported low storage in November 2026 against a 90% five-year average. Used only in macro mode.', source: 'q3-2026 p. 6' },
            { key: 'importDisruption', group: 'European gas drivers', label: 'Import disruption', unit: 'bcm/yr', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Pipeline or LNG volume lost. Used only in macro mode.', source: '' },
            { key: 'infraConstraint', group: 'European gas drivers', label: 'Infrastructure constraint', unit: 'bcm/yr', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Regas or interconnector capacity unavailable. Used only in macro mode.', source: '' },
            { key: 'demandDestruction', group: 'European gas drivers', label: 'Demand destruction', unit: '% of demand', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Used only in macro mode.', source: '' },
            { key: 'weather', group: 'European gas drivers', label: 'Weather (colder than normal)', unit: '% HDD', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Used only in macro mode.', source: '' },
            { key: 'priceCap', group: 'European gas drivers', label: 'Regulatory price cap', unit: 'EUR/MWh (0 = none)', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Applies in both modes as a ceiling on TTF.', source: '' },
            // Production
            { key: 'downtime', group: 'Production', label: 'Downtime', unit: 'fraction', kind: 'series', basis: 'assumption', value: function () { return 0.04; }, note: 'Q3 2026 outages were about 1,700 boe/d (about 7%), partly planned.', source: 'q3-2026 p. 5' },
            { key: 'nlCapacity', group: 'Production', label: 'Netherlands capacity', unit: 'boe/d', kind: 'series', basis: 'assumption', value: function () { return 37000; }, note: 'Ceiling so growth cannot exceed facilities. The preliminary long-range plan says up to 40,000 boe/d company-wide by end of 2030.', source: 'q3-2026 p. 3' },
            { key: 'capitalEfficiency', group: 'Production', label: 'Capital efficiency', unit: 'C$000 per flowing boe/d added', kind: 'series', basis: 'calibrated', value: function () { return 19; }, note: 'Fitted so the 2027 average lands near the 28,000 boe/d guidance midpoint on the guided capex. Not a disclosed figure; it includes workovers, which add volume cheaply.', source: 'q3-2026 p. 10' },
            { key: 'drillSuccess', group: 'Production', label: 'Drilling success', unit: 'fraction', kind: 'series', basis: 'assumption', value: function () { return 0.85; }, note: 'N05-A-Noord Z1X was uneconomic in Q3 2026; other 2026 wells reached objectives.', source: 'q3-2026 p. 2' },
            { key: 'workingInterestFactor', group: 'Production', label: 'Working interest factor on adds', unit: 'fraction', kind: 'series', basis: 'assumption', value: function () { return 1; }, note: 'Capital is net to Tenaz, so adds are already net. Change to test partner carry or farm-downs.', source: '' },
            // Capital
            { key: 'capexDev', group: 'Capital', label: 'Development capex', unit: 'C$000', kind: 'series', basis: 'guidance', value: capexShare(0.85), note: 'Q4 2026 = guidance midpoint $312.5M less nine-month actual $249.1M; 2027 = $325M midpoint. 85% drilling and workovers per the 2027 budget. 2028 onward is an assumption.', source: 'q3-2026 pp. 7, 10' },
            { key: 'capexMaint', group: 'Capital', label: 'Facilities and maintenance capex', unit: 'C$000', kind: 'series', basis: 'guidance', value: function (p) { var v = capexShare(0.15)(p); var floor = p.quarterly ? 20000 * p.days / 365.25 : 20000; return Math.max(v, floor); }, note: '15% of guided capex, with a C$20M/yr floor while producing (assumption).', source: 'q3-2026 p. 7' },
            { key: 'capexExpl', group: 'Capital', label: 'Exploration capex', unit: 'C$000', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Exploration success is not credited, so spend defaults to zero; enter spend to test it.', source: '' },
            { key: 'abandonmentSpend', group: 'Capital', label: 'Abandonment spend', unit: 'C$000', kind: 'series', basis: 'calibrated', value: perPeriodAnnual(function () { return 14000; }), note: 'Nine-month 2026 settlements were $10.6M. The remaining AIF 2P abandonment total is spent after the economic limit.', source: 'q3-2026 p. 36; aif2025' },
            // Tax
            { key: 'cashTaxRate', group: 'Tax', label: 'Extra flat cash-tax rate', unit: 'fraction of taxable cash', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Added on top of Netherlands CIT and state profit share. Default is zero so tax is not counted twice. Set it only to test an extra levy.', source: '' },
            { key: 'windfallRate', group: 'Tax', label: 'Windfall levy rate', unit: 'fraction', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Applied to Netherlands sales above the threshold price.', source: '' },
            { key: 'windfallThreshold', group: 'Tax', label: 'Windfall threshold', unit: 'C$/Mcf', kind: 'series', basis: 'assumption', value: function () { return 30; }, note: '', source: '' },
            // Hedging
            { key: 'extraSwapVolume', group: 'Hedging', label: 'Additional TTF swap volume', unit: 'MWh/d', kind: 'series', basis: 'assumption', value: function () { return 0; }, note: 'Hypothetical hedges on top of the reported book.', source: '' },
            { key: 'extraSwapPrice', group: 'Hedging', label: 'Additional TTF swap price', unit: 'EUR/MWh', kind: 'series', basis: 'assumption', value: function () { return 40; }, note: '', source: '' },

            // Scalars
            { key: 'modelVersion', group: 'Valuation', label: 'Model version', unit: 'id', kind: 'scalar', basis: 'sourced', value: 'tax-2026-12-16', note: 'Tax pools, straight-line Netherlands depreciation, loss carry-forward and a dated financing stub. The frozen C$7.07 file is the prior version.', source: '' },
            { key: 'valuationDate', group: 'Valuation', label: 'Valuation date', unit: 'date', kind: 'scalar', basis: 'sourced', value: '2026-12-15', note: 'The day after the 2026-12-14 information cutoff. The balance sheet is still 2026-09-30, so cash flow from 2026-10-01 up to this date is an estimate in the equity bridge, not a reported balance.', source: 'pr-2026-12-14' },
            { key: 'nlCitRate', group: 'Tax', label: 'Netherlands corporate tax rate', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.258, note: 'Statutory rate on taxable profit above EUR 200,000 for 2026. The 19% band is immaterial at this scale and is not applied.', source: 'Belastingdienst, vennootschapsbelastingtarief 2026' },
            { key: 'nlSpsRate', group: 'Tax', label: 'Netherlands state profit share', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.50, note: 'Mijnbouwwet article 69 rate. Tenaz says current tax is CIT plus state profit share. Set to 0 to turn SPS off. Q3 2026 paid no SPS because uplift exceeded the base.', source: 'Mijnbouwwet art. 69; q3-2026 MD&A income taxes' },
            { key: 'spsUpliftCost', group: 'Tax', label: 'SPS uplift on operating costs', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.10, note: 'Extra deduction for SPS on operating, G&A, decommissioning and, when spsDepletionOn is 1, tax depreciation.', source: 'q3-2026 MD&A income taxes; 2025 FS note 15' },
            { key: 'spsUpliftCapex', group: 'Tax', label: 'SPS uplift on capital', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.40, note: 'Investment deduction for qualifying capital in the state profit share base.', source: 'q3-2026 MD&A; Dutch Mining Act investment deduction' },
            { key: 'caCashTaxRate', group: 'Tax', label: 'Canada cash tax rate', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.23, note: 'Combined federal and Alberta rate disclosed in the 2025 tax note. A quarter with no Canadian current tax does not set this rate to zero. Cash tax is still zero while the loss pool absorbs income.', source: '2025 FS note 15' },
            { key: 'nlTaxLifeYears', group: 'Tax', label: 'Netherlands tax life of capital', unit: 'years', kind: 'scalar', basis: 'assumption', value: 10, note: 'Straight-line life for development capex. The 2025 MD&A says accounting DD&A exceeded the amount in taxable income, so full expensing is not supported. The life itself is not disclosed.', source: '2025 MD&A income taxes' },
            { key: 'nlOpeningTaxBase', group: 'Tax', label: 'Opening Netherlands tax base', unit: 'C$000', kind: 'scalar', basis: 'assumption', value: 0, note: 'Undepreciated tax cost of assets already owned. Not disclosed. The deferred-tax PP&E balance is an accounting temporary difference, not this pool. Zero means only forecast capex is depreciated.', source: '' },
            { key: 'nlLossOpen', group: 'Tax', label: 'Netherlands loss carry-forward', unit: 'C$000', kind: 'scalar', basis: 'sourced', value: 187100, note: 'Gross losses at 31 Dec 2025. One pool is applied to the combined CIT and SPS base because the note does not split them. Recognized deferred tax on all non-capital losses was only C$23.5M, which does not equal 50% of this balance. The gross loss is used; the deferred-tax asset is not forced to match.', source: '2025 FS note 15' },
            { key: 'nlLossBand', group: 'Tax', label: 'Netherlands loss band fully usable', unit: 'C$000 per year', kind: 'scalar', basis: 'assumption', value: 1600, note: 'Dutch CIT allows the first EUR 1 million of profit to be offset in full. C$1.6M is EUR 1M at 1.60. The exact euro rate for the tax year is not in the filing.', source: 'Wet Vpb art. 20' },
            { key: 'nlLossLimit', group: 'Tax', label: 'Netherlands loss limit above the band', unit: 'fraction of profit', kind: 'scalar', basis: 'sourced', value: 0.5, note: 'Profit above the EUR 1 million band can be offset only up to 50%.', source: 'Wet Vpb art. 20' },
            { key: 'nlCarrybackYears', group: 'Tax', label: 'Netherlands loss carry-back', unit: 'years', kind: 'scalar', basis: 'sourced', value: 1, note: 'CIT carry-back is one year. Applied to the combined cash tax already accrued in the model, including SPS, because separate SPS loss accounts are not disclosed. A refund cannot exceed tax the model has already accrued.', source: 'Wet Vpb art. 20' },
            { key: 'spsDepletionOn', group: 'Tax', label: 'SPS uplift includes tax depreciation', unit: '1 = yes', kind: 'scalar', basis: 'assumption', value: 1, note: 'The filing gives a 10% uplift on depletion. The model uses tax depreciation as that base, not accounting DD&A.', source: '2025 FS note 15; Q3 2026 MD&A' },
            { key: 'explImmediate', group: 'Tax', label: 'Exploration capex expensed for tax', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 1, note: 'Forecast exploration capex defaults to zero, so this does not move the base case.', source: '' },
            { key: 'caPoolRate', group: 'Tax', label: 'Canada pool deduction rate', unit: 'fraction per year', kind: 'scalar', basis: 'assumption', value: 0.30, note: 'Declining-balance proxy for Canadian development expense. The filing does not disclose CDE, CEE, COGPE or CCA balances. A quarter uses the annual rate times days/365.25.', source: 'Income Tax Act CDE rate, not a Tenaz disclosure' },
            { key: 'caOpeningPool', group: 'Tax', label: 'Opening Canada tax pool', unit: 'C$000', kind: 'scalar', basis: 'assumption', value: 0, note: 'Undisclosed. Unrecognized Canadian oil and gas temporary differences were only C$0.3M at 31 Dec 2025, which is not a pool balance.', source: '2025 FS note 15' },
            { key: 'caLossOpen', group: 'Tax', label: 'Canada non-capital losses', unit: 'C$000', kind: 'scalar', basis: 'sourced', value: 45200, note: 'C$45.2M at 31 Dec 2025, expiring between 2029 and 2042. The note does not give the amount expiring in each year, so the model does not expire any of it inside the forecast. That is an unresolved restriction.', source: '2025 FS note 15' },
            { key: 'caCarrybackYears', group: 'Tax', label: 'Canada loss carry-back', unit: 'years', kind: 'scalar', basis: 'sourced', value: 3, note: 'Non-capital loss carry-back is three years. 2024 and 2025 Canadian current tax were zero, so there is no opening refund to claim. A refund appears only after the model has accrued Canadian tax.', source: 'Income Tax Act s. 111' },
            { key: 'ukLossOpen', group: 'Tax', label: 'United Kingdom losses (not applied)', unit: 'C$000', kind: 'scalar', basis: 'sourced', value: 82900, note: 'Disclosed at 31 Dec 2025. The forecast has no UK taxable income, so this balance is not used.', source: '2025 FS note 15' },
            { key: 'nlCostShare', group: 'Tax', label: 'Netherlands share of unallocated costs', unit: 'fraction', kind: 'scalar', basis: 'calibrated', value: 0.914, note: 'Used for capex, G&A and abandonment when a period has no production. Equals Netherlands PDP divided by total PDP at 2025-12-31. Not a disclosed cost split.', source: 'aif2025 reserve increments' },
            { key: 'discountRate', group: 'Valuation', label: 'Discount rate (nominal, unlevered)', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0.12, note: 'Personal cost of capital for an offshore, gas-weighted, single-basin producer. Not derived from market data.', source: '' },
            { key: 'dilutedShares', group: 'Valuation', label: 'Shares for per-share value', unit: '000', kind: 'scalar', basis: 'sourced', value: 33062, note: 'Basic shares outstanding at 2026-09-30. The 14 Dec 2026 release did not update the count. This is a point-in-time basic count, not diluted.', source: 'q3-2026' },
            { key: 'dilutedProxy', group: 'Valuation', label: 'Q3 diluted weighted-average proxy', unit: '000', kind: 'scalar', basis: 'sourced', value: 34861, note: 'Weighted average diluted shares for the three months ended 2026-09-30. Not used in the per-share value. Nine-month diluted average was 34,239.', source: 'q3-2026 MD&A share table' },
            { key: 'includeStubCoupon', group: 'Valuation', label: 'Deduct November note coupon in the stub', unit: '1 = yes', kind: 'scalar', basis: 'sourced', value: 1, note: 'The 12% notes pay on 14 May and 14 November. The 14 Nov 2026 coupon falls after the balance sheet and before the valuation date. Set to 0 to match the frozen C$7.07 bridge.', source: 'q3-2026 debt note' },
            { key: 'deductLeases', group: 'Valuation', label: 'Deduct lease liabilities', unit: '1 = yes', kind: 'scalar', basis: 'sourced', value: 0, note: 'Default 0 after the 29 Dec 2026 lease review. The Q3 2026 MD&A says net cash payments on the Triton 10 barge and Shelf Drilling Winner contracts are included in capital expenditures, and forecast capex is taken from that company measure. Deducting the C$249.8M liability as well counts remaining lease cash twice. Set to 1 to show the prior bridge as a sensitivity. IFRS cash flow still classifies lease principal as financing; that presentation conflict is disclosed. Partners are billed for 40% to 54.4% of the 100% liability.', source: 'q3-2026 MD&A lease obligations; cash flow statement' },
            { key: 'mwhPerMcf', group: 'Conversion', label: 'MWh per Mcf', unit: 'MWh/Mcf', kind: 'scalar', basis: 'calibrated', value: F.impliedMwhPerMcf(data.conversions.pairs, seg.benchmarks.eurcad), note: 'Implied by Tenaz Q3 2026 EUR/MWh to C$/Mcf conversions at EUR/CAD 1.61. A 1 Mcf = 1 MMBtu basis would be 0.2931.', source: 'q3-2026 p. 6' },
            { key: 'gjPerMcf', group: 'Conversion', label: 'GJ per Mcf', unit: 'GJ/Mcf', kind: 'scalar', basis: 'assumption', value: 1.055, note: '', source: '' },
            { key: 'nlBaseRate', group: 'Production', label: 'Netherlands base rate at 2026-10-01', unit: 'boe/d', kind: 'scalar', basis: 'calibrated', value: seg.netherlands.boe + 3000, note: 'Q3 2026 average 19,771 boe/d plus 3,000 boe/d assumed from K17-FA-103 and K17-FA-102B (platform at about 24 MMcf/d net per the 2026-12-14 update).', source: 'q3-2026 p. 13; pr-2026-12-14' },
            { key: 'nlBaseDecline', group: 'Production', label: 'Netherlands base decline', unit: 'effective annual', kind: 'scalar', basis: 'assumption', value: 0.18, note: 'Not disclosed. Mature Dutch offshore gas fields typically decline in the mid-teens to twenties.', source: '' },
            { key: 'caBaseRate', group: 'Production', label: 'Canada base rate', unit: 'boe/d', kind: 'scalar', basis: 'sourced', value: seg.canada.boe, note: 'Q3 2026 average.', source: 'q3-2026 p. 13' },
            { key: 'caBaseDecline', group: 'Production', label: 'Canada base decline', unit: 'effective annual', kind: 'scalar', basis: 'assumption', value: 0.25, note: '', source: '' },
            { key: 'newWellDecline', group: 'Production', label: 'New well decline', unit: 'effective annual', kind: 'scalar', basis: 'assumption', value: 0.22, note: '', source: '' },
            { key: 'rampLagFraction', group: 'Production', label: 'Ramp-up lag', unit: 'fraction of period', kind: 'scalar', basis: 'assumption', value: 0.5, note: 'New wells start mid-period on average.', source: '' },
            { key: 'devNlShare', group: 'Production', label: 'Netherlands share of adds', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0.88, note: '2027 plan: nine DNS wells (3.7 net) and four Canada (3.5 net); offshore wells are larger.', source: 'q3-2026 p. 7' },
            { key: 'nlNglShare', group: 'Production', label: 'Netherlands NGL share', unit: 'fraction of boe', kind: 'scalar', basis: 'sourced', value: seg.netherlands.ngl / seg.netherlands.boe, note: 'Q3 2026.', source: 'q3-2026 p. 13' },
            { key: 'caOilShare', group: 'Production', label: 'Canada oil share', unit: 'fraction of boe', kind: 'scalar', basis: 'sourced', value: seg.canada.heavyOil / seg.canada.boe, note: 'Q3 2026.', source: 'q3-2026 p. 13' },
            { key: 'caNglShare', group: 'Production', label: 'Canada NGL share', unit: 'fraction of boe', kind: 'scalar', basis: 'sourced', value: seg.canada.ngl / seg.canada.boe, note: 'Q3 2026.', source: 'q3-2026 p. 13' },
            { key: 'nglPctWti', group: 'Commodity prices', label: 'NGL price / WTI (C$)', unit: 'ratio', kind: 'scalar', basis: 'calibrated', value: 0.787, note: 'Q3 2026 NGL C$93.23/bbl against WTI US$85.79 at 1.38.', source: 'q3-2026 p. 14' },
            { key: 'caOilRealizedFactor', group: 'Commodity prices', label: 'Canada oil realized / WCS', unit: 'ratio', kind: 'scalar', basis: 'calibrated', value: 1.075, note: 'Q3 2026 C$108.09/bbl against WCS C$100.56.', source: 'q3-2026 p. 14' },
            { key: 'caGasRealizedFactor', group: 'Commodity prices', label: 'Canada gas realized / AECO', unit: 'ratio', kind: 'scalar', basis: 'assumption', value: 1.0, note: '', source: '' },
            { key: 'nlRoyaltyRate', group: 'Costs', label: 'Netherlands royalty rate', unit: 'fraction of sales', kind: 'scalar', basis: 'sourced', value: 0.009, note: 'GEMS German-allocated royalty; Q3 2026 0.9%.', source: 'q3-2026 p. 14' },
            { key: 'caRoyaltyRate', group: 'Costs', label: 'Canada royalty rate', unit: 'fraction of sales', kind: 'scalar', basis: 'sourced', value: 0.18, note: 'Q3 2026 18.0%.', source: 'q3-2026 p. 14' },
            { key: 'nlFixedOpexPerYear', group: 'Costs', label: 'Netherlands fixed opex', unit: 'C$000/yr', kind: 'scalar', basis: 'calibrated', value: Math.round(nlOpexAnnual * 0.7), note: '70% of annualized Q3 2026 Netherlands opex ($51.3M). The fixed share is an assumption; the company describes offshore costs as highly fixed.', source: 'q3-2026 p. 15' },
            { key: 'nlVarOpex', group: 'Costs', label: 'Netherlands variable opex', unit: 'C$/boe', kind: 'scalar', basis: 'calibrated', value: 28.20 * 0.3, note: '30% of the Q3 2026 C$28.20/boe.', source: 'q3-2026 p. 15' },
            { key: 'caFixedOpexPerYear', group: 'Costs', label: 'Canada fixed opex', unit: 'C$000/yr', kind: 'scalar', basis: 'calibrated', value: Math.round(caOpexAnnual * 0.4), note: '40% of annualized Q3 2026 Canada opex.', source: 'q3-2026 p. 15' },
            { key: 'caVarOpex', group: 'Costs', label: 'Canada variable opex', unit: 'C$/boe', kind: 'scalar', basis: 'calibrated', value: 11.94 * 0.6, note: '60% of the Q3 2026 C$11.94/boe.', source: 'q3-2026 p. 15' },
            { key: 'nlTransport', group: 'Costs', label: 'Netherlands transportation', unit: 'C$/boe', kind: 'scalar', basis: 'sourced', value: 1.96, note: 'Q3 2026.', source: 'q3-2026 p. 15' },
            { key: 'caTransport', group: 'Costs', label: 'Canada transportation', unit: 'C$/boe', kind: 'scalar', basis: 'sourced', value: 2.95, note: 'Q3 2026.', source: 'q3-2026 p. 15' },
            { key: 'gaPerYear', group: 'Costs', label: 'G&A', unit: 'C$000/yr', kind: 'scalar', basis: 'calibrated', value: 9000, note: 'Nine-month 2026 G&A was $5.9M after capital allocation; rounded up for growth.', source: 'q3-2026 p. 16' },
            { key: 'inflation', group: 'Costs', label: 'Cost inflation', unit: 'annual', kind: 'scalar', basis: 'assumption', value: 0.02, note: 'Consultant-average deck uses 2%.', source: 'aif2025' },
            { key: 'taxCapexDeduction', group: 'Tax', label: 'Immediate capex deduction', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0, note: 'Set to 1 to restore the frozen audit case, which deducted all capex in the year it was spent. At 0 the tax schedule depreciates Netherlands development capex and pools Canadian capex.', source: '' },
            { key: 'workingCapitalPct', group: 'Costs', label: 'Working capital / annual sales', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0.10, note: '', source: '' },
            { key: 'abandonmentTotal', group: 'Capital', label: 'Total remaining abandonment (undiscounted)', unit: 'C$000', kind: 'scalar', basis: 'sourced', value: Math.round(data.reserves.futureNetRevenue2P.abandonment * seg.benchmarks.eurcad), note: 'AIF 2P abandonment and reclamation of EUR 704.3M converted at 1.61.', source: 'aif2025' },
            { key: 'abandonmentTailYears', group: 'Capital', label: 'Abandonment tail periods', unit: 'periods', kind: 'scalar', basis: 'assumption', value: 3, note: 'Periods after the economic limit over which the remaining total is spent.', source: '' },
            { key: 'probableDevPct', group: 'Reserves', label: 'Probable reserves developed', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0.8, note: 'Share of booked probable increment that development capital can convert. PDP, PDNP, PUD and probable are added as separate increments, never as overlapping totals.', source: 'aif2025' },
            { key: 'includeContingent', group: 'Reserves', label: 'Include risked 2C', unit: '1 = yes', kind: 'scalar', basis: 'assumption', value: 0, note: 'Contingent resources stay separate from booked reserves; when included they use the risked volume only.', source: 'aif2025 Appendix A' },
            { key: 'contingentChance', group: 'Reserves', label: '2C chance of development', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: data.reserves.contingent.chanceOfDevelopment, note: 'Company-weighted 63%.', source: 'aif2025 Appendix A' },
            { key: 'tenShare', group: 'Financing', label: 'TEN share of Netherlands cash flow', unit: 'fraction', kind: 'scalar', basis: 'assumption', value: 0.65, note: 'Earn-out base. TEN added about 11,000 boe/d of the Netherlands total; not disclosed for 2027.', source: '' },
            { key: 'earnout2027', group: 'Financing', label: 'TEN earn-out on 2027 FCF', unit: 'fraction', kind: 'scalar', basis: 'sourced', value: 0.25, note: 'Paid in Q1 2028.', source: 'q3-2026 p. 18' },
            { key: 'includeAfterQ3Hedges', group: 'Hedging', label: 'Include hedges entered after Q3', unit: '1 = yes', kind: 'scalar', basis: 'sourced', value: 1, note: 'Contracts entered by 2026-11-04.', source: 'q3-2026 p. 20' },
            { key: 'ttfMode', group: 'European gas drivers', label: 'TTF mode', unit: 'direct or macro', kind: 'scalar', basis: 'assumption', value: 'direct', note: 'Direct uses the TTF row as the forecast. Macro adds the driver rows to the TTF row through the coefficients. Only one mode is active, so the same effect is never counted twice.', source: '' },
            { key: 'coefLng', group: 'European gas drivers', label: 'EUR/MWh per bcm/yr of LNG', unit: 'EUR/MWh per bcm', kind: 'scalar', basis: 'assumption', value: -0.9, note: '', source: '' },
            { key: 'coefStorage', group: 'European gas drivers', label: 'EUR/MWh per storage point', unit: 'EUR/MWh per pp', kind: 'scalar', basis: 'assumption', value: -0.7, note: 'Above-average storage lowers price.', source: '' },
            { key: 'coefImport', group: 'European gas drivers', label: 'EUR/MWh per bcm/yr lost', unit: 'EUR/MWh per bcm', kind: 'scalar', basis: 'assumption', value: 1.4, note: '', source: '' },
            { key: 'coefInfra', group: 'European gas drivers', label: 'EUR/MWh per bcm/yr constrained', unit: 'EUR/MWh per bcm', kind: 'scalar', basis: 'assumption', value: 1.0, note: '', source: '' },
            { key: 'coefDemand', group: 'European gas drivers', label: 'EUR/MWh per % demand destroyed', unit: 'EUR/MWh per %', kind: 'scalar', basis: 'assumption', value: -1.5, note: '', source: '' },
            { key: 'coefWeather', group: 'European gas drivers', label: 'EUR/MWh per % colder', unit: 'EUR/MWh per %', kind: 'scalar', basis: 'assumption', value: 0.5, note: '', source: '' },
            { key: 'navRateIndex', group: 'NAV', label: 'Reserve NPV discount column', unit: '0, 5, 10, 15 or 20%', kind: 'scalar', basis: 'sourced', value: 2, note: 'Index into the AIF columns; 2 = 10%.', source: 'aif2025' },
            { key: 'navEurcad', group: 'NAV', label: 'EUR/CAD for reserve values', unit: 'C$ per EUR', kind: 'scalar', basis: 'assumption', value: 1.61, note: 'Reserve values are in euros as at 2025-12-31.', source: '' },
            { key: 'navDeductConsumed', group: 'NAV', label: 'Deduct 2026 production already sold', unit: '1 = yes', kind: 'scalar', basis: 'assumption', value: 1, note: 'Reserve values start 2025-12-31; the balance sheet is 2026-09-30, so nine months of PDP value already sits in cash and working capital.', source: '' },
            { key: 'navGaYears', group: 'NAV', label: 'Years of corporate G&A to deduct', unit: 'years', kind: 'scalar', basis: 'assumption', value: 10, note: 'Reserve values exclude corporate G&A.', source: '' }
        ];
    }

    function buildDefaultInputs(data) {
        var inputs = { series: {}, scalars: {} };
        catalog(data).forEach(function (d) {
            if (d.kind === 'series') {
                inputs.series[d.key] = {};
                PERIODS.forEach(function (p) { inputs.series[d.key][p.key] = round6(d.value(p)); });
            } else inputs.scalars[d.key] = typeof d.value === 'number' ? round6(d.value) : d.value;
        });
        return inputs;
    }
    function round6(v) { return Math.round(v * 1e6) / 1e6; }

    function ttfFor(inputs, p) {
        var S = inputs.scalars;
        var v = inputs.series.ttf[p.key];
        if (S.ttfMode === 'macro') {
            var x = function (k) { return inputs.series[k][p.key]; };
            v += S.coefLng * x('lngSupply') + S.coefStorage * x('storageGap') + S.coefImport * x('importDisruption')
                + S.coefInfra * x('infraConstraint') + S.coefDemand * x('demandDestruction') + S.coefWeather * x('weather');
        }
        var cap = inputs.series.priceCap[p.key];
        if (cap > 0) v = Math.min(v, cap);
        return Math.max(0, v);
    }

    function producedBeforeBase(data) {
        // Jan 1 - Sep 30 2026 production (Mboe) taken from the 2025-12-31 reserve base.
        return data.statements.data['9M2026'].operating.totalBoe * 273 / 1000;
    }

    function makeConfig(data) {
        var inc = data.reserves.increments.total;
        return {
            periods: PERIODS,
            baseDate: BASE_DATE,
            ttfFor: ttfFor,
            reserveCaps: function (inputs) {
                var S = inputs.scalars;
                var base = F.sumReserves(inc, ['pdp', 'pdnp']) - producedBeforeBase(data);
                var dev = F.sumReserves(inc, ['pud']) + inc.probable * S.probableDevPct;
                var contingent = S.includeContingent ? data.reserves.contingent.c2 * S.contingentChance : 0;
                return { base: Math.max(0, base), dev: dev + contingent, contingentIncluded: contingent };
            },
            hedges: function (inputs) {
                var list = data.hedges.contracts.filter(function (c) { return inputs.scalars.includeAfterQ3Hedges || !c.after; });
                PERIODS.forEach(function (p) {
                    var vol = inputs.series.extraSwapVolume[p.key];
                    if (!(vol > 0)) return;
                    p.quarters.forEach(function (q) {
                        list.push({ index: 'TTF', q: q, currency: 'EUR', unit: 'MWh/d', user: true, legs: [['swap', vol, inputs.series.extraSwapPrice[p.key]]] });
                    });
                });
                return list;
            },
            contingentPayment: function (inputs, p, rows) {
                if (p.key !== '2028Q1') return 0;
                var y = rows.filter(function (r) { return /^2027Q/.test(r.key); });
                var fcf = y.reduce(function (a, r) {
                    var nlShare = r.sales > 0 ? r.salesNl / r.sales : 0;
                    return a + (r.ebitda + r.hedge - r.cashTax - r.capex) * nlShare;
                }, 0);
                return Math.max(0, fcf * inputs.scalars.tenShare * inputs.scalars.earnout2027);
            }
        };
    }

    function bridgeItems(data, inputs) {
        var d = data.debt, b = data.statements.data['9M2026'].balance;
        var wc = -(d.netDebtQ3.components[0][1] + d.netDebtQ3.components[1][1] + d.netDebtQ3.components[2][1]);
        var associate = b.nonCurrentAssets.filter(function (l) { return /associate/.test(l[0]); })[0][1];
        return [
            { label: 'Working capital surplus (deficit), excluding derivatives and current leases', amount: wc, note: 'Company net debt components at 2026-09-30.' },
            { label: 'Senior unsecured notes (carrying value)', amount: -d.notes.carrying, note: 'Principal $305M at 12%, due 2029-11-14. Interest is excluded from unlevered cash flow.' },
            { label: 'Lease liabilities', amount: inputs.scalars.deductLeases ? -(d.leases.current + d.leases.nonCurrent) : 0, inForecast: !inputs.scalars.deductLeases, note: inputs.scalars.deductLeases ? 'Sensitivity: deduct the liability even though guided capex already includes net lease cash.' : 'Not deducted. Net lease cash is treated as already inside forecast capital expenditures.' },
            { label: 'TEN contingent consideration', amount: -d.contingentConsideration.balance, inForecast: true, note: 'The forecast pays the 2027 earn-out in Q1 2028, so the balance is not deducted again.' },
            { label: 'Net derivative liability', amount: -d.derivativesNetLiabilityQ3, inForecast: true, note: 'Hedge settlements are in the forecast cash flows, so the mark-to-market is not deducted again.' },
            { label: 'Decommissioning liability', amount: -d.decommissioningLiabilityQ3, inForecast: true, note: 'Abandonment spending is in the forecast, so the discounted liability is not deducted again.' },
            { label: 'Investment in associate (NGT, book value)', amount: associate, note: 'Midstream income is excluded from the forecast, so the stake is added at book value.' }
        ];
    }

    function stubRollforward(data, forecast, inputs, stub) {
        var q = forecast.rows.filter(function (r) { return r.key === stub.period; })[0];
        var pre = q ? 1 - stub.frac : 0;
        var coupon = 0;
        var val = inputs.scalars.valuationDate;
        if (inputs.scalars.includeStubCoupon !== 0 && stub.period && Date.parse('2026-11-14') < Date.parse(val) && Date.parse('2026-11-14') >= Date.parse('2026-10-01')) {
            coupon = data.debt.notes.principal * data.debt.notes.coupon / 2;
        }
        function line(label, amount, kind, note) {
            return { label: label, amount: amount, kind: kind, note: note };
        }
        var lines = [
            line('Operating cash before tax and capital', q ? (q.ebitda + q.hedge) * pre : 0, 'estimate', 'Q4 model EBITDA and hedges times the fraction of the quarter before the valuation date.'),
            line('Cash tax accrued in that fraction', q ? -q.cashTax * pre : 0, 'estimate', 'Model cash tax, not a reported instalment. 2025 taxes paid were C$38.0M against current tax expense of C$5.3M; nine-month 2026 taxes paid were C$15.4M against current tax expense of C$20.5M. Those gaps are timing, not forced into this line.'),
            line('Capital expenditure', q ? -q.capex * pre : 0, 'estimate', 'Model capex for the elapsed fraction. No Q4 capital report exists yet.'),
            line('Working-capital change', q ? -q.wcChange * pre : 0, 'estimate', 'Change from the 30 Sep level. The 30 Sep deficit itself is a separate bridge line.'),
            line('Abandonment settled', q ? -q.abandonment * pre : 0, 'estimate', 'Model spend. Nine-month 2026 settlements were C$10.6M and are already in the 30 Sep cash balance.'),
            line('Contingent consideration paid', q ? -(q.contingentPayment || 0) * pre : 0, 'reported-nil', 'No acquisition or earn-out payment is disclosed between 1 Oct and 15 Dec 2026.'),
            line('Senior note coupon', -coupon, coupon ? 'contract' : 'none', coupon ? '12% of C$305M for half a year, paid 14 Nov 2026 under the note terms.' : 'Coupon is outside this window.'),
            line('Note principal and RBL draw', 0, 'reported', 'No principal falls due. The 14 Dec 2026 release increased the undrawn RBL from C$250M to C$300M. Drawn amount remains zero.'),
            line('Lease principal', 0, 'not applied', 'Lease payments in this window reduce the 30 Sep lease liability, which is already deducted in full. Deducting the cash again would double count.'),
            line('Dividends', 0, 'none disclosed', 'No dividend is disclosed for this window.'),
            line('Buybacks', 0, 'undisclosed', 'The nine-month NCIB spent C$16.2M. Nothing is disclosed after 30 Sep, so the estimate is zero rather than a run-rate.'),
            line('Equity issuance', 0, 'none disclosed', 'Warrant and unit exercises in the nine-month statement are already in the 30 Sep share count.'),
            line('Acquisitions', 0, 'none disclosed', 'No closing is disclosed in this window.')
        ];
        var net = lines.reduce(function (a, l) { return a + l.amount; }, 0);
        return { lines: lines, coupon: coupon, preFraction: pre, netCash: net, ufcfPortion: stub.amount };
    }

    function changeFromFrozen(data) {
        var old = {
            'scalars.taxCapexDeduction': 1,
            'scalars.caCashTaxRate': 0,
            'scalars.nlLossOpen': 0,
            'scalars.caLossOpen': 0,
            'scalars.nlCarrybackYears': 0,
            'scalars.caCarrybackYears': 0,
            'scalars.spsDepletionOn': 0,
            'scalars.dilutedShares': 34861,
            'scalars.includeStubCoupon': 0,
            'scalars.deductLeases': 1,
            'scalars.nlOpeningTaxBase': 0
        };
        function value(overrides) {
            var inputs = F.applyOverrides(buildDefaultInputs(data), overrides);
            return evaluate(data, inputs).perShare;
        }
        var steps = [
            { label: 'Depreciate Netherlands capex over the tax life instead of deducting it immediately', overrides: { 'scalars.taxCapexDeduction': 0 } },
            { label: 'SPS uplift on that tax depreciation', overrides: { 'scalars.spsDepletionOn': 1 } },
            { label: 'Apply the disclosed Netherlands loss pool, with the 50% limit', overrides: { 'scalars.nlLossOpen': 187100 } },
            { label: 'Netherlands one-year carry-back on abandonment losses', overrides: { 'scalars.nlCarrybackYears': 1 } },
            { label: 'Canada at 23% with the disclosed loss pool and a 30% pool rate', overrides: { 'scalars.caCashTaxRate': 0.23, 'scalars.caLossOpen': 45200, 'scalars.caCarrybackYears': 3 } },
            { label: 'Basic shares at 30 Sep 2026 instead of the Q3 diluted average', overrides: { 'scalars.dilutedShares': 33062 } },
            { label: 'November note coupon in the stub', overrides: { 'scalars.includeStubCoupon': 1 } },
            { label: 'Stop deducting lease liabilities already inside guided capital expenditures', overrides: { 'scalars.deductLeases': 0 } }
        ];
        var bridge = F.valuationBridge(value, old, steps);
        return bridge;
    }

    function stubCash(forecast, valuationDate) {
        if (!valuationDate) return { amount: 0, frac: 1, period: null };
        var vs = Date.parse(valuationDate);
        var amount = 0, frac = 1, period = null;
        forecast.rows.forEach(function (r) {
            if (!r.start || Date.parse(r.start) >= vs || Date.parse(r.end) < vs) return;
            var remain = F.daysBetween(valuationDate, r.end) + 1;
            frac = r.days > 0 ? remain / r.days : 0;
            amount += r.ufcf * (1 - frac);
            period = r.key;
        });
        return { amount: amount, frac: frac, period: period };
    }

    function evaluate(data, inputs) {
        var config = makeConfig(data);
        var forecast = F.runForecast(config, inputs);
        var val = F.dcf(forecast, { discountRate: inputs.scalars.discountRate, valuationDate: inputs.scalars.valuationDate });
        var stub = stubCash(forecast, inputs.scalars.valuationDate);
        var roll = stubRollforward(data, forecast, inputs, stub);
        var items = bridgeItems(data, inputs);
        if (stub.period) items.unshift({ label: 'Estimated unlevered cash flow after 2026-09-30 and before the valuation date', amount: stub.amount, note: 'Estimate, not a reported balance. ' + stub.period + ' is prorated; ' + Math.round((1 - stub.frac) * 100) + '% of that period is treated as already earned. Financing cash is the next line, not inside this amount.' });
        if (roll.coupon !== 0) items.splice(1, 0, { label: 'Senior note coupon paid 2026-11-14', amount: -roll.coupon, note: 'Contractual semi-annual coupon. Not in a financial statement after 30 Sep 2026. Excluded from unlevered cash flow, and the note carrying value is not reduced by it, so the cash leaving is deducted here.' });
        var bridge = F.equityBridge(val.enterpriseValue, items, inputs.scalars.dilutedShares);
        return { forecast: forecast, dcf: val, bridge: bridge, perShare: bridge.perShare, commonPerShare: bridge.commonPerShare, stub: stub, stubRoll: roll, inputs: inputs };
    }
    function perShare(data, inputs) { return evaluate(data, inputs).perShare; }

    function navTable(data, inputs, afterTax) {
        var S = inputs.scalars;
        var R = data.reserves.npv[afterTax ? 'afterTax' : 'beforeTax'];
        var i = S.navRateIndex, fx = S.navEurcad;
        var pdp = R.pdp[i], proved = R.proved[i], twoP = R.twoP[i];
        var c = data.reserves.contingent;
        var cRisked = afterTax ? c.npv10AfterTaxRisked : c.npv10BeforeTaxRisked;
        var consumed = S.navDeductConsumed ? -(producedBeforeBase(data) / data.reserves.increments.total.pdp) * pdp * fx : 0;
        var gaPv = -S.gaPerYear * (1 - Math.pow(1.1, -S.navGaYears)) / 0.1;
        var layers = [
            { label: 'PDP', value: pdp * fx, include: true },
            { label: 'Proved non-producing and undeveloped (1P less PDP)', value: (proved - pdp) * fx, include: true },
            { label: 'Probable increment (2P less 1P)', value: (twoP - proved) * fx, include: true },
            { label: 'Risked 2C contingent (10% only)', value: i === 2 ? cRisked * fx : 0, include: !!S.includeContingent && i === 2, note: i === 2 ? 'Separate from booked reserves.' : 'The AIF gives contingent NPV at 10% for this column set only when 10% is selected.' }
        ];
        var b = bridgeItems(data, inputs);
        var adjustments = [
            { label: 'Production sold Jan-Sep 2026 (already in the balance sheet)', value: consumed, include: !!S.navDeductConsumed },
            { label: b[0].label, value: b[0].amount, include: true },
            { label: b[1].label, value: b[1].amount, include: true },
            { label: b[2].label, value: b[2].amount, include: !!S.deductLeases },
            { label: 'TEN contingent consideration', value: -data.debt.contingentConsideration.balance, include: true },
            { label: 'Net derivative liability (reserve values exclude hedges)', value: -data.debt.derivativesNetLiabilityQ3, include: true },
            { label: 'Decommissioning (inside reserve values, not deducted again)', value: 0, include: true },
            { label: 'Corporate G&A (' + S.navGaYears + ' years at 10%)', value: gaPv, include: true },
            { label: b[6].label, value: b[6].amount, include: true }
        ];
        var res = F.nav(layers, adjustments, S.dilutedShares);
        res.rate = data.reserves.npv.rates[i];
        res.afterTax = !!afterTax;
        return res;
    }

    var PEERS = [
        { name: 'Vermilion Energy', listing: 'TSX and NYSE: VET', status: 'candidate', why: 'European gas exposure (Netherlands, Germany, Ireland) alongside North American assets.' },
        { name: 'Serica Energy', listing: 'AIM: SQZ', status: 'candidate', why: 'UK North Sea gas-weighted producer.' },
        { name: 'Kistos Holdings', listing: 'AIM: KIST', status: 'candidate', why: 'Dutch and UK North Sea gas; small scale.' },
        { name: 'Harbour Energy', listing: 'LSE: HBR', status: 'candidate', why: 'Large North Sea and international producer; much larger scale.' },
        { name: 'Ithaca Energy', listing: 'LSE: ITH', status: 'candidate', why: 'UK North Sea producer; oil-weighted.' }
    ];

    function historicalComparison(data, result) {
        var ref = {};
        data.historicalReference.items.forEach(function (it) { ref[it.key] = it; });
        var q3 = data.statements.data['9M2026'].operating;
        var rows2026 = result.forecast.rows.filter(function (r) { return r.key === '2026Q4'; });
        var res2027 = result.forecast.rows.filter(function (r) { return /^2027Q/.test(r.key); });
        var prod2027 = res2027.length ? res2027.reduce(function (a, r) { return a + r.totalBoe * r.days; }, 0) / res2027.reduce(function (a, r) { return a + r.days; }, 0) : null;
        var ytdBoe = q3.totalBoe, q4 = rows2026.length ? rows2026[0].totalBoe : null;
        var prod2026 = q4 != null ? (ytdBoe * 273 + q4 * 92) / 365 : null;
        return [
            { item: 'Share price', note: ref.sharePrice.value, now: null, explain: 'The note used C$57.00. No verified current market price is in the model; enter a sourced observation to compare.' },
            { item: '2026 production (boe/d)', note: ref.production2026.value, now: prod2026, explain: 'Guidance still 19,500-22,500, now toward the low end after the Noord dry hole and GEMS downtime. Model value combines the nine-month actual with the modelled Q4.' },
            { item: '2027 production (boe/d)', note: null, now: prod2027, explain: 'Not in the May note. Company guidance is 26,000-30,000.' },
            { item: '2P reserves (MMboe)', note: ref.twoP.value, now: data.reserves.reportedTotals.twoP / 1000, explain: 'Same AIF figure (91.7 MMboe effective 2025-12-31).' },
            { item: 'Net debt (C$M)', note: ref.netDebt.value, now: data.debt.netDebtQ3.value / 1000, explain: 'Q3 2026 net debt under the revised definition excluding current leases. The May note predates the redefinition.' },
            { item: 'Shares (M)', note: ref.shares.value, now: q3.sharesEnd / 1000, explain: 'Basic shares at 2026-09-30.' },
            { item: '2026 capex (C$M)', note: ref.capex2026.value, now: 312.5, explain: 'Guidance raised to $300-325M on 2026-11-04 (midpoint shown).' },
            { item: '2026 TTF hedged', note: ref.hedge2026.value, now: 72, explain: 'Q4 2026 is 72% hedged at EUR 35.70/MWh; the May figure was a full-year estimate.' },
            { item: 'Base-case value (C$/share)', note: ref.target.value, now: result.perShare, explain: 'The model is not fitted to C$85. Its value depends mainly on the TTF hypothesis path, base decline and discount rate.' }
        ];
    }

    function reserveRollforward(data, result) {
        var inc = data.reserves.increments;
        var S = result.inputs.scalars;
        function pack(g) {
            var x = inc[g];
            return { pdp: x.pdp, pdnp: x.pdnp, pud: x.pud, probable: x.probable, proved: x.pdp + x.pdnp + x.pud, twoP: x.pdp + x.pdnp + x.pud + x.probable };
        }
        var opening = { netherlands: pack('netherlands'), canada: pack('canada'), total: pack('total') };
        var recoverable = opening.total.pdp + opening.total.pdnp + opening.total.pud + opening.total.probable * S.probableDevPct;
        var ytd = producedBeforeBase(data);
        var rows = [];
        function push(year, prod, kind, note) {
            var closing = recoverable - prod;
            rows.push({ year: year, opening: recoverable, production: prod, additions: 0, revisions: null, closing: closing, kind: kind, note: note });
            recoverable = closing;
        }
        push('2026 nine months', ytd, 'reported', 'Company production, 1 Jan-30 Sep 2026, times 273 days. Not split by country in the statements used here.');
        var byYear = {};
        result.forecast.rows.forEach(function (r) {
            var y = r.key.slice(0, 4);
            if (!byYear[y]) byYear[y] = 0;
            byYear[y] += r.totalBoe * r.days / 1000;
        });
        Object.keys(byYear).sort().forEach(function (y) {
            if (byYear[y] <= 0.05) return;
            push(y, byYear[y], y === '2026' ? 'model Q4' : 'forecast', y === '2026' ? 'Modelled Q4 only. The nine-month actual is the row above.' : 'Forecast production. No reserve revision is booked; none was disclosed.');
        });
        var last = result.forecast.lastProducingPeriod;
        return {
            effective: data.reserves.effective,
            unit: 'Mboe',
            gross: false,
            grossNote: 'AIF volumes are the company working interest. Gross volumes are not in this dataset, so a gross-to-net bridge cannot be built.',
            classifications: opening,
            pdnpNote: 'Proved developed non-producing is inside the base decline, as if it produces with PDP. That skips the capital and timing a workover would need.',
            rows: rows,
            remainingAtShutdown: rows.length ? rows[rows.length - 1].closing : null,
            lastProducingPeriod: last,
            endpoint: 'Production stops in ' + last + ' because cumulative base and development volumes reach the booked caps (PDP + PDNP, and PUD + ' + Math.round(S.probableDevPct * 100) + '% of probable). The economic-limit test does not bind on the base price path. Contingent resources are excluded unless includeContingent is set.'
        };
    }

    return {
        PERIODS: PERIODS, KEYS: KEYS, BASE_DATE: BASE_DATE,
        catalog: catalog, buildDefaultInputs: buildDefaultInputs, makeConfig: makeConfig, ttfFor: ttfFor,
        bridgeItems: bridgeItems, evaluate: evaluate, perShare: perShare, navTable: navTable,
        historicalComparison: historicalComparison, reserveRollforward: reserveRollforward, stubCash: stubCash,
        stubRollforward: stubRollforward, changeFromFrozen: changeFromFrozen,
        PEERS: PEERS, producedBeforeBase: producedBeforeBase
    };
});
