/* Coverage intake, Nutrien screening definitions, and portfolio-fit comparison. No trade booking. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunCoverage = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var SCHEMA = 'kutun_coverage_v1';
    var STAGES = ['inbox', 'screening', 'researching', 'decision-ready', 'monitoring', 'archived', 'rejected'];
    var DEMO_REVIEW_ID = 'review-2026-12-23T19:42:59.333Z';

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function emptyDoc() { return { schema: SCHEMA, updated: '', candidates: [], previews: [] }; }

    function completeness(candidate) {
        var fields = ['opportunity', 'variantPerception', 'catalyst', 'valuationApproach', 'risks', 'questions', 'nextAction', 'reviewDate'];
        var filled = fields.filter(function (key) { return String(candidate[key] || '').trim(); }).length;
        return { filled: filled, total: fields.length, label: filled + ' of ' + fields.length + ' research fields entered' };
    }

    function issuerKey(candidate) {
        return String(candidate && candidate.issuerId || '').trim().toLowerCase();
    }

    function findDuplicate(doc, candidate) {
        return ((doc && doc.candidates) || []).filter(function (row) {
            return row.id !== candidate.id && issuerKey(row) === issuerKey(candidate);
        })[0] || null;
    }

    function upsertCandidate(doc, candidate, iso) {
        var next = clone(doc || emptyDoc());
        if (!candidate || !candidate.id || !candidate.issuerId) return { ok: false, error: 'candidate id and issuerId are required', doc: next };
        var dup = findDuplicate(next, candidate);
        if (dup) return { ok: false, error: 'issuer ' + candidate.issuerId + ' is already covered by ' + dup.id, doc: next };
        var prior = (next.candidates || []).filter(function (row) { return row.id === candidate.id; })[0];
        var saved = clone(candidate);
        saved.updatedAt = iso || saved.updatedAt || '';
        saved.revisions = (prior && prior.revisions) || saved.revisions || [];
        if (prior) {
            saved.revisions = saved.revisions.concat([{
                id: 'rev-' + saved.updatedAt,
                savedAt: saved.updatedAt,
                stage: prior.stage,
                opportunity: prior.opportunity
            }]);
        }
        next.candidates = (next.candidates || []).filter(function (row) { return row.id !== saved.id; }).concat([saved]);
        next.updated = saved.updatedAt;
        return { ok: true, doc: next, candidate: saved };
    }

    function parseIntake(text, sourceUrl, sourceDate) {
        var raw = String(text || '').trim();
        return {
            pastedText: raw,
            sourceUrl: String(sourceUrl || '').trim(),
            sourceDate: String(sourceDate || '').trim(),
            claims: raw ? raw.split(/\n+/).map(function (line) { return line.trim(); }).filter(Boolean).map(function (line, i) {
                return { id: 'claim-' + (i + 1), text: line, status: 'unverified', origin: 'pasted third-party text' };
            }) : [],
            note: 'Pasted text stays a third-party claim until checked. No inference service extracted these lines.'
        };
    }

    function nutrienCandidate(iso) {
        return {
            id: 'coverage-nutrien',
            issuerId: 'issuer:nutrien',
            name: 'Nutrien Ltd.',
            stage: 'screening',
            primaryListing: 'TSX:NTR',
            listings: [
                { id: 'tsx:NTR', exchange: 'TSX', ticker: 'NTR', quoteCurrency: 'CAD', role: 'primary coverage listing' },
                { id: 'nyse:NTR', exchange: 'NYSE', ticker: 'NTR', quoteCurrency: 'USD', role: 'same issuer, second listing' }
            ],
            reportingCurrency: 'USD',
            sourceOfIdea: 'Third-party pitch claims entered for screening. The video itself was not re-transcribed in this pass.',
            sourceDate: '2026-12-23',
            opportunity: 'Screen whether Nutrien’s fertilizer and retail cash generation is being valued on current, segment-level economics rather than on a single cheap-gas story.',
            variantPerception: 'Hypothesis: the market may be mixing Retail, Potash, Nitrogen, and Phosphate into one narrative. This is not a verified mispricing.',
            catalyst: 'Q4 and full-year 2026 results; White Springs shutdown path in Q2 2027; Trinidad indefinite shutdown already announced 5 Oct 2026.',
            timingWindow: 'Through the 2026 annual report and the 2027 White Springs shutdown.',
            valuationApproach: 'Screening only: reported versus normalized cash flow, EV/EBITDA once a dated quote exists, equity cash-flow yield with an explicit definition, and dividend coverage. No DCF.',
            risks: 'Potash price and volume; nitrogen price versus feedstock; phosphate sulfur costs; retail margins and farmer affordability; Trinidad and White Springs execution; rates and refinancing.',
            disconfirming: 'If segment earnings are already reflected in the share price, or if supply additions offset the disruption claims, the pitch does not survive.',
            questions: 'What dated TSX:NTR close is eligible? What is sustaining versus growth capex in the 2025 annual report? Are competitor tonnes actually unavailable?',
            nextAction: 'Attach a dated TSX:NTR observation and finish the claim-check against the 2025 annual report sensitivities.',
            reviewDate: '2027-01-31',
            holding: false,
            claims: [
                { id: 'ntr-low-cost', text: 'Low-cost production and distribution advantages.', status: 'partially verified', evidence: 'Company describes low-cost North American nitrogen plants and potash supply-chain execution. A full cost-curve position versus peers was not independently rebuilt.' },
                { id: 'ntr-na-gas', text: 'North American gas advantage in nitrogen.', status: 'partially verified', evidence: 'Q3 2026 MD&A: nine-month nitrogen natural gas cost $2.54/MMBtu versus $3.59 in 2025, helped by a higher share of North American production after Trinidad and New Madrid shutdowns. This advantage is not a company-wide gas story.' },
                { id: 'ntr-supply', text: 'Fertilizer supply disruptions supporting pricing.', status: 'unverified', evidence: 'Company cites higher global benchmarks. This pass did not verify that competitor supply is unavailable.' },
                { id: 'ntr-retail', text: 'Retail earnings diversification.', status: 'partially verified', evidence: 'Nine-month 2026 Retail adjusted EBITDA was $1,442 million, about 30% of consolidated adjusted EBITDA of $4,845 million. Diversification is real; Retail is not independent of farmer affordability.' },
                { id: 'ntr-capital', text: 'Disciplined sustaining capex, dividends, buybacks, and debt management.', status: 'partially verified', evidence: 'Nine-month dividends paid $791 million and buybacks $547 million. Total capex was $1,341 million. A sustaining-versus-growth split was not extracted from the Q3 pack. Debt rose with the May 2026 $1.0 billion note issue.' },
                { id: 'ntr-upside', text: 'Claimed normalized valuation upside.', status: 'unverified', evidence: 'Presenter price targets, yield, rating, and upside figures were not imported as facts. No eligible NTR quote is stored, so an independent upside was not calculated.' }
            ],
            createdAt: iso || '',
            updatedAt: iso || '',
            revisions: [],
            example: false
        };
    }

    function nutrienScreen() {
        return {
            issuerId: 'issuer:nutrien',
            retrievedAt: '2026-12-23',
            reportingCurrency: 'USD',
            quoteCurrencyNote: 'TSX:NTR quotes in CAD. NYSE:NTR quotes in USD. Financial statements are USD. Do not mix the CAD share quote with USD cash flows without an FX rate.',
            sources: [
                { title: 'Nutrien Q3 2026 results release', published: '2026-11-04', period: 'three and nine months ended 2026-09-30', url: 'https://www.nutrien.com/news/press-releases/nutrien-reports-third-quarter-2026-results-1761', retrieved: '2026-12-23' },
                { title: 'Nutrien Q3 2026 MD&A', published: '2026-11-04', period: 'three and nine months ended 2026-09-30', url: 'https://www.sec.gov/Archives/edgar/data/1725964/000119312526447554/d139721dex992.htm', retrieved: '2026-12-23' },
                { title: 'Nutrien Q3 2026 interim financial statements', published: '2026-11-04', period: 'as at and for the nine months ended 2026-09-30', url: 'https://www.sec.gov/Archives/edgar/data/1725964/000119312526447554/d139721dex993.htm', retrieved: '2026-12-23' }
            ],
            segments: [
                { name: 'Retail', sales9m: 15353, ebitda9m: 1442, note: 'Sales include crop nutrients, protection, seed, and services. Not a fertilizer-production segment.' },
                { name: 'Potash', sales9m: 3100, ebitda9m: 1966, note: 'Nine-month sales volumes 11.526 million tonnes. Average net selling price $269/tonne.' },
                { name: 'Nitrogen', sales9m: 3128, ebitda9m: 1614, note: 'Nine-month sales volumes 6.948 million tonnes. Gas cost and shutdowns matter here.' },
                { name: 'Phosphate', sales9m: 1467, ebitda9m: 88, note: 'Nine-month adjusted EBITDA fell on higher sulfur input costs.' }
            ],
            consolidated: { adjustedEbitda9m: 4845, netEarnings9m: 1650, dilutedEps9m: 3.40, unit: 'USD millions except per share' },
            cashFlow9m: {
                operating: 1208,
                investing: -1424,
                capex: 1341,
                dividends: 791,
                buybacks: 547,
                q3Operating: -425,
                workingCapitalNote: 'Nine-month operating cash flow rose, but Q3 operating cash flow was -$425 million on seasonal working capital. Nine-month cash flow is not a full-year free-cash-flow figure.'
            },
            capexNote: 'Q3 2026 total capital expenditures were $1,341 million. The MD&A defines sustaining, investing, and mine-development capex, but this screening pack does not yet carry a sourced split.',
            balanceSheet: {
                asOf: '2026-09-30',
                cash: 919,
                shortTermDebt: 1972,
                currentLongTermDebt: 1420,
                longTermDebt: 9414,
                currentLeases: 348,
                leases: 964
            },
            shares: { dilutedWeightedAverage9m: 479437000, asOf: 'nine months ended 2026-09-30', note: 'Weighted-average diluted shares, not a dated shares-outstanding count.' },
            dividend: { declaredPerShare9m: 1.65, paid9m: 791, note: 'Declared dividends were $1.65 per share in the first nine months of 2026. A yield is not calculated without a dated share price.' },
            operations: [
                'Trinidad Nitrogen completed a controlled shutdown on 23 Oct 2025. On 5 Oct 2026 Nutrien announced an indefinite shutdown of Trinidad Nitrogen operations.',
                'New Madrid nitrogen upgrade production ceased at year-end 2025.',
                'White Springs phosphate operations are planned to shut down in the second quarter of 2027. Aurora is to be retained and optimized.',
                'May 29, 2026: $500 million 4.850% notes due 2031 and $500 million 5.350% notes due 2036.'
            ],
            sensitivitiesNote: 'The Q3 2026 MD&A points to page 33 of the 2025 Annual Report for fertilizer-price and natural-gas sensitivities. Those annual-report figures were not re-keyed in this pass, so numerical sensitivities remain unavailable.',
            quote: { status: 'unavailable', note: 'No eligible TSX:NTR or NYSE:NTR observation is stored in this project. Market value, EV/EBITDA, and equity yield stay unavailable rather than using an undated price.' }
        };
    }

    function netDebt(screen) {
        var b = screen.balanceSheet;
        return b.shortTermDebt + b.currentLongTermDebt + b.longTermDebt + b.currentLeases + b.leases - b.cash;
    }

    function valuationScreen(screen, quote) {
        var s = screen || nutrienScreen();
        var debt = netDebt(s);
        var equityCash = s.cashFlow9m.operating - s.cashFlow9m.capex;
        var price = quote && typeof quote.value === 'number' ? quote : null;
        var shares = s.shares.dilutedWeightedAverage9m;
        var marketEquity = price && price.currency === 'USD' ? price.value * shares / 1e6 : null;
        return {
            netDebtUsdM: debt,
            netDebtDefinition: 'Short-term debt + current long-term debt + long-term debt + current leases + lease liabilities − cash. USD millions at 30 Sep 2026.',
            reportedCashFlowNote: 'Nine-month operating cash flow minus nine-month capital expenditures = USD ' + equityCash + ' million. This is a screening residual, not normalized free cash flow and not an equity yield.',
            normalizedCashFlow: null,
            normalizedNote: 'Normalized cash flow is not estimated. A cyclical trough or peak was not assumed away.',
            evEbitda: marketEquity == null ? null : (marketEquity + debt) / s.consolidated.adjustedEbitda9m,
            evEbitdaNote: marketEquity == null
                ? 'EV/EBITDA is unavailable: no dated USD market observation and no CAD/USD conversion are stored. Nine-month EBITDA is also not a full-year denominator.'
                : 'Uses nine-month adjusted EBITDA and is not a full-year multiple.',
            equityCashFlowYield: null,
            equityCashFlowYieldDefinition: 'Equity cash-flow yield would be equity free cash flow divided by equity market value. Enterprise free cash flow is not used as an equity yield. The yield stays unavailable without a dated quote and a full-year equity cash-flow figure.',
            dividendCoverage: s.cashFlow9m.operating ? s.cashFlow9m.dividends / s.cashFlow9m.operating : null,
            dividendCoverageDefinition: 'Nine-month dividends paid divided by nine-month operating cash flow. Buybacks are excluded so they are not counted twice. This is not a full-year coverage ratio.',
            segmentFramework: 'Value Retail on earnings durability and working capital; Potash on price and volume; Nitrogen on realized price minus feedstock and operating rate; Phosphate on sulfur cost and the White Springs exit. Do not apply one multiple to the whole company without that split.',
            limitations: [
                'No Tenaz reserve model is used.',
                'A low P/E is not treated as a bargain without earnings normalization.',
                'Unknown quote means market-based outputs stay unavailable, not zero.'
            ]
        };
    }

    function claimChecks() {
        return [
            { claim: 'The pitch uses current financial periods.', evidence: 'Latest company pack used here is Q3 2026, published 4 Nov 2026. Full-year 2026 is not yet reported.', status: 'partially verified', implication: 'Nine-month figures can be used for screening if labeled as nine-month.', next: 'Replace nine-month figures when the 2026 annual report is published.' },
            { claim: 'All operations share the claimed North American gas advantage.', evidence: 'The gas-cost decline is discussed in Nitrogen. Potash, Phosphate, and Retail have different cost drivers, including sulfur and crop-nutrient margins.', status: 'contradicted as a company-wide claim', implication: 'Do not attribute consolidated earnings to cheap gas.', next: 'Keep segment bridges separate.' },
            { claim: 'Competitor supply is actually unavailable.', evidence: 'Company reports higher benchmarks and record potash volumes. This pass did not verify outages at named competitors.', status: 'unverified', implication: 'Price support from disruption remains a hypothesis.', next: 'Check Canpotex and nitrogen trade notices for dated supply losses.' },
            { claim: 'Dividend payment and dividend yield are the same fact.', evidence: 'Dividends declared were $1.65 per share in nine months, and $791 million was paid. Yield needs a dated share price, which is not stored.', status: 'unverified as a yield', implication: 'A payment history is not a current yield.', next: 'Compute yield only after an eligible TSX:NTR close and an FX note if the quote is CAD.' },
            { claim: 'Buybacks can be added on top of free-cash-flow yield and dividend yield.', evidence: 'Nine-month buybacks were $547 million, separate from $791 million of dividends. Counting the same cash as both a yield and a buyback benefit double counts.', status: 'rejected as a valuation method', implication: 'Show dividends, buybacks, and reinvestment separately.', next: 'Keep buybacks out of dividend coverage.' },
            { claim: '4% perpetual growth is supported by reinvestment and returns.', evidence: 'No company filing in this pack supports a 4% perpetual growth rate. Sustaining versus growth capex was not split here.', status: 'unverified', implication: 'Terminal growth can dominate a DCF. This milestone does not build that DCF.', next: 'If a later DCF is built, show the share of value in the terminal assumption.' },
            { claim: 'The presenter’s bear case is a guaranteed price floor.', evidence: 'A bear case is a scenario. Potash, nitrogen, phosphate, and retail can all weaken together. Shutdown costs and debt maturities can still reduce equity value.', status: 'rejected', implication: 'Do not treat a bear-case price as capital protection.', next: 'Write the failure path: lower prices, higher input costs, and weaker retail volumes at the same time.' }
        ];
    }

    function exposureMatrix() {
        return [
            { factor: 'European gas realization', tenaz: { direction: 'beneficial', segment: 'Netherlands gas', mechanism: 'Unhedged TTF volumes can raise realized prices.', horizon: 'hedge roll-off through 2027', source: 'Tenaz thesis and Q3 2026 hedge table', confidence: 'medium' }, nutrien: { direction: 'mixed', segment: 'Nitrogen / Retail', mechanism: 'European gas can affect nitrogen benchmarks and farm costs. Nutrien is not a TTF producer.', horizon: 'seasonal', source: 'analyst hypothesis', confidence: 'low' } },
            { factor: 'North American gas input costs', tenaz: { direction: 'unknown', segment: 'Alberta oil and gas', mechanism: 'Tenaz has Canadian gas exposure, but the recorded thesis is mainly TTF realization.', horizon: 'operating year', source: 'analyst hypothesis', confidence: 'low' }, nutrien: { direction: 'beneficial', segment: 'Nitrogen', mechanism: 'Lower North American gas cost reduced nitrogen COGS in 2026. Trinidad shutdown increased the North American mix.', horizon: 'operating year', source: 'Nutrien Q3 2026 MD&A', confidence: 'medium' } },
            { factor: 'Fertilizer selling prices', tenaz: { direction: 'unknown', segment: 'none recorded', mechanism: 'Tenaz is not a fertilizer producer.', horizon: 'n/a', source: 'business description', confidence: 'medium' }, nutrien: { direction: 'beneficial', segment: 'Potash, Nitrogen, Phosphate', mechanism: 'Higher net selling prices raise manufacturing earnings if volumes hold.', horizon: 'seasonal to annual', source: 'Nutrien Q3 2026 MD&A', confidence: 'medium' } },
            { factor: 'Crop prices and farmer affordability', tenaz: { direction: 'unknown', segment: 'none recorded', mechanism: 'No direct crop-price driver is recorded for Tenaz.', horizon: 'n/a', source: 'analyst hypothesis', confidence: 'low' }, nutrien: { direction: 'mixed', segment: 'Retail and fertilizer demand', mechanism: 'Weaker farm economics can cut volumes and retail margins even if nutrient prices stay firm.', horizon: 'crop year', source: 'Nutrien Q3 2026 MD&A retail commentary', confidence: 'medium' } },
            { factor: 'Trade/shipping disruption', tenaz: { direction: 'mixed', segment: 'TTF / LNG hypothesis', mechanism: 'A shipping disruption is a recorded Tenaz hypothesis, not a verified December fact. It can also destroy demand.', horizon: 'event window', source: 'personal Tenaz thesis', confidence: 'low' }, nutrien: { direction: 'mixed', segment: 'Potash offshore and nitrogen trade', mechanism: 'Disruption can lift prices or interrupt Canpotex and nitrogen shipments. Direction is not automatic.', horizon: 'event window', source: 'analyst hypothesis', confidence: 'low' } },
            { factor: 'Rates/refinancing', tenaz: { direction: 'adverse', segment: 'notes and discount rate', mechanism: 'Tenaz has 12% notes to 2029. A higher discount rate can still raise modeled value if late cash flows are negative.', horizon: 'to 2029', source: 'Tenaz model notes', confidence: 'medium' }, nutrien: { direction: 'adverse', segment: 'corporate debt', mechanism: 'Nutrien issued $1.0 billion of notes in May 2026. Higher rates raise refinancing cost. Current portion of long-term debt was $1,420 million at 30 Sep 2026.', horizon: '2026-2036 maturities disclosed for the new notes', source: 'Nutrien Q3 2026 statements', confidence: 'medium' } },
            { factor: 'Currency exposure', tenaz: { direction: 'mixed', segment: 'CAD listing, EUR revenue', mechanism: 'Listing currency is CAD. Netherlands gas revenue is EUR. These are different exposures.', horizon: 'ongoing', source: 'Tenaz review exposure note', confidence: 'medium' }, nutrien: { direction: 'mixed', segment: 'USD reporting, CAD and USD listings', mechanism: 'Statements are USD. TSX:NTR quotes in CAD. NYSE:NTR quotes in USD. Retail also has Australia and Brazil exposure.', horizon: 'ongoing', source: 'Nutrien listings and Q3 2026 statements', confidence: 'medium' } },
            { factor: 'Operating execution', tenaz: { direction: 'adverse', segment: 'development wells', mechanism: 'Reserve development still has to be drilled, funded, and taxed.', horizon: '2026-2027', source: 'personal Tenaz thesis', confidence: 'medium' }, nutrien: { direction: 'adverse', segment: 'Nitrogen, Phosphate, Retail', mechanism: 'Turnarounds, Trinidad shutdown costs, White Springs closure, and retail margin execution can all miss.', horizon: 'through Q2 2027', source: 'Nutrien Q3 2026 release', confidence: 'medium' } },
            { factor: 'Global growth', tenaz: { direction: 'mixed', segment: 'gas demand', mechanism: 'Weaker growth can reduce gas demand and TTF.', horizon: 'cycle', source: 'analyst hypothesis', confidence: 'low' }, nutrien: { direction: 'mixed', segment: 'crop demand and fertilizer trade', mechanism: 'Weaker growth can reduce crop prices, fertilizer demand, and retail traffic.', horizon: 'cycle', source: 'analyst hypothesis', confidence: 'low' } }
        ];
    }

    function comparisonNotes() {
        return {
            shared: ['Trade or shipping disruption can affect both, through different mechanisms.', 'Rates and refinancing matter to both balance sheets.', 'Operating execution can disappoint in both cases.'],
            different: ['Tenaz is mainly a European gas realization and reserve-development case.', 'Nutrien is a fertilizer price, feedstock, sulfur, and retail-margin case.', 'North American gas is an input cost for Nutrien nitrogen and not the Tenaz thesis driver.'],
            bothLose: ['A global growth slowdown that cuts gas demand and farm income.', 'A rates shock that raises refinancing cost while commodity prices fall.', 'An execution miss: Tenaz volumes and Nutrien shutdown or retail margins.'],
            offsets: ['Nutrien is not labeled a hedge. Different sectors do not prove an offset.', 'A gas-price spike could help Tenaz realization and hurt Nutrien nitrogen costs or farm demand.', 'The offset fails if both lose to weaker growth, higher rates, or a stronger US dollar cash squeeze.']
        };
    }

    function allocationPreview(opts) {
        var o = opts || {};
        var holdingValue = typeof o.holdingValue === 'number' ? o.holdingValue : null;
        var capital = typeof o.hypotheticalCapital === 'number' ? o.hypotheticalCapital : null;
        var weight = typeof o.hypotheticalWeight === 'number' ? o.hypotheticalWeight : null;
        var cashKnown = typeof o.cash === 'number';
        var denom = cashKnown && holdingValue != null ? holdingValue + o.cash : holdingValue;
        return {
            actualHoldingValue: holdingValue,
            hypotheticalCapital: capital,
            hypotheticalWeight: weight,
            denominator: denom,
            denominatorNote: cashKnown
                ? 'Denominator is recorded holdings value plus entered cash. This is still not total wealth.'
                : 'Cash and account capital are unknown. Weights use recorded invested holdings only, and no recommended allocation is generated.',
            bookedTrade: false,
            recordedHoldingWeight: denom ? (holdingValue == null ? null : holdingValue / denom) : (holdingValue == null ? null : 1),
            recordedCandidateWeight: 0,
            afterRecordedHoldingWeight: denom ? (holdingValue == null ? null : holdingValue / denom) : (holdingValue == null ? null : 1),
            afterRecordedCandidateWeight: 0,
            unknownSensitivity: 'unknown',
            note: 'Hypothetical capital or weight is a research preview. It does not change holdings.json and is not a trade. Recorded Nutrien weight stays zero because Nutrien is not a holding.'
        };
    }

    function hedgeChecklist() {
        return {
            desiredRetained: 'Tenaz European gas realization, if that remains the intended exposure.',
            unwantedRisk: 'Not yet identified as a risk Nutrien reliably offsets.',
            mechanism: 'No instrument hedge is proposed. A Nutrien equity position would be a second operating business, not a futures hedge.',
            costCarry: 'Unknown. No borrow, option premium, or cash drag was entered.',
            basisRisk: 'Fertilizer earnings can fall while TTF rises, and the reverse. Listing currency also differs.',
            failure: 'Both can lose if growth, rates, or execution deteriorate together.',
            alternatives: 'Compare any Nutrien research position with reducing the Tenaz holding or holding cash. This screen does not choose among them.'
        };
    }

    function publicExport(doc, includePrivate) {
        var next = clone(doc || emptyDoc());
        if (!includePrivate) {
            (next.candidates || []).forEach(function (row) {
                delete row.pastedText;
                delete row.privateNotes;
            });
            next.previews = [];
        }
        return next;
    }

    function isDemonstrationReview(row) {
        return !!(row && (row.id === DEMO_REVIEW_ID || row.demonstration));
    }

    return {
        SCHEMA: SCHEMA,
        STAGES: STAGES,
        DEMO_REVIEW_ID: DEMO_REVIEW_ID,
        emptyDoc: emptyDoc,
        completeness: completeness,
        findDuplicate: findDuplicate,
        upsertCandidate: upsertCandidate,
        parseIntake: parseIntake,
        nutrienCandidate: nutrienCandidate,
        nutrienScreen: nutrienScreen,
        netDebt: netDebt,
        valuationScreen: valuationScreen,
        claimChecks: claimChecks,
        exposureMatrix: exposureMatrix,
        comparisonNotes: comparisonNotes,
        allocationPreview: allocationPreview,
        hedgeChecklist: hedgeChecklist,
        publicExport: publicExport,
        isDemonstrationReview: isDemonstrationReview
    };
});
