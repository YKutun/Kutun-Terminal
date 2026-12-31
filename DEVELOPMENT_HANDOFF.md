# Development handoff, 31 Dec 2026

## Portfolio exposure and scenario analysis, 31 Dec 2026

This pass was not committed and was not pushed. Personal holdings remain in gitignored `data/private/holdings.json`.

The existing Tenaz lot is unchanged: 10 shares, owner Me, account Personal, purchased 2026-12-14 at CAD 42.17, fees unknown. Two records were appended with stable ids, so a repeated import does not add them again:

- `cve-2026-12-31-me`: TSX:CVE, 15 shares, entry C$38.62, cost C$579.30 before unknown fees.
- `cve-call-20290119-45-me`: one Montreal Exchange CVE January 19, 2029 C$45 call. Quantity is 1 contract. Multiplier 100 is applied once. Total paid C$560.04. The C$5.60 premium and C$0.04 fee are inferred from that total and are marked pending confirmation. Contract terms were checked against Montreal Exchange equity-option rules and the 31 Dec 2026 CVE quote page: American, physical, 100 shares per contract. Broker confirmation of the fill is not stored.

Portfolio Overview now shows instrument type, entry cost, current mark and timestamp, market value, unrealized P&L, and, for the call, strike, expiry, premium at risk, expiry breakeven and quote freshness. The call is marked at the timestamped bid/ask mid when the quote is within 24 hours. It is not valued at intrinsic value. A missing or stale option quote leaves the holding unpriced and marks the portfolio total incomplete. Market-value weight, underlying notional and delta-adjusted exposure are separate. Exchange delta is not published, so the call's delta-adjusted exposure stays unavailable.

Eligible share closes at verification: Tenaz CAD 46.72 on 2026-12-29, CVE CAD 38.22 on 2026-12-29. The stored 30 Dec CVE bar was retrieved before the close. The option snapshot is `model/held-option-quotes.json`, Montreal Exchange last update 31 Dec 2026 at 1:17 p.m.: bid 5.05, ask 5.70, last 5.60, mid 5.375. That quote is an intraday mark, not a completed-session close.

Scenarios sit inside Portfolio. WTI, WCS differential, TTF and CAD/USD shocks reuse the Cenovus and Tenaz engines when the input exists. A position impact scales the current mark by the change in modelled DCF value. The call's pre-expiry figure is a European Black-Scholes estimate using strike, time, an implied volatility solved from the mid quote, the stored 3.56% Canada rate and the C$0.88 annual CVE dividend yield. It is labelled as a model estimate. Expiry payoff is a separate table: maximum premium loss is C$560.04, and the premium breakeven is about C$50.60. Equity-market decline is not modelled because no usable beta is stored. TTF is not applied to Cenovus, and WCS or TTF market series are not stored.

The Cuba case can be attached to a scenario. The view shows the stored sources and date, the case's proposed transmission, the affected holdings, saved WTI, Brent, natural gas and USD/CAD moves around 28 Dec 2026, and the case invalidation. Those price moves are not treated as evidence of causation. TTF and WCS observed moves stay unavailable.

Tests: `node tests/test_portfolio_exposure.js`, `node tests/test_private_holdings.js`, `node tests/test_portfolio_core.js`, `node tests/test_workspace.js`, `node tests/test_cve.js`, `node tests/test_decision_core.js`, `node tests/test_research.js`, `node tests/test_redesign.js`, `node tests/test_suncor.js`, `node tests/test_cnq.js`, `node tests/test_growth.js`, `node tests/test_valuation_quality.js`, `node tests/test_transparency.js`, `node tests/test_scenario_core.js`, and `py tests/test_holdings_file.py` with the project folder on `PYTHONPATH`. Browser checks on `http://127.0.0.1:8766/?v=p18` covered Overview, Scenarios including the Cuba event link, the unmodelled equity-market shock, Risk, and a reload that still showed three holdings.

Assumptions still needing confirmation: the C$5.60 / C$0.04 split of the C$560.04 option payment, and that this fill is the standard unadjusted CVE class rather than CVE1 or CVE2. The option quote becomes stale after 24 hours. Restart the local server before using port 8765; the process that was already listening there on 31 Dec 2026 closed connections without a response.

Start:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/?v=p18` and choose Portfolio.

---

## Cenovus valuation and CVE/CNQ research, 30 Dec 2026

Verified starting point: branch `main`, HEAD `0dba6b4`. Working tree was clean. This pass is committed at the user's request.

Cenovus is now a full Valuation model: `model/cve-data.json`, `model/cve-model.js`, `model/cve-market.json`. Selecting CVE opens its Overview. Tenaz, Suncor and Canadian Natural are unchanged. Cheniere and Cameco remain research profiles.

Observed price: TSX:CVE CAD 38.22 on 2026-12-29, Yahoo CVE.TO raw close, corroborated by TMX. The 30 Dec session was incomplete at retrieval.

Present values at CAD 38.22: Stress C$-5.76, Bear C$27.96, Base C$61.58, Bull C$93.65. WACC about 7.70%. Values at 10%: Stress C$-5.73, Bear C$22.51, Base C$50.67, Bull C$77.51. Base 3-year annualized return 33.4%. Base 5-year annualized return 28.5%. These are estimates, not predicted market prices. The valuation is provisional.

Base uses WTI US$80, WCS discount US$14, US$/C$ 0.73 and refining margin C$32/bbl, held through the explicit forecast and terminal. Stress/Bear/Bull use WTI US$50/65/95, WCS US$18/16/12 and refining margins C$18/24/40. 2027 volumes use Q3 2026 rates plus 45,000 bbl/d Athabasca because no 2027 budget is published. Opening cash after the labelled Q4 stub and Athabasca close is about C$3,357 million. Debt remains C$8,547 million. Listed shares are 1,838.933 million. Terminal value is a 20-year sustaining-capital annuity from remaining 2P plus an Athabasca company estimate. Lease principal and decommissioning cash stay in the forecast and are not deducted again. MEG and Athabasca purchase prices are not deducted again.

External comparison: Peter Lukacs Research figures at 10% are treated as external. Kutun 10% values are lower in all three oil cases. Unknown external assumptions are marked unknown. The model was not fitted to those targets.

Landing page: identical-commodity CVE versus CNQ comparison, defined-risk options research, and hypothetical allocations. Company pages do not repeat that comparison. Original CNQ Base remains C$62.48.

Options: MX lists CVE, CVE1 and CNQ. Standard multiplier 100, American, physical. Quotes stored from 30 Dec 2026 12:57 p.m. Delta and implied volatility were not published. Contract counts require a user-entered portfolio value. No execution, naked selling or margin loans.

Unresolved: Q4 2026 actuals, no 2027 budget, Athabasca short-term borrowings, buybacks after 30 Oct 2026, diluted shares after the close, sustaining versus growth capital after Athabasca, reserve-life terminal, peer bridges.

Tests: `node tests/test_cve.js`, plus the existing valuation tests.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p16`. Restart the server after this pass so CVE research-queue notes can be saved.

