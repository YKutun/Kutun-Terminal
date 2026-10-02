# Stage 1B Implementation Status & Checkpoint Log

## Current Status: Priorities 1-6 implemented; Priority 7 in progress; Stage 1B NOT complete (event suite passes 925/0 after the snapshot date-and-gap checkpoint; Stage 1B still not complete, see "D5/D6/D7 Event-Window Integrity Checkpoint" and the carried-forward event-offset issue)
**Last Updated**: 2026-09-30 (testing checkpoint; earlier sections dated 2026-09-21)
**Working Folder (project root)**: `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main` (the ZIP nests two `Kutun-Terminal-main` folders; the inner one holds `index.html` and `app.js`)
**Backup Archive**: `archive/pre_event_controls_20260921_031345/`

---

## Baseline Production Data File Hashes (SHA-256)
- `equity_data.json`: `58D7C3479E627238AFDD343917D4116016E709FD03ACC1D6387507BF36B41319` (Repaired, strict JSON, 61 tickers, zero NaN)
- `commodities_data.json`: `ACA04DCD915B0398016CD71FAED788FFA0B2F76901C32C86D68C2016BB5A157B` (Preserved exactly)
- `sector_historical.json`: `E9649245860CB4638E04A983D651201B354DF1B1E4CCAD7543F56A968DB20247` (Preserved exactly)
- `live_news.json`: `11170E8477084E6E48E943F5F67051E80C0297B0908D2C09A1FE36AC4BB65826` (Preserved exactly)
- `macro_events.json`: `AA4370C194C84A6564350ADFB4FAF1C97E7A6006EC128B0ABD17D7BE6EF58456` (**STALE** — original 3,010-byte baseline. The audited-metadata version on disk as of 2026-09-30 is `3FE05932ADDF387DB1241497C472066B384968EFDBD340FEAE39B12888B95CC1`, 9,507 bytes; use that as the current reference.)

---

## Completed Work Checkpoints

### Checkpoint 0: Pre-Pass & Data Recovery
- **Equity Data**: 50 bare NaN tokens on `2026-09-18` scrubbed; strict JSON verified; zero NaN/Infinity tokens.
- **Equity Engine**: `equity_engine.py` refactored with atomic replacement, last-good fallback, candidate verification, and sidecar metadata.

### Checkpoint 1: Priority 1 — Shared Event State
- Created authoritative `sharedEventState` containing: `active`, `eventIdx`, `eventId`, `event`, `archiveDate`, `horizon`, `baselineDate`, `firstSessionDate`, `endDate`, `isComplete`, `incompleteReason`.
- Removed obsolete fixed window `[eventDate - 7d, eventDate + 30d]`.
- Entering event mode clears `activeCustomRange`.
- Horizon defaults to `1M` on first entry; preserved when changing events.
- Created `syncTimeframeButtons()` ensuring both `.baro-tf-btn` and `.master-tf-btn` reflect active mode/horizon synchronously.
- `resetToToday()` clears all event-specific state globally, restores snapshot buttons, and redraws all charts.

### Checkpoint 2: Priority 2 — FX & Commodities Event Selector
- Added compact `#fx-event-select` dropdown in the FX & Commodities tab header (`index.html`).
- Populated with all events from `macro_events.json` plus "● LATEST SNAPSHOT".
- Wired to `handleFxEventSelectChange()`, sharing the exact same event selection handler.
- Supports native keyboard navigation and maintains active state when switching tabs or selecting instruments.

### Checkpoint 3: Priority 3 — Event Window & Baseline Definition
- Implemented `sliceByEventHorizon()` with up to 5 valid pre-event trading observations for visual context.
- Pre-event baseline strictly defined as the final valid close observation strictly before the archive event date.
- Normalization anchored to baseline price ($P_{base} = 0.00\%$), never to the first visual context point.
- First post-event session identified and marked when archive date falls on a weekend or market holiday.
- Pure date-string comparisons eliminate local timezone shifts.

### Checkpoint 4: Priority 4 — Functional Event Horizons
- Observation counts implemented: 1W (5 obs), 1M (22 obs), 3M (63 obs), 6M (126 obs), 1Y (252 obs), 5Y (1260 obs), MAX (all available), YTD (event calendar year-end).
- 1Y and 5Y horizons display full available forward history instead of capping at 30 days.
- Incomplete horizons explicitly flagged with `horizonComplete = false`, actual ending date, and observation count explanation.
- Missing pre-event baseline handled gracefully with honest "Baseline unavailable" disclosure.

### Checkpoint 5: Priority 5 — Multi-Series Date Alignment
- Master chart aligns all selected commodities along a unified, chronologically sorted date axis.
- Each commodity normalized strictly to its own pre-event baseline.
- Genuine data gaps preserved with `spanGaps: false`.
- Series lacking valid pre-event baselines excluded with specific reasons shown in legend and subtitle.

### Checkpoint 6: Priority 6 — Event & Return Information Panel
- Enhanced `#impact-metrics-container` with Top Performer and Worst Performer (renamed from "MAX DRAWDOWN").
- Added auditable Event Audit & Return Breakdown table displaying exact baseline price, 1D, 1W, 1M, and 1Y price returns.
- Hover tooltips expose baseline date/price and endpoint date/price for full inspection.
- Aligned Sector Price Returns table to use exact observation offsets (1D = T+1, 1W = T+5, 1M = T+22, 1Y = T+252).

---

## Current Priorities

| Priority | Description | Status |
|---|---|---|
| **Priority 1** | Repair Shared Event State | **COMPLETED** |
| **Priority 2** | Add Compact Event Selector to FX & Commodities Tab | **COMPLETED** |
| **Priority 3** | Define Event Window Correctly | **COMPLETED** |
| **Priority 4** | Implement Functional Event Horizons | **COMPLETED** |
| **Priority 5** | Multi-Series Date Alignment & Baseline Normalization | **COMPLETED** |
| **Priority 6** | Event & Return Information Panel | **COMPLETED** |
| **Priority 7** | Comprehensive Macro-Event Date Audit (`EVENT_DATE_AUDIT.md` & metadata fields) | **IN PROGRESS** |
| **Testing & Verification** | Unit tests in JS/Python, app.js syntax, before-and-after SHA verification | **IN PROGRESS** — Node installed and suites executed 2026-09-30 (see "Node Execution Pass"): `test_data_status.js` 35/0; `test_event_analysis.js` 385 passed / 19 failed (8 suspected defects reproduced); D1-D4/D8 checkpoint: 536 passed / 4 failed; D5/D6/D7 checkpoint: 657 passed / 0 failed; snapshot checkpoint: 794 passed / 0 failed. Not complete (calendars, timestamps, snapshot mode, full visual verification open). |

---

## Deferred Scope (Explicitly Out of Scope for Stage 1B)
- Predictive forecasting / AI signals
- Live streaming feeds / web scraping updates
- Automated trading recommendations & portfolio construction
- Equity Research Portal expansion / DCF valuation engine
- World map visualization

---

## Testing Checkpoint — 2026-09-30

Scope: establish JavaScript tests for the already-implemented event-analysis features. No product code, dataset, collector or event metadata was changed. Backup of the two edited docs: `archive/pre_event_tests_20260930_162949/`.

### Checks actually executed (and exact results)

| Check | Result |
|---|---|
| Project root confirmed (`index.html` + `app.js` present) | `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main`; outer folder contains only the inner one |
| Git status | **Not a Git repository** (`fatal: not a git repository`); nothing initialised |
| Versions | Git 2.53.0.windows.2; Python 3.12.1 (via `py`; bare `python` is a Store stub); **Node: not installed / not on PATH** |
| SHA-256 of 9 datasets + `app.js` + `index.html` before vs after | **Identical** (11/11 files) |
| `node --check app.js` | **NOT RUN** — prerequisite missing: Node.js 18+ on PATH |
| `node tests/test_data_status.js` | **NOT RUN** — same prerequisite |
| `node tests/test_event_analysis.js` | **NOT RUN** — same prerequisite |
| Static review of the new test against `app.js` | Done by reading only (no linter errors reported by the editor); this is NOT an execution and proves nothing about pass/fail |
| Fixture arithmetic (dates, percentages) | Cross-checked with a throwaway Python script (calendar/percent literals only; no production logic was re-implemented or used as evidence) |

Protected-dataset and source-file SHA-256 (identical before and after this checkpoint):
- `equity_data.json`: `58D7C3479E627238AFDD343917D4116016E709FD03ACC1D6387507BF36B41319`
- `commodities_data.json`: `ACA04DCD915B0398016CD71FAED788FFA0B2F76901C32C86D68C2016BB5A157B`
- `sector_historical.json`: `E9649245860CB4638E04A983D651201B354DF1B1E4CCAD7543F56A968DB20247`
- `live_news.json`: `11170E8477084E6E48E943F5F67051E80C0297B0908D2C09A1FE36AC4BB65826`
- `macro_events.json`: `3FE05932ADDF387DB1241497C472066B384968EFDBD340FEAE39B12888B95CC1`
- `equity_data_meta.json`: `DDB6EADB4E62D361E71B015ADFB0895F707907EAC5696645545DD655C8760104`
- `financial_data.csv`: `2A64EDF5749B8D4B94DAE16FFDBED364E20B628699A8C8261B5A5C5D35D8F273`
- `aapl_income_stmt.csv`: `1E9AB02D8BB5F863E4696701C42943E56B8F5BFC3F60DCD720CFDD6D4FD83E19`
- `aapl_balance_sheet.csv`: `A045B19A90F73B7B5DB0D481DCDAB46EE59FAE521235D674D86D8ACDD1F40EC2`
- `app.js`: `6AA8245D464B82B7FF44A2F70F2A360E296BB0D0E0995CAE051E0D5DC5FD54D3`
- `index.html`: `D408FE137280237F213C9FD42CB957E3B050A5FB25D335486FEA06A6FA799E33`

### What was added
- `tests/test_event_analysis.js` — runs the real `app.js` in `node:vm` with a DOM built from `index.html` (inline handlers executed), a recording Chart mock, pinned `Date`, queued timers. 13 sections: shared selection, horizon preservation, Latest Snapshot reset, horizon controls, pre-event context, exact values (1D/1W/1M/1Y table, 1W–5Y/MAX slicer and box), MAX/YTD, weekend/baseline-less events, bad data, multi-series alignment, incomplete horizons, recovery, stale deferred update. Exit codes: 0 pass, 1 assertion failures, 2 harness/prerequisite failure.
- Mocks are not visual browser verification.

