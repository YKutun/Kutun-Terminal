# Development handoff — 23 Dec 2026

Daily investment review and portfolio-risk workspace for the existing Tenaz holding. Amazon, SpaceX, and gold were not added. Nothing was committed or pushed.

The previous handoff said HEAD was `c6ec3b5` with uncommitted analytical work. That was wrong. This pass started on `main` at `699ceca`, with a clean tree. `699ceca` already contained the completed-close rule and the peer bridges.

## 1. Git

Branch `main`. HEAD `699ceca` (`Select the completed Tenaz close and record peer enterprise-value bridges so an unfinished bar is not treated as the price.`). Not committed. Not pushed.

Changed files:

- `README_private_data.md`
- `commodities_data.json`
- `commodities_data_meta.json`
- `equity_data.json`
- `equity_data_meta.json`
- `holdings.js`
- `index.html`
- `material_feed.py`
- `model/peer-screen.js`
- `model/quote-rule.js`
- `model/tnz-market.json`
- `model/valuation-ui.js`
- `tests/test_quote_and_peers.js`
- `thesis.js`
- `DEVELOPMENT_HANDOFF.md`

New files:

- `refresh_tenaz_observation.py`
- `research/review-core.js`
- `research/review.js`
- `review_file.py`
- `tests/test_review_file.py`
- `tests/test_review_workspace.js`

Private files are gitignored: `data/private/holdings.json`, `data/private/thesis.json`, `data/private/reviews.json`. The holding was not rewritten. The thesis was not rewritten. Frozen baselines were not rewritten.

## 2. Completed workflows and unfinished items

Completed:

- Portfolio, Research, and Decision select the same eligible Tenaz observation.
- The display is no longer stuck on the 15 Dec close. The 23 Dec bar is rejected while the Toronto session is open, and also if a bar was retrieved before the close.
- A failed observation refresh keeps the last-good file and records the failure.
- The review screen shows the holding, the dated price, change since entry, change since the last saved review, disclosures, drivers, catalysts, model limits, evidence, and missing data.
- A review snapshot can be saved to the private file. A later refresh does not rewrite it.
- Attribution separates observed changes, plausible explanations, and evidence still needed.
- Portfolio exposure uses the recorded holding. Cash and planning preferences stay unset until entered.
- Four scenario cases run on explicit copies of Base inputs and are tied to the 10-share position.
- From the review screen the user can open evidence, the thesis, and valuation, move a catalyst expected date while keeping revisions, record a decision and next review, preview findings, save the review, and copy a research packet.

Unfinished:

- Yahoo `TNZ.TO` omitted the completed 22 Dec session. The selected close is a corroborated secondary close, not a Yahoo bar.
- Yahoo also omitted 22 Dec on the S&P/TSX and XEG.TO benchmarks stored with the observation. Those benchmarks stop at 21 Dec.
- There is no daily TTF series. A manual sourced observation can be saved.
- Yahoo news failed. The material-news refresh was partial and stale, and it contained no Tenaz item.
- The TSX calendar encodes weekends, the 24 Dec 13:00 early close, and closures on 25 Dec, 28 Dec, and 1 Jan. Other holidays are not encoded.
- Valuation backlog remains: peer metric subsets, remaining peer EV reconciliations, WACC input uncertainty, tax-pool continuity, and NAV versus DCF.
- Scenario copies write to the browser valuation store `kutun.valuation.v1`. Review snapshots write to the private file.
- No trade, download, or new coverage was added.

## 3. Startup and refresh commands

From the inner project folder:

```
py material_feed.py --serve 8765
```

Open `http://127.0.0.1:8765/`.

```
py refresh_market_data.py --validate-only
py refresh_market_data.py
py refresh_tenaz_observation.py
py material_feed.py
```

`refresh_market_data.py` refreshes commodities and equities and stages sectors without promoting them. It does not rewrite `model/tnz-market.json`. The holding price comes from `py refresh_tenaz_observation.py`. The review screen button posts `/refresh-tenaz-observation`. A failed observation refresh keeps the last-good file.

The server on port 8765 is this project's `material_feed.py --serve 8765`.

## 4. Latest eligible observations

Clock during the browser check: 23 Dec 2026, about 12:23 America/Toronto, before the 16:00 close.

Selected observation:

- Instrument `tsx:TNZ`, provider context `TNZ.TO`, currency CAD
- Raw close CAD 48.54 on 2026-12-22
- Basis: raw close. Raw and adjusted matched in the retrieved year; no dividend or split
- Exchange: Toronto Stock Exchange. Timezone: America/Toronto
- Status: completed session, not a live quote
- Source: stockanalysis.com history, citing S&P Global Market Intelligence, close CAD 48.54. The same 48.54 close was also on the exa.ai XTSE:TNZ page for 22 Dec. Yahoo omitted that session. The prior Yahoo close, CAD 47.47 on 21 Dec, matches the secondary page
- Yahoo last completed bar in the observation file: CAD 47.47 on 2026-12-21
- Rejected bar: 2026-12-23, Yahoo print 48.51 at the observation retrieval. The session had not closed. A later equity refresh printed 48.55 for that unfinished day. Neither print is the holding price
- Purchase-date Yahoo close: CAD 42.28 on 2026-12-14. That is not the entry price

