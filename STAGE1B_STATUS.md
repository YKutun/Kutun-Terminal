# Current Status and Backlog

**Last updated:** 2026-12-16 (investment workspace after `a11138d`; holding and thesis are browser-only and not yet activated in your browser)
**Working folder:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main`
**Git:** local `main`; `origin` is GitHub `YKutun/Kutun-Terminal` (`stage2-foundation` pushed, not merged)
**Recovery ZIP:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main_recovery_20261002_161057.zip`

Stage 1B chart/event/snapshot integrity work is delivered. This file is the concise status/backlog, not a full transcript. Pre-cleanup history: recovery ZIP (`Kutun-Terminal-main/STAGE1B_STATUS.md`, `PROJECT_CONTEXT.md`, `DATA_COVERAGE_AUDIT.md`, `EVENT_DATE_AUDIT.md`) and Git `7f9b987`.

## Investment workspace (2026-12-16)

Portfolio replaces the placeholder. A holding is stored only after "Add my reported Tenaz position" in that browser (`kutun.holdings.v1`). The personal thesis is a separate save (`kutun.theses.v1`) and does not replace the read-only example. Fees stay unknown. Market P&L uses the dated C$42.11 observation, not the model. Peer rows for Harbour and Ithaca are nine-month local-currency research and are not in the Canadian multiple. Weights blend DCF, NAV, and the Vermilion EV/FFO figure only when they sum to 1. The market-implied figure is a TTF shift that matches the observed price, not a new base case. Tax work is committed as `a11138d` and was not pushed.

---

## Current production hashes (SHA-256)

| File | SHA-256 | Notes |
|------|---------|-------|
| `sector_historical.json` | `EEA9890432BC8EA3547F824378EA3E3B722DFE59DFE28270C14CAA3E505A3345` | Stage 2D3; provider Close to 2026-10-01 |
| `sector_historical_meta.json` | `8C64BFA16FC03B00A9CE4D38F8A2AF5C6E7AFF8EAD5325CA88033C3E896436CB` | timeout correction recorded |
| `commodities_data.json` | `5C255BB2F469A9C91C2F79DB8FCCFC3C2AE1FECE9DE0697CD0D26AA18C602DA3` | Stage 2C2; Lumber still 1 record |
| `commodities_data_meta.json` | `1DE04958BDB8E5F47D2D08E04D9C53A17CA5CED22880C4AA8C7948ACB4283FFB` | |
| `equity_data.json` | `58D7C3479E627238AFDD343917D4116016E709FD03ACC1D6387507BF36B41319` | |
| `equity_data_meta.json` | `DDB6EADB4E62D361E71B015ADFB0895F707907EAC5696645545DD655C8760104` | |
| `macro_events.json` | `3FE05932ADDF387DB1241497C472066B384968EFDBD340FEAE39B12888B95CC1` | curated; 12 events |
| `live_news.json` | `11170E8477084E6E48E943F5F67051E80C0297B0908D2C09A1FE36AC4BB65826` | stale |
| `app.js` | `07FA8C6732646E93C252502CE9CE508FF3622D16EF82D72719DD8C05B327722A` | data-status summary fold |
| `index.html` | `199CFF8AC63705FFA16ED574BE30E98D46EF7F73B11E3FCEA699F9876EAF7604` | situation handoff controls; script cache-bust `?v=3b3d` |
| `thesis.js` | `B93EC369438AF7B8E774CBCDA7EB5C9115E02C470F030D5F5DC0842C121F0891` | summary, journal, optional holding, LLM copy |

Canonical historical commodity file: `evidence/commodities_data_pre_refresh_20260916.json` = `D1BEDA347ECA8F0D6292DA61E951CE6957892EA61A53574B60D89ACF89B662EB`.

---

## Backlog (next work)