### Defects reproduced
*Superseded by the Node Execution Pass below (written before Node was available: nothing had been executed at that time).*

### Suspected defects (from code reading; UNVERIFIED until Node runs the suite)
Each has a strict, tagged regression in `tests/test_event_analysis.js` that is expected to FAIL against the current `app.js`:

| ID | Suspected defect | Minimal reproduction (fixture in test) | Code |
|---|---|---|---|
| D1 | `isNaN()` guards accept `Infinity`/`-Infinity` as prices | Gold `prices[2]=Infinity`, event 2015-01-05: T+1 cell shows `+Infinity%` instead of N/A; slicer accepts `Infinity` as baseline | `sliceByEventHorizon` (baseline check), `updateMasterChart` (`!isNaN(p)`), `calculateImpactMetrics.getReturnAtOffset` |
| D2 | Null horizon endpoint becomes a −100% return in the top/worst box | Gold `prices[23]=null`, horizon 1M: box shows `-100.00%` (table correctly shows N/A) | `calculateImpactMetrics` (`(endPrice - bPrice)/bPrice`) |
| D3 | Incomplete horizon / zero forward observations shown as a plain `<h> RETURN: ±x%` | 15-obs series with 1M horizon (13 post-baseline obs); event dated after the data gives `+0.00%` | `calculateImpactMetrics` `renderBox` |
| D4 | Sector backtest has no null guard | XLK `y` null at T+1: 1D shows `-100.00%` | `calculateSectorBacktest` |
| D5 | Slicer assumes sorted dates | `['2020-01-03','2020-01-01','2020-01-02','2020-01-06','2020-01-07']`, event 2020-01-06 → baseline 2020-01-02 (102) instead of 2020-01-03 (103) | `sliceByEventHorizon` |
| D6 | `labels`/`prices` length mismatch misaligns endpoint | 8 labels, 6 prices, event 2020-01-03, 1W: window has 7 labels but 6 prices | `sliceByEventHorizon` |
| D7 | YTD reports complete when data stops before the year ends | 130 weekdays from 2020-01-01 (ends 2020-06-30), event 2020-03-10, YTD → `horizonComplete=true` | `sliceByEventHorizon` (YTD branch) |
| D8 | Deferred 50 ms impact/sector refresh can overwrite Latest Snapshot | Select an event then reset before the timer fires: panels show the event again while state is snapshot | `handleEventSelection` `setTimeout` vs `resetToToday` |

Noted, not treated as a defect: a null price on the baseline date returns explicit `noData` and does not fall back to an earlier close, although comments say "final valid close". The test pins the current explicit-unavailable behaviour.

### Unverified claims
- The external review's "35 passes / 0 failures" from `test_data_status.js` has **not** been reproduced here.
- All Priority 1–6 behaviour remains unverified by execution in this environment.
- No visual/browser verification of any kind; no claim about rendering, layout or responsiveness.
- `tests/test_stage1b_suite.py` copies event logic into Python and is not production JS verification. `tests/check_js_syntax.py` is a bracket-balance heuristic only. Neither was run.
- Harness correctness (DOM/Chart/Date mocks, `vm` global override of `Date`) is untested until first execution; the suite's first section aborts with exit 2 if the harness misbehaves.
- Pre-existing minor note: `test_data_status.js` destructures `sharedEventState` from the VM sandbox, where it is `undefined` (top-level `const`); it is not used there.
- The baseline convention (last observation strictly before the date-only archive date) is provisional; see PROJECT_CONTEXT.md.

### Recommended next implementation task (one)
Install or locate Node.js 18+, run `node --check app.js`, `node tests/test_data_status.js` and `node tests/test_event_analysis.js`, fix any harness failures (exit code 2) first, then record exact pass/fail totals here and triage the failing `[D1]`–`[D8]` regressions as a separate, bounded repair task.

### Rerun commands (project root)
```
node --check app.js
node tests/test_data_status.js
node tests/test_event_analysis.js
```

---

## Node Execution Pass - 2026-09-30

Task: execute the JS tests now that Node is installed, correct harness defects only with rationale, triage D1-D8 by evidence. No application repair, no feature work.

### Environment
- Node: `C:\Program Files\nodejs\node.exe`, **v24.21.0** (also resolved on PATH in the shell). Project root confirmed: `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main` (contains `app.js`, `index.html`, `tests/test_event_analysis.js`). No AGENTS.md / .cursor rules present.
- Backup of files edited in this pass: `archive/pre_node_execution_20260930_165323/` (PROJECT_CONTEXT.md, STAGE1B_STATUS.md, tests/test_event_analysis.js as they were before this pass).

