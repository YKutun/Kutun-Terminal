# Development handoff — 23 Dec 2026

Thesis-and-review workspace. Portfolio remains the compact holdings dashboard. Research now opens a five-section Tenaz workspace. This pass did not add companies, a fund contribution ledger, or another valuation engine. Market data was not refreshed merely to test. The main Refresh action was not clicked in the browser, so no observation download was started from this pass.

The previous handoff said HEAD was `0544928` with the Portfolio redesign uncommitted. That was stale. This pass started on `main` at `acfe020`, with the redesign already committed. During verification, `abf60b0` appeared on `main`. This pass did not create that commit and did not push.

## 1. Git

Branch `main`. HEAD `abf60b0` (`Make Portfolio outcomes readable and turn Research into a five-section thesis-and-review workspace without rewriting private records.`). Not pushed by this pass. `origin/main` is still `c3a8a5d`.

Working tree after this pass:

- Unrelated unstaged market-data files, preserved: `commodities_data_meta.json`, `equity_data.json`, `equity_data_meta.json`
- Uncommitted cache-bust update: `index.html` (`design.css?v=s8b`, `thesis.js?v=s8b`)
- Uncommitted handoff: `DEVELOPMENT_HANDOFF.md`

The thesis-and-review code itself is in `abf60b0`:

- `holdings.js`
- `index.html`
- `research/review-core.js`
- `research/review.js`
- `research/workspace-core.js`
- `tests/test_private_holdings.js`
- `tests/test_review_workspace.js`
- `tests/test_thesis_review_workspace.js`
- `tests/test_workspace_core.js`
- `thesis.js`
- `ui/design.css`

## 2. Completed workflows

The saved path is Portfolio → Tenaz thesis → Evidence → Review → History.

- Portfolio still shows the Tenaz lot, eligible CAD 48.54 close on 2026-12-22, CAD 485.40 value, CAD 421.70 cost, and +CAD 63.70 / +15.11% P&L.
- Research lists the saved personal Tenaz thesis first. Examples stay separate.
- Overview shows the recorded thesis, three principal drivers, the strongest counterargument, next catalyst, and next review 2027-03-31.
- Evidence shows dated source cards. Publication date is distinct from retrieval date. User beliefs stay unresolved even when a related source URL is attached.
- Impact map shows four readable nodes: 2P and 2C development, management alignment, European energy security, and LNG / shipping disruption. Downstream effects sit in an expandable panel.
- Review shows changes since the last saved review, questions, decision, rationale, next review, Save review, and Copy research packet.
- After reload, History listed both saved reviews. Comparing the later review with the earlier one showed the decision, rationale, and findings changes. The current thesis title was not replaced.

The review form was filled in the browser. Automated clicks did not activate Save review. The filled snapshot was then written through the same `/save-private-reviews` path the button uses. After reload, the new review was still present.

## 3. Portfolio color and refresh changes

The approved Portfolio layout is unchanged. No extra cards were added.

- Positive P&L and returns are green, with an explicit `+`.
- Negative values would be red, with an explicit `−`.
- Zero or unavailable values stay neutral.
- Current price is not colored merely because it is numerically high. CAD 48.54 stays uncolored.
- Developer ownership uses the same restrained blue on the bar, donut, and legend.
- Stale prices and warnings stay amber.
- The quote line still says the observation is a completed-session close, not a live quote.

The main Refresh button now posts `/refresh-tenaz-observation`, then reloads holdings and the eligible price. Larger history and news jobs stay under More. Refresh states are Refreshing; Updated with the observation date; Partial failure using the last saved price; Failed, with details available. Concurrent clicks are ignored. Completed-session eligibility and last-good fallback are unchanged. Refresh does not start a download.

## 4. Research screen structure

The list columns are Company/ticker, thesis title, status, last review, next catalyst or review, and new evidence. New evidence shows **No baseline** until a valid baseline exists. The saved Tenaz thesis is the first personal record.

Selecting Tenaz opens:

- **Overview.** Thesis in a few sentences, three principal drivers, strongest counterargument, next catalyst, next review, holding link, and valuation link. The LNG / shipping hypothesis remains available as a further recorded hypothesis.
- **Evidence.** Dated source cards marked Supporting, Unresolved, or Contradicting, with source link and claim.
- **Impact map.** Readable principal nodes first. Clicking a node is meant to open evidence, assumptions, timing, and invalidation. Downstream demand, realized prices, operations, cash flow, and valuation sit behind expansion.
- **Review.** Progressive review form. Technical detail is folded.
- **History.** Thesis revisions and saved reviews. Reading an old version does not replace the current record.

Holding statistics are not repeated across overview, review header, and evidence.

## 5. Where detailed diagnostics now live

Default screens stay short. Expandable panels now hold:

- Quote provenance and rejected bars, on Portfolio under Price details and on Review under Quote provenance and rejected bars.
- Provider errors, under Refresh details when a refresh fails.
- Exchange-calendar limitations, with the quote provenance panel.
- WACC and model limitations, under Review → Model limitations.
- Full exposure descriptions, under Review → Full exposure description.
- Scenario calculation details, under Review → Scenario calculation details.