1. Event-offset / event-methodology repair (invalid pre-event records between a searched-back baseline and the event may count toward forward offsets). Unchanged in Stage 3A.
2. Thesis follow-ons not in 3A: competing scenarios, price comparison, paper decisions, outcome review.
3. Unscheduled data: Lumber history vs `LBS`/`LBR`, Gold backup revisions, stale news, equity/news/event collector safety.
4. Live Chrome confirmation of Stage 2E (table in the Stage 2E section). **NOT VERIFIED**.
5. Live Chrome confirmation of Stage 3A (manual steps in the Stage 3A section). **NOT VERIFIED**.
6. Live Chrome confirmation of Stage 3B1. **NOT PERFORMED**.
7. Live confirmation of Stage 3B2.1 was done on 2026-12-15 in the IDE browser, on the nested URL because port 8000 serves the outer folder. Outcome switching, link inspection, export, demo separation, and Research / Theses worked. The research causal link still has no follow button, because `connectionBlock` looks for `alsoScenarioId` and the research links set `alsoOutcomeId`.
8. Live confirmation of Stage 3B2.2 was done on 2026-12-15 in the IDE browser. Both notes, the export, outcome switching, and the fictional-demo toggle worked. Details are in the Stage 3B2.2 section.
9. The research-link follow button (`alsoOutcomeId`) is still open. A thesis quote is separate from the October 4, 2026 case valuation.
10. SEDAR+ has no public filings feed. GlobeNewswire Canada is a press-release feed, not a SEDAR+ filing. Automated Tenaz quotes need `ALPHAVANTAGE_API_KEY`.
11. Tenaz model inputs still missing: a verified TNZ price, a quoted TTF forward curve, confirmed peer data, year-end 2026 reserves, Q4 2025 and Q1/Q2 2026 quarterly balance sheets, and Dutch tax pools (cash tax is a flat rate on EBITDA less a capex deduction).
12. Stage 4 checks were headless Chrome at 1280/1366/1536/1920. A manual pass in your own browser is still advised.

---

## Tax schedules and financing stub (2026-12-16)

Uncommitted, after `283465e`. `model/baseline-audit.json` freezes the C$7.07 case. `model/baseline-stage4.json` still freezes C$12.67 and C$12.74. Saved scenarios in the browser are not cleared.

The 2025 financial-statement tax note (note 15) and the 2025 and Q3 2026 MD&A tax tables were read. Netherlands development capex is depreciated straight-line over an assumed 10 years. Canada uses a 30% declining-balance assumption and the disclosed 23% rate. Loss carry-forwards are the disclosed gross balances. Abandonment cash refunds are limited to tax the model has already accrued, one year back in the Netherlands and three in Canada. Current tax expense and taxes paid are not forced to match. The valuation-date bridge now separates the prorated unlevered stub from the contractual 14 Nov 2026 coupon. The share denominator is basic shares at 30 Sep 2026 (33,062 thousand). The Q3 diluted average (34,861 thousand) is labelled and unused.

Unedited common equity is about C$0. That is not a calibration. The opening Netherlands tax base is undisclosed and set to zero; a C$500M opening base would put common equity near C$3.78. Vermilion LTM FFO and FCF are in the comps. Serica H1 figures stay in US dollars and out of the median. Harbour and Ithaca are still candidates.

Tests: `node tests/test_audit.js`, `node tests/test_tenaz_model.js`, `node tests/test_fin_core.js`, `py -m unittest tests.test_valuation_crosscheck tests.test_coverage_audit`.

## Tenaz model audit (2026-12-16)

Uncommitted, after `70c1b7d`. `model/baseline-stage4.json` freezes the pre-audit Base: C$12.67 per share at 12% on valuation date 2026-10-01, and C$12.74 at 11.3%. The 11.3% figure is a browser save (`kutun.valuation.v1`), not a second default. The audit does not clear that save. Built-in scenarios with edits are labelled.

Audited unedited Base is about C$7.07 per share at 12% on 2026-12-15. Replacing the new tax with the old flat 30% and the old date reproduces C$12.67. Most of the change is the tax basis (Netherlands CIT 25.8% plus state profit share 50%, Mijnbouwwet art. 69 and the Q3 2026 MD&A). The date alignment moves value by about C$0.50 per share. Production still ends in 2033 because booked volumes are used up. Common equity is floored at zero; Bear's residual shortfall is about C$395 million. Vermilion is the only peer with a confirmed CAD enterprise-value bridge. TNZ close C$42.11 on 15 Dec 2026 is a secondary quote-page observation. The TTF forward scenario is an Elexys screen of ICE Endex, not an exchange settlement file.

Tests: `node tests/test_audit.js`, `node tests/test_tenaz_model.js`, `node tests/test_fin_core.js`, `py -m unittest tests.test_valuation_crosscheck tests.test_coverage_audit`. The coverage-audit import check now reads that module's own imports, so discovery order no longer fails it.

## Stage 4: research workspace and Tenaz valuation (2026-12-15)

