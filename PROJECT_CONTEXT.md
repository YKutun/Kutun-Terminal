# PROJECT_CONTEXT.md — Kutun Terminal

*Maintained by: development session. Update the CURRENT STATE section at the start of each Stage.*

---

## Purpose

Kutun Terminal is a local, browser-based financial dashboard for equity and macro research. It displays static market snapshots collected by Python scripts and does not communicate with any exchange in real time.

---

## CURRENT STATE, 31 Dec 2026, Portfolio exposure and scenario analysis (authoritative; overrides anything older below)

- **Five tabs unchanged.** Portfolio now has Overview, Performance, Risk and Scenarios. No new top-level tab.
- **Holdings.** The private file still starts with the existing Tenaz lot: 10 shares, owner Me, account Personal, purchased 2026-12-14 at CAD 42.17, fees unknown. Two user-reported Cenovus lots were appended and are not duplicated on reload:
  - TSX:CVE, 15 shares, entry C$38.62 on 2026-12-31, cost C$579.30 before unknown fees.
  - Montreal Exchange CVE January 19, 2029 C$45 call, 1 contract, multiplier 100, total paid C$560.04. The C$5.60 premium and C$0.04 fee split is inferred pending confirmation. The call is not stored as 100 shares.
- **Marks.** Eligible completed-session closes remain the share marks. At verification, Tenaz was CAD 46.72 on 2026-12-29 and CVE was CAD 38.22 on 2026-12-29. The stored 30 Dec CVE bar was retrieved before the close, so it is not eligible. The CVE call is marked at the 31 Dec 2026 1:17 p.m. Montreal Exchange bid/ask mid, C$5.375, not at intrinsic value. A stale or missing option quote leaves that holding unpriced and the portfolio total incomplete.
- **Exposure.** Market-value weight, underlying notional and delta-adjusted exposure are shown separately. Exchange delta is unavailable, so the call's delta-adjusted exposure stays unavailable.
- **Scenarios.** WTI, WCS, TTF and CAD/USD shocks reuse the Cenovus and Tenaz engines where those inputs exist. The call's pre-expiry value is a labelled European Black-Scholes estimate. Expiry payoff is a separate table. Equity-market decline stays not modelled. The Cuba case can be attached as an event reference; observed price moves are not treated as causation.
- Present DCF values are unchanged: Tenaz Base C$7.55, Suncor Base C$89.38, Canadian Natural Base C$62.48, Cenovus Base C$61.58.
- Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p18`. The process that was already listening on 8765 on 31 Dec 2026 closed connections without a response, so verification used port 8766.

## EARLIER STATE, 30 Dec 2026, Cenovus valuation and CVE/CNQ research (superseded where it differs)

- **Five tabs unchanged.** Clicking Valuation opens Opportunity Comparison. Company Overview and Model details remain. Tenaz, Suncor, Canadian Natural and Cenovus are full models. Cheniere and Cameco remain research profiles.
- **Cenovus:** present Base DCF is C$61.58 against the 29 Dec 2026 TSX close of CAD 38.22. Stress C$-5.76, Bear C$27.96, Bull C$93.65. WACC about 7.70%. The valuation is labelled provisional. Independent WTI cases are US$50, US$65, US$80 and US$95, held through 2027-2031 and the 20-year sustaining terminal. MEG is already in Q3 2026 volumes. Athabasca cash of C$4.3 billion and 31.7 million shares are applied once after the 3 Dec 2026 close. The model is not fitted to the share price or to Peter Lukacs Research values.
- **External comparison:** at 10%, Kutun Bear/Base/Bull values are C$22.51, C$50.67 and C$77.51 against external C$58.97, C$90.56 and C$134.52. External WCS, FX, refining margins, sustaining capital, terminal method, Athabasca treatment, share count and tax rate are unknown.
- **CVE versus CNQ** appears only on the Valuation landing page. Both companies are run at the same WTI, WCS and FX. The original Canadian Natural Base of C$62.48 at WTI US$70 is unchanged. Options research uses Montreal Exchange bid/ask quotes timestamped 30 Dec 2026 at 12:57 p.m. Research allocations are hypothetical and do not create transactions.
- Present values otherwise unchanged: Tenaz Base C$7.55, Suncor Base C$89.38, Canadian Natural Base C$62.48. Holdings were not changed.

## EARLIER STATE, 30 Dec 2026, Valuation research queue (superseded where it differs)

- **Five tabs unchanged.** Clicking Valuation opens Opportunity Comparison. Company Overview and Model details remain. Tenaz, Suncor and Canadian Natural are full models. Cheniere and Cameco remain research profiles.
- **Opportunity comparison** appears once, on the Valuation landing page, with a compact table and a collapsed limits section. Tenaz total returns stay incomplete; a price-only figure is labelled separately. Suncor and Canadian Natural show five-year annualized total returns.
- **Research queue** sits under the comparison. Each name has one unresolved question, evidence needed, next action, and a catalyst labelled confirmed, estimated or unknown. Reviewed flags and short notes persist in browser storage and `data/private/research-queue.json`.
- **Company Overviews** keep price, Base value, range, football field, growth outlook and one material limitation. DCF schedules, reverse Tenaz calculations and saved scenarios stay in Model details.
- **Coverage screen:** Cheniere is the stronger next full-model candidate because contracted fees, marketing volumes, expansion capital and debt are already disclosed separately. Cameco still needs production, purchases, contract pricing and Westinghouse modelled separately. Neither full valuation is built.
- Present values are unchanged: Tenaz Base C$7.55, Suncor Base C$89.38, Canadian Natural Base C$62.48. Holdings were not changed.

## EARLIER STATE, 30 Dec 2026, DCF transparency and opportunity comparison (superseded where it differs)

- **Five tabs unchanged.** Valuation still has Overview and Model details. Tenaz, Suncor and Canadian Natural are full models. Cheniere and Cameco remain research profiles.
- **DCF schedules** in Model details show the actual annual lines used by each engine, then the enterprise-to-equity bridge. Tenaz has no accounting EBIT or terminal annuity. Suncor and Canadian Natural show product cash, unlevered tax, capital, lease principal and a finite sustaining terminal.
- **Scenario controls.** The Tenaz Overview dropdown is gone. Bear, Base, Bull and saved Tenaz cases, including TTF forwards, live inside Model details > DCF. The football field still shows the full range.
- **Opportunity comparison** sits on Valuation Overview. Tenaz total returns are incomplete because no shareholder dividend is disclosed. Suncor and Canadian Natural returns include modelled dividends. No ranking or recommendation.
- Present values are unchanged: Tenaz Base C$7.55, Suncor Base C$89.38, Canadian Natural Base C$62.48. Holdings were not changed.

## EARLIER STATE, 30 Dec 2026, Canadian Natural valuation (superseded where it differs)

- **Five tabs unchanged.** Valuation still has Overview and Model details. Tenaz, Suncor and Canadian Natural are full models. Cheniere and Cameco remain research profiles with no target prices.
- **Canadian Natural:** present Base DCF is C$62.48 against the 29 Dec 2026 TSX close of CAD 67.25. Bear C$21.11. Bull C$99.28. The valuation is labelled provisional. Product cash flows separate SCO, thermal bitumen, conventional crude, NGLs, gas and international volumes. No 2027 budget is published, so 2027-2031 volumes are model estimates from the latest 2026 guidance and disclosed pads. Comparables and asset NAV are unavailable. The model is not fitted to the share price.
- **Suncor:** present Base DCF remains C$89.38 against CAD 99.65. Bear C$20.09. Bull C$152.45. Provisional.
- **Tenaz:** Base DCF remains C$7.55. Provisional.
- `model/company-output.js` and `model/opportunity.js` expose comparison snapshots for the three full models. No comparison dashboard is built.
- Holdings, saved scenarios and private records were not changed.

## EARLIER STATE, 30 Dec 2026, Suncor valuation quality (superseded where it differs)

- **Five tabs unchanged.** Valuation still has Overview and Model details. Tenaz and Suncor are full models. Canadian Natural, Cheniere and Cameco remain research profiles with no target prices.
- **Suncor:** present Base DCF is C$89.38 against the 29 Dec 2026 TSX close of CAD 99.65. Bear C$20.09. Bull C$152.45. The valuation is labelled provisional. Buybacks after 2027 are explicit scenario spending at assumed repurchase prices, not residual cash at the market price. Terminal value uses sustaining capital and a 14-year remaining 2P life. Comparables and asset NAV are unavailable and are not invented. The model is not fitted to the share price.
- **Tenaz:** Base DCF remains C$7.55. Shared valuation checks are applied without changing Tenaz assumptions or frozen baselines. The Tenaz valuation is labelled provisional.
- Holdings, saved scenarios and private records were not changed.

## EARLIER STATE, 30 Dec 2026, Suncor valuation model (superseded where it differs)

- **Five tabs unchanged.** Valuation still has Overview and Model details. Tenaz and Suncor are full models. Canadian Natural, Cheniere and Cameco remain research profiles with no target prices.
- **Suncor:** integrated operating cash-flow DCF using Q3 2026 statements and 2 Dec 2026 guidance. Base DCF is C$93.11 against the 29 Dec 2026 TSX close of CAD 99.65. Comparables and asset NAV are unavailable and are not invented. The model is not fitted to the share price.
- **Tenaz:** unchanged this pass. Base DCF remains C$7.55.
- Holdings, saved scenarios and private records were not changed.

## EARLIER STATE, 29 Dec 2026, Tenaz growth valuation and coverage (superseded where it differs)

- **Five tabs unchanged.** Valuation still has Overview and Model details. A company selector adds Tenaz, Suncor, Canadian Natural, Cheniere and Cameco. Only Tenaz has a full model. The other four are research profiles with no target prices.
- **Lease fix:** guided capex includes net rig and barge cash, so the Base bridge no longer deducts the C$249.8M lease liability. Base common equity is C$7.55. The old deduction remains a sensitivity. Frozen baselines were not overwritten.
- **Growth outlook:** independent 2027-2031 scenarios sit under the football field. Estimates are not fitted to the share price. Assumptions and annual schedules are in Model details.
- Holdings, saved scenarios and private records were not changed.

## EARLIER STATE, 29 Dec 2026, decision-focused redesign (superseded where it differs)

- **Five tabs unchanged.** Macro & Geopolitics: News, Historical events, World map, Impact map, Scenarios. World map is the default. Timeline is gone from the interface; `world/timeline.js`, `world/timeline-core.js` and the stored research records remain. Volatility lives only under FX & Commodities. Old Macro volatility links open that view. Old Timeline links open World map.
- **Scenarios:** default view is a decision tree for the existing Cuba case. Probabilities are subjective estimates. Branch details update on click. Sources, historical comparisons and full market tables stay collapsed. Case JSON and versions are unchanged. Company impact is stated once: not modelled.
- **Valuation:** Overview and Model details only. Overview keeps the football field, observed price, DCF range, NAV range, comparables, selected scenario, valuation gap, key assumptions, a conditional conclusion, “What would justify the price?”, and a short investment summary. Model details holds expandable financials, assumptions, DCF, NAV, comparables, market-implied calculations, and sources. Options comparison appears only when fresh valid quotes exist. No buy or sell signal.
- **Impact map:** Tenaz default shows the main chain: European gas supply, TTF, hedges, Tenaz, cash flow, valuation. Secondary effects expand on request.
- **Tenaz audit:** `TENAZ_VALUATION_AUDIT.md`. No arithmetic calculation error was confirmed. Base common equity remains C$0.00. Lease treatment is an unresolved disclosure conflict, not a silent assumption change. Passing tests do not prove the valuation is correct.
- Holdings, Base assumptions, saved scenarios, private records and historical market data were not changed.

## EARLIER STATE, 29 Dec 2026, market-implied decision phase (superseded where it differs)

- **Five tabs unchanged.** Valuation now also has Market implied, Decision and Options. Overview remains the default Valuation section.
- **Market implied:** solves one Tenaz input at a time against the latest eligible TNZ close. The 29 Dec 2026 close used in this pass is CAD 46.72. The price is not hardcoded.
- **Decision:** compact brief, exposure matrix and forecast records. No buy or sell signal.
- **Options:** TNZ options are listed on the Montreal Exchange. Current quotes are unavailable, so no chain is shown. Fresh quotes can be entered in `model/options-quotes.json`.
- **Forecasts:** `model/forecasts.json` keeps versions. Unresolved forecasts are not scored.
- Holdings and Base model assumptions were not changed.

## EARLIER STATE, 29 Dec 2026, scenarios and volatility (superseded where it differs)

- **Five tabs:** Overview, Macro & Geopolitics (opens on World map; also News, Historical events, Impact map, Timeline, Scenarios), FX & Commodities (percentage change and Volatility), Valuation, Portfolio. The map shows the refreshed news snapshot. The Equity Terminal and Digital Assets pages are gone. Company notes and coverage open from Portfolio. Pages load on first use. Everyday save, import and download forms are not on these screens.
- **Scenarios:** case files live in `world/cases/`. Probabilities are subjective estimates. Tenaz has no documented Cuba sensitivity, so portfolio impact stays Exposure not modelled.
- **Start:** `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/`. Restart the 8:29 PM process on 8765 before using that port; it is still the old server.
- **Refresh:** `py refresh_daily.py` is the only regular data command. Do not run `macro_engine.py`; it rewrites `macro_events.json`. `refresh_market_data.py` no longer exists.
- **Valuation:** Overview, Financials, Assumptions, Valuation Models, Sources. Store `kutun.valuation.v1` and model economics are unchanged.
- **Portfolio:** Overview, Performance and Risk. Holdings stay in `data/private/holdings.json`. Optional cash, flows and dated account values go in `data/private/ledger.json`. Missing cash is shown as not recorded. Current holdings are not projected backward into an account equity curve.
- **Private records:** `data/private/` (holdings, thesis, coverage, reviews, optional ledger, and watchlist once a name is added). Gitignored.
- **Event windows:** baseline is the last close before the first session that could react; 1, 5, 21 and 63 sessions.
- Details, measurements and open items: `DEVELOPMENT_HANDOFF.md`.

## EARLIER STATE (history — superseded where it differs; Stage 4 research workspace and Tenaz valuation)

**Operations (uncommitted, after `aab0fb3`):** Personal holdings are read from gitignored `data/private/holdings.json`. Browser storage is only a one-time import when that file is missing or empty. `py refresh_market_data.py --validate-only` checks commodities and sectors without writing. A full refresh does not run `macro_engine.py`. World Monitor has a Timeline for expected dates. FX history still has no collector. Peer enterprise-value bridges, LTM comparability, the WACC worksheet, and the Netherlands opening tax base remain unfinished.

**Investment workspace (committed `07b0f08`):** Portfolio is a Holdings and Watchlist view. The reported Tenaz purchase and the personal thesis are saved only when you press the buttons in that browser. They live in `kutun.holdings.v1` and `kutun.theses.v1` for this origin, not in git. The read-only example thesis is unchanged. Valuation shows DCF, NAV, and the Vermilion EV/FFO multiple separately, and blends them only if you enter weights that sum to 1. A market-implied TTF shift is solved against the observed price and is not the base case. Peer research for Serica, Kistos, Harbour, and Ithaca is stored in local currency with the period labelled; only Vermilion enters the Canadian median.

**Tax schedules (committed `a11138d`):** Model version `tax-2026-12-16`. The C$7.07 case is frozen in `model/baseline-audit.json` and can be reproduced by turning immediate capex deduction back on, zeroing the loss pools and the Canada rate, using 34,861 thousand shares, and dropping the November coupon. The new unedited Base depreciates Netherlands development capex over 10 years, applies the 31 Dec 2025 loss balances (Netherlands C$187.1M, Canada C$45.2M), Canada at 23%, and a one-year abandonment carry-back. Opening tax bases are undisclosed and default to zero. Common equity is about C$0 because the residual is about zero; the algebraic bridge from C$7.07 is mostly the end of immediate expensing (about −C$9.48/share) offset by the loss pool and carry-back. The 14 Nov 2026 note coupon of C$18.3M is a separate financing line. Saved browser edits are untouched. The C$12.67 file is unchanged.

**Stage 4 (committed `70c1b7d`):** shared design layer `ui/design.css`. World Monitor has Geographic View and Impact Map modes; the Impact Map (`world/impact-graph.js` pure logic, `world/impact-map.js` Cytoscape 3.30.2 + dagre rendering, MIT, jsDelivr, list fallback) renders the AI case and `world/tenaz-gas-case.json` with ten node types, epistemic labels (sourced, forecast, hypothesis, unknown), edge mechanism, lag, confidence, alternative and invalidation, and an edge journal in `kutun.impactJournal.v1`. Research / Theses opens as a filterable table (`research/workspace-core.js`) with a nine-section workspace, version comparison and a read-only Tenaz example that is never saved and has no holding. Valuation & Credit is a Tenaz Energy workspace: `model/tenaz-data.json` (reconciled FY2021-FY2025 and 9M 2025/2026 statements, 2025 AIF reserves, Q3 2026 hedges and debt, Dec 14 2026 release), `model/fin-core.js` (reusable engine), `model/tenaz-model.js` (80 drivers, quarterly 2026Q4-2028Q4 then annual to 2050), `model/valuation-ui.js` (eleven sections, spreadsheet editing, scenarios, geopolitical events, export/import, `kutun.valuation.v1`). Default Base: C$12.67 per diluted share at 12% (valuation date 2026-10-01), EV C$1,008.0M; reserve NAV C$35.69 before tax and C$16.71 after tax. No verified TNZ market price is stored. The model is not fitted to the May 14 2026 note's C$85.

**Quote stage (committed `0e95538`):** A saved thesis opens with a Market Context card above the summary. Refresh Quote asks the loopback server for one configured listing. The provider is Alpha Vantage `TIME_SERIES_DAILY`: a raw, unadjusted daily close and a trading date, not a clock time and not the adjusted endpoint. The key is the environment variable `ALPHAVANTAGE_API_KEY`, read only on the server. TNZ on the Toronto Stock Exchange maps to `TNZ.TRT`. IBM in the United States maps to `IBM`. Other symbols, including an OTC symbol, are refused. The demo key returned IBM for 2026-12-15 and refused Tenaz, so automated Tenaz coverage is unverified until a free key is set and the server is restarted. A manual sourced observation can be attached to a journal note. A later refresh does not change that note or add a thesis revision. `equity_data.json` stays a historical snapshot and is not shown as the current quote. Research / Theses still opens with a Review Desk. Overdue and due today are listed first. Upcoming is a separate disclosure. Unscheduled records are counted, not treated as overdue. One row is a saved thesis or the evidence-backed AI-infrastructure case. The review date is the newest journal entry's next review date, otherwise the record's own date. A row shows the title, review date, latest journal summary, the latest explicit decision, and a count of related news newer than the latest journal observation. Holdings are not on the desk. Opening a row opens that thesis or the World Monitor case, and restores a journal outcome or causal link when the id is still valid. A journal-only note does not create a thesis revision.

Material News still uses SEC EDGAR latest filings (acceptance time) and GlobeNewswire Canada (publication time). `py material_feed.py` merges into `cache/material_feed.json`, keeps 120 days, caps 400 items per provider, and labels a failed provider stale while keeping its last successful items. `py material_feed.py --serve 8765` serves the inner folder at `http://127.0.0.1:8765/` and accepts loopback `POST /refresh-news`. A static server stays read-only and still shows the cache. Related items match an explicit ticker, issuer, or alias. Broad headlines stay separate. A source can be linked once; Save is required before it is stored. A manual link is not a SEDAR+ filing. Saved equity closes stay historical snapshots, with currency not recorded in that file. The October 4, 2026 research case is not backfilled with a current price. Multiples, consensus, targets, and returns stay unassigned. Stage 2E and Stage 3B1 Chrome checks, and the event-offset repair, remain open. The quote checkpoint was committed as `0e95538`.