---

## Valuation research queue, 30 Dec 2026

Verified starting point: branch `main`, HEAD `71ff726`. Working tree was clean. This pass is committed at the user's request.

Navigation: clicking Valuation opens Opportunity Comparison. Company rows open that company's Overview. All valuations returns to the landing page. Direct hashes such as `#valuation/SU` and `#valuation/TNZ/details` work, and browser back is wired through `popstate`. No new top-level tab.

Overview cleanup: long summaries, repeated assumptions, reverse-valuation tables and repeated methodology left the default Overview. Tenaz reverse calculations remain in Model details. DCF schedules and bridges are unchanged.

Research queue: `model/research-queue.js`. Notes persist in `kutun.researchQueue.v1` and, when the local server is running, `data/private/research-queue.json`.

Coverage screen: Cheniere Q3 2026 10-Q and Cameco Q3 2026 MD&A. Dated observations: LNG US$318.12 and CCO C$95.60 on 2026-12-29. Cheniere is the recommended next full model. Both stay research profiles.

Tests: `node tests/test_research.js`, `py tests/test_research_queue_file.py`, plus the existing valuation tests.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p15`. Restart the server after this pass so the research-queue save endpoint is loaded.

---

## DCF transparency and opportunity comparison, 30 Dec 2026

Verified starting point: branch `main`, HEAD `6b4fa7a`. Working tree was clean. This pass is committed at the user's request.

DCF schedules: `model/dcf-schedule.js`. Tenaz shows sales, royalties, costs, EBITDA, hedges, tax depreciation, cash tax, capital, working capital, abandonment, earn-out, UFCF, discount factor and present value. Suncor and Canadian Natural show their product cash lines rather than an invented EBIT template. Each bridge reconciles to the Overview per-share value. No calculation error was found in the existing engines.

Scenario controls: the Overview Tenaz dropdown is removed. Bear, Base and Bull, plus Tenaz TTF forwards and saved custom cases, sit in Model details > DCF. Overview still shows the full range.

Opportunity comparison is on Valuation Overview. Tenaz shareholder dividends are not disclosed in the stored data, so its 3-year and 5-year total returns are marked incomplete. Suncor and Canadian Natural returns include modelled dividends. The three models remain provisional and are not equally probable.

Tests: `node tests/test_transparency.js`, plus the existing Tenaz, Suncor, growth and quality tests.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p11`.

---

## Canadian Natural valuation, 30 Dec 2026

Verified starting point: branch `main`, HEAD `97bb55e`. Working tree was clean. This pass is committed at the user's request.

Canadian Natural is now a full Valuation model: `model/cnq-data.json`, `model/cnq-model.js`, `model/cnq-market.json`. Selecting CNQ opens its Overview. Tenaz and Suncor are unchanged. Cheniere and Cameco remain research profiles.

Observed price: TSX:CNQ CAD 67.25 on 2026-12-29, Yahoo CNQ.TO raw close, corroborated by TMX. The 30 Dec session was incomplete at retrieval.

Present values at CAD 67.25: Bear C$21.11, Base C$62.48, Bull C$99.28. WACC about 7.54%. Base 3-year annualized return 4.9%. Base 5-year annualized return 6.0%. These are estimates, not predicted market prices. The valuation is provisional.

Base uses WTI US$70, WCS discount US$14, SCO premium US$4, AECO C$2.00/GJ and US$/C$ 0.73. 2027 volumes use the latest 2026 guidance and disclosed pads because no 2027 budget is published. SCO uses the disclosed three-year mining capacity of about 597,000 bbl/d. A Horizon turnaround is modelled in 2029. Buybacks after 2026 follow the disclosed free-cash-flow policy at scenario repurchase prices of C$55, C$70 and C$85. The November-December 2026 C$800 million monthly pace is not extended. Terminal value is a 21-year sustaining-capital annuity from remaining 2P BOE. Lease principal and abandonment cash stay in the forecast and are not deducted again.

Comparison interface: `model/opportunity.js` builds snapshots for Tenaz, Suncor and CNQ. No comparison dashboard.

Unresolved: Q4 2026 actuals, no 2027 budget, share count after 3 Nov 2026, sustaining versus growth capital, North West Redwater, isolated carbon cash, reserve-life terminal, peer bridges. Tenaz growth returns in the snapshot still exclude dividends.