Uncommitted on local `main` after `0e95538`. Modified: `index.html` (cache-bust `?v=s4b`), `thesis.js`, `world/monitor.js` (brief text only), `world/impact-map.js` background-click history. New: `ui/design.css`, `world/impact-graph.js`, `world/impact-map.js`, `world/tenaz-gas-case.json`, `research/workspace-core.js`, `model/fin-core.js`, `model/tenaz-model.js`, `model/tenaz-data.json`, `model/valuation-ui.js`, `tools/browser-check.mjs`, and five test files.

- **World Monitor:** Geographic View and Impact Map. Impact Map shows the AI case (16 of 40 nodes visible at first; indicators and instruments open on Enter or double-click) and the European gas and Tenaz case (17 nodes). Selecting a node highlights its upstream and downstream path. Arrow keys step, Backspace goes back, F fits. Edge notes are stored in `kutun.impactJournal.v1`. Valuation-linked nodes open a preview in Valuation & Credit.
- **Research / Theses:** table with status, sector and review filters and sort; compact review strip; nine workspace sections; compare any two versions; read-only Tenaz example.
- **Valuation & Credit:** eleven sections (summary, historical, operating, assumptions, forecast, DCF, reserve NAV, comparables, sensitivities, scenarios, sources). 160 of 160 statement checks pass. Base C$12.67 per diluted share at 12%, EV C$1,008.0M, equity C$441.8M, NAV C$35.69 before tax and C$16.71 after tax (consultant deck, 10%). Bear and Bull are labelled assumption sets; Bear shows negative equity and says so. No probability weighting. Geopolitical events preview on the active scenario and apply only to a new traced copy. Market price is a manual sourced observation; none is stored.
- **Tests:** `node tests/test_fin_core.js` 73/0, `node tests/test_tenaz_model.js` 47/0, `node tests/test_impact_graph.js` 27/0, `node tests/test_workspace_core.js` 26/0, `py -m unittest tests.test_valuation_crosscheck` 4/0, plus all earlier Node suites passing. Python discovery: 194 run, 1 failure (`test_coverage_audit` import-order artifact; passes alone, predates Stage 4).

---

## Sourced thesis quotes (2026-12-15)

Uncommitted work on local `main` after `1180e12`. The Market Context card is at the top of an open thesis. Refresh Quote posts `{ticker, exchange}` to loopback `/refresh-quote`. News refresh uses a separate lock. The provider is Alpha Vantage `TIME_SERIES_DAILY` (`https://www.alphavantage.co/documentation/`). Compact output is the latest daily bar. The close is the raw series, so the card says unadjusted close. `Last Refreshed` and the series keys on the verified IBM response are dates, so no clock time is invented. Currency is not in that payload, so the card says the currency is not in the provider response unless a manual observation supplies one.

Listings: `TNZ` + `TSX` requests `TNZ.TRT`. Tenaz Energy Corp. says its common shares trade on the Toronto Stock Exchange under TNZ, and the TSX issuer list records that listing. The documented TSX suffix is `.TRT`. `TNZ.TO` and an OTC symbol are not requested. `IBM` + `US` requests `IBM`, the documented United States sample. The demo key returned IBM daily bars through 2026-12-15, timezone metadata `US/Eastern`, close present, and no currency. The same demo key refused `TNZ.TRT` and a Tenaz symbol search. No `ALPHAVANTAGE_API_KEY` is configured, so automated Tenaz coverage is unverified. Set the variable in the server process and restart `py material_feed.py --serve 8765`. A failed refresh keeps the last stored observation and labels the failure. Weekends are skipped when judging freshness. Holidays are not on the calendar.

Attach current quote copies the card's observation onto the journal draft. Saving the note stores that copy. A later refresh or a replaced current quote does not change it and does not add a revision. The quote travels in backup and import. Public Markdown and the default LLM packet omit it with the rest of the journal. `equity_data.json` remains labeled as a historical snapshot in Related News. The research-case valuation notes are unchanged.

**How to try it:** from the inner folder, with the key set if you have one, `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/`. Open a thesis, choose the exchange, and use Refresh Quote or Record a sourced observation.

