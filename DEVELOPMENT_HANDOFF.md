# Development handoff — 23 Dec 2026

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