Benchmarks stored with the observation, last completed Yahoo session 2026-12-21: `^GSPTSE` 34956.6016 CAD, `XEG.TO` 27.14 CAD.

`py refresh_market_data.py` was run in the user terminal during this pass. Equities: 62 of 62 refreshed, exit 0, completed 2026-12-23T17:27:53Z. `TNZ.TO` latest stored equity date is 2026-12-23, which includes the unfinished session and still omits 22 Dec. That file is not the holding quote. Commodities: exit 2, partial. Soybeans and Corn refreshed. Twelve series were retained, including Gold. Lumber download failed. Sectors were compared and the production sector file was not replaced. FX was not refreshed. `py refresh_market_data.py --validate-only` then reported commodities and sectors consistent.

Material news: `py material_feed.py` wrote `cache/material_feed.json` at 2026-12-23T17:23:27Z, status partial. SEC and GlobeNewswire were stale. No Tenaz headline was in that cache. Yahoo news for `TNZ.TO` failed.

## 5. Tenaz holding value and price return

Transaction unchanged: 10 TSX:TNZ shares, owner Me, account Personal, bought 2026-12-14 at CAD 42.17. Fees unknown, not zero. Cost before fees CAD 421.70.

At the selected close CAD 48.54:

- Market value CAD 485.40
- Price change CAD 63.70
- Price change 15.1055% before fees

This is not a total return. Intrinsic value is not used as the price.

## 6. Evidence retrieved since the previous review

There was no saved review before this pass. A historical review baseline was not invented. The first snapshot is `review-2026-12-23T17:25:08.979Z`.

Company disclosure on the review screen:

- Title: Operational Update and Increased Credit Facility
- Published 2026-12-14
- Retrieved onto the company file on 2026-12-15
- URL: `https://www.tenazenergy.com/s/Operational-Update-and-Increased-Credit-Facility-December-14-2026.pdf`
- Match reason: Tenaz
- Because no earlier review existed, it is not labeled as a change since a review

The PDF was re-read on 23 Dec. It states K17-FA-102B was brought on at a restricted 24.7 MMcf/d gross (14.8 MMcf/d net) after a 34.6 MMcf/d gross test, the K17-FA-1 platform is at about 40 MMcf/d gross (24 MMcf/d net), and the RBL was increased from $250 million to $300 million and remains undrawn.

Newly retrieved is not the same as newly published. The March macro headlines in the old news cache do not name Tenaz and are not treated as Tenaz news.

## 7. Observations versus hypotheses about performance

Observed:

- Entry CAD 42.17 on 14 Dec. Purchase-date close CAD 42.28. Selected close CAD 48.54 on 22 Dec.
- Yahoo Tenaz path in the observation file: 42.28 on 14 Dec, 42.11 on 15 Dec, 44.53 on 16 Dec, 45.60 on 17 Dec, 45.80 on 18 Dec, 47.47 on 21 Dec, then the unfinished 23 Dec print. 22 Dec is missing from Yahoo.
- Company announcement on 14 Dec, verified from the company PDF.
- Broad-market and energy benchmarks in the observation file stop at 21 Dec.

Plausible explanations, not causes:

- The well and facility update
- European gas prices
- Broad-market and energy moves
- Other company-specific news

Co-movement over a few sessions is not attribution and is not a significance test. The thesis note that a December 2026 security shock supports gas demand was not verified as an operational fact.

Evidence needed: a daily TTF print for the same dates, 22 Dec benchmark closes, volume and peer moves, and any later company filing. A manual TTF observation can be saved on the review screen.

## 8. Portfolio risk and unset preferences

Recorded invested holdings at the selected close: CAD 485.40. Cash is unknown. The weight label is "share of recorded invested holdings." That is not a complete portfolio allocation. Total capital is not assumed.

Exposure mapping for `tsx:TNZ`:

- Listing currency CAD
- Economic exposure: EUR revenue on Netherlands gas, CAD reporting and listing, USD-linked oil
- Sector: energy, natural gas and oil
- Geography: Netherlands gas and Alberta oil
- Commodity: TTF on unhedged Netherlands volumes; AECO and oil on the Canadian assets
- Rates: 12% senior notes to 2029; RBL undrawn after the 14 Dec increase to C$300 million
- Execution: development wells, facility throughput, hedge roll-off
- Source: company filings and the 14 Dec update
- Confidence: medium

One recorded holding means the shared risk driver is that holding's own exposures.