**Tests this session:** `node tests/test_thesis.js` 64/0. `node tests/test_material.js` 13/0. `node tests/test_research_case.js` 41/0. `node tests/test_world_monitor.js` 23/0. `node tests/test_data_status.js` 42/0. `py -m unittest tests.test_quote_feed tests.test_material_feed` 8/0. `node --check` on `thesis.js`, `material.js`, and `world/monitor.js`, and `py -m py_compile quote_feed.py material_feed.py`, exited 0.

## Review desk and retained material news (2026-12-15)

Uncommitted work on local `main` after `6f08514`. The previous handoff's "uncommitted thesis workspace at `57bf395`" was already committed as `6f08514` before this pass.

Research / Theses shows a Review Desk above the saved-thesis list. Overdue and Due today are always visible. Upcoming is a disclosure. Unscheduled is a count. One row per saved thesis and one row for `world/ai-infra-case.json` (`case-ai-na-2026`). The fictional demo is not a row. The review date is the newest journal `nextReviewDate` when that entry has one, otherwise the record's `nextReviewDate`. An older note does not add a second row. Dates are America/Toronto calendar dates. The row shows title, review date, latest journal summary, the newest non-empty decision, and related new-evidence count. A missing journal observation is labeled as no review baseline, and the count stays empty. Holdings are not on the row. Clicking a thesis opens it. Clicking the case switches to World Monitor and applies the journal outcome and causal link when those ids still exist. Unsaved edits use the existing dirty guard. A journal-only save, including a future review date, does not append a thesis revision.

`material_feed.py` merges each successful fetch into the gitignored cache. Retention is 120 days and 400 items per provider. Duplicate key is URL plus headline. On a provider error, that provider's previous items stay and its status is `stale`, with `lastSuccess` unchanged. If it has no previous items, status is `unavailable`. Overall status is `ok`, `partial`, or `unavailable`. Coverage start and end are America/Toronto dates of the retained items. `py material_feed.py --serve 8765` binds `127.0.0.1`, serves the inner folder, and accepts `POST /refresh-news` from loopback only, one refresh at a time. A static server cannot run that endpoint; Refresh news then says so and keeps the last cache. The request body is empty. Notes and holdings are not sent.

Related news matches ticker lists at any length and headlines only when the key is at least 3 characters. The match reason is shown. Unmatched items stay available as broad headlines. "New" means a Toronto date strictly after the latest journal observation. Linking the same URL twice is refused. The link stays unsaved until Save. A manual URL, headline, and date can be added for coverage the feeds lack. That path says it is not a SEDAR+ filing.

Verified feeds, from the thesis-workspace pass on 2026-12-15 and reused here: SEC latest-filings Atom with the full `getcurrent` query returned XML; GlobeNewswire Canada RSS returned RSS. Newsfile, newswire.ca, and SEDAR+ did not provide a filings feed. Those limits are unchanged. A live refresh in this pass is recorded in the handoff after it is run.

**How to try it:** static read-only app at `http://127.0.0.1:8000/Kutun-Terminal-main/` when the server is started in the outer folder. Refreshable app: from the inner folder, `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/`. That server serves the inner folder.

Browser on `http://127.0.0.1:8765/?review=4` with `thesis.js?v=review3` and `monitor.js?v=review2`: a disposable due thesis opened in Research / Theses, and the due research case opened World Monitor on the binding outcome and the equipment link. A later journal note with a future review date left one upcoming row and did not add a revision. Last 7 days showed 102 items and Last 30 days showed 103 after one controlled 2026-11-20 fixture; the live cache alone is all 2026-12-15 in America/Toronto. One GlobeNewswire result was linked, saved, present after reload, and a second link was refused. A stale GlobeNewswire label kept the prior items, then the live cache was restored. An untrusted Download Markdown click created no file. Globe shows a spherical edge; Flat fills the map rectangle. The case panel was about 612×280 in that narrow view. Disposable browser records were removed.

**Tests this session:** `node tests/test_thesis.js` 58/0. `node tests/test_material.js` 13/0. `node tests/test_research_case.js` 41/0. `node tests/test_world_monitor.js` 23/0. `node tests/test_data_status.js` 42/0. `py -m unittest tests.test_material_feed` 2/0. `node --check` on `thesis.js`, `material.js`, and `world/monitor.js`, and `py -m py_compile material_feed.py`, exited 0.

## Thesis workspace, pricing drivers, and material news (2026-12-15)

Uncommitted work on local `main` after `57bf395`. No Review Queue existed; due theses are badged in the list when `nextReviewDate` is today or earlier. There is no separate queue page.