Tests: `node tests/test_cnq.js`, `node tests/test_suncor.js`, `node tests/test_growth.js`, `node tests/test_valuation_quality.js`.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p10`.

---

## Suncor valuation quality, 30 Dec 2026

Verified starting point: branch `main`, HEAD `5cb5879`. Working tree was clean. This pass is committed at the user's request.

Audit: the old five-year Bull value of about C$427.51 came from buying back residual free cash flow after 2027 at the observed C$99.65 price, which collapsed the share count. Present value did not use that share-count path. Reported Suncor AFFO is after interest; the forecast is now labelled unlevered, with unlevered tax and WACC. Terminal value is a 14-year sustaining-capital annuity from remaining GLJ 2P life, not a perpetuity of growth-capex cash flow. Lease principal and decommissioning settlements stay in cash flow and are not deducted again. Offshore proceeds of C$1.2 billion are added once; 2027 E&P guidance already excludes the held-for-sale assets.

Updated Suncor present values at CAD 99.65: Bear C$20.09, Base C$89.38, Bull C$152.45. Five-year Base future estimate C$114.54. These remain provisional.

Reusable checks: `model/valuation-quality.js`. Tests: `node tests/test_suncor.js` and `node tests/test_valuation_quality.js`.

Canadian Natural next: `model/cnq-architecture.json`. Reuse company-output, valuation-quality, quote-rule, the WACC worksheet, cash/debt/share rolls and the Valuation Overview. Build CNQ-specific oil-sands mining and upgrading, thermal in situ, conventional oil, NGLs, natural gas, SCO differentials, carbon costs and the net-debt buyback framework. Do not reuse the Tenaz TTF DCF, the Suncor refining crack, or the Suncor C$12 billion 2027 buyback plan. Do not build the full CNQ model in this phase.

Unresolved: Q4 2026 actuals, share count after 29 Oct 2026, offshore closing, post-2027 buyback amounts and prices, E&P netback, refining capture, downstream value after 2P depletion, confirmed peer bridges. Tenaz still has the Netherlands tax-base and lease-presentation items.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p9`.

---

## Suncor valuation model, 30 Dec 2026

Verified starting point: branch `main`, HEAD `94283b1`, clean working tree. This pass is committed at the user's request.

Suncor is now a full Valuation model: `model/suncor-data.json`, `model/suncor-model.js`, `model/suncor-market.json`. Shared output shape: `model/company-output.js`. Selecting Suncor opens its Overview. Tenaz is unchanged. CNQ, LNG and CCO remain research profiles.

Observed price: TSX:SU CAD 99.65 on 2026-12-29, Yahoo SU.TO raw close, corroborated by TMX. The 30 Dec session was incomplete at retrieval.

Base DCF C$93.11. Bear C$8.24. Bull C$170.69. These are estimates, not predicted market prices. Comparables and asset NAV are unavailable.

Unresolved: Q4 2026 actuals, share count after 29 Oct 2026, confirmed peer bridges, downstream value outside GLJ reserves, E&P netback, refining capture, Q4 stub, future buyback price, offshore-sale closing.

Tests: `node tests/test_suncor.js` and the existing Tenaz, growth, holdings and portfolio tests.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p8`.

---

## Tenaz growth valuation and initial coverage, 29 Dec 2026

Verified starting point: branch `main`, HEAD `c67a774`, clean working tree. This pass is committed at the user's request.

Lease review: Q3 2026 MD&A says net barge and rig cash is in capital expenditures. The Base DCF now leaves `deductLeases` at 0. Base common equity is C$7.55. Deducting leases again is a sensitivity and returns the prior C$0.00 floor. Frozen C$7.07 settings still deduct leases.

Growth forecast: `model/tenaz-growth.js` and `model/tenaz-growth-data.json`. Four scenarios, independent of the share price. Overview shows a 1/3/5-year Growth outlook under the football field.

Coverage: `model/coverage.json`. Suncor architecture: `model/suncor-architecture.json`. Research profiles only for SU, CNQ, LNG and CCO.

Unresolved: opening Netherlands tax base, decline rates, Q4 2026 actuals, Base TTF path, 2C economics, year-end 2026 reserves, IFRS versus MD&A lease presentation, partner recoveries on the 100% lease liability.

Tests: `node tests/test_growth.js` and the existing Tenaz, audit, decision, holdings and portfolio tests.

Start: `py material_feed.py --serve 8765`, then `http://127.0.0.1:8765/?v=p7`.

---

## Decision-focused redesign and Tenaz audit, 29 Dec 2026

Verified starting point: branch `main`, HEAD `642a325`. This pass is committed at the user's request.

Removed from the interface: Macro Timeline, the duplicate Macro Volatility tab, and standalone Valuation Decision and Options navigation. Timeline files and research records remain in the repository. Volatility is only under FX & Commodities. `showMacroView('volatility')` redirects there. `showMacroView('timeline')` opens World map.

Redesigned: Cuba scenarios as a clickable decision tree; Valuation Overview plus Model details; Tenaz impact map defaulting to the main causal chain.

Remaining information: Timeline code and records in `world/timeline.js` and `world/timeline-core.js`; full scenario sources and market tables under collapsed Scenarios sections; DCF, NAV, comps, market-implied solves, sources and options code under Model details; Tenaz audit in `TENAZ_VALUATION_AUDIT.md`.

Tenaz audit: Base DCF common equity C$0.00 against CAD 46.72 on 2026-12-29. Bull C$31.57, Reserve NAV after tax C$17.62, comparables C$32.28. No arithmetic calculation error was confirmed. Lease deduction of C$249.8M is an unresolved disclosure conflict. With leases left in, and nothing else changed, Base algebraic value is about C$7.55. That sensitivity was not adopted. Assumptions were not changed to match the share price. Passing tests do not prove the valuation is correct.

Unresolved: opening Netherlands tax base, decline rates, Q4 production add, lease treatment versus guided capex, Base TTF path, 2C conversion economics, year-end 2026 reserves, diluted share count, whether reserve NPVs already deduct rig and barge lease cash.