Planning preferences are unset: investable capital, cash, maximum position size, maximum sector or theme concentration, liquidity reserve, review horizon, and scenario-loss tolerance. No allocation percentage was generated.

## 9. Scenario behavior and limitations

The review screen keeps four numbers separate: current market value, scenario common-equity value, algebraic residual, and market price change.

Cases, each changing one channel:

- Sustained gas-price stress: TTF scaled by 0.75. Hedges, tax, and the discount rate are not shocked again.
- Normalization / de-escalation: TTF scaled by 0.90.
- Production / development delay: probable reserves developed set to 0.50. TTF unchanged.
- Higher financing costs: discount rate set to 14%. The 12% note coupon is contractual and is not rewritten. A market yield on the notes is not available.

On the unedited Base run during the browser check:

- Base common equity CAD 0.00 per share, algebraic residual about CAD -0.01
- Gas-price stress residual about CAD -14.65
- Normalization residual about CAD -5.75
- Development delay residual about CAD -5.78
- Higher financing costs common equity about CAD 0.28

A floored zero is a financing diagnostic, not a stock price. These cases are assumption sets, not predictions. No probability is assigned. Copies are explicit scenario copies. Base is not edited by the comparison itself. Tax-pool uncertainty and the undrawn facility remain. The saved 12% discount rate was not replaced.

Harbour EBITDAX inferred from the rounded 0.6x leverage ratio is labeled an approximate cross-check, not exact reported LTM earnings. The TSX regression beta remains unusable and is not the selected beta.

## 10. Private-file locations

- `data/private/holdings.json` — the Tenaz lot
- `data/private/thesis.json` — the personal thesis
- `data/private/reviews.json` — review snapshots, planning assumptions, attribution notes, catalyst-date revisions

A saved review id is immutable. The snapshot stores the observation, model version `tax-2026-12-16`, scenario `base`, selected evidence, thesis state, decision, findings, and next review date. The walkthrough snapshot omitted share quantity because the private-include box was left unchecked.

## 11. Tests and browser checks

Passed:

- `node tests/test_review_workspace.js`
- `node tests/test_quote_and_peers.js`
- `node tests/test_decision_workspace.js`
- `node tests/test_private_holdings.js`
- `node tests/test_thesis.js` (64)
- `py -m unittest tests.test_review_file tests.test_holdings_file tests.test_thesis_file`

The quote tests cover selection during an open session, rejection of a bar retrieved before the close, selection of a post-close retrieval, stale status, failed-refresh preservation, holding math, immutable snapshots, news publication versus retrieval, unknown cash denominator, exposure mapping, scenario copies, and packet privacy.

Browser, 100% zoom, `http://127.0.0.1:8765/`:

- Opened the app and opened Portfolio
- Confirmed the holding at CAD 48.54 on 2026-12-22, market value CAD 485.40, price change CAD 63.70
- Confirmed the unfinished 23 Dec print was rejected
- Pressed Refresh Tenaz observation; the route returned 200 and the last completed selection stayed 48.54
- Research showed eligible raw close CAD 48.54 on 2026-12-22
- Decision showed the same observation and the rejected 23 Dec bar
- Reviewed the 14 Dec evidence link
- Compared the four scenario cases, including residual and shortfall
- Previewed findings, saved the review, copied the packet without share quantity
- Reloaded, reopened `review-2026-12-23T17:25:08.979Z`, and confirmed the saved observation was still CAD 48.54 on 2026-12-22 after a later observation refresh

Not done in the browser: a live failed-refresh, because that would require breaking the provider on purpose. The failed-refresh path is covered by the unit test and by the refresh script keeping the last-good file.

## 12. Walkthrough

1. Start `py material_feed.py --serve 8765` and open `http://127.0.0.1:8765/`.
2. Open Portfolio & WL. The holding should show CAD 48.54 on 2026-12-22 until a later completed session is eligible.
3. Press Refresh Tenaz observation. If the refresh fails, the last-good close stays and the failure is shown.
4. Read What changed since my last review. Open the 14 Dec evidence. Open the thesis or valuation from the same screen.
5. Compare the four scenario cases. Copy a case only if you want a separate scenario. Base is not edited by the comparison.
6. Enter a decision and findings, preview them, and save the review. Leave the private box unchecked to keep share quantity out of the packet.
7. Copy the research packet. Reload the page and open the saved review. The saved close should still be the close stored in that snapshot.

## 13. Recommended next milestone

After the 23 Dec Toronto close, refresh the Tenaz observation and confirm whether a completed 23 Dec bar can be selected. Add a supported daily TTF series, or keep the manual observation until that series exists. Then finish the valuation backlog: remaining peer EV reconciliations, WACC inputs, tax-pool continuity, and NAV versus DCF. Do not add Amazon, SpaceX, or gold until this review loop has been used on a completed post-purchase window with those missing prices filled.