Research / Theses lists saved records with title, ticker, status, updated date, and next review. The detail pane has Overview, Pricing Drivers, History, and Related News. Edit and Backup / restore are separate actions. An empty list offers New thesis, Sample preview, and Backup / restore. The sample is the disposable producer chain and is not stored until Save. The AI infrastructure case stays in World Monitor and is labeled as not a personal thesis.

Pricing drivers use Development → Operating driver → Financial impact → Valuation or market expectations → Price implication, plus an offset branch on the sample. A selected step shows evidence, observation date, assumption, metric, direction, timing, and invalidation. Observation, assumption, and missing input are separate. Nothing is marked priced in, and no target is assigned.

A meaningful save appends an immutable revision with its own id. The first save of an older record is a baseline at that save, not a fabricated earlier version. A journal-only save does not add a revision. History can be read and compared without replacing the current thesis. Revisions travel in the JSON backup. Public Markdown and the default LLM packet omit revision text, journal, and holdings.

Downloads: `mayStartDownload` allows a file only for a trusted click on the Download Markdown button, or on the backup export button for JSON. Load, navigation, save, and Copy for LLM do not create a download. An untrusted `click()` does not either.

Material news: `py material_feed.py` writes gitignored `cache/material_feed.json`. On 2026-12-15 it fetched 40 SEC latest filings (acceptance time, not issuer publication time) and 20 GlobeNewswire Canada items (publication time). All 60 fell on 2026-12-15 in America/Toronto, so Today and Last 7 days showed the same live set. Date boundaries are tested with a Toronto midnight case in `tests/test_material.js`. SEDAR+ returned HTML only; it is not a filings source here. Canadian issuers appear when they file with the SEC or when GlobeNewswire distributes them. Linking a headline adds sourced evidence and does not save a revision.

Quotes: `quoteFromSaved` reads the latest dated close in `equity_data.json` and labels it end-of-day. That file does not record currency. A symbol missing from the file is unavailable. No live quote provider was wired. Yahoo's chart endpoint answered for a Toronto symbol, and it is not used because it is not an official documented feed. The October 4, 2026 case valuation inputs stay separate.

World Monitor keeps the globe and flat map. The case analysis sits in a wide panel under the map. On a viewport under 980px the columns stack. A projection click before the style finishes loading is retried on idle. `monitor.css` is loaded as `?v=workspace` because an unversioned stylesheet had kept the old narrow grid.

**How to try it:** hard-reload `http://127.0.0.1:8000/Kutun-Terminal-main/`. From the inner folder run `py material_feed.py` before expecting news. Research / Theses: Sample preview, Save, Edit a driver, Save again, open History and Read and compare. Related News, then All headlines. World Monitor: Globe, Flat map, and the wide case panel.

**Tests this session:** `node tests/test_thesis.js` 49/0. `node tests/test_material.js` 9/0. `node tests/test_research_case.js` 41/0. `node tests/test_world_monitor.js` 23/0. `node tests/test_data_status.js` 42/0. `node --check` on `thesis.js`, `material.js`, `world/monitor.js`, and `app.js` exited 0.

Browser: the first load of `/Kutun-Terminal-main/` was a cached document with unversioned scripts and the old Strategy brief. A fresh query loaded `?v=workspace` scripts and the wide case panel. Map canvas about 612×280 and the case panel about 595×278 in that narrow view. Flat map and Globe both applied after the style loaded. A disposable sample survived reload with two revisions, and compare showed the edited driver. Sixty news cards rendered with publisher, timestamp, time basis, match reason, and links. Copy for LLM omitted the private edit. The IDE click on Download Markdown was `isTrusted: false`, so the gate refused it and no file was saved. No unexpected download was reproduced.

---

## Situation workspace and dated journal (2026-12-15)

Uncommitted work on local `main` after `9b78452`. World Monitor keeps the globe, flat map, and layers. The research case opens with title, cutoff `2026-10-04T17:30:00Z`, horizon, active outcome, what changed, and what to watch. Evidence, counterarguments, exposures, and the GEV/ETN notes sit in sections. A flowchart and a text view use the same outcome and link selection. The header badge says "Research case — not a recommendation" or "Demo data — not current research."