Tests: `node tests/test_redesign.js`, `test_tenaz_model.js`, `test_decision_core.js`, `test_scenario_core.js`, `test_volatility_core.js`, `test_valuation_core.js`, `test_private_holdings.js`, `test_portfolio_core.js`, `test_timeline.js`, `test_quote_and_peers.js`, `test_impact_graph.js`, `test_audit.js`, `test_fin_core.js`, `test_workspace.js`, `test_news_and_events.js`, `test_world_monitor.js`, and `py tests/test_holdings_file.py`. Browser checks covered Macro navigation, Scenarios branch click, Impact map default and expansion, Valuation Overview and Model details, FX Volatility redirect, News, Historical events, and Portfolio 10 TNZ at CAD 42.17.

Start:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/?v=p6`. Hard-refresh if an older cache key is still loaded. A local server was already listening on 8765 during this pass.

---

## Market-implied valuation and investment decision, 29 Dec 2026

Verified starting point: branch `main`, HEAD `916354d`, clean working tree. Local `main` and `origin/simplification-phase` both pointed at `916354d`. `origin/main` was `c3a8a5d` and had diverged. This pass is committed at the user's request.

Valuation has three added sections: Market implied, Decision and Options. The five main tabs are unchanged. The Tenaz engine and Base assumptions are unchanged.

Latest eligible TNZ observation used here: CAD 46.72 raw close on 2026-12-29, Yahoo Finance TNZ.TO, retrieved 2026-12-30T00:40:38Z.

Base DCF algebraic residual is about -C$0.01 per share; common equity is floored at C$0.00. Reserve NAV after tax is C$17.62. Bull common equity is C$31.57. A constant TTF shift of about +32.1 EUR/MWh matches CAD 46.72. Decline, capital efficiency, discount rate and 2C conversion do not reach that price on the tested ranges. The discount-rate curve is not monotonic.

TNZ options are listed. Fresh quotes were not available, so Options shows that the data are unavailable.

Start:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py refresh_daily.py
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/`. Hard-refresh if an older cache key is still loaded. Tests: `node tests/test_decision_core.js`.

---

## Geopolitical scenarios and market volatility, 29 Dec 2026

Verified starting point: branch `main`, HEAD `fb315ac`, clean working tree. Portfolio phase `7092deb` is in that history. This pass is committed at the user's request.

FX & Commodities has a Volatility view. Macro & Geopolitics has a Scenarios view. World map remains the default Macro view. The Cuba case is in `world/cases/cuba-2026-12.json`, version v1, reviewed 2026-12-29. Sources were fetched on 29 Dec 2026. No new market refresh was run in this pass; the saved files already ended on 2026-12-29.

Tenaz exposure to the Cuba case is not modelled. Holdings were not changed. Headless Edge checked scenario selection, the volatility table, map restore, and the Portfolio Risk links.

Start:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py refresh_daily.py
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/`. Restart the old 8765 process first if it is still the 27 Dec 8:29 PM server.

---

## Portfolio performance and risk, 27 Dec 2026

Verified starting point: branch `main`, HEAD `1d4711e`, clean working tree. The world-map and UI cleanup from the previous phase is already in that commit. This pass is committed at the user's request.

Portfolio now has Overview, Performance and Risk. The private file still holds 10 Tenaz Energy shares, owner Me, account Personal, purchased 2026-12-14 at CAD 42.17, fees unknown. Latest eligible close is 2026-12-24 at CAD 47.99. Market value CAD 479.90, unrealized P&L +CAD 58.20, portfolio return +13.80%. The S&P/TSX Composite over the purchase window is +3.10%. Cash, contributions, account value, time-weighted return and money-weighted return stay not recorded because `data/private/ledger.json` does not exist. Fees are not treated as zero.

The Performance chart is the market value of the current 10 shares since 2026-12-14. It is labelled as not an account equity curve. Drawdown on that short series is −1.13% and has not recovered. Volatility needs 20 daily returns; this window has 8. Correlation needs two holdings. Scenario shocks are in `portfolio/scenarios.json`; exposures are empty, so each impact is "Exposure not modelled". The stored Tenaz beta is not used.

Clicking the Tenaz row opens Valuation. A reload kept the holding. Headless Edge at 1440x900 checked all three Portfolio subtabs. Tests: `tests/test_portfolio_core.js`, `tests/test_private_holdings.js`, `tests/test_holdings_file.py`, and `tests/test_workspace.js`. Private holdings hash was unchanged. No ledger file was created.

Storage left for review, not deleted: `cache/` 50,181,273 bytes; `evidence/commodities_data_pre_refresh_20260916.json` 2,396,365 bytes, still the default baseline for `stage2c_review.py`; `macro_engine.py` 7,385 bytes, unused by the daily refresh; `finance_tracker.py` 2,443 bytes; `repair_equity_data.py` 12,133 bytes; `STAGE1B_STATUS.md` 35,843 bytes; `aapl_balance_sheet.csv` 5,395 bytes and `aapl_income_stmt.csv` 3,012 bytes; `financial_data.csv` 57,048 bytes; backup `_backup_simplification_20261227_203141` 6,096,997 bytes outside the inner folder.

Start, after stopping the old 8765 server if it is still PID 22552:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py refresh_daily.py
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/`.

---

## World map and interface cleanup, 27 Dec 2026

Verified starting point: branch `main`, HEAD `9a80e2a`, clean working tree. Nothing in this pass was committed or pushed.

Macro & Geopolitics opens on World map. The map shows the same `live_news.json` snapshot as the news lists. `py refresh_daily.py` writes a `location` on each story through `news_places.py`. A marker is a Natural Earth country centroid, used only when the headline names one event location. Ambiguous, mentioned-only and unlocated stories stay in the left list. The fictional demo is not shown. The North American AI research case is still in `world/ai-infra-case.json` and opens from Research case. News, Historical events, Impact map and Timeline remain in the secondary navigation.