**Working folder:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main` (the ZIP nests two `Kutun-Terminal-main` folders; the inner one holds `index.html` and `app.js`).

**Recovery:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main_recovery_20261002_161057.zip` (156 entries; no `.git`, no caches). Verified: every file later removed from the active tree matched the ZIP by SHA-256 (115/115). Full pre-cleanup documentation and staging reports are in that ZIP (internal prefix `Kutun-Terminal-main/`) and, for tracked source, in Git commit `7f9b987`.

**Git:** local `main` plus `origin` → `https://github.com/YKutun/Kutun-Terminal.git`. Published branch `stage2-foundation` (PR #1, not merged). Remote `main` was not overwritten. Do not push unless separately asked.

**Data state:**
- Commodities: 13 series end 2026-09-30 (promoted Stage 2C2, SHA-256 `5C255BB2...2DA3`); sidecar `commodities_data_meta.json` (`1DE04958...3FFB`). Lumber is still a single 2023-04-10 record (380.6). Gold backup-vs-production revisions (1,389 dates 2020-05-29..2026-03-13) are unresolved. Canonical historical file: `evidence/commodities_data_pre_refresh_20260916.json` (SHA-256 `D1BEDA34...62EB`; source `_pre_refresh_20260916_214324`).
- Sectors: production `sector_historical.json` replaced in Stage 2D3 (SHA-256 `EEA98904...3345`; sidecar `8C64BFA1...36CB`, `py sector_tracker.py --output-dir . --verify` = consistent). 11 ETFs; nine run 2005-01-03 to 2026-10-01; XLRE from 2015-10-08; XLC from 2018-06-19. Values are provider `Close` (`auto_adjust=False`): **price returns that exclude distributions**, not total returns. The 2026-10-01 observation is provider-reported; session completeness and provider corporate-action treatment are unverified. Events before an ETF's listing no longer show invented XLRE/XLC returns.
- Equities, news and events: unchanged since earlier stages. News is stale (latest pub 2026-03-15).
- Runtime JSON is fetched with `cache: 'no-store'` (Stage 2E). Serving/reloading still does not run collectors. A browser that has cached **`app.js`** can still show old frontend behaviour until a hard reload.

**How to start:** from the outer folder, `py -m http.server 8000 --bind 127.0.0.1` serves the directory listing. The app is `http://127.0.0.1:8000/Kutun-Terminal-main/`. That server does not refresh news. From the inner folder, `py material_feed.py --serve 8765` serves the app at `http://127.0.0.1:8765/` and accepts loopback `POST /refresh-news` and `POST /refresh-quote`. Set `ALPHAVANTAGE_API_KEY` in that process before starting it. Quote requests send only the ticker and exchange. `py material_feed.py` writes the news cache once and does not fetch quotes. Serving does **not** refresh collectors.

**Refresh commands — what is safe:**
- Commodities: `py commodity_tracker.py` (Stage 2B safety rules; reuse a staging `--output-dir` for reviews).
- Sectors: `py sector_tracker.py --output-dir <existing staging directory>` (required; refuses the application folder unless `--allow-app-directory`). Real provider requests need an approved plan. Promotion is a separate, backed-up step.
- **Do NOT use `py macro_engine.py` as a sector-only or routine refresh.** It also rewrites `macro_events.json` and `live_news.json`, back-fills sector prices, swallows errors and reports completion regardless.
- `py equity_engine.py`, `py finance_tracker.py`: unchanged; neither has been reviewed for failure safety in this stage.

**Tests (from the project root):** see README.md. The sector legacy-fill regression uses `tests/fixtures/legacy_sector_fill_shape.json` and does not need an `archive/` folder.

**Current roadmap:**

| Step | Status |
|------|--------|
| Chart/event/snapshot integrity (D1–D8), 2A diagnosis, 2B–2C commodities, 2D sectors, Git/cleanup | Done |
| Frontend fetch cache, date-associated tooltips, single-observation disclosure | Stage 2E — JS tests only; live browser **NOT VERIFIED** |
| Research / Theses workspace (local save, export/import) | Stage 3A — logic tests; Chrome **NOT VERIFIED** |
| World Monitor and Scenario Explorer (demo globe) | Stage 3B1 — model tests; Chrome **NOT PERFORMED** |
| AI-infrastructure research case | Stage 3B2.1 — committed `5a13b19`. Browser checked 2026-12-15. Follow-to-other-outcome control still absent on research links |
| Dated valuation notes for GEV and ETN | Stage 3B2.2 — committed `e1e3373`, browser pass `9b78452`. Notes only. No price, multiple, or return is assigned |
| Situation workspace, dated journal, LLM handoff | Committed `57bf395` |
| Thesis workspace, pricing drivers, revisions, material news | Committed `6f08514` |
| Review desk and retained material news | Committed `1180e12` |
| Sourced end-of-day quote on a saved thesis | Committed `0e95538` |
| Stage 4: design layer, Impact Map, research table and workspace, Tenaz Valuation & Credit | Committed `70c1b7d` |
| Tenaz model audit: date, tax, roll-forward, comps, quote | Committed `283465e` |
| Tax pools, financing stub, Vermilion LTM FFO/FCF | **This checkpoint, uncommitted** |
| Sourced prices and a return estimate | A thesis can show one configured end-of-day close. A return still needs a documented financial denominator, with those dates kept separate |
| Event-offset / event-methodology repair | Still open |
| First domino-thesis pilot | Review desk lists due theses and the research case. Market comparison is not built |
| Open data items: Lumber history, Gold backup revisions, stale news, equity/news/event collector safety | Not scheduled |
| Later product work (energy deep-dive, news, review queue) | Not started; see Product Direction |

---

## Product Direction (context only — updated 2026-09-30)

Kutun Terminal is evolving into a **geopolitical policy and investment-scenario research workspace** for horizons of roughly one week to one year. Planned core workflow:

policy question → evidence and competing scenarios → first-, second- and third-order industry effects → market expectations → candidate exposures → timestamped paper deployment decisions → outcome review.

Deferred: full DCF/comps portal, world map, automated trading, leverage optimisation.

### Current features (implemented)
- Static-snapshot dashboard: commodities, sector ETFs, equities, news, macro-event archive, data-status panel.
- Research / Theses: a Review Desk plus a local workspace for a titled thesis, ordered causal links, sourced claims versus assumptions, export/import. The desk uses America/Toronto dates. A saved thesis opens as a summary (status, horizon, next review, invalidation, latest journal line). Edit opens the grouped form. Dated journal entries and an optional private holding live on the thesis and travel in the JSON backup. Holdings stay off the desk and off public export. Browser storage only; not investment advice and not loaded from the repository.
- World Monitor: a globe (MapLibre GL JS 5.6.2) with local Natural Earth country shapes, a fictional demo, and one evidence-backed AI-infrastructure research case. The case opens with cutoff, horizon, active outcome, what changed, and what to watch, plus a flowchart and a text view of the same relationships. GEV and ETN have valuation notes that separate company-reported figures, guidance, plans, and unset assumptions. Prices remain unavailable. The case is not a recommendation. Case notes stay in a separate browser store from theses.
- Historical event mode shared by the main terminal and the FX & Commodities tab: event selector, event horizons (1W/1M/3M/6M/Event-year end/1Y/5Y/MAX, observation-based), validated chronological series views, 7-day baseline-age limit, pre-event baseline, multi-series date alignment, event audit table (T+1/T+5/T+22/T+252), Latest Snapshot reset.
- Sector panel disclosure: "Sector ETF price returns use provider Close and exclude distributions. Data before each ETF's available history is unavailable." Event mode names ETFs with no history before the event.

### Planned (NOT implemented — do not assume these exist)
- Competing-scenario modelling beyond one thesis record and the three research-case outcomes.
- Market-expectation comparison against prices and candidate-exposure shortlists. The review desk exists; it does not compare prices.
- An in-app LLM call. Copy for LLM only prepares the packet.

### Event-window conventions (settled in code and tests)
Archive events are **date-only** (no intraday times). Returns are provisional until a methodology decision is made.
- **Series integrity:** each series becomes a validated chronological view (dates and prices paired before sorting, source arrays untouched). Unequal lengths, invalid calendar dates and duplicate dates make that series unavailable; other series still render. Invalid prices stay as dated gaps.
- **Baseline:** latest **finite** price strictly before the event date, searching past null/undefined/non-finite records, at most `MAX_EVENT_BASELINE_AGE_DAYS = 7` calendar days old. Shared implementation: `buildEventSeriesView` / `selectEventBaseline`.
- **Percentage returns** need a strictly positive baseline. Zero/negative finite baselines are selected as-is (no further search).
- **Horizons** 1W/1M/3M/6M/1Y/5Y are observation counts (5/22/63/126/252/1260) from the baseline, not verified calendar periods.
- **YTD in event mode = "Event-year end"** (Dec 31 of the event year). Snapshot-mode YTD is unchanged.
- **KNOWN EVENT-OFFSET ISSUE (unrepaired):** invalid pre-event records between a searched-back baseline and the event may count toward forward offsets. Currently latent because no invalid prices are saved.

### Latest Snapshot conventions (settled in code and tests)
- **One formula:** `isValidPrice` / `computePriceReturn`. Null, undefined, NaN, +/-Infinity and numeric strings are never coerced.
- **Sector/commodity trailing returns:** 1D/1W/1M/1Y = 1/5/22/252 observations before the latest observation.
- **Validation before slicing:** `buildEventSeriesView`, same helper as event mode. Sources are never mutated; nothing is filled.
- **Calendar-gap screen:** consecutive source observations more than 7 calendar days apart are reported. Not an exchange-session audit.
- **Rolling windows** are anchored to today's UTC calendar date. MAX floor is 2005-01-01. A window with no observations does not widen to full history.
- **Mixed-date tooltip: UNVERIFIED / unrepaired.** Hypothesis: Chart.js 4.4.0 `interaction.mode:'index'` applies one data-array index to datasets of different lengths. Manual steps were in `DATA_COVERAGE_AUDIT.md` section 2c (recovery ZIP: `Kutun-Terminal-main/DATA_COVERAGE_AUDIT.md`).

---

## Future workflow

- **Source checkpoints:** Git commits on `main`. Do not create a timestamped `archive/pre_*` folder for ordinary edits.
- **Live-data experiments:** one staging directory per experiment (`staging_<purpose>_<UTC stamp>`), then after review retain only necessary evidence (for example one historical baseline file). Do not keep the whole staging tree in the active project.
- **Dataset replacements:** back up the production dataset (and sidecar if present) when a material replacement needs rollback. Git is not a substitute for a verified copy of a large JSON snapshot you are about to overwrite, unless that snapshot is already committed and you are sure you want the previous commit's bytes.
- **New scripts:** add a script only when it has a reusable purpose. One-off promotion/review drivers belong in the staging directory of that experiment, not in the project root.
- **Status:** record ordinary checkpoint outcomes in `STAGE1B_STATUS.md`. Do not add a new standalone report for routine work.
- **Do not** add broad folder exclusions that hide maintained source, fixtures or necessary evidence. `.gitignore` is only for caches and transient leftovers. Ignoring a path does not untrack files already in Git.

---

## Local Operating Setup

### Folder
Project root (contains `index.html`, `app.js`, `tests/`):
```
C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main\
```

### Starting / stopping
Double-click `start-terminal.cmd` (Python 3.x; serves `http://127.0.0.1:8000`). Stop with Ctrl+C. Serving does not run collectors.

### Browser refresh
F5 / Ctrl+R reloads saved JSON from disk. It does not fetch market data. If a dataset changed on disk and the page still shows old numbers, hard-reload (Ctrl+F5).

### Comparison commands (read-only)
```
py stage2c_review.py compare --staging staging_stage2c1_YYYYMMDD_HHMMSS [--baseline PATH]
py sector_candidate_compare.py --production sector_historical.json --candidate <candidate.json> --out-json <out.json>
node sector_event_coverage.js --events macro_events.json --dataset production=sector_historical.json --dataset candidate=<candidate.json> --out <dir>
py coverage_audit.py --as-of YYYY-MM-DD
py commodity_tracker.py --verify
py sector_tracker.py --output-dir . --verify
```
`--baseline` defaults to `evidence/commodities_data_pre_refresh_20260916.json`. `collect` on `stage2c_review.py` makes a real provider request; do not run it without an approved plan.

### Running tests
See README.md. Requires Node.js 18+ and Python 3. Stage 4 adds `node tests/test_fin_core.js`, `node tests/test_tenaz_model.js`, `node tests/test_impact_graph.js`, `node tests/test_workspace_core.js`, and `py -m unittest tests.test_valuation_crosscheck` (independent Python recalculation of the 2029 cash flow and the DCF). Browser checks: `node tools/browser-check.mjs <steps.json>` drives headless Chrome with a temporary profile against the running server. `tests/test_event_analysis.js` executes the real `app.js` in a `node:vm` context; mocks are not visual browser verification. `tests/test_stage1b_suite.py` re-implements event logic in Python and is not verification of production JavaScript. `tests/check_js_syntax.py` is a bracket-balance heuristic, not a syntax check.

---

## Historical evidence (not in the active tree)

Full stage transcripts, staging reports and timestamped source backups were removed from the working copy after this cleanup. Recover them from:

1. Recovery ZIP `Kutun-Terminal-main_recovery_20261002_161057.zip` (prefix `Kutun-Terminal-main/`). Includes `archive/`, both `_pre_refresh_*` folders, `_backup/`, `staging_stage2c1_20261001_025814/`, `staging_stage2d2_20261002_023649/`, `DATA_COVERAGE_AUDIT.md`, `EVENT_DATE_AUDIT.md`, and the pre-cleanup `PROJECT_CONTEXT.md` / `STAGE1B_STATUS.md`.
2. Git commit `7f9b987` for tracked source, tests, runtime datasets and the pre-cleanup documentation.

Material decisions from those stages are summarised in CURRENT STATE above. Do not treat the condensed text as a substitute for the promotion records when rolling back a dataset.