Research / Theses opens a saved thesis in a summary. Edit shows the grouped form. Saving returns to the summary. Journal entries record an observation date, what changed, a source or personal observation, a thesis implication, an optional next review date, and an optional Buy / Pass / Watch decision. Earlier entries stay. Thesis journal travels in the JSON backup. Older thesis files still load: a missing journal becomes an empty list and a missing holding stays empty. Case notes are a separate browser store, `kutun.caseJournal.v1`, and can point at an outcome or causal-link id. An optional private holding can be typed on a user-created thesis. Trade date and cost basis stay blank until entered. No holding is stored in the repository.

Copy for LLM and Download Markdown are separate buttons. Private notes, decisions, and holdings are omitted unless the include box is checked. The research-case markdown download stays the public case packet even if that box is checked. If the clipboard refuses, the packet is shown in a text box.

**How to try it:** from the inner project, open `http://127.0.0.1:8000/Kutun-Terminal-main/` (port 8000 is already serving the outer folder). Hard-reload. World Monitor: read the overview, click each outcome and a causal link, open the text view, switch Globe and Flat map, use Copy for LLM, then Download Markdown. Research / Theses: create a thesis, Save, confirm the summary, add a journal entry, reload. Leave the private checkbox off and confirm the copy says private notes are omitted.

**Tests this session:** `node tests/test_research_case.js` 41/0. `test_world_monitor.js` 23/0. `test_thesis.js` 37/0. `test_data_status.js` 42/0. `node --check` on `thesis.js`, `world/research.js`, `world/monitor.js`, and `app.js` exited 0. Passing tests do not prove the research is correct.

Browser, same nested URL: globe and flat map both toggle the header button; Enter on a focused flowchart outcome selects it; all three outcomes and a shift causal link show mechanism, evidence, and invalidation; a case note and a thesis journal entry were still present after reload; a saved thesis opened in read mode with Edit; Copy for LLM omitted the journal until the box was checked, then included it; Download Markdown started and did not contain the private note; a denied clipboard showed the packet in the fallback box. Disposable browser rows were removed afterward. Thesis storage was empty before the check and empty after it.

---

## Stage 3B2.2 (2026-12-15)

Valuation notes on `ins-gev` and `ins-eaton` only, in `world/ai-infra-case.json`. `validateCase`, the Market expectations and Stock and ETF Exposures sections, and `exportMarkdown` read those notes. No other instrument has a note.

The research cutoff remains **2026-10-04T17:30:00Z**. Both prices are null, and `scenario.market.expectation` and `scenario.market.assetReturn` stay "Not assigned." Saved price files are not inputs. A non-null price now fails validation unless it has an existing source id, an observation date, a currency, and a retrieval date.

GEV uses the existing second-quarter 2026 issuer figures. Reported backlog and the 116 GW contract figure stay company-reported and company-wide. The year-end 125 GW figure is guidance. The 20/24/30 GW output figures are plans. North American data-center share and delivery inside 12–24 months are unset. ETN records the GRID 8.45 percent holding as of 2026-10-02 as a fund fact, and states that it is not an operating metric or a valuation input. No Eaton filing or company guidance was retrieved.

Outstanding before any valuation or return can be assigned: a sourced GEV price and a sourced ETN price, each with its own observation date and retrieval date; a documented financial denominator whose period is shown separately from the price date; for ETN, an issuer filing that ties orders, backlog, or revenue to the constrained equipment; for GEV, a sourced North American data-center share and a delivery timing inside or outside the 12–24 month horizon. Consensus, targets, and multiples were not added.

**Tests this session:** `node tests/test_research_case.js` 39/0. `test_world_monitor.js` 23/0. `test_thesis.js` 29/0. `test_data_status.js` 42/0. `node --check` on `world/research.js` and `world/monitor.js` exited 0. Passing tests do not prove the research is correct.

Browser, on `http://127.0.0.1:8000/Kutun-Terminal-main/` because port 8000 serves the outer folder: Market expectations shows the GEV and ETN notes, unavailable prices, unset assumptions, GEV guidance, and the Eaton holding caveat. Expectation and asset return stay "Not assigned." The export contains both notes, the October 4, 2026 cutoff, and "Price: Unavailable." Bind, proceed, and shift each change the active path. Fictional demo shows the demo badge and drops the valuation notes; switching back restores the research case. A cached `monitor.js` hid the new case until the script URLs were versioned (`?v=3b22`) and the case fetch used `cache: 'no-store'`.

---

## Stage 3B2.1 (2026-10-04)

