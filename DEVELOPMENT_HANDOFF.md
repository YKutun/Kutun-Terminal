# Development handoff — 16 Dec 2026, later pass

HEAD when this pass started was `c6ec3b5`, not `c2dfba6`. The decision screen was already committed. This pass is uncommitted. Nothing was pushed. Private holdings were not rewritten.

Eligible Tenaz close is CAD 42.11 on 2026-12-15. Yahoo `TNZ.TO` raw and adjusted closes match: no dividend or split in the retrieved year. The 16 Dec bar was retrieved at 14:56 Toronto time, before the 16:00 close. It printed 44.05 earlier and 44.41 at 19:56 UTC. That bar is rejected. The 10-share result stays market value CAD 421.10, price P&L CAD -0.60, about -0.142281% before unknown fees. Entry CAD 42.17 is unchanged.

WACC weights use the notes carrying amount, C$311.5 million, not company net debt. The undrawn facility, cash, and rig leases are outside that weight. No note price, so no yield. Weekly beta versus the S&P/TSX Composite is -0.34 with standard error 0.60 and R-squared 0.006. It is not used. The provisional WACC remains an assumed beta of 0.8 to 1.2. The saved 12% discount rate was not applied or changed.

Harbour has an enterprise value of about USD 9.61 billion: 1,480,571,727 shares as of 11 Dec 2026 times 239.2 pence on 16 Dec, converted at Yahoo GBPUSD 1.2747, plus USD 5.1 billion net debt at 30 Sep. Derived LTM EBITDAX is 5.1 / 0.6 = USD 8.5 billion, and that multiple is not applied to Tenaz. Ithaca, Serica, and Kistos have bridges and explicit exclusions. Serica's 16 Dec placing raised the share count to 472,282,087 after the last price. Vermilion remains the only EV/FFO peer. `data/private/thesis.json` now holds the recalled Tenaz thesis, created 2026-12-16T20:01:00Z, journal empty, linked to holding `tnz-2026-12-14-me`.

# Development handoff — 16 Dec 2026

## 1. Objective and workflows

Tenaz is the first decision case: a private holding, a dated market observation, a thesis under investigation, a DCF, a reserve NAV, a peer comparison, a provisional WACC, and a one-variable reading of what the observed price requires.

Completed on this pass:

- The Decision section is the first valuation screen. It shows the private Tenaz lot, the filed CAD 42.11 observation, common equity and the algebraic residual separately, NAV, the Vermilion EV/FFO multiple, the WACC range, the tax-base sensitivity, peer coverage, and the one-variable price searches.
- Portfolio still reads `data/private/holdings.json` and shows the same CAD 42.11 observation.
- Research can load and save `data/private/thesis.json`. Import is offered only when that file is missing or empty.
- Copy Tenaz research review packet builds text and does not download a file. Private holdings stay out unless a private include flag is set. A pasted review can be accepted as a dated thesis draft without changing model inputs.

## 2. Git

Branch `main`. HEAD `c2dfba6` (the equity shebang fix). That commit is on top of `ecda163` (commodity snapshot) and `d0557b3` (private holdings file). The earlier handoff that left the shebang uncommitted, and that stopped at `ecda163`, is out of date. The holdings file implementation is committed. The holdings file itself is gitignored.

This milestone is not committed and was not pushed. Dirty files: `README_private_data.md`, `equity_data.json`, `equity_data_meta.json`, `index.html`, `material_feed.py`, `model/tenaz-data.json`, `model/valuation-ui.js`, `thesis.js`. New files: `model/wacc.js`, `model/case-screen.js`, `thesis_file.py`, `tests/test_decision_workspace.js`, `tests/test_thesis_file.py`. `data/private/holdings.json` remains untracked by git. `data/private/thesis.json` has not been created.

## 3. Market observations

Eligible observation for the holding and the decision screen: CAD 42.11 on 2026-12-15, TMX Money close (QuoteMedia), same close on stockanalysis.com and ldmicro.com. URL `https://money.tmx.com/en/quote/TNZ`. Not a live quote and not a total return. The reported entry, CAD 42.17 on 2026-12-14, is a separate comparison. Price change on 10 shares is CAD -0.60, or -0.142281%, before fees. Fees are null.

Equity collector, after the `#!python3` fix: `py equity_engine.py` exited 0. 62 of 62 tickers refreshed, no fallback. `TNZ.TO` saved 252 observations. Latest observation date 2026-12-16, close 44.05. Yahoo `currentPrice` 44.05. The metadata record has no currency field; the symbol is the Toronto listing. The collector calls `history(period="1y")` and does not set `auto_adjust`, so the adjustment basis is whatever the installed yfinance default did. That series is not copied into the holding or the decision price. It is a different source and a different date from CAD 42.11.

Commodities were not downloaded again. The committed snapshot remains partial because Lumber had no usable new prices.

Saved valuation assumptions were not edited.

## 4. WACC

Status: provisional. It is not an accurate WACC.

- Valuation date 2026-12-15. Cash-flow currency CAD.
- Risk-free rate 3.56% on 2026-12-15. Bank of Canada 10-year benchmark. https://www.bankofcanada.ca/rates/interest-rates/canadian-bonds/
- Equity risk premium 4.23% for Canada, country premium 0, Damodaran table updated 5 Jan 2026. Not an implied premium on the valuation date. https://pages.stern.nyu.edu/adamodar/New_Home_Page/datafile/ctryprem.html
- Beta is not estimated. No sample, no peer beta. The range uses an explicit assumption of 0.8 to 1.2.
- Debt proxy is the 12% note coupon at 30 Sep 2026, not a traded yield.
- Market equity at CAD 42.11 and 33,062 thousand basic shares is about C$1,392 million. Net debt is C$366.1 million at 30 Sep 2026. Equity weight is about 79%.
- Tax shield in the base row is 0, because loss pools absorb cash tax. Statutory Netherlands CIT 25.8% is only a sensitivity.
- No size premium is added.
- Cost of equity about 6.9% to 8.6%. WACC about 7.4% to 9.3%.
- The user band 9.5%–10.2% sits above that range. The saved model rate is still 12%. The reserve evaluator column is 10%. Those three are not this worksheet.
- Re-running the saved model at 9.5%, 10.0%, 10.2%, and 12% is on the Decision screen. It does not replace the saved 12%.