### Commands and exit codes (run from project root)
| # | Command | Exit | Result reported by the suite |
|---|---|---|---|
| 1 | `node --check app.js` | 0 | no output |
| 2 | `node --check tests/test_event_analysis.js` | 0 | no output (also 0 after harness edits) |
| 3 | `node tests/test_data_status.js` | 0 | `Results: 35 passed, 0 failed` (reproduces the external review's 35/0) |
| 4a | `node tests/test_event_analysis.js` (original file) | 1 | `Results: 372 passed, 12 failed` (one section threw, see harness change 1) |
| 4b | `node tests/test_event_analysis.js` (after harness changes) | 1 | `Results: 385 passed, 19 failed`; repeated twice with identical totals (deterministic) |

The harness-sanity section (DOM, pinned Date, Chart capture, app boot, calendar literals) passed in every run, so the harness did not exit with code 2. All 19 remaining failures are tagged [D1]-[D8]; there are no untagged failures. `KUTUN_EVIDENCE=1 node tests/test_event_analysis.js` prints the actual values behind each tagged assertion.

### Harness changes and rationale (no assertion weakened, no expected value changed)
1. **Timer errors no longer abort the test run.** `app.flush()` used to let an exception from a deferred callback propagate, which aborted the whole section and hid the later scenarios. A browser runs each timer callback independently, so `flush()` now runs every queued callback, records exceptions (`takeTimerErrors()`), and `main()` fails the section on any unclaimed deferred exception. The application code still runs unmodified.
2. **Section 9b split into four independent sections** (9b-i null endpoint, 9b-ii Infinity, 9b-iii zero baseline, 9b-iv sector null). Reason: the thrown error in the first scenario prevented the other three from executing at all. Assertions are unchanged except: (a) in the null-endpoint scenario, row accessors are guarded so a blank panel fails an explicit assertion instead of raising a secondary TypeError; (b) the "no -100.00%" check now also requires the panel to have rendered, so a blank panel cannot pass it vacuously; (c) new assertions were added for the uncaught exception and the skipped sector refresh (tagged D2).
3. **`evidence()` helper** (env-gated output only) to record actual values. No behavioural effect.

### D1-D8 classification (all by execution against unmodified `app.js`)
| ID | Class | Smallest reproduction | Expected | Actual | Production function |
|---|---|---|---|---|---|
| D1 | **Reproduced application defect** | (a) Slicer: prices `[1,2,Infinity,4,5]`, dates 2020-01-01..07, event 2020-01-06, 1W. (b) UI: Gold `prices[2]=Infinity`, event 2015-01-05. | Non-finite price rejected (`noData` with reason) / shown as N/A | (a) `noData=false`, baselinePrice `Infinity` (same for `-Infinity`; `NaN` and `null` ARE rejected). (b) T+1 cell `+Infinity%`, tooltip `@ $Infinity`, master-chart value `Infinity` | `sliceByEventHorizon` (baseline guard uses `isNaN`), `calculateImpactMetrics.getReturnAtOffset`, `updateMasterChart` |
| D2 | **Reproduced application defect (different manifestation than predicted)** | Gold `prices[23]=null` (1M endpoint for event 2015-01-05), default horizon 1M | Endpoint shown as unavailable; panel and sector backtest still render | Deferred callback throws `TypeError: Cannot read properties of null (reading 'toFixed')` at `renderBox` (`app.js:1798`, `data.endPrice.toFixed`). The impact panel was already cleared, so it is left **blank (length 0)**, and `calculateSectorBacktest` (same callback) is never run. The null endpoint was ranked as a -100% horizon return (`horizonPct = (null - base)/base*100`, L1759) which is how it reached `renderBox` as worst performer. The -100% itself was not observed on screen; only the crash was. | `calculateImpactMetrics` (L1759 coercion, L1798 render) |
| D3 | **Reproduced application defect** | 15-obs series, event 2015-01-05, horizon 1M (13 post-baseline obs); and event dated 2030-01-01 (after the data) | No numeric "1M RETURN" for an incomplete / zero-forward horizon | Boxes read `1M RETURN: +25.49%` (WTI) / `+12.87%` (Gold) though state says `isComplete=false` ("history ends after 13 obs"); beyond-data event reads `1M RETURN: +0.00%` for both. The endpoint date is printed in the box and the audit header says Incomplete, but the headline figure is labelled as the full horizon. T+n table correctly shows N/A. | `calculateImpactMetrics` `renderBox` |
| D4 | **Reproduced application defect** | Sector XLK `y=null` at T+1 after baseline, event 2015-01-05 | `1D: N/A` | `1D: -100.00%` (other columns correct: 1W 9.80%, 1M 43.14%, 1Y N/A) | `calculateSectorBacktest` (no null guard; `null - pBase`) |
| D5 | **Reproduced application defect** (input-validation; collectors currently write sorted data, so latent) | dates `['2020-01-03','2020-01-01','2020-01-02','2020-01-06','2020-01-07']`, prices `[103,101,102,106,107]`, event 2020-01-06 | `noData` or baseline 2020-01-03 @ 103 | `noData=false`, baseline **2020-01-02 @ 102**, window returned in unsorted order | `sliceByEventHorizon` |
| D6 | **Reproduced application defect** (latent) | 8 weekday labels from 2020-01-01, only 6 prices, event 2020-01-03, 1W | `noData` or aligned arrays | 7 labels vs 6 prices, `endDate=2020-01-09` but last price (6) belongs to 2020-01-08; `horizonComplete=true` | `sliceByEventHorizon` (endpoint price/date consumers: `calculateImpactMetrics`) |
| D7 | **Reproduced application defect**; the completeness criterion for a fix is an **unresolved methodology question** | 130 weekdays from 2020-01-01 (last obs 2020-06-30), event 2020-03-10, YTD | Incomplete (year not covered) | `horizonComplete=true`, `endDate=2020-06-30`, no reason. Completeness is inferred from "a later observation exists in the year", not from coverage of the year. | `sliceByEventHorizon` YTD branch |
| D8 | **Reproduced application defect** (50 ms race; no `clearTimeout` exists in `app.js`) | Select an event, then `resetToToday()` before the deferred callback fires, then run the callback | Snapshot state keeps the snapshot placeholder and trailing-returns panel | Impact panel shows the event's TOP/WORST boxes and the sector panel shows `RETROSPECTIVE PRICE IMPACT ... 2015-01-05` while `sharedEventState.active=false` | `handleEventSelection` (`setTimeout` L1510) vs `resetToToday`; `calculateImpactMetrics` re-resolves the event by date |

Why these are not harness artefacts: D1(a), D5, D6, D7 were also reproduced by a separate 20-line probe that loads the unmodified `app.js` with no DOM at all and calls `sliceByEventHorizon` directly (identical outputs). D2's stack trace points into production lines; D4/D1(b) outputs are production-generated HTML strings; D8's mechanism is a timer that `app.js` never cancels. Every other section (shared selection, horizon preservation, Latest Snapshot reset, horizon buttons/charts, pre-event context, exact 1D/1W/1M/1Y/5Y values, weekends, multi-series alignment, recovery, zero baseline exclusion) passed with exact-value assertions.

### Additional findings and methodology issues
- **Baseline discrepancy (UNRESOLVED METHODOLOGY QUESTION, not changed):** code comments and UI text say the baseline is the "last valid close strictly before the event", but `sliceByEventHorizon` picks the last *dated observation* before the event and, if its price is null/NaN/invalid, returns `noData` ("has invalid or missing price") instead of searching earlier. A currently passing test pins this behaviour; that does not establish it is correct. Either the wording or the behaviour should change, by decision. `calculateSectorBacktest` re-implements its own baseline loop (skips silently on null) and does not use the slicer, so the two can disagree.
- **Date-only convention:** baseline = last observation strictly before the archive date. Events after the close (e.g. 2011-08-05 20:00 EDT) are therefore measured from a baseline that excludes the affected session. `macro_events.json` carries `canonical_date`, `first_market_session`, `local_time`, `timezone` but `app.js` uses only `date` and `date_status`. Still provisional.
- **Observations are not verified sessions:** T+1/T+5/T+22/T+252 and horizon lengths are array-offset counts. Real data has gaps: Platinum has 19 gaps >5 days (worst 63 days, 2006-07-27 to 2006-09-28) and only 115 observations in 2008 versus 253 for Gold/WTI. Offsets on such series are not trading-day horizons, and "complete" only means the array is long enough.
- **Latent null exposure:** current `commodities_data.json` has no null prices (zero null prices across all 14 series, checked read-only), so D2/D1 are latent on today's data but would surface after a bad collection.
- `test_data_status.js` destructures `sharedEventState` from the sandbox where it is `undefined` (top-level `const`); unused there, harmless.

### Protected-file checksums (before vs after this pass): IDENTICAL, 11/11
Same values as listed in the previous checkpoint (`equity_data.json` 58D7C347...1319, `commodities_data.json` ACA04DCD...157B, `sector_historical.json` E9649245...0247, `live_news.json` 11170E84...5826, `macro_events.json` 3FE05932...5CC1, `equity_data_meta.json` DDB6EADB...0104, `financial_data.csv` 2A64EDF5...F273, `aapl_income_stmt.csv` 1E9AB02D...3E19, `aapl_balance_sheet.csv` A045B19A...0EC2, `app.js` 6AA8245D...54D3, `index.html` D408FE13...9E33). `app.js` and `index.html` were not modified.

### Still unverified
- Any real-browser behaviour: rendering, layout, Chart.js behaviour, real event timing/click handling. The VM tests use mocks and are not browser verification.
- Undefined (as opposed to null) endpoints, and other Infinity placements (endpoint, horizon box ordering), were not separately exercised.
- `tests/test_stage1b_suite.py` (Python copy of the logic) and `tests/check_js_syntax.py` were not run and are not evidence for production JS.

### Recommended next repair checkpoint (one)
A bounded "numeric-validity and deferred-render guard" repair in `app.js`: introduce one finite-price validity check used by `sliceByEventHorizon`, `getReturnAtOffset`, `updateMasterChart`, `calculateImpactMetrics` (endpoint/horizon return, incl. the `renderBox` crash) and `calculateSectorBacktest`; mark incomplete/zero-forward horizons as unavailable in the winner/loser boxes; and cancel or guard the deferred impact/sector callback on `resetToToday`. Re-run `node tests/test_event_analysis.js` until D1, D2, D3, D4, D8 pass without editing assertions. Defer D5/D6 (input validation), D7 (needs a completeness-criterion decision) and the baseline-wording question to separate decisions.

### Rerun commands (project root)
```
node --check app.js
node --check tests/test_event_analysis.js
node tests/test_data_status.js
node tests/test_event_analysis.js
```
---

## D1/D2/D3/D4/D8 Repair Checkpoint - 2026-09-30 (COMPLETED; Stage 1B still NOT complete)

Backup of the pre-repair `app.js`, `tests/test_event_analysis.js`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`: `archive\pre_d1_d4_d8_repair_20260930_171749\`.
Starting point reproduced before editing: `node --check app.js` 0; `test_data_status.js` 35/0; `test_event_analysis.js` 385 passed / 19 failed (no discrepancy with the previous pass).

### Commands after the repair (Node v24.21.0, `C:\Program Files\nodejs\node.exe`)

| # | Command | Exit | Result |
|---|---------|------|--------|
| 1 | `node --check app.js` | 0 | syntax OK |
| 2 | `node --check tests/test_event_analysis.js` | 0 | syntax OK |
| 3 | `node tests/test_data_status.js` | 0 | `Results: 35 passed, 0 failed` |
| 4 | `node tests/test_event_analysis.js` | 1 | `Results: 536 passed, 4 failed` |

The 4 remaining failures are all deferred and unchanged: `[D5]` unsorted dates (2 assertions), `[D6]` labels/prices length mismatch (1), `[D7]` YTD truncated-year completeness (1). All existing D1, D2, D3, D4 and D8 assertions pass; none were edited. 136 assertions were added (404 -> 540 total); run against the pre-repair `app.js` copy the suite shows 79 failures (the 19 old plus new regression assertions), so the new tests do discriminate.

### What changed in `app.js` (intentional)
- **D1** `isValidPrice(v)` (`typeof number && Number.isFinite`; no coercion) and `computePriceReturn(base, end)` (explicit baseline-invalid / zero-baseline / endpoint-invalid results, never a non-finite percentage). Used by `sliceByEventHorizon` (baseline guard now rejects +/-Infinity), the event branch of `updateMasterChart` (invalid points become gaps; zero/invalid baseline excludes the series), the event-mode barometer (invalid points plotted as gaps), `calculateImpactMetrics` and `calculateSectorBacktest`. `formatPct` returns N/A for any non-finite value.
- **D2** `calculateImpactMetrics` no longer calls `.toFixed` on an invalid endpoint. The affected cell says `N/A` with a tooltip reason, the instrument stays in the table, other instruments and the sector panel still render. No try/catch was added.
- **D3** Per instrument status: `ok` (requested horizon completed, valid prices), `incomplete` (some forward history), `noforward` (no observation after baseline), `invalid` (endpoint unusable). Only `ok` instruments are ranked. Winner/loser cards show `N/A` / "<H> return unavailable" plus a reason when fewer than 1 (winner) or 2 (loser) instruments qualify. A new last table column (`<H> HORIZON`) shows the completed return, `INCOMPLETE (n/N obs to DATE)`, `NO FORWARD DATA` or `N/A (reason)`; an amber note below the event header states "Ranking covers X of Y instruments...", names not-ranked instruments and series excluded for lack of a usable baseline, and for YTD says completeness is not verified. Existing containers reused.
- **D4** `calculateSectorBacktest` (sector and Gold/WTI rows): invalid baseline -> every horizon of that row is N/A (row kept); invalid endpoint -> only that horizon is N/A. Baseline selection and offsets unchanged.
- **D8** `cancelPendingEventRender()` bumps a generation counter and `clearTimeout`s the stored timer; called from `resetToToday` and `handleEventSelection`. The deferred callback also checks its own generation and `sharedEventState.active`, so it is safe even if cancellation fails (tested with `clearTimeout` disabled in the harness).

### Harness changes (tests/test_event_analysis.js)
`setTimeout` returns unique ids and `clearTimeout` really removes the queued callback (previously a no-op); option `ignoreClearTimeout` simulates cancellation failure; `pendingTimers()` accessor. New sections 14a-14d: undefined endpoint; null/undefined/NaN/+-Infinity/numeric-string at endpoint and at baseline (panel, master chart, barometer, sector and commodity backtest); mixed/none-eligible rankings, incomplete, no-forward, horizon switch; rapid A->Snapshot, A->B, repeated selections, dropdown path, in both cancel+guard and guard-only modes. Logic is exercised through the production handlers; nothing is re-implemented.

### Protected-file SHA-256 (before -> after)
Nine datasets and `index.html`: all UNCHANGED (equity_data.json `58D7C347...1319`, commodities_data.json `ACA04DCD...157B`, sector_historical.json `E9649245...0247`, live_news.json `11170E84...5826`, macro_events.json `3FE05932...5CC1`, equity_data_meta.json `DDB6EADB...0104`, financial_data.csv `2A64EDF5...F273`, aapl_income_stmt.csv `1E9AB02D...3E19`, aapl_balance_sheet.csv `A045B19A...0EC2`, index.html `D408FE13...9E33`).
`app.js` (INTENTIONAL change): `6AA8245D464B82B7FF44A2F70F2A360E296BB0D0E0995CAE051E0D5DC5FD54D3` -> `098EC6767DC3352BC58DA7CDADE143E692F51FA0030B7E47B1025CF011D69A7B`.
`tests/test_event_analysis.js`: `1343F4BB...8F8C` -> `4AA5F4204B98FA49F61109246585569493AF2B0CBE693CB954CDED791D936159`.

### Browser verification (existing server http://127.0.0.1:8000, Cursor browser tab, no server started/stopped, no data modified)
Performed (DOM interaction through the page's own buttons/dropdown; interaction-time errors captured via `window.onerror`/`console.error` hooks, 0 captured): 2008-09-15 Lehman event at 1M/1Y/5Y renders complete returns with winner/loser; 2026-02-28 US-Israel event at 5Y shows Status Incomplete, `INCOMPLETE (137/1260 obs to 2026-09-15)` per instrument, both cards `N/A` and a "Ranking unavailable" note; same event at 1M ranks 13 of 14 (Lumber has no forward data); Event 3 then Latest Snapshot, Event 3 then Event 6, five rapid clicks then Latest Snapshot, and rapid dropdown changes all ended in the state of the last action (active flags, dropdown, both panels, timeframe buttons consistent). Not captured: page-load-time console output, pixel-level layout review beyond one screenshot (the card title was clipped at 75 px width with the word UNAVAILABLE, so it was changed to `N/A`).

### Findings not repaired (still outstanding)
- **D5** unsorted dates, **D6** mismatched labels/prices lengths, **D7** event-year-end (YTD) completeness (observation count is not a verified session count). Platinum in the live Lehman view still shows a 1M window of 2008-07-29 -> 2008-10-28 because of data gaps (observation offsets, not calendar sessions).
- Baseline search-back: a series with a stale last observation is still used as baseline without any age limit. Live example: Lumber ends 2023-04-10, so for the 2026-02-28 event it shows baseline $380.60 and is classed NO FORWARD DATA (correctly not ranked, but the base price is 3 years stale). Wording "last valid close" vs no search past an invalid nearest price is unchanged.
- **Negative baseline convention is unresolved**: negative raw prices are not banned; `(end - base)/base` is used as-is, so a negative baseline gives a sign-inverted percentage. A return methodology for negative prices has not been chosen.
- The same null->-100% / non-finite pattern exists in snapshot-mode `calculateSectorSnapshot` and `toPercentChange`; intentionally not touched (out of this checkpoint's scope).
- `canonical_date`, `first_market_session`, `local_time`, `timezone` still unused; exchange calendars / missing-session detection; collector/data-refresh issues; any forecasting/research/portfolio features.

### Recommended next checkpoint
D5/D6/D7 together as one data-integrity pass on `sliceByEventHorizon` (sort/validate input, reject length mismatch, real year-end completeness), decided together with the baseline search-back/staleness rule since they share the same function and tests.
---

## D5/D6/D7 Event-Window Integrity Checkpoint - 2026-09-30 (COMPLETED; Stage 1B still NOT complete)

Backup of pre-edit `app.js`, `tests/test_event_analysis.js`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`: `archive\pre_d5_d7_integrity_20260930_173523\`.
Starting point reproduced before editing: `node --check app.js` 0; `node --check tests/test_event_analysis.js` 0; `test_data_status.js` 35/0 (exit 0); `test_event_analysis.js` 536 passed / 4 failed (exit 1; D5 x2, D6, D7). Matches the previous report; nothing differed.

### Commands after the change (Node v24.21.0, `C:\Program Files\nodejs\node.exe`)

| # | Command | Exit | Result |
|---|---------|------|--------|
| 1 | `node --check app.js` | 0 | syntax OK |
| 2 | `node --check tests/test_event_analysis.js` | 0 | syntax OK |
| 3 | `node tests/test_data_status.js` | 0 | `Results: 35 passed, 0 failed` |
| 4 | `node tests/test_event_analysis.js` | 0 | `Results: 657 passed, 0 failed` |

No failures remain in the suite. That does NOT mean Stage 1B is complete (see limitations). Run against the pre-change `app.js` copy, the current test file shows 89 failures, so the new assertions do discriminate.

### Implemented in `app.js` (intentional change)
- **Series integrity (D5/D6):** `buildEventSeriesView` pairs date+price before a stable date sort, validates real calendar dates (timezone-independent day numbers), and never mutates sources. Unequal lengths, invalid or duplicate dates -> series unavailable with a reason (other series still render). Invalid prices stay as null gaps with their dates and keep counting toward offsets.
- **Baseline:** `selectEventBaseline` = latest finite price strictly before the event date, searching past invalid records, `MAX_EVENT_BASELINE_AGE_DAYS = 7` (exactly 7 allowed). Too old -> unavailable, candidate date/age shown, never used. Exposed as baseline date, age and records searched past (BASE tooltip, panel header, master subtitle). One implementation feeds `sliceByEventHorizon` (charts, barometer, impact panel/audit table) and `eventBacktestSeries` (sector and Gold/WTI event returns).
- **Positive-baseline rule:** `computePriceReturn` needs a strictly positive baseline. Zero/negative finite baselines are selected (no search further back), percentage returns unavailable, instrument excluded from percentage charts/rankings with a stated reason; the raw-price barometer keeps them. Negative endpoints with a positive baseline are valid (formatted `-$x.xx`).
- **Event-year end (D7):** in event mode the YTD controls read "Event-year end" (both tabs, reverts on Latest Snapshot); the window plots only records up to Dec 31 of the event year. Coverage `covered` / `unverified` (series ends within 7 days before Dec 31) / `incomplete`; endpoint = final record on/before Dec 31, needs a valid price within 7 days of the boundary, never substituted. Coverage and endpoint validity are separate. Only covered + valid results are ranked; rows show actual end dates and reasons (`INCOMPLETE (data ends ...)`, `YEAR-END UNVERIFIED (data ends ...)`, `N/A (reason)`).
- **Also:** MAX with zero forward observations is now `no forward data` (before it was "complete" with +0.00%). The audit table's last column now also shows baseline -> endpoint dates for completed rows. The footnote states that horizons are fixed observation counts over the records present (not verified calendar periods) and that the 7-day rule is a provisional threshold that does not verify exchange sessions.

### Test expectation changes (each pinned a convention replaced by this checkpoint; marked `CHANGED` in the test file)
| Section | Old expectation | New expectation | Authority |
|---|---|---|---|
| 4 | YTD barometer title `(YTD)`, panel `Horizon: <strong>YTD</strong>` | `Event-year end` for YTD (other horizons unchanged) | Requirement D (label) |
| 7 | 1 Jan event, data to 2020-01-02: `horizonComplete` true | false, coverage `incomplete` | Requirement D (boundary coverage) |
| 8 | event 2023-10-20 (10 days after data end) gives baseline = last obs | event moved to 2023-10-13 (same assertions); the 10-day case asserted as too-old noData | Requirement B (7-day limit) |
| 9 | null/NaN/undefined/string/Infinity/-Infinity nearest baseline -> noData, "does not borrow an earlier close" | earlier finite price is the baseline (age 4, 1 searched past); all-invalid or too-old still noData | Requirement B |
| 11, 14c | "Beyond Data" event dated 2030-01-01 | 2015-01-23 (2 days after data) so the zero-forward-observations case still has a baseline | Requirement B |
| 14b | baseline-variant: Gold excluded; sector invalid baseline -> all N/A | earlier baseline (2015-01-01 @ 100) used; sector 1W/1M from it; all-N/A asserted only when no usable baseline exists | Requirement B |
No assertion was loosened to hide a failure; the previously failing D5 (x2), D6, D7 assertions pass unmodified. About 117 net assertions were added (sections 15a-15f).

### Protected-file SHA-256 (before -> after)
Nine datasets and `index.html` UNCHANGED: equity_data.json `58D7C347...1319`, commodities_data.json `ACA04DCD...157B`, sector_historical.json `E9649245...0247`, live_news.json `11170E84...5826`, macro_events.json `3FE05932...5CC1`, equity_data_meta.json `DDB6EADB...0104`, financial_data.csv `2A64EDF5...F273`, aapl_income_stmt.csv `1E9AB02D...3E19`, aapl_balance_sheet.csv `A045B19A...0EC2`, index.html `D408FE13...9E33`.
`app.js` (INTENTIONAL): `098EC6767DC3352BC58DA7CDADE143E692F51FA0030B7E47B1025CF011D69A7B` -> `D91D1C21931AC77A04963D86656DBAB5044EC25185293EC55855C01812F289BB`.
`tests/test_event_analysis.js`: `4AA5F420...6159` -> `24CCBAE01E9EF308E99D64C4F6892FAE727F468BD25E91C3683C4BAFD6D0DCDF`.

### Browser verification (existing server 127.0.0.1:8000, Cursor browser tab; no server start/stop, no data change)
Performed: page-load console capture (0 errors) through a same-origin hidden copy of `index.html` with error hooks installed before the app scripts, plus all five datasets `loaded`; 2008-09-15 Lehman at 1M (chart baseline markers 2008-09-12 equal the table/subtitle; Platinum now excluded: latest usable price 2008-07-29 is 48 days before the event); 2026-02-28 event (Lumber excluded: 2023-04-10 is 1055 days before the event); event-year end on 2026-02-28 (all instruments INCOMPLETE, data ends 2026-09-15, cards N/A, YTD buttons relabelled), 2023-10-07 (covered via 2024 records, plotted to 2023-12-29, ranked), 2024-08-05 and 2020-02-20 (ends 2024-12-31 / 2020-12-31); COVID 3M shows the real WTI negative price (-37.63 on 2020-04-20) as a valid -170.6% point from a positive baseline; Event A -> Latest Snapshot, A -> B, five rapid clicks -> Latest Snapshot, shared horizon across events and tabs, Latest Snapshot restoring the YTD label: all ended in the last action's state; 0 interaction-time errors. One screenshot confirmed the relabelled button and cards fit the layout.
Not verified: pixel-level review of every panel/viewport, other browsers, real user clicks (DOM `click()` was used), long-duration behaviour.

### Remaining limitations (not repaired or decided here)
- Observation counts are not sessions: Platinum/Palladium have gaps up to 63-64 days, so e.g. Palladium's Lehman 1M window ends 2008-10-30 (dates are shown, but the horizon is not a verified month). No exchange calendar / missing-session detection.
- The 7-day baseline and year-end tolerances are provisional calendar-day thresholds, not evidence of sessions; Dec 31 "covered" never proves that every session exists.
- Instruments can have different baseline dates; the panel and subtitle say so, but cross-instrument comparisons are then not same-day.
- One invalid or duplicate date makes the whole series unavailable (no per-record repair). Invalid pre-event records between the chosen baseline and the event count as forward observations in the offset arithmetic.
- Sector history ends 2026-03-13, so recent events have N/A 1M/1Y sector returns (data issue, collectors untouched).
- Date-only event interpretation remains; `canonical_date`, `first_market_session`, `local_time`, `timezone` are unused. After-close events are still measured from the prior close.
- Snapshot-mode calculations (`calculateSectorSnapshot`, `toPercentChange`, rolling windows) were not changed and still treat null as -100% in places; negative-price handling there is undecided.
- `tests/test_stage1b_suite.py` (Python re-implementation) was not updated and is not production verification.
- Deferred: collectors/data refresh, Git setup, exchange-calendar integration, intraday event timing, true drawdown, research/portfolio features.

### Recommended next checkpoint
Snapshot-mode null/negative-price handling (`calculateSectorSnapshot`, `toPercentChange`) reusing `isValidPrice`/`computePriceReturn`, with its own tests, then a decision on exchange-calendar/missing-session evidence.

## Snapshot-Calculation Repair Checkpoint - 2026-09-30 (COMPLETED; Stage 1B still NOT complete)

Backup of pre-edit `app.js`, `tests/test_event_analysis.js`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`: `archive\pre_snapshot_calc_20260930_175640\`.
Baseline reproduced before editing (matched the previous handoff): both `--check` runs exit 0; `test_data_status.js` 35/0; `test_event_analysis.js` 657/0.

### Commands after the change (Node v24.21.0)
| # | Command | Exit | Result |
|---|---------|------|--------|
| 1 | `node --check app.js` | 0 | syntax OK |
| 2 | `node --check tests/test_event_analysis.js` | 0 | syntax OK |
| 3 | `node tests/test_data_status.js` | 0 | `Results: 35 passed, 0 failed` |
| 4 | `node tests/test_event_analysis.js` | 0 | `Results: 794 passed, 0 failed` (657 existing, unchanged + 137 new) |

No separate snapshot test file: the new sections 16a-16f reuse the existing production-loading harness in `tests/test_event_analysis.js`. Against the pre-change `app.js` the new tests give 735 passed / 21 failed (several sections abort early on the old code), so they discriminate. The rolling-control section (16e) passes on both, as intended (it guards unchanged behaviour).
**Expectation changes: none.** No existing assertion was edited or weakened; no existing test pinned the defective snapshot behaviour.

### Defects found and repaired (app.js, intentional change)
| Path | Defect | Repair |
|---|---|---|
| `calculateSectorSnapshot` sector rows | null latest/baseline gave -100% or NaN; NaN/Infinity/numeric strings accepted; negative baseline divided by; `data[last].y` threw on a null record and dropped the whole panel | New `snapshotTrailingCells(values)` uses `computePriceReturn(old, latest)`; records read without coercion; malformed record/series gives N/A for that row only; N/A cells carry a reason tooltip |
| `calculateSectorSnapshot` Gold / WTI rows | same `calc` formula | same helper |
| `toPercentChange` (snapshot master chart) | zero baseline silently skipped to the next price; negative baseline inverted signs; unusable series flattened to 0%; NaN/Infinity/strings leaked | New `computeSnapshotPercentSeries` (baseline = first valid price; must be > 0; invalid points null); `toPercentChange` is now a wrapper returning it all-null when unavailable |
| Snapshot master chart | unusable series looked like data; malformed series (prices missing / length mismatch) threw in `sliceByTimeframe` | Legend `Name (N/A: reason)` with no points; explicit chart message when every selected series is unavailable; malformed series unavailable individually |
| Tooltips (snapshot master, event master, barometer) | `raw.toFixed` on non-numbers; negative price shown as `$-10.00`; `ctx.parsed.y.toFixed` on gaps | `isValidPrice` guards and `fmtUsd` (`-$10.00`); display only, event calculations untouched |
| Snapshot barometer | raw `sliced.prices` (NaN/strings) sent to the chart; missing/mismatched prices threw | Invalid values become gaps (same rule as event mode); explicit message for unpaired series |
| `buildSectorStatus` (boot) | a null sector record threw `Cannot read properties of null (reading 'x')` and aborted initialisation of every panel | null-safe record read (one-line guard) |

Event baseline selection, the 7-day rule, horizon offsets, year-end coverage and event metadata were not touched.

### New tests (sections 16a-16f)
16a production `toPercentChange`/`computeSnapshotPercentSeries` (null/undefined/NaN/+-Infinity/numeric-string baseline and endpoint, zero, negative, unchanged = real 0, negative endpoint with positive baseline, all-invalid, empty, no NaN in output); 16b boot/Latest Snapshot sector and Gold/WTI rows with eleven deliberately different bad/valid sectors (one bad sector never blocks the others; exact values for valid rows); 16c snapshot master chart (gaps, first-valid baseline, zero/negative baselines, unchanged = 0, negative endpoint tooltip, malformed series, all-unavailable message and recovery); 16d snapshot barometer and its tooltip; 16e rolling controls 1W/1M/3M/6M/YTD/1Y still show the matching windows; 16f event -> Latest Snapshot (incl. rapid A,B,C -> snapshot, interleaved clicks, repeated snapshot clicks, dropdown route): panels identical to the boot snapshot, no stale event panel, subtitle hidden, buttons and YTD label restored, no pending timers, no deferred exceptions.

### Protected-file SHA-256 (before -> after): all UNCHANGED
equity_data.json `58D7C347...1319`, commodities_data.json `ACA04DCD...157B`, sector_historical.json `E9649245...0247`, live_news.json `11170E84...5826`, macro_events.json `3FE05932...5CC1`, equity_data_meta.json `DDB6EADB...0104`, financial_data.csv `2A64EDF5...F273`, aapl_income_stmt.csv `1E9AB02D...3E19`, aapl_balance_sheet.csv `A045B19A...0EC2`, index.html `D408FE13...9E33`.
Intentionally changed: `app.js` `D91D1C21931AC77A04963D86656DBAB5044EC25185293EC55855C01812F289BB` -> `2E352A99ACF627FDC0C48C80AB845B273D1C994D377ABCF527E9FF938BEDC9BF`; `tests/test_event_analysis.js` `24CCBAE0...DCDF` -> `98EAD70A1172BEC1AE7868A35695B0613648FE3B7B203B7402627815EBA310DC`; `PROJECT_CONTEXT.md` `D3055A28...E8D8` -> `8CB093DF0E49E2B9D08DB9AF5E5D289978D5AAE00FC867C817376B246C349CCE`.

### Browser verification (existing server 127.0.0.1:8000; no server start/stop; no data files touched)
Performed: served `app.js` confirmed to be the new version; page load in an instrumented hidden copy, 0 errors, all five datasets `loaded`; real saved data: 11 sector rows + Gold + WTI show valid percentages, no bad tokens, master chart datasets finite; scripted in-memory fixtures (null, NaN, Infinity, numeric string, zero, negative, a null sector record injected into the page copy only): affected cells/rows showed N/A, valid rows unaffected, a zero-baseline Silver series showed `Silver (N/A: baseline price is zero)` while Gold/Copper/WTI plotted; event -> Latest Snapshot, rapid switching (3 events + snapshot in one tick), "last action wins" interleaving, rolling 1M/3M window sizes (11 vs 53 labels) and 5Y restore: panels returned to the snapshot state, no event table, subtitle hidden, YTD label restored; 0 captured errors throughout. One screenshot of the native page (Latest Snapshot active, sector panel populated).
Not claimed: the saved production datasets contain no invalid snapshot prices, so production data does not demonstrate the invalid-price fix; that is shown only by the synthetic fixtures (tests and scripted page fixtures). Not verified: pixel-level review of every panel/viewport, other browsers, real mouse input.

### Remaining limitations
- Sparse/short histories: trailing offsets are observation counts; Lumber-style sparse series give N/A or misleading windows; no calendar/missing-session checks.
- Snapshot series dates are not validated or re-sorted (only event mode does that): unsorted, duplicated or unpaired dates in snapshot mode are not repaired (only missing prices / unequal lengths are flagged).
- If the latest observation is invalid the whole row is N/A; no search for an earlier valid latest price. Snapshot master baseline is the first VALID price in the window (earlier invalid records are skipped), so its date can differ between series; the date is not shown in the legend.
- `spanGaps: true` in snapshot mode bridges invalid points visually.
- Rolling-window cutoffs depend on machine time zone by up to one day (local-midnight cutoff vs UTC-midnight labels); pre-existing, unchanged, pinned by tolerant tests.
- Collector failure handling untouched (sector history ends 2026-03-13, flagged stale in the Data Status panel; news/equity freshness likewise); Latest Snapshot still describes whatever the static files contain.
- Event timestamps, canonical dates, after-close handling, exchange calendars unchanged.
- `tests/test_stage1b_suite.py` not updated.

### Recommended next checkpoint
Snapshot-series date integrity (reuse `buildEventSeriesView`-style pairing/sort/duplicate detection for Latest Snapshot slices) plus showing the snapshot baseline date and sparse-history warnings, with its own tests; then decide on exchange-calendar evidence.

## Snapshot Date-and-Gap Integrity Checkpoint - 2026-09-30 (COMPLETE)

Backup: `archive\pre_snapshot_dates_gaps_20260930_181529\` (app.js, tests, docs before edits).

**Baseline reproduced before editing:** `node --check app.js` 0; `node --check tests/test_event_analysis.js` 0; data-status 35/0 (exit 0); event/snapshot 794/0 (exit 0); datasets and index.html hashes recorded.

**Final results:** `node --check app.js` exit 0; `node --check tests/test_event_analysis.js` exit 0; `node tests/test_data_status.js` exit 0, 35 passed / 0 failed; `node tests/test_event_analysis.js` exit 0, **925 passed / 0 failed** (794 existing + 131 new). Same 925/0 (exit 0) under TZ=UTC, America/Toronto, Pacific/Auckland, Asia/Kolkata. Against the pre-change app.js the new tests give 795 passed / 48 failed (they discriminate).

**Repairs (app.js only):**
- Snapshot series are validated (`buildEventSeriesView`: pair before sort, no source mutation, duplicate/invalid dates and unequal lengths rejected per series) before slicing, for master chart, barometer, sector rows and Gold/WTI rows. One bad series no longer blocks others.
- Master chart aligns each instrument by its own dates (union axis, per-instrument points, invalid price = explicit null point, absent date = no point); returns use the instrument's own window records; tooltips state instrument/date/value and "no observation" vs "invalid price".
- Per-series baseline date, last valid price date and unavailable reason are disclosed in compact context lines; different baselines are labelled as different starting dates. Zero/negative baselines stay unavailable (no search past them).
- `spanGaps:false` in snapshot charts (breaks at invalid points; isolated valid points still drawn); calendar-gap screen for >7 calendar days between consecutive observations (largest gap reported; not an exchange-session audit; nothing inferred or filled).
- Rolling windows now use today's UTC calendar date with explicit month/year arithmetic and month-end clamping; one clock per render; explicit empty-window state that never widens to full history. Pre-existing finding: both charts were already today-based, but cutoffs mixed local-midnight/ms arithmetic with UTC-midnight label parsing (machine-timezone dependent by one day), 1W used now - 7x24h, and each instrument evaluated its own `new Date()`. Reference policy is unchanged (today-based); the arithmetic is now timezone-stable. Event-mode horizons untouched.

**Changed test expectation (section 16e):** previously accepted either the cutoff date or the following weekday solely because of machine timezone. Replaced with one exact date per timeframe for the fixed clock 2019-12-25T12:00Z: 1W 2019-12-18, 1M 2019-11-25, 3M 2019-09-25, 6M 2019-06-25, YTD 2019-01-01, 1Y 2018-12-25 (plus exact barometer 3M and 16f 1M labels). Reason: the UTC-date cutoff (inclusive) is the documented convention. No other assertion was weakened.

**New tests 17a-17j:** production `sliceByTimeframe`; unsorted/bad series with unchanged sources; different calendars, per-series baselines and tooltips; zero/negative baselines; gaps, 7-day screen, barometer; boundary table incl. month ends/leap years; child-process timezone matrix; empty-window recovery; sector/commodity validated rows; event<->snapshot transitions and rapid switching.

**Protected files (SHA-256 before = after):** equity_data.json, commodities_data.json, sector_historical.json, live_news.json, macro_events.json, equity_data_meta.json, financial_data.csv, aapl_income_stmt.csv, aapl_balance_sheet.csv, index.html - all UNCHANGED. After hashes: app.js `4481C7E5...E6E2`, tests `A684C1AB...2B3A`.

**Browser checks performed (existing server, no production file modified):** scripted checks on an instrumented same-origin copy of the real page - 0 load/interaction errors; Gold/Platinum/Palladium/WTI/Lumber at 1M/3M/5Y with per-series baseline->last-valid disclosure; Lumber unavailable/single-point alongside valid series; 5Y different-starting-dates wording; MAX gap screen (Platinum 63 days 2006-07-27 -> 2006-09-28; Palladium 64 days 2007-09-26 -> 2007-11-29); 1W empty window with recovery at 3M; event -> snapshot and rapid switching. Visual review: one screenshot of the real page (FX & Commodities, 3M) showing the lines, the "Lumber (no data in period)" legend entry and the context lines. Not done: visual review of 1M/5Y/MAX, real-Chart.js tooltip hover, other tabs.

**Remaining limitations:**
- **KNOWN EVENT-OFFSET ISSUE (carried forward, unresolved):** invalid pre-event records between a searched-back baseline and the event may count toward "forward" offsets. Event methodology is NOT settled (date-only events, provisional 7-day thresholds, no timestamps/canonical dates, after-close handling).
- Observation-count horizons/trailing offsets are not verified calendar periods; no exchange calendar or missing-session detection; absent dates are bridged and only screened by the >7-day rule.
- Windows are today-UTC based, so stale series show empty windows (Lumber single 2023-04-10 record; sectors end 2026-03-13; commodities end 2026-09-15); MAX uses a 2005-01-01 floor; future-dated records are not clamped.
- One invalid/duplicate date makes the whole series unavailable (no per-record repair); `tests/test_stage1b_suite.py` not updated; mock-based tooltip checks are not a real-Chart.js hover test.

**Recommended next checkpoint (not implemented): data coverage and collector failure handling** - Lumber (single stale record), sparse metal histories (Platinum/Palladium gaps of 63-64 days), stale sector history, price-field provenance (which price each collector stores), collector failure handling and refresh status.

## Stage 2A Data Coverage, Chart-Evidence Reconciliation and Collector Safety Diagnosis - 2026-09-30 (PARTIALLY COMPLETE; diagnosis only)

**Stage 1 planned chart repairs are delivered; remaining integrity issues are tracked in DATA_COVERAGE_AUDIT.md and PROJECT_CONTEXT.md.**

Files created: `coverage_audit.py`, `tests/test_coverage_audit.py`, `DATA_COVERAGE_AUDIT.md`. Documents changed: `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md` (backup: `archive\pre_stage2a_coverage_20260930_211500\`). Not changed: datasets, collectors, `app.js`, `index.html`, event metadata.

Commands run and results: `py coverage_audit.py --as-of 2026-09-30 --annual Gold,Platinum,Palladium,Lumber` exit 0; `py tests/test_coverage_audit.py` 26 tests OK (exit 0); `node --check app.js` 0; `node --check tests/test_event_analysis.js` 0; `node tests/test_data_status.js` 35 passed / 0 failed (exit 0); `node tests/test_event_analysis.js` 925 passed / 0 failed (exit 0).

Executed findings: Platinum 19 gaps (largest 63 days, 2006-07-27 to 2006-09-28), Palladium 21 gaps (64 days, 2007-09-26 to 2007-11-29), absent dated records not invalid prices; Lumber one record 2023-04-10; sectors stale 201 days; XLRE/XLC leading flat runs; read-only backup comparison: Lumber 4,597 -> 1 record, Gold 1,389 shared dates with different prices, other instruments only extended. Code-reading findings (not executed): commodity/macro/equity collector failure paths.

Blocked or not done: browser inspection and real-hover tooltip check (**tooltip behaviour UNVERIFIED**; manual steps in DATA_COVERAGE_AUDIT.md 2c); yfinance/pandas version lookup; executed collector-failure probes; measuring the size of the Gold changes and Lumber's old 2023-04-10 price (follow-up query blocked by review). The first backup comparison ran successfully read-only.

Carried-forward open issues: event-offset issue (invalid pre-event records between a searched-back baseline and the event may count toward "forward" offsets; event methodology not settled); future-dated snapshot observations not excluded; MAX 2005-01-01 floor; date-only provisional event dates; gap screen is not an exchange-calendar audit; single-observation presentation; suspected mixed-date tooltip (unverified).

Recommended next checkpoint (not started): commodity collector safety (see DATA_COVERAGE_AUDIT.md section 6).

## Stage 2B Commodity Collector Failure Safety - 2026-09-30 (COMPLETE; offline-tested, no refresh)

Backup: `archive\pre_stage2b_collector_safety_20260930_214500\` (commodity_tracker.py, PROJECT_CONTEXT.md, STAGE1B_STATUS.md, DATA_COVERAGE_AUDIT.md). Changed: `commodity_tracker.py` (refactored), `tests/test_commodity_tracker.py` (new), `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`, `DATA_COVERAGE_AUDIT.md` (implementation note only). Not changed: `app.js`, `index.html`, datasets, other collectors, event metadata, existing backups. No provider request, no collector run against production, no production refresh, no Lumber restoration.

Baseline carried in: coverage-audit tests 26 OK; data-status 35/0; event/snapshot 925/0. The Stage 2A backup-to-current comparison was EXECUTED successfully (Lumber 4,597 -> 1 record; 1,389 Gold shared dates with different prices; other instruments only extended). Only its wider follow-up (size of the Gold changes) and the browser tooltip investigation remain unverified.

Code findings verified by re-reading the old collector (code reading, not executed failure tests): empty response wrote `{}`; failed instruments were skipped and their history lost; no shortened-history check; default `allow_nan`; non-atomic `open(..., 'w')`.

Implemented (rules in PROJECT_CONTEXT.md "Stage 2B"): import safety and injectable downloader/output/clock/writer; per-instrument validation (whole-response rejection vs counted row removal); history preservation (reject dropped dates / later start / earlier end; revisions disclosed, not merged silently); existing-dataset validation before any request (invalid file never overwritten, exit 3); strict-JSON temp-file + verify + `os.replace`; no write when nothing refreshed; hash-linked provenance sidecar `commodities_data_meta.json` and `--verify`; exit statuses 0-6.

Tests actually run (2026-09-30): `py tests/test_commodity_tracker.py` exit 0, 55 tests OK (all 16 requested scenario groups; pandas adapter test ran, pandas 3.0.1 installed); `py tests/test_coverage_audit.py` exit 0, 26 OK; `node --check app.js` exit 0; `node --check tests/test_event_analysis.js` exit 0; `node tests/test_data_status.js` exit 0, 35 passed / 0 failed; `node tests/test_event_analysis.js` exit 0, 925 passed / 0 failed. Mutation check in a temp copy: 12 deliberate rule breakages, all caught. NOT RUN: any real yfinance download or `yfinance_downloader` (by design).

Protected files (SHA-256 before = after): all nine datasets, `index.html`, `app.js`, `equity_engine.py`, `macro_engine.py`, `finance_tracker.py`, `repair_equity_data.py`, `coverage_audit.py`, existing test files - UNCHANGED. No stray `commodities_data_meta.json`, candidate or temp files in the project folder. After hashes: `commodity_tracker.py` `BDBBB60E...72CB`, `tests/test_commodity_tracker.py` `C4EA6A43...94F7`.

Limitations: real provider path untested; the conservative rule also blocks legitimate provider corrections that remove dates (no manual override yet); effective `auto_adjust` and price field depend on the installed yfinance (recorded as "library default" / per-symbol field); dataset and sidecar are not one transaction (stale sidecar detectable by `--verify`); sector (`macro_engine.py`) and equity collectors still have the weaknesses listed in DATA_COVERAGE_AUDIT.md.

Open Stage 1 and 2A methodology issues are unchanged and still open: event-offset issue (invalid pre-event records between a searched-back baseline and the event may count toward "forward" offsets; event methodology not settled); future-dated snapshot observations not excluded; MAX 2005-01-01 floor; date-only provisional event dates; gap screen is not an exchange-calendar audit; single-observation Lumber presentation; mixed-date tooltip (UNVERIFIED); sector back-fill (XLRE/XLC) and stale sector history; Gold revisions of unknown cause.

Next bounded step (not started): run the new collector against a scratch COPY of the dataset with an explicit provider-request approval, compare candidate versus production and the backup using the read-only comparison, then decide Lumber recovery and any production replacement. (Started in Stage 2C1 below.)

## Stage 2C1 Controlled Commodity Download and Candidate Comparison - 2026-09-30 (COMPLETE; staged only, nothing promoted)

Backup: `archive\pre_stage2c1_candidate_review_20260930_225500\` (commodity_tracker.py, tests/test_commodity_tracker.py, PROJECT_CONTEXT.md, STAGE1B_STATUS.md). Protected-file hashes recorded before work. Baseline re-verified at the start: commodity collector 55 tests OK, coverage audit 26 OK, data-status 35/0, event/snapshot 925/0.

Narrow collector change (explicit experiment settings; defaults unchanged): `download_options`, `--auto-adjust`, `--price-field`, `frame_to_responses(price_field=)`, `yfinance_downloader(auto_adjust=, price_field=)`; the sidecar records them. Commodity tests now 60 OK. New `stage2c_review.py` (staged collection + read-only comparison) with `tests/test_stage2c_review.py` (13 OK).

Boundaries: staged data only; production datasets and metadata, app.js, index.html and other collectors untouched; no Lumber restoration, no symbol substitution, no promotion. No frontend change is expected from staged data alone.

Provider request actually made: one batched yfinance download of the 14 configured symbols (2005-01-01 -> 2026-10-01, 1d, `auto_adjust=False`, field `Close`, no retries) at 2026-10-01T02:58:14Z. 13 symbols returned data; `LBS=F` returned only NaN ("possibly delisted"). Staging: `staging_stage2c1_20261001_025814\` (staged dataset + sidecar, `--verify` consistent; `download_evidence.json`; `comparison_report.json`; `comparison_tables.md`; `STAGE2C_CANDIDATE_REVIEW.md`).

Findings: 13 candidates = production + 11 dates (2026-09-16..2026-09-30), 0 revised, 0 dropped: accept. Lumber candidate: reject (no data; one-record series retained; production 380.6 vs backup 382.7 on 2023-04-10; CME documentation says LBS was delisted 2023-05-16 and replaced by the different product LBR - not requested or spliced). Gold: fresh response agrees with production, not with the backup; the 1,389 changed dates (2020-05-29..2026-03-13, median 7.0, max 53.4, none earlier) are reproduced; cause unknown.

Tests run: commodity collector 60 OK; coverage audit 26 OK; stage2c_review 13 OK; data-status 35/0; event/snapshot 925/0; both `node --check` exit 0. Production datasets and metadata, `app.js`, `index.html` and other collectors: SHA-256 before = after. Not run: browser verification, mutation campaign (not repeated).

Frontend change: none expected from staged data alone. Next recommended checkpoint was Stage 2C2 - backed-up promotion of the 13 accepted candidates only; Lumber and Gold-history decisions stay separate (Stage 2C2 below).

## Stage 2C2 Commodity Promotion and Terminal Verification - 2026-09-30 (COMPLETE; 13 series promoted, Lumber unchanged)

Backup: `archive\pre_stage2c2_commodity_promotion_20260930_230756\` (production `commodities_data.json` `ACA04DCD...157B`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`, `tests\test_commodity_tracker.py`, manifest; no production sidecar existed before). Record: `staging_stage2c1_20261001_025814\STAGE2C2_PROMOTION_RECORD.md` (paths, timestamps, per-instrument table, hashes, rollback, test and browser results).