One research case, `world/ai-infra-case.json`, shown in the existing World Monitor. Logic is `world/research.js`. The fictional demo stays behind **Fictional demo**. Nothing is written to thesis storage or market files.

Research cutoff: **2026-10-04T17:30:00Z**. Sources actually retrieved: ERCOT (Batch Zero release 2026-06-18, trending-topics PDF, 2026-07-29 Senate slides), PJM 2026 Load Forecast Report and 2026-01-23 method slides, NERC 2025 LTRA and infographic, EIA June 2025 STEO and 2026-01-13 press release, Microsoft FY2026 Q4 call page, GE Vernova Q2 2026 release, First Trust GRID holdings display dated 2026-10-02, State Street XLU holdings as of 2026-09-14.

Working assessment, not a probability: implementation (connection studies, transmission timing, equipment cycle) is the leading 12–24 month constraint hypothesis. Prices, PJM's megawatt table, and several company filings were not retrieved.

**Tests this session:** `node tests/test_research_case.js` 18/0. `test_world_monitor.js` 23/0. `test_thesis.js` 29/0. `test_data_status.js` 42/0. `test_event_analysis.js` 969/0. Syntax checks on `world/research.js` and `world/monitor.js` exit 0. Passing tests do not prove the research is correct. Chrome **NOT VERIFIED**.

Manual Chrome: hard-reload, open World Monitor, confirm the research badge and cutoff, switch the three outcomes and a causal link, open Current State and see Unavailable on prices, export the packet, switch to Fictional demo and back, then open Research / Theses.

Stage 3B2.2 later added valuation notes without assigning a price or a return. See the Stage 3B2.2 section.

---

## Stage 3B1 (2026-10-02)

World Monitor view. Demo records live in `world/model.js`. The globe is `world/monitor.js`. MapLibre GL JS **5.6.2** (BSD-3-Clause) is loaded from jsDelivr (`maplibre-gl.js` and `maplibre-gl.css`). Country geometry is the local Natural Earth 110m file (`world/ne_110m_admin_0_countries.geojson`, public domain). No basemap tile server. If the library or the geometry file fails, the view shows a labelled schematic and the scenario list still works.

The three scenarios are fictional. Market evidence is **Not assessed**. Personal theses and market datasets are not written.

**Tests:** `node tests/test_world_monitor.js` 23/0. Thesis suite 29/0. `test_data_status.js` 42/0. `test_event_analysis.js` 969/0. Chrome **NOT PERFORMED**.

Manual Chrome: hard-reload, open World Monitor, confirm the demo badge, select each scenario, switch Globe/Flat, switch an alternative outcome and confirm the connection list changes, follow a shared dependency, turn all layers off and restore them, open Data status, return to Research / Theses.

---

## Stage 3A (2026-10-02)

Research / Theses view in the existing nav. Logic is `thesis.js` (not mixed into chart code). Theses use versioned `localStorage` (`kutun.theses.v1`) plus JSON export/import. They are not written into the repository. Nothing is auto-loaded as real research; the example button is labelled hypothetical.

Market datasets and return calculations were not changed. Stage 2E browser checks and the event-offset issue stay open.

**Tests:** `node tests/test_thesis.js` 29/0. Existing `node tests/test_data_status.js` 42/0 and `node tests/test_event_analysis.js` 969/0. Chrome **NOT VERIFIED**.

Manual Chrome (not run here): hard-reload, open Research / Theses, create one thesis, Save, reload and confirm it reopens, Export JSON, Import that file and choose skip or replace. Confirm a `<script>` title stays text and a `javascript:` URL is rejected.

---

## Stage 2E (2026-10-02)

Frontend only. Datasets/sidecars/`index.html` hashes unchanged vs the pre-task baseline recorded in the prior session.

- `fetchDataset` uses `{ cache: 'no-store' }`. HTTP/parse/network error shapes unchanged. 304 is not treated as a successful body. Collectors are not invoked by serve/reload.
- Snapshot (and event) master charts no longer use Chart.js `index` interaction. Tooltip items are matched by each point’s observation date (`tooltipItemsAtDate` / `tooltipFilterSameDate`). Mixed-date pairing by array index was reproduced in tests and rejected.
- A percentage window with one usable observation returns `Single observation [date]; return unavailable.` (not a plotted 0.00% marker). Other selected series still render.