## 5. NAV and DCF

Unchanged saved result: common equity C$0.00 per basic share, algebraic residual about C$-0.01, reserve NAV after tax C$17.62 per basic share. The zero is the floor. The residual is the shortfall. The gap to CAD 42.11 is not an expected return.

Why they differ: reserve effective date 31 Dec 2025 versus valuation date 15 Dec 2026; consultant euro deck versus the scenario TTF path; evaluator life versus the capital-limited DCF; hedges and abandonment live in one schedule and are not deducted twice; basic shares at 30 Sep 2026 are the denominator, and the diluted average is not.

Opening Netherlands tax base remains an undisclosed assumption of zero. The screen shows, without saving it, that an explicit C$500 million base moves common equity to about C$3.78. A 5-year tax life is a separate assumption on the same screen. A tax-pool continuity schedule would resolve it. The deferred-tax balance is not that pool. Canada pool continuity is still open. Frozen baselines were not rewritten.

## 6. Peers

Vermilion is the only peer in the CAD median. Market cap C$2,896.3 million (C$19.13, 151.4 million shares, 30 Oct 2026) plus net debt C$1,165.4 million at 30 Sep 2026 gives enterprise value about C$4,062 million. LTM FFO C$941.2 million. EV/FFO about 4.32x. LTM FCF is on file. EBITDA is not reported. Production is a nine-month average and is not called LTM. Leases and decommissioning are not added on top of net debt.

Serica, Kistos, Harbour, and Ithaca stay out of the median. Their production and EBITDAX figures are six- or nine-month, not LTM. EBITDAX is not relabelled. No price is paired with a share count, so no enterprise value is calculated. Pence quotes are not used. No FX conversion was invented.

## 7. Valuation change

No corrected model was saved. Before and after this pass, the saved Base case is still common equity C$0.00 and residual about C$-0.01 at the 12% assumption. The C$3.78 figure is a displayed sensitivity, not a new baseline.

## 8. What the price requires

Against CAD 42.11, one TTF shift of about +29 EUR/MWh in every period makes the algebraic residual match the price. Capital efficiency inside C$6k–C$80k per flowing boe/d has no solution. Netherlands base decline inside 5%–40% has no solution. Half of the TTF shift, with everything else fixed, leaves the residual near C$20.86, not the price. Other combinations could also reach the price. That is not evidence of what investors believe. Contingent resources are not priced as volume times an equity value.

## 9. Personal data

Holdings: `data/private/holdings.json`, gitignored, one lot `tnz-2026-12-14-me`. It was not rewritten.

Thesis file: `data/private/thesis.json` is not on disk yet. Research offers import when the browser has a personal thesis and the file is empty. Accepting a review writes a draft onto the thesis through the existing save path, which also POSTs `/save-private-thesis`. Public markdown and the default research packet omit the holding.

## 10. Checks

`node tests/test_decision_workspace.js`, `node tests/test_thesis.js` (64), `node tests/test_tenaz_model.js` (48), `node tests/test_workspace.js`, and `py -m unittest tests.test_thesis_file tests.test_holdings_file` (8) passed.

Browser at the IDE default zoom, `http://127.0.0.1:8765/?v=s5a`: Decision rendered the holding after the file loaded, CAD 42.11, fees unknown, provisional WACC, Vermilion 4.32x, TTF +29, and the infeasible capital and decline searches. The Yahoo 44.05 close was not shown as the market observation. The packet helper omitted a private cost string. No download link was created. A live POST of a fake holding was not sent.

## 11. Commands

```
py material_feed.py --serve 8765
```

URL `http://127.0.0.1:8765/`. The previous listener was this project's `material_feed.py` and was restarted so `/import-private-thesis` and `/save-private-thesis` are in the running process.

Equity refresh, already run: `py equity_engine.py`. Dry check without a download: `py equity_engine.py --dry-run`. Do not rerun the commodity download for a new timestamp.

## 12. Still unfinished

A measured Tenaz or peer beta. A traded yield on the notes. An equity risk premium on the valuation date. The Netherlands opening tax base and Canada pool continuity. Enterprise-value bridges for Serica, Kistos, Harbour, and Ithaca with paired prices and share counts, including buybacks after the last disclosed count. LTM, not partial-period, operating metrics for those four. Lease and decommissioning inside those bridges. A recorded adjustment basis on the Yahoo series. The personal thesis file, until you import or save. Line-by-line PDF reperformance and an ICE settlement file, unchanged from earlier work.

## 13. Walkthrough

Open the URL. Valuation & Credit opens on Decision. Read the holding, the 15 Dec observation, and the three values side by side. Open a peer row to see what was excluded. Portfolio & Watchlist is the same lot and the same observation. Research / Theses is where the private thesis file is imported or saved. Copy Tenaz research review packet is on Decision. Paste a review only if you want a draft; it does not move the model.

## 14. Next milestone

Pair a dated price with a share-count reconciliation for Harbour and Ithaca, then Serica and Kistos, and only then add those companies to a multiple. Separately, estimate a beta from the saved `TNZ.TO` history and state the window, so the WACC range can shrink without pretending the January premium is current.