The map is a refreshed snapshot, labelled with the last successful news refresh. It is not a live stream. A failed refresh keeps the saved file; the map then says the last refresh failed.

Everyday Save, Add, Remove, import and download controls were removed from Portfolio, Valuation scenario creation, Valuation backup, Company notes backup, and Timeline. Scenario selection, valuation weights, time filters and map navigation remain. Saved scenarios and weights were not reset. `data/private/watchlist.json` was not present. A temporary watchlist file was loaded in the browser and then removed.

Portfolio HTTP 404: the process listening on port 8765 is PID 22552, `python.exe material_feed.py --serve 8765`, started 27 Dec 2026 at 8:29 PM. That process still answers POST `/save-private-watchlist` with 404. The current `material_feed.py` has that route. The watchlist form is gone, so the page no longer posts. To restart only that server: in its window press Ctrl+C, or `Stop-Process -Id 22552` after confirming the command line, then `py material_feed.py --serve 8765`.

Storage left for review, not deleted:

| Item | Size | Status |
|---|---|---|
| `cache/` | about 49 MB | Regenerable. Includes filings, screenshots, last-good copies and a local Python library. Gitignored. |
| `evidence/commodities_data_pre_refresh_20260916.json` | 2.4 MB | Needed by `stage2c_review.py` as the default baseline. |
| `macro_engine.py`, `finance_tracker.py`, `repair_equity_data.py`, `STAGE1B_STATUS.md` | small | Historical. Not used by the daily refresh. Do not run `macro_engine.py`. |
| `aapl_*.csv`, `financial_data.csv` | under 0.1 MB | Old finance_tracker output. Not read by the current pages. |
| `_backup_simplification_20261227_203141` | 6.1 MB | Pre-phase backup outside the inner folder. Keep. |

Checked in headless Edge at 1440x900: Macro opens on the map; a real marker click opened Ukraine with publisher, time and source link; 7-day filter changed the counts; ambiguous and mentioned stories stayed in the list; a forced failed status kept the snapshot label; Portfolio and Valuation loaded; a temporary watchlist entry displayed. Location rules are in `tests/test_news_places.py`. Not checked: a visible desktop browser, and a click on every country.

Start:

```powershell
cd "C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main"
py refresh_daily.py
py material_feed.py --serve 8765
```

Then open `http://127.0.0.1:8765/`. Restart the old 8765 process first if it is still the 8:29 PM server.

---

Simplification, reliability and usability phase. The Portfolio Management Phase is suspended; no portfolio analytics were added. The previous handoff (23 Dec, coverage and Nutrien screening) is kept below.

## 1. Git

- Branch `main`. Phase commits: `64977b9` (collectors), `7c83235` (market data), then the commit that contains this file (pages, news, valuation, portfolio, tests, docs).
- At the user's request these are pushed to `origin/simplification-phase`. `origin/main` is still `c3a8a5d`; it has diverged from local `main` and has not been merged.
- Five market files had uncommitted edits from 19:52 to 19:59. They already matched HEAD, with a 20:28:57 timestamp, before this phase began. The cause is unknown. The refresh has since rewritten those datasets.
- Pre-phase copies of the changed files: `_backup_simplification_20261227_203141`, in the outer project folder.

## 2. Structure

| Area | Files |
|---|---|
| Tabs, lazy loading, event state | `app.js` (`PAGE_ASSETS`, `loadPage`, `switchTab`), `index.html` |
| News list (Overview and Macro) | `news.js` |
| Event study | `events.js`; timing in `app.js` `eventReferenceDate` |
| World map, impact map, timeline | `world/`, shown as Macro & Geopolitics sub-views |
| Valuation maths for ranges, weights, axis | `model/valuation-core.js` |
| Valuation screens | `model/valuation-ui.js` (five sections; old section ids redirect) |
| Portfolio | `holdings.js`; watchlist via `watchlist_file.py` |
| Daily refresh | `refresh_daily.py`, `news_collector.py`, `market_calendar.py`, `series_guard.py` |

Removed: the Equity Terminal chart page, the Digital Assets tab, `refresh_market_data.py` and its test. Equity history stays in `equity_data.json`. Company notes (formerly Research / Theses) open from Portfolio.

## 3. Daily refresh

`py refresh_daily.py` (`--only news,fx,...` for a subset). Exit 0 when everything refreshed, 1 when something did not. A lock stops a second run. Files are replaced atomically and only after the candidate passes validation.

Root causes repaired:

- News: nothing refreshed `live_news.json` except `macro_engine.py`, and its Yahoo feed returned 404. `news_collector.py` now reads 23 feeds, drops items older than seven days and records each source's status. `macro_events.json` is never written.
- Commodities: a candidate missing one stored date was rejected whole. Saved dates are now merged and kept.
- Sectors: staged but never promoted. They are now promoted after integrity, date and coverage checks.
- Equities: a one-year download replaced longer history. It is now merged.
- TNZ 22 Dec close: the build recreated its session list. Sessions are now merged. 22 Dec 48.54, 23 Dec 48.41, 24 Dec 47.99.
- FX: no collector existed. Nine pairs and five benchmarks now have one.

Last full run, 27 Dec 21:16 local, 15.1 s, exit 1: news 110 stories, commodities 12/14, FX 9/9, benchmarks 5/5, sectors 11/11, equities 62/62, TNZ 1/1, 19 announcements. Cocoa is kept through 2026-12-15 (provider history does not overlap the saved history). Lumber is kept through 2023-04-10 (no provider data).