**Tests:** `node --check app.js` and `node --check tests/test_event_analysis.js` exit 0. `node tests/test_data_status.js` 42/0. `node tests/test_event_analysis.js` 969/0. Reused at close-out: `app.js` and the two test files were unchanged since those runs. Suites are mock/callback tests, not visual hover.

**Browser (user Chrome close-out; no pass/fail reported, so none recorded as passed):**

| Check | Result |
|-------|--------|
| Gold / WTI / Lumber at 5Y and MAX | **NOT VERIFIED** |
| Lumber-only explanation and recovery | **NOT VERIFIED** |
| Tooltip dates | **NOT VERIFIED** |
| Fukushima horizons | **NOT VERIFIED** |
| Return to Latest Snapshot | **NOT VERIFIED** |

No failure was reported. Agent browser automation earlier was interrupted and saw a cached pre-2E `app.js`; that is not user verification.

---

## Post-Stage-2D3 Git and cleanup (2026-10-02)

**Recovery ZIP verified before any deletion.** 156 entries, no `.git`, no `__pycache__`. 115 files proposed for removal matched the ZIP byte-for-byte. The two `_pre_refresh_*` folders were identical (5 files each).

**Git:** a suitable repository already existed at the project root (not inside a parent repo). History preserved. Baseline commit `7f9b987` already contained intended source, tests, runtime datasets, sidecars and docs; archive/staging folders were intentionally untracked. Identity: existing global `Yigit Kutun <yigkutun@gmail.com>` (no config changes). No remotes, no push.

**Code/test repairs:**
- Sector legacy regression no longer searches `archive/pre_stage2d3_*`. It loads `tests/fixtures/legacy_sector_fill_shape.json` (11 ETFs; XLRE/XLC have a 10-observation identical leading run). Assertions kept: usable prior, unchanged bytes on failed refresh, `possible fill` on XLRE and XLC only, `retained_legacy_unverified` provenance. The test **fails** if the fixture is missing (no skip).
- `stage2c_review.py compare --staging NAME [--baseline PATH]`. Default baseline is the evidence file above, not `_pre_refresh_20260916_214324`. Absolute paths accepted.

**Removed from the active tree** (all recoverable from the ZIP at the same relative paths under `Kutun-Terminal-main/`):

| Path | Approx. bytes | Why |
|------|----------------|-----|
| `archive/` (15 timestamped source-backup folders) | 9,921,162 | Replaced by Git + ZIP |
| `_backup/` | 253,363 | Stage 1A copies |
| `_pre_refresh_20260916_214324/` | 7,350,354 | Duplicate of 214406; commodity file retained in `evidence/` |
| `_pre_refresh_20260916_214406/` | 7,350,354 | Identical to 214324 |
| `staging_stage2c1_20261001_025814/` | 5,321,824 | Completed commodity staging; reports in ZIP |
| `staging_stage2d2_20261002_023649/` | 11,347,441 | Completed sector staging; reports in ZIP |
| `__pycache__/` | 159,050 | Regenerable |
| `DATA_COVERAGE_AUDIT.md`, `EVENT_DATE_AUDIT.md` | (tracked; git rm) | Historical reports; originals in ZIP and `7f9b987` |

Approximate space recovered: **~40 MiB** uncompressed (ZIP on disk is 7,265,599 bytes).

**Kept:** runtime code, production datasets and sidecars, maintained tests, reusable tools (`coverage_audit.py`, `sector_candidate_compare.py`, `sector_event_coverage.js`, `stage2c_review.py`, collectors), `evidence/` (canonical commodity baseline + two Stage 1A checksum files), `tests/fixtures/legacy_sector_fill_shape.json`.

**Future rules:** Git commits for source checkpoints; no routine per-edit archive folders; one staging directory per live-data experiment, then keep only necessary evidence; back up datasets when a material replacement needs rollback; add a script only when it has a reusable purpose; record ordinary outcomes here; do not hide maintained source with broad ignore rules.

---

## Earlier stages (pointer only)

Delivered, in order: Stage 1A operational reliability; 1B event/snapshot integrity (D1–D8, event-window, snapshot calculation, snapshot dates/gaps); 2A coverage diagnosis; 2B commodity collector safety; 2C1 staged commodity download; 2C2 commodity promotion (Lumber unchanged); 2D1 sector collector; 2D2 staged sector download; 2D3 sector promotion (D1 Close / D2 drop pre-listing fills). Full transcripts and promotion records are in the recovery ZIP.