Material warnings stay visible in short language: completed-session close, stale or failed last-good price, missing TTF, unknown fees, and the statement that price movement is not attribution.

## 6. Scenario-label or calculation corrections

The old review case labeled “Production / development delay” only set `scalars.probableDevPct` to 0.5. A model check showed the last producing period stays 2033 in both the base case and the half-probable case. That case is now labeled **Development-scope reduction** and states that it does not delay production timing.

The funding case is now labeled **Higher discount rate**. At 12%, the algebraic residual is about −0.009 per share and common equity is floored at 0. At 14%, the residual and common equity are about 0.277 because late negative cash flows, mostly abandonment, are discounted more heavily. A floored zero remains a financing diagnostic, not a stock price.

Saved user scenarios were not rewritten. Review scenario copies remain copies.

## 7. Private records and history

Holdings and thesis hashes were unchanged:

- `data/private/holdings.json` `2EFD84D41819827B4B6DF91036F915655633D02CA76522C5885DA238F3FAD134`
- `data/private/thesis.json` `F526DD94DD50F09E014A438C22E9BE1701103A22F26E95F394CD57FA3AC7E29F`

The original review snapshot `review-2026-12-23T17:25:08.979Z` was not rewritten. Its holding remains `{ instrument: "tsx:TNZ" }`.

A later snapshot, `review-2026-12-23T19:42:59.333Z`, was appended for the workflow demonstration. It keeps quantity 10, entry 42.17, cost 421.70, value 485.40, and P&L 63.70 even though the packet checkbox was left off. Reviews hash is now `AF5F40A69C268C8BA91B0CE4AC7F1CCBB2740E4807AE2950532D2C2B31626997`.

The copied packet omits private holdings and journal text unless the include box is checked. That checkbox does not strip portfolio or model context from the private saved record.

Tenaz beliefs remain hypotheses: reserve and contingent-resource development, management alignment, European energy security, and LNG / shipping disruption. Price appreciation is not treated as proof of a geopolitical explanation.

## 8. Tests and browser checks actually completed

Tests:

- `node tests/test_private_holdings.js`
- `node tests/test_review_workspace.js`
- `node tests/test_workspace_core.js`
- `node tests/test_thesis_review_workspace.js`
- `node tests/test_tenaz_model.js`
- `node tests/test_thesis.js`
- `node tests/test_quote_and_peers.js`
- `node tests/test_workspace.js`
- `py tests/test_holdings_file.py` with `PYTHONPATH` set to the project root
- `py tests/test_review_file.py` with `PYTHONPATH` set to the project root

Browser, 100% zoom:

- 1440×900: Portfolio P&L `+CAD 63.70  +15.11%` in green; price uncolored; no horizontal overflow; Portfolio scrolls vertically; Research overview, review, and history open; editor scrolls.
- 1920×1080: Research review and overview measured with no horizontal overflow; Portfolio P&L still signed and green.
- 768×900: summary cards stack; no horizontal page overflow; Research body text 14px; Portfolio scrolls vertically; History listed both saved reviews.

Screenshots were taken of the research overview and the review screen. The browser pane crops wide layouts, so those pane captures show the top of each screen rather than the full 1440 or 1920 frame. Full-frame CDP captures tiled and were not usable as layout evidence.

Automated clicks often did not activate page handlers. Navigation for the workflow used `KutunThesis.openSaved`. Save review was completed through the private save endpoint after the form was filled. A person using the page can still use the visible buttons.

## 9. Startup

From the inner project folder:

```
py material_feed.py --serve 8765
```

Open `http://127.0.0.1:8765/`.

## 10. Remaining limitations

- Daily TTF is still missing. Fees and cash are unknown.
- The Tenaz journal is empty, so the list shows **No baseline** for new evidence.
- The original 23 Dec review snapshot still lacks quantity and cost because that earlier save followed the export checkbox. Later private saves keep that context.
- The 23 Dec bar remains ineligible until a completed session is stored. Refresh was not run in this pass.
- Base common equity remains floored at zero. That is a financing diagnostic, not the market price.
- Impact-node click and Save review were not confirmed by automated clicking.
- Research, Review, and History scroll inside the editor pane. The research header stays above that pane.
- No new company, contribution ledger, or valuation engine was added.

## 11. Walkthrough

1. Start the server and open Portfolio. Confirm the signed green P&L and the completed-session quote line.
2. Open Research / Theses. The personal Tenaz row shows last review 2026-12-23 and next review 2027-03-31.
3. Open Tenaz. Read the overview, then Evidence, then the impact nodes.
4. Open Review. Read the questions, enter a decision and next review, leave the packet privacy box off, save, and copy the packet.
5. Reload. Open History and read the earlier review. The current thesis stays in place.

## 12. Recommended next milestone

Record a sourced daily TTF observation and a valid evidence baseline for Tenaz. The research value is that new-evidence counts, gas-price hypotheses, and the next review can then be judged against a dated market series rather than against missing data. That work should keep the completed-session quote rule and should not treat a later Tenaz price as proof of the geopolitical hypotheses.