Inputs verified before writing: staged dataset, sidecar and review present; staged `--verify` consistent; production hash equal to the Stage 2C1 baseline; for each of the 13 instruments 0 dates lost, 0 prices changed, exactly the 11 reviewed dates added (2026-09-16..2026-09-30); staged Lumber identical to production Lumber (2023-04-10, 380.6); strict JSON, unchanged schema, valid pairing. Promotion (2026-10-01T03:08:13Z): staged dataset then sidecar copied byte-for-byte through temp files and atomic replace; `--verify` consistent; production dataset `5C255BB2...DA3`, sidecar `1DE04958...3FFB`; no rollback needed; no temp files left. This is not a provider retrieval time (retrieval was 2026-10-01T02:58:14Z).

Tests/checks run: `py commodity_tracker.py --verify` exit 0; `py coverage_audit.py --as-of 2026-09-30` exit 0; `py tests/test_commodity_tracker.py` 60 OK after updating one fixture (it pinned the previous production hash and "no sidecar" - a fixture tied to the previous production state, not a regression; original backed up, assertions kept and extended); `py tests/test_coverage_audit.py` 26 OK; `py tests/test_stage2c_review.py` 13 OK; `node --check app.js` and `node --check tests/test_event_analysis.js` exit 0; `node tests/test_data_status.js` 35 passed / 0 failed; `node tests/test_event_analysis.js` 925 passed / 0 failed. Mutation campaign not rerun. No provider request. Other protected datasets, `app.js`, `index.html` and other collectors: SHA-256 before = after.

