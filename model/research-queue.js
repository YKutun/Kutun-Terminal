/* Compact research queue and coverage-candidate screen. No ranking and no trade recommendation. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunResearchQueue = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var STORE = 'kutun.researchQueue.v1';
    var SCHEMA = 'kutun_research_queue_v1';

    var ITEMS = [
        {
            id: 'TNZ',
            name: 'Tenaz Energy',
            question: 'What will the year-end 2026 reserve report show, and is the Netherlands opening tax base disclosed?',
            evidence: 'Q4 2026 actuals, the McDaniel year-end 2026 reserves, and any Netherlands tax-base disclosure.',
            action: 'Recheck the Base DCF after the reserve report. Do not treat the current C$7.55 figure as a price target.',
            catalyst: { label: 'Year-end 2026 results and reserves', kind: 'estimated', window: 'March 2027', note: 'The 2025 year-end reserves were published 12 Mar 2026. The 2026 date is not confirmed.' }
        },
        {
            id: 'SU',
            name: 'Suncor Energy',
            question: 'Does the offshore sale close, and how do Q4 2026 actuals compare with the labelled stub?',
            evidence: 'Closing statement for the offshore sale, Q4 2026 results, and 2027 operating delivery.',
            action: 'Update the opening cash bridge only after the sale close and Q4 actuals are disclosed.',
            catalyst: { label: 'Q4 2026 results', kind: 'estimated', window: 'early February 2027', note: 'Calendar estimates cluster around 2 Feb 2027. Suncor has not confirmed the date.' }
        },
        {
            id: 'CNQ',
            name: 'Canadian Natural',
            question: 'What 2027 budget and post-3 Nov 2026 share count will the company publish?',
            evidence: 'A 2027 capital budget, Q4 2026 results, and the share count after 3 Nov 2026.',
            action: 'Replace the labelled 2027 volume and stub-share assumptions when the budget and count are published.',
            catalyst: { label: 'Q4 2026 results and 2027 budget', kind: 'estimated', window: 'early March 2027', note: 'Q4 2025 results were published 5 Mar 2026. The 2026 date is not confirmed. No 2027 budget date is known.' }
        },
        {
            id: 'CVE',
            name: 'Cenovus Energy',
            question: 'What Q4 2026 actuals, Athabasca financing and 2027 budget will the company publish after the 3 Dec 2026 close?',
            evidence: 'Q4 2026 results, post-close cash, debt and share count, and a 2027 capital budget.',
            action: 'Replace the labelled Q4 stub, Athabasca borrowing estimate and 2027 volume assumptions when those disclosures are published.',
            catalyst: { label: 'Q4 2026 results', kind: 'estimated', window: 'mid-February 2027', note: 'Calendar estimates cluster around 18 Feb 2027. Cenovus has not confirmed the date. No 2027 budget date is known.' }
        },
        {
            id: 'LNG',
            name: 'Cheniere Energy',
            question: 'How much of 2027 cash flow is contracted fixed fee versus merchant margin, and when is a Sabine Pass expansion FID?',
            evidence: 'The 2026 10-K contracted-volume table, CQP non-controlling interest, expansion capital, and project debt.',
            action: 'Keep Cheniere as a research profile until contracted fees, merchant volumes, CQP ownership and debt can be modelled separately.',
            catalyst: { label: 'Q4 2026 results', kind: 'estimated', window: 'late February 2027', note: 'Calendar estimates cluster around 25 Feb 2027. Cheniere has not confirmed the date. SPL expansion FID has no date.' }
        },
        {
            id: 'CCO',
            name: 'Cameco',
            question: 'After the Key Lake outage, what contracted realized price, purchase mix and Westinghouse run-rate support cash flow?',
            evidence: 'Year-end 2026 deliveries, purchase costs, contract-price ceilings, and Westinghouse adjusted EBITDA.',
            action: 'Keep Cameco as a research profile until production, purchases, contract pricing and Westinghouse can be modelled separately.',
            catalyst: { label: 'Q4 2026 results', kind: 'estimated', window: 'mid-February 2027', note: 'Calendar estimates cluster around 12 Feb 2027. Cameco has not confirmed the date. The 2026 dividend of C$0.24 was payable 15 Dec 2026.' }
        }
    ];

    var SCREEN = {
        asOf: '2026-12-30',
        recommendedNext: 'LNG',
        recommendation: 'Cheniere is the stronger next full-model candidate. Its Q3 2026 10-Q already separates long-term contracted volumes from marketing sales, and the company publishes 2026 EBITDA and distributable-cash-flow guidance. Cameco cash flow depends on delivery timing, purchased pounds and contract ceilings, and Westinghouse is equity-accounted. Neither company has a full valuation yet.',
        candidates: {
            LNG: {
                name: 'Cheniere Energy, Inc.',
                listing: 'NYSE:LNG',
                currency: 'USD',
                price: { value: 318.12, date: '2026-12-29', note: 'Yahoo LNG raw close. The 30 Dec 2026 session was incomplete at retrieval.' },
                business: 'US Gulf Coast LNG liquefaction, marketing and related infrastructure at Sabine Pass and Corpus Christi.',
                exposure: 'Henry Hub feedstock, contracted SPA fees, global LNG marketing margins, and US Gulf Coast operations. Reports in USD.',
                drivers: 'Contracted liquefaction volumes, SPA fixed fees, Henry Hub-linked variable fees, marketing margins, Stage 3 ramp and later expansion trains.',
                risks: 'Construction and FID timing, offtake counterparties, US gas supply and policy, shipping, CQP non-controlling interest, and derivative marks.',
                difference: 'Unlike Tenaz, Suncor and CNQ, Cheniere is a contracted infrastructure exporter. About 95% of anticipated SPL and CCL production is contracted through the mid-2030s. It is not an upstream decline or oil-sands netback model.',
                catalyst: 'Q4 2026 results, estimated late February 2027, not confirmed. CCL Midscale Trains 8 and 9 are 58.6% complete with expected substantial completion in 2H 2028.',
                valuationSupport: 'The disclosures can support a later contracted cash-flow model: Q3 revenue US$6.17 billion, Consolidated Adjusted EBITDA US$1.90 billion, DCF US$1.23 billion, 2026 EBITDA guidance US$8.75-9.25 billion, total debt US$24.1 billion at 2026-09-30. A Tenaz-style upstream DCF is not applicable. No target price is set.',
                facts: [
                    'SPA customers generally pay a fixed fee even if they cancel or suspend cargoes. Variable fees are primarily indexed to Henry Hub and are structured to cover gas, transport and fuel.',
                    'Q3 2026 LNG revenue from long-term agreements was US$4.027 billion on 574 TBtu. Marketing sales of liquefaction volumes were US$1.876 billion on 119 TBtu.',
                    'Q3 growth capital was about US$740 million. CCL Stage 3 Train 7 reached substantial completion in August 2026. SPL Expansion Phase 1 still needs FID.',
                    'Cheniere owns 100% of the CQP general partner and 48.6% of the limited partner interest. Cash at CQP is not all Cheniere cash.'
                ]
            },
            CCO: {
                name: 'Cameco Corporation',
                listing: 'TSX:CCO',
                currency: 'CAD',
                price: { value: 95.60, date: '2026-12-29', note: 'Yahoo CCO.TO raw close. The 30 Dec 2026 session was incomplete at retrieval.' },
                business: 'Uranium mining, fuel services and a share of Westinghouse.',
                exposure: 'Contracted uranium deliveries, purchased pounds including JV Inkai, fuel services, and Westinghouse reactor services and new-build work. Reports in CAD.',
                drivers: 'Delivery timing, realized contract prices, mill reliability, purchase costs, and Westinghouse adjusted EBITDA.',
                risks: 'Key Lake maintenance, delivery timing, contract ceilings, Inkai logistics, permitting, and Westinghouse project timing.',
                difference: 'Unlike the three oil models, Cameco is not a production-times-spot model. Q3 production was 3.5 million pounds while deliveries were 5.6 million pounds, filled partly by 1.8 million pounds of purchases. Westinghouse is equity-accounted.',
                catalyst: 'Q4 2026 results, estimated mid-February 2027, not confirmed. Key Lake commissioning was underway after the planned Q3 outage.',
                valuationSupport: 'The disclosures are not yet enough for a credible full valuation. Quarterly deliveries vary, the realized price sits below spot because of the contract book, and Westinghouse needs a separate earnings bridge. No target price is set.',
                facts: [
                    'Q3 2026 uranium production 3.5 million pounds, sales 5.6 million pounds, purchases 1.8 million pounds at C$83.78/lb. Inventory 8.5 million pounds.',
                    'Average realized price C$91.76/lb versus average spot US$88.56/lb. Nine-month US-dollar realized price rose 10% while spot rose 22%, reflecting contract ceilings.',
                    '2026 production guidance narrowed to 19.5-20.5 million pounds. Sales guidance 29.5-30.5 million pounds. JV Inkai purchase allocation 4.2 million pounds.',
                    'Westinghouse Q3 share of adjusted EBITDA C$143 million. Nine-month equity results were a net loss of C$80 million after the 2025 Dukovany comparison. Cash C$860 million, debt C$1.0 billion.'
                ]
            }
        }
    };

    function emptyDoc() {
        return { schema: SCHEMA, updated: '', items: {} };
    }

    function normalize(doc) {
        var out = emptyDoc();
        if (!doc || doc.schema !== SCHEMA || typeof doc.items !== 'object' || !doc.items) return out;
        ITEMS.forEach(function (item) {
            var row = doc.items[item.id];
            if (!row || typeof row !== 'object') return;
            out.items[item.id] = {
                reviewed: row.reviewed === true,
                note: typeof row.note === 'string' ? row.note.slice(0, 280) : '',
                updated: typeof row.updated === 'string' ? row.updated : ''
            };
        });
        out.updated = typeof doc.updated === 'string' ? doc.updated : '';
        return out;
    }

    function merge(base, extra) {
        var out = normalize(base);
        var add = normalize(extra);
        Object.keys(add.items).forEach(function (id) { out.items[id] = add.items[id]; });
        if (add.updated) out.updated = add.updated;
        return out;
    }

    function setItem(doc, id, patch, iso) {
        var next = normalize(doc);
        var cur = next.items[id] || { reviewed: false, note: '', updated: '' };
        next.items[id] = {
            reviewed: patch.reviewed == null ? cur.reviewed : patch.reviewed === true,
            note: patch.note == null ? cur.note : String(patch.note).slice(0, 280),
            updated: iso || cur.updated
        };
        next.updated = iso || next.updated;
        return next;
    }

    function catalystText(cat) {
        if (!cat) return 'Unknown date';
        if (cat.kind === 'confirmed' && cat.date) return 'Confirmed · ' + cat.date + ' · ' + cat.label;
        if (cat.kind === 'estimated') return 'Estimated window · ' + (cat.window || 'unknown') + ' · ' + cat.label;
        return 'Unknown date · ' + (cat.label || '');
    }

    return {
        STORE: STORE,
        SCHEMA: SCHEMA,
        items: ITEMS,
        screen: SCREEN,
        emptyDoc: emptyDoc,
        normalize: normalize,
        merge: merge,
        setItem: setItem,
        catalystText: catalystText
    };
});