News importance is a rule-based score from headline terms, official source, portfolio terms and the number of other publishers, defined in `news_collector.py`. It is not a judgment of truth or a market forecast.

## 4. Event windows

The reference session is `first_market_session` when the archive has one, otherwise the event date. The baseline is the last close strictly before it, at most 7 days old. Returns are after 1, 5, 21 and 63 sessions. The old code ignored `first_market_session`, so after-close, weekend and holiday events could start early. The 1-month column was also 22 sessions and is now 21. Windows that have not elapsed show as pending.

## 5. Valuation

Model economics and `kutun.valuation.v1` are unchanged. Per share, CAD:

| | Bear | Base | Bull |
|---|---|---|---|
| DCF | 0.00 | 0.00 | 31.57 |
| DCF before the zero floor | -19.01 | -0.01 | 31.57 |
| Reserve NAV | 17.62 | 17.62 | 22.16 |

- NAV range 10.35 to 26.61 is the evaluator's after-tax value at 15% and 5%.
- Comparables 32.28 is one peer (Vermilion, 4.32x), drawn as a point.
- Weights are blank until entered and must total 100% for a blend.
- Base DCF rises with the discount rate, because the largest late cash flow is abandonment cost.
- The Netherlands opening tax base is undisclosed and set to zero. 12% is a judgment, not a measured WACC.

## 6. Verification

- Python and JavaScript suites pass (run each file in `tests/`; `test_stage1b_suite.py` is a script). Its equity count was a stale 61; the file already held 62.
- Headless Edge at 1440x900, 100% zoom, with real clicks and `tools/browser-check.mjs`: five tabs, news filters and sorting, weekend-event sync across Overview, FX and Events, football field after a Bull edit, blend at 90% and 100%, edit/scenario/weights after a reload, reset to original values, all five sections with folds open, annual/quarterly, holding and notes links, watchlist add and reload. Form fields were set by script and then submitted. Edits ran against a temporary copy, not the real files.
- Expired-news removal, failed-provider preservation and lock behaviour are covered by `tests/test_refresh_daily.py`; the lock was also seen live. The in-page Refresh all data button completed a real run.
- Private files `coverage`, `holdings`, `reviews` and `thesis` have unchanged SHA-256 values. `macro_events.json` is unchanged.
- Not checked: a visible desktop browser, narrow screens, the launcher `start-terminal.cmd` (now serves with `material_feed.py` on port 8000), and the user's own saved browser scenarios.

Startup, 1440x900 headless Edge, single run each:

| | Before | After |
|---|---|---|
| Primary tabs | 9 | 5 |
| Requests | 65 | 13 |
| Local data decoded | 7.42 MB | 5.68 MB |
| Total decoded | 9.31 MB | 5.89 MB |
| DOMContentLoaded / load | 247 / 541 ms | 160 / 423 ms |
| JS heap | 28 MB | 21 MB |

## 7. Open

- Cocoa and Lumber need a different source or contract mapping.
- Base DCF is close to zero equity; the tax base, gas path and abandonment timing decide it.
- Only one eligible comparable.
- Most of the remaining startup size is the commodity and sector history used by Overview.
- Timeline is empty until events are added.
- Recommended next milestone: settle the Tenaz tax base and abandonment inputs, and add eligible peers, before resuming portfolio analytics.

---

# Previous handoff: 23 Dec 2026

Coverage-intake and portfolio-fit screening. Portfolio remains the compact holdings dashboard. Research now has a Coverage view and a Compare with portfolio view. This pass did not add a Nutrien holding, a trade, a DCF, or another full valuation engine. This is a screening pack, not a completed Nutrien initiation.

The previous handoff said HEAD was `abf60b0` with an uncommitted `index.html` cache update and uncommitted `DEVELOPMENT_HANDOFF.md`. That was stale. This pass started on `main` at `fe16a40`, where those files were already committed. This pass did not commit or push.

## 1. Git

Branch `main`. HEAD `fe16a40` (`Record the thesis-and-review handoff and bump cache keys so the verified Research screens load after the workspace commit.`). Not committed. Not pushed. `origin/main` is still `c3a8a5d`.

Working tree after this pass:

Unrelated unstaged market-data files, preserved:

- `commodities_data_meta.json`
- `equity_data.json`
- `equity_data_meta.json`
- `model/tnz-market.json` (updated by the required Portfolio Refresh check; eligible completed-session close remains CAD 48.54 on 2026-12-22)

Uncommitted coverage and interaction work:

- `README_private_data.md`
- `app.js`
- `index.html`
- `material_feed.py`
- `research/review.js`
- `thesis.js`
- `ui/design.css`
- `DEVELOPMENT_HANDOFF.md`
- `coverage_file.py`
- `research/coverage-core.js`
- `research/coverage.js`
- `tests/test_coverage.js`
- `tests/test_coverage_file.py`

## 2. Existing interaction defects investigated

The earlier IDE browser pass focused Research controls and then called endpoints directly. That is not UI verification.

Investigation:

- IDE `browser_click` focused Research nav items but delivered no pointer or click events. Keyboard Enter/Space arrived as untrusted events and did not activate button default actions. That isolation is an automation limitation, not by itself a product defect.
- Nav items were `<div onclick>` and were not exposed as buttons. They are now `<button type="button" class="nav-item">`.
- Author CSS `.k-menu-body { display: flex }` could keep a closed More menu visible. Closed menus now use `display: none` unless `.k-menu[open]`.
- Native `<details>` expansion for the cash-flow pack did not open on ordinary Chrome clicks. Those folds are now Show/Hide buttons.
- `showCoverage` calls `switchTab('research')`. `switchTab` previously hid Coverage on every tab switch, including re-entering Research. Coverage is now hidden only when leaving Research.