Browser (existing server, no restart; real clicks plus scripted page reads): commodity status `...2023-04-10-2026-09-30 (range)`; Gold/WTI Latest Snapshot end 2026-09-30 (values equal an independent recomputation); 1W/1M/3M windows end 2026-09-30; Fukushima and OPEC selection and horizon switching work; Event -> Latest Snapshot clears event state; Lumber still a single 2023-04-10 point, flagged older than 30 days, not shown as refreshed; sectors unchanged and still stale (2026-03-13); 0 errors observed after load (load-time console messages not capturable). Finding: `app.js` fetches datasets with the default HTTP cache, so the first fresh navigation still showed the old 2026-09-15 data (cached copy hash `ACA04DCD`); a cache-bypassing refresh fixed it. Frontend untouched.

Distinct states: PROMOTED = 13 reviewed series. UNCHANGED = Lumber (single record; disclosed failed download). UNRESOLVED = Gold backup revisions (cause unknown; production equals the fresh provider response). STILL OPEN = stale sector data, stale news, mixed-date tooltip (not exercised), event-offset/event-methodology issues, Lumber history/contract decision, optional frontend cache-busting. Stopped after this checkpoint; no further collector repair or recovery started.

## Stage 2D1 Isolated Sector Collector and Offline Validation - 2026-10-01 (COMPLETE; implementation + offline tests only; production untouched)

Backup: `archive\pre_stage2d1_sector_collector_20261001_222353\` (previous `README.md`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`, note; copies hash-verified).

Files changed: NEW `sector_tracker.py`, NEW `tests/test_sector_tracker.py`; edited `PROJECT_CONTEXT.md` (new CURRENT STATE section, Stage 2D1 section, Stage 1A roadmap/limitations/baseline/summary relabelled HISTORICAL, "beyond 1A" sentence no longer presented as current, unsafe `macro_engine.py` refresh row corrected), `README.md` (stage banner, serving-does-not-refresh, safe refresh table, `macro_engine.py` warning, test commands) and this file. Not changed (SHA-256 before = after): every dataset and metadata file including production `sector_historical.json` (`E9649245...0247`), `app.js`, `index.html`, `commodity_tracker.py`, `equity_engine.py`, `macro_engine.py`, `finance_tracker.py`, `coverage_audit.py`, `stage2c_review.py`, existing tests, `DATA_COVERAGE_AUDIT.md`. Of 28 recorded files, only `README.md`, `PROJECT_CONTEXT.md` and (by this entry) `STAGE1B_STATUS.md` differ.

What `sector_tracker.py` does: see PROJECT_CONTEXT.md "Stage 2D1" for the rule list. In brief: sector-only (no events, no news, never imports `macro_engine`); injectable downloader/output directory/clock/writer; required `--output-dir` (must exist; application folder refused unless `--allow-app-directory`); each ETF validated independently with dates and prices paired before sorting; no fill, interpolation, zero substitution or common start; bad dates/duplicates/future dates/unequal lengths/wrong price field reject the response; null/NaN/Infinity/string/boolean/non-positive prices remove rows (counted by kind and leading/internal/trailing position); explicit price definition (`1d`, `auto_adjust=False`, `Close`, start 2005-01-01) recorded, with no claim of total return or equivalence to the unknown production settings; strict JSON, atomic write with read-back, hash-linked sidecar `sector_historical_meta.json`; failed ETFs keep prior data as retained (legacy provenance stays "unverified"); corrupt prior output is never overwritten; nothing refreshed leaves the dataset byte-identical; a clean candidate with less history than the old file is NOT rejected - lost dates and revisions are recorded, the candidate is marked review-required and old (possibly filled) records are never merged back. Exit statuses 0-7 as documented in the module and PROJECT_CONTEXT.md.