Ordinary Chrome desktop clicks then activated Research nav, the saved Tenaz thesis, Impact map, Review, Save review, History, Portfolio Refresh, Coverage, the Nutrien card, Intake, Save intake, Save research, Compare with portfolio, and Preview allocation. Endpoint calls were not used as a substitute for those clicks.

The prior demonstration review `review-2026-12-23T19:42:59.333Z` (“Hold. Recheck after a sourced TTF print.”) remains in `data/private/reviews.json`. History flags it in amber as a demonstration review for user review. It is not treated as a genuine investment decision and was not deleted.

A temporary Save review test wrote `review-2026-12-23T19:55:21.291Z` (“TEMP UI SAVE TEST”). `reviews.json` was then restored. After reload, History shows only the original snapshot and the flagged demonstration review.

## 3. Coverage workflow delivered

Research now has Coverage, with stages Inbox → Screening → Researching → Decision-ready → Monitoring, plus Archived and Rejected. A stage is a research state, not a buy recommendation.

Each candidate can carry issuer ID, listings, reporting currency, quote currency, source of idea and source date, opportunity, variant perception, catalyst and timing, valuation approach, risks, disconfirming evidence, outstanding questions, next action, review date, and coverage completeness.

Intake accepts pasted text or a source link. Pasted lines stay unverified third-party claims. There is no inference service, and the screen says so. The editable template is visible. Claim status can be tagged by hand.

Personal coverage is stored in `data/private/coverage.json` with schema `kutun_coverage_v1`, stable IDs, and revision history. Duplicate issuer IDs are rejected. `/save-private-coverage` writes the private file.

Nutrien Ltd. is one issuer, `issuer:nutrien`, with two listings: TSX:NTR quoted in CAD as the primary coverage listing, and NYSE:NTR quoted in USD. Company investor pages state that the trading symbol on both TSX and NYSE is NTR. Reporting currency is USD. Nutrien is a screening-stage candidate, `holding: false`. No trade was created.

## 4. Nutrien facts verified, claims unresolved, and source dates

Primary sources, all retrieved 23 Dec 2026:

- Nutrien Q3 2026 results release, published 4 Nov 2026, period ended 30 Sep 2026: https://www.nutrien.com/news/press-releases/nutrien-reports-third-quarter-2026-results-1761
- Q3 2026 MD&A, SEC EX-99.2: https://www.sec.gov/Archives/edgar/data/1725964/000119312526447554/d139721dex992.htm
- Q3 2026 interim statements, SEC EX-99.3: https://www.sec.gov/Archives/edgar/data/1725964/000119312526447554/d139721dex993.htm
- Listing confirmation: https://www.nutrien.com/investors and https://www.nutrien.com/investors/shareholder-information

USD millions unless noted, nine months ended 30 Sep 2026:

- Consolidated adjusted EBITDA 4,845; net earnings 1,650; diluted EPS 3.40
- Retail sales 15,353; adjusted EBITDA 1,442
- Potash net sales 3,100; adjusted EBITDA 1,966; volumes 11.526 million tonnes; average net selling price $269/tonne
- Nitrogen net sales 3,128; adjusted EBITDA 1,614; volumes 6.948 million tonnes; nitrogen gas cost $2.54/MMBtu versus $3.59 in the prior-year nine months
- Phosphate net sales 1,467; adjusted EBITDA 88
- Operating cash flow 1,208; Q3 operating cash flow −425 on seasonal working capital; capital expenditures 1,341; dividends paid 791; buybacks 547; dividends declared $1.65 per share
- Cash 919; short-term debt 1,972; current long-term debt 1,420; long-term debt 9,414; current leases 348; leases 964, all at 30 Sep 2026
- Diluted weighted-average shares 479,437,000. This is not a dated shares-outstanding count
- 29 May 2026: $500 million 4.850% notes due 2031 and $500 million 5.350% notes due 2036
- Trinidad controlled shutdown 23 Oct 2025; indefinite Trinidad shutdown announced 5 Oct 2026; New Madrid ceased at year-end 2025; White Springs planned shutdown in Q2 2027; Aurora retained

Pitch claims captured, not treated as current facts:

- Low-cost production and distribution: partially verified
- North American gas advantage in nitrogen: partially verified, and not a company-wide gas story
- Fertilizer supply disruptions supporting pricing: unverified
- Retail earnings diversification: partially verified
- Disciplined sustaining capex, dividends, buybacks, and debt: partially verified; sustaining versus growth capex was not extracted
- Claimed normalized valuation upside: unverified. Presenter price targets, dividend yield, ownership figures, rating, and valuation were not imported as facts

Unresolved: eligible dated TSX:NTR or NYSE:NTR observation; 2025 annual-report numerical sensitivities; sustaining versus growth capex split; named competitor supply losses; full-year 2026 figures. A 30 Nov 2026 Investor Day announcement appears on the company investor page and was not incorporated into this screening pack.

## 5. Valuation-screen definitions and limitations

This is a screening pack, not a DCF and not a Tenaz reserve model.

- Net debt = short-term debt + current long-term debt + long-term debt + current leases + leases − cash = USD 13,199 million at 30 Sep 2026
- Reported screening residual = nine-month operating cash flow − nine-month capex = USD −133 million. This is not normalized free cash flow and not an equity yield
- Normalized cash flow is not estimated
- EV/EBITDA is unavailable: no dated NTR observation and no CAD/USD conversion are stored. Nine-month EBITDA would also not be a full-year denominator
- Equity cash-flow yield would be equity free cash flow divided by equity market value. Enterprise free cash flow is not used as an equity yield. The yield stays unavailable
- Dividend coverage = nine-month dividends paid / nine-month operating cash flow = 791 / 1,208 = 65.5%. Buybacks are excluded so they are not counted twice. This is not a full-year coverage ratio
- Segment framework: Retail on earnings durability and working capital; Potash on price and volume; Nitrogen on realized price minus feedstock and operating rate; Phosphate on sulfur cost and the White Springs exit
- A low P/E is not treated as a bargain without earnings normalization
- Unknown quote means market-based outputs stay unavailable, not zero