Commands and results (project root, Python 3.12.1, Node v24.21.0): `py tests/test_sector_tracker.py` 52 OK, 0 skipped, exit 0 (first run 50/52: two test-side defects - an assertion on `not claimed` vs the real key `not_claimed`, and a line-based source scan that matched a docstring; the scan now uses `ast` on real code only, and two weak assertions were tightened); `py tests/test_commodity_tracker.py` 60 OK; `py tests/test_coverage_audit.py` 26 OK; `py tests/test_stage2c_review.py` 13 OK; `node --check app.js` and `node --check tests/test_event_analysis.js` exit 0; `node tests/test_data_status.js` 35 passed / 0 failed; `node tests/test_event_analysis.js` 925 passed / 0 failed; `py commodity_tracker.py --verify` consistent (exit 0). Deliberate-breakage checks on a temporary copy (not the real module): ten behavioural breakages (non-positive prices kept, wrong price field accepted, pairing broken, future dates allowed, leading rows fabricated, corrupt prior overwritten, dataset written when nothing refreshed, provider options dropped, clean candidate rejected for lost dates, legacy dates merged back) - all ten caught; one earlier attempt was an ineffective mutation and was redone. No existing assertion was weakened.

Confirmations: no provider request was made (all tests use fake downloaders; the pandas adapter tests use a stubbed `yfinance`); `yfinance_downloader` has never been run for real; no production dataset or metadata changed; no server started or stopped; nothing installed; no Git; no `sector_historical_meta.json` exists in the project root; no temp files left.

Limitations: real provider behaviour (timeouts, ETF listing gaps, response shapes) is untested until Stage 2D2; the dataset and sidecar are two separate atomic writes, so a failure between them is reported (exit 4) and detectable by `--verify`, not prevented; the as-of date check does not prove an exchange session is complete; first observations are coverage boundaries, not verified inception dates; production sector history remains uncorrected and stale (ends 2026-03-13) until a reviewed replacement.

Proposed Stage 2D2 staged command (NOT executed; the provider request needs explicit approval in 2D2):
```
$stage = "staging_stage2d2_" + (Get-Date -Format yyyyMMdd_HHmmss)
New-Item -ItemType Directory $stage
Copy-Item sector_historical.json (Join-Path $stage sector_historical.json)   # prior copy, so legacy coverage loss and revisions are measured
py sector_tracker.py --output-dir $stage
```
Production is never the output directory; the staging folder holds a copy of production as the prior, so production stays untouched.

How the next comparison will expose differences: per ETF the sidecar `instruments[*].comparison_with_prior` lists `dates_lost` (count, before/inside/after the candidate range, contiguous runs, first/last), start-later/end-earlier, and `revisions` on shared dates (count, first/last revised date, maximum absolute and relative change, cause not inferred); `review.instruments` lists review-required reasons including the leading-identical-run flag that should fire for XLRE and XLC. A read-only review script in the style of `stage2c_review.py` (to be written in 2D2) will compare staged vs production by DATE (not index): removed legacy dates and whether they sit in the identical-leading runs, price revisions, new dates, and changed event-return coverage - for each archive event and ETF, whether the baseline (latest finite price strictly before the event, at most 7 calendar days old) and each T+ horizon exist before vs after. Promotion would be a separate, backed-up decision after that review.

Stopped after Stage 2D1. No frontend change.
## Stage 2D2 Controlled Sector Download and Candidate Review - 2026-10-02 UTC (COMPLETE; staged only, nothing promoted)

Backup: `archive\pre_stage2d2_candidate_review_20261002_025917\` (previous `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`). Staging and full report: `staging_stage2d2_20261002_023649\` (`STAGE2D2_CANDIDATE_REVIEW.md`, raw provider frame, per-ETF responses as received, request evidence, collector log, comparison and event-coverage outputs).

Pre-flight: 52 sector collector tests passed; production `sector_historical.json` unchanged (`E9649245...0247`, ends 2026-03-13); commodities at the promoted state (`5C255BB2...DA3`, `--verify` consistent); hashes of all 56 project files recorded before the run. Dataset and sidecar destinations were inside the new staging directory and distinct from production; `--allow-app-directory` was not used; `macro_engine.py` and other collectors were not run.

Request: one logical `yf.download` for the 11 ETFs at 2026-10-02T02:37:21Z (UTC as-of date 2026-10-02; local 2026-10-01 22:37 EDT), start 2005-01-01, end 2026-10-02 as passed, `1d`, `auto_adjust=False`, `Close`; yfinance 1.2.0, pandas 3.0.1, numpy 2.4.3. 11 of 11 refreshed, exit 0, no retained/rejected/unavailable, no retry, no repeat download; staged `--verify` consistent (`EEA98904...3345`). A recording driver (staging only) wrapped the call to save the raw frame; it masked the function signature so the collector's 30 s timeout was not passed (yfinance's default applied); no adapter change was made or needed.

Findings: nine long-history ETFs keep all 5,332 production dates, add 139, remove none, have no NaN rows and no unexplained repeated prices; XLRE loses 2,710 and XLC 3,388 leading records, which are exactly the back-filled constant runs (21.19, 46.47) and end at the issuer listing dates the provider's first observations match (XLRE 2015-10-08, XLC 2018-06-19; inception 2015-10-07 and 2018-06-18). On shared dates production equals the fresh `Adj Close` times one constant per ETF (within 1.1 cent on every date) and differs from `Close` (candidate higher in all revised cases); proposed, unproven cause: production holds dividend-adjusted closes. Event analysis by the production JS (offline, not a browser check): 10 XLRE/XLC pre-listing event rows become omitted, T+22 becomes available for the 2026-02-28 event, T+252 changes by a median 2.16 pp on overlapping cells with identical dates.

Tests (project root; Python 3.12.1, Node v24.21.0): `py tests/test_sector_candidate_compare.py` 24 OK, 0 skipped (first run 22/24: two fixture arithmetic mistakes in my hand-computed expectations, corrected from the calendar; no code defect); `py tests/test_sector_tracker.py` 52 OK; `py tests/test_commodity_tracker.py` 60 OK; `py tests/test_coverage_audit.py` 26 OK; `py tests/test_stage2c_review.py` 13 OK; `node --check app.js`, `node --check tests/test_event_analysis.js`, `node --check sector_event_coverage.js` exit 0; `node tests/test_data_status.js` 35/0; `node tests/test_event_analysis.js` 925/0; `py commodity_tracker.py --verify` consistent. No mutation campaign rerun; no assertion weakened.

Protected files: SHA-256 before = after for every dataset, metadata file, `app.js`, `index.html`, `commodity_tracker.py`, `equity_engine.py`, `macro_engine.py`, `sector_tracker.py`, existing tests and `README.md` (full comparison in the report, section 8). Changed: this file and `PROJECT_CONTEXT.md`. New: `sector_candidate_compare.py`, `sector_event_coverage.js`, `tests/test_sector_candidate_compare.py`, the staging directory.

Recommendation: ACCEPT all 11 series as whole-series replacements, conditional on D1 (price definition: unadjusted `Close` versus the dividend-adjusted values production appears to hold) and D2 (authorization to remove 2,710 XLRE and 3,388 XLC pre-listing records). Unresolved: D1 and D2; original production settings never recorded; session completeness of the 2026-10-01 observation unverified; provider corporate-action treatment unverified; event-offset issue and baseline convention untouched; Lumber, Gold backup revisions, news, equities and other collectors unchanged. Promotion proposal (Stage 2D3, not executed) is in the report. Stopped after the candidate review; no frontend change.

## Stage 2D3 Sector Promotion and Presentation Verification - 2026-10-02 UTC (COMPLETE; production sector dataset replaced)

Full record: `staging_stage2d2_20261002_023649\STAGE2D3_PROMOTION_RECORD.md`. Backup: `archive\pre_stage2d3_sector_promotion_20261002_031826\` (old dataset, `NOTE.txt` with manifest and rollback; no production sector sidecar existed before; pre-edit copies of `app.js`, `index.html`, `README.md`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`, `tests\test_sector_tracker.py`, `tests\test_event_analysis.js`).

Steps actually completed (this checkpoint was resumed after an interrupted report; the saved state was inspected first and the promotion was NOT repeated):
- **Inputs verified (51 checks, 0 failed):** staged dataset `EEA98904...3345` and sidecar `AAF31C4B...1164` consistent; production still equal to the 2D2 baseline `E9649245...0247`; added/removed/revised counts per ETF reproduced and equal to the reviewed `comparison.json`; first dates 2005-01-03 (nine ETFs), XLRE 2015-10-08, XLC 2018-06-19; all 11 end 2026-10-01; strict JSON, schema, sorted unique dates, finite positive 2-decimal prices.
- **Promoted (2026-10-02T03:19:51Z):** dataset copied byte-for-byte (`EEA98904...3345`), then the corrected sidecar `8C64BFA1...36CB` (`request.timeout_seconds` 30 → null, `timeout_forwarded: false`, `metadata_correction` with the old hash, `promotion` block; retrieval time `02:37:21Z` kept separate). Atomic writes with restore-on-failure, rehearsed offline (success, sidecar failure, dataset failure, changed baseline) before the real run; the real run succeeded; `py sector_tracker.py --verify --output-dir .` consistent. Approvals recorded: D1 (provider `Close`, `auto_adjust=False`; price returns exclude distributions) and D2 (remove 2,710 XLRE / 3,388 XLC pre-listing records).
- **Frontend:** `app.js` only; disclosure line in both modes (exact wording in the record) plus an event-mode line naming ETFs with no history before the event (scope judgment: display only, skip logic unchanged). `README.md` banner corrected. `index.html` unchanged.
- **Tests (final run, exit 0 each):** sector tracker 56 OK (was 52), candidate compare 24 OK, commodity 60 OK, coverage audit 26 OK, stage2c review 13 OK, data status 35/0, event analysis 940/0 (was 925), `node --check` on `app.js` and `tests/test_event_analysis.js` clean, `py coverage_audit.py --as-of 2026-10-01` exit 0. Changed expectations: only the sector real-shape test (source repointed to the preserved legacy file because production no longer holds back-filled data; assertions unchanged); added `TPromotedProduction` (+4) and event-analysis section 18 (+15 checks).
- **Browser (real mouse clicks plus live-page reads, existing server):** page received the promoted file (2,972,751 bytes, hash equal); status shows SECTORS 2005-01-03 → 2026-10-01; 11 snapshot rows; Lehman, Fukushima and OPEC 2014 omit XLRE/XLC and name them unavailable with first data dates; 2026-02-28 has T+22 for all 11 ETFs and T+252 unavailable; 80 of 80 compared cells equal the staged production-function results; Event → Latest Snapshot clears event state (twice); disclosure present exactly once in every mode tested; Gold/WTI unchanged; 0 errors in the interaction round trip. NOT captured: page-load errors (tooling hook did not attach; indirect evidence only).
- **Other files:** all other production datasets, sidecars, collectors and `index.html` are byte-identical to the pre-checkpoint hash record; no stray temp files.

Observations to keep: the first load showed the OLD sector data from the browser HTTP cache until a cache-busting URL was used (open cache-busting item, not changed); event-mode unavailable horizons show only "N/A"; the 2026-10-01 observation and provider corporate-action treatment remain unverified; mixed-date tooltip and event-offset issues untouched. Stopped after Stage 2D3.