Claim-check results kept separate from any video figures:

- Periods: latest pack is Q3 2026; full-year 2026 is not yet reported
- Gas advantage: contradicted as a company-wide claim
- Competitor supply unavailable: unverified
- Dividend payment versus yield: payment is recorded; yield is unverified without a dated price
- Buybacks counted twice: rejected as a valuation method
- 4% perpetual growth: unverified; no filing in this pack supports it
- Terminal-assumption dependence: not quantified, because no DCF was built
- Presenter bear case as a guaranteed floor: rejected

## 6. Tenaz / Nutrien shared risks, differences, and potential hedge failures

The Compare with portfolio matrix covers European gas realization, North American gas input costs, fertilizer selling prices, crop prices and farmer affordability, trade/shipping disruption, rates/refinancing, currency, operating execution, and global growth. Each cell records direction, segment, mechanism, horizon, source or analyst hypothesis, and confidence. Listing currency is kept separate from economic exposure. No numerical sensitivity was manufactured from those labels.

Shared drivers: trade or shipping disruption through different mechanisms; rates and refinancing; operating execution.

Different drivers: Tenaz is mainly European gas realization and reserve development. Nutrien is fertilizer price, feedstock, sulfur, and retail margin. North American gas is a Nutrien nitrogen input cost, not the Tenaz thesis driver.

Both could lose: a growth slowdown that cuts gas demand and farm income; a rates shock while commodity prices fall; simultaneous execution misses.

Potential offsets and failures: Nutrien is not labeled a hedge. A gas-price spike could help Tenaz realization and hurt Nutrien nitrogen costs or farm demand. The offset fails if both lose to weaker growth, higher rates, or a stronger US dollar cash squeeze.

Hedge checklist: desired retained exposure is Tenaz European gas realization if that remains intended; unwanted risk is not yet identified as something Nutrien reliably offsets; no instrument hedge is proposed; cost/carry is unknown; basis risk is that fertilizer earnings and TTF can move independently; failure is a joint loss; comparison remains reducing Tenaz or holding cash.

## 7. Hypothetical allocation

A research-only preview was run with hypothetical capital 1000. The screen stated that recorded holdings stay unchanged, Tenaz quantity remains 10, Nutrien remains a candidate, cash and account capital are unknown, recorded Nutrien weight is 0, and Nutrien market sensitivity is unknown rather than zero. No recommended allocation was generated.

The preview was not saved. `coverage.json` `previews` is empty. `holdings.json` was not changed. This is not a trade.

## 8. Private-file locations and preservation

- `data/private/holdings.json` SHA-256 `2EFD84D41819827B4B6DF91036F915655633D02CA76522C5885DA238F3FAD134`
- `data/private/thesis.json` SHA-256 `F526DD94DD50F09E014A438C22E9BE1701103A22F26E95F394CD57FA3AC7E29F`
- `data/private/reviews.json` SHA-256 `AF5F40A69C268C8BA91B0CE4AC7F1CCBB2740E4807AE2950532D2C2B31626997`
- `data/private/coverage.json` SHA-256 `45978E227106A8C153CCBA1681072E972C841E3E15B0CF2B3A9468F2EE05280A`

Holdings, thesis, and reviews hashes match the preserved personal records after the temporary review restore. Coverage contains one Nutrien screening candidate and no saved preview. A temporary intake candidate `TEMP INTAKE TEST` was saved, confirmed in the Inbox, then removed by restoring the Nutrien-only coverage file. `data/private/` remains gitignored.

## 9. Tests and real UI checks completed

Automated:

- `node tests/test_coverage.js` passed
- `py tests/test_coverage_file.py` passed
- thesis/review workspace, private holdings, holdings file, review file, thesis file, and workspace-core tests passed

Ordinary Chrome clicks at `http://127.0.0.1:8765/?v=s9c-ui`:

- Open saved Tenaz thesis
- Open History and see the flagged demonstration review
- Portfolio still shows only Tenaz, CAD 48.54 on 2026-12-22, +CAD 63.70 / +15.11%
- Coverage → Nutrien → claims with verification status
- Compare with portfolio, including the exposure matrix and hedge notes
- Preview allocation with capital 1000; unknown sensitivity stayed unknown
- Save research earlier in the pass; reload still showed Nutrien in Screening
- Intake saved a temporary Inbox candidate with an unverified pasted claim; that candidate was then removed
- Reload after restore showed only Nutrien

No automatic NTR quote download was started. Portfolio Refresh was clicked as required and left the eligible Tenaz observation at CAD 48.54 on 2026-12-22.

## 10. Startup

```
py material_feed.py --serve 8765
```

URL: http://127.0.0.1:8765/

## 11. Remaining gaps

- No eligible TSX:NTR or NYSE:NTR observation is stored, so market value, EV/EBITDA, and equity yield stay unavailable
- Sustaining versus growth capex is defined in the MD&A but not extracted
- 2025 annual-report numerical sensitivities were not re-keyed
- Competitor supply losses were not verified
- Full-year 2026 results are not yet available
- The video was not re-transcribed; claim checks use the listed pitch claims
- Intake date entry is a native date field and is easy to mistype
- This is not a Nutrien initiation and not a completed DCF

## 12. Recommended next milestone

Attach a dated TSX:NTR observation only when a completed-session close is available, keep USD reporting separate from the CAD quote, extract the 2025 annual-report capex split and published sensitivities, and finish the competitor-supply claim check. After that, a bounded Nutrien initiation can start. Do not book a trade from Coverage, and do not import Tenaz’s finite-reserve model.
