# PROJECT_CONTEXT.md — Kutun Terminal

*Maintained by: development session. Update this file at the start of each Stage.*

---

## Purpose

Kutun Terminal is a local, browser-based financial dashboard for equity and macro research. It displays static market snapshots collected by Python scripts and does not communicate with any exchange in real time.

---

## CURRENT STATE (authoritative — read this first; updated Stage 2D3)

**Current stage:** Stage 2D3 (sector promotion and presentation verification) is **COMPLETE**. The reviewed sector dataset is in production (D1 approved: provider unadjusted-for-dividends `Close`; D2 approved: 2,710 XLRE and 3,388 XLC pre-listing records removed). Full record: `staging_stage2d2_20261002_023649\STAGE2D3_PROMOTION_RECORD.md`; backup: `archive\pre_stage2d3_sector_promotion_20261002_031826\`. **No next checkpoint is scheduled**; the open items are listed in the roadmap below.

**Sections below that describe "Stage 1A" instructions, the "Agreed Roadmap" of that time, the "Stage 1A baseline" data table and "Stage 1B work remaining" are HISTORICAL records and are superseded by this section.** Statements such as "Do not implement stages beyond 1A in this pass" applied only to that earlier pass and are NOT a current restriction. Each stage's own instructions limit that stage only.

**Data state (as of Stage 2D3 completion):**
- Commodities: 13 series end 2026-09-30 (promoted in Stage 2C2); Lumber is still a single 2023-04-10 record (recovery is a separate, open decision). Provenance sidecar: `commodities_data_meta.json`.
- **Sectors: production `sector_historical.json` was REPLACED in Stage 2D3** (SHA-256 `EEA98904...3345`; sidecar `sector_historical_meta.json` `8C64BFA1...36CB`, schema `sectors_meta_v1`, `py sector_tracker.py --verify --output-dir .` = consistent). 11 ETFs; nine run 2005-01-03 to 2026-10-01 (5,471 records), XLRE from 2015-10-08 (2,761), XLC from 2018-06-19 (2,083). The values are provider `Close` (`auto_adjust=False`): price returns that **exclude distributions**, not total returns; provider corporate-action treatment is not independently verified; the 2026-10-01 observation is provider-reported and its session completeness is unverified. Events before an ETF's listing no longer show invented XLRE/XLC returns (they are named as unavailable in event mode). The sidecar's `request.timeout_seconds` is `null` with a documented correction (the staged sidecar's 30 s was the configured value, not what was passed). Historical production values are not directly comparable with figures seen before Stage 2D3 (previous file preserved in the Stage 2D3 backup). A browser that cached the old file keeps showing it until a hard reload.
- The sector panel shows, in both Latest Snapshot and event mode, "Sector ETF price returns use provider Close and exclude distributions. Data before each ETF's available history is unavailable." (tooltip: `auto_adjust=False`, corporate actions not independently verified, latest observation provider-reported). In event mode a second line names ETFs with no history before the event and their first data date.
- Equities, news and events: unchanged since earlier stages. News is stale.

**How to start the dashboard:** double-click `start-terminal.cmd`, or from the project root run `py -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000`. Stop with Ctrl+C in that window.
**Serving does NOT refresh data.** The dashboard (and F5 / Ctrl+R) only loads the JSON files already on disk; data changes only when a collector is run deliberately. A browser may keep a cached copy of a dataset after it changes on disk until a hard reload.

**Refresh commands — what is safe:**
- Commodities: `py commodity_tracker.py` (Stage 2B safety rules; reuse a staging `--output-dir` for reviews).
- **Sectors: use `py sector_tracker.py --output-dir <existing staging directory>`** (requires an explicit directory; refuses the application folder unless `--allow-app-directory`). Do not run it against production without an approved, reviewed plan (it makes real provider requests); the Stage 2D2 → 2D3 sequence (stage, review, backed-up promotion of dataset then sidecar, verify) is the pattern to repeat.
- **Do NOT use `py macro_engine.py` as a sector-only refresh.** Its `main()` always also rewrites the macro-event archive (`macro_events.json`) and the news feed (`live_news.json`), back-fills sector prices, swallows errors and reports completion regardless. Running it would overwrite curated events and re-introduce fabricated sector coverage. It is retained only as a historical/news-and-events script until it is separately reviewed.
- `py equity_engine.py`, `py finance_tracker.py`: unchanged; neither has been reviewed for failure safety in this stage.

**Tests (run from the project root):** `py tests/test_sector_candidate_compare.py` (24), `py tests/test_sector_tracker.py` (56), `py tests/test_commodity_tracker.py` (60), `py tests/test_coverage_audit.py` (26), `py tests/test_stage2c_review.py` (13), `node tests/test_data_status.js` (35/0), `node tests/test_event_analysis.js` (940/0), plus `node --check app.js`, `node --check tests/test_event_analysis.js`, `py sector_tracker.py --verify --output-dir .` and `py coverage_audit.py --as-of <date>`. The sector legacy-data regression reads the preserved old file from the Stage 2D3 backup folder (skipped if absent).

**Current roadmap (replaces the historical table further below):**

| Step | Status |
|------|--------|
| Stage 1 chart/event/snapshot integrity repairs (D1–D8 etc.) | Done |
| 2A diagnosis · 2B commodity collector safety · 2C commodity staging and promotion | Done |
| 2D1 isolated sector collector, offline tests | Done |
| 2D2 approved staged sector provider run, read-only candidate review | Done |
| 2D3 reviewed sector promotion (D1, D2 approved), disclosure, tests, browser verification | **Done (this stage); COMPLETE** |
| Open items: Lumber history, Gold backup revisions, stale news, equity/news/event collector safety, mixed-date tooltip, event-offset/methodology, dataset-fetch cache-busting | Not scheduled |
| Later product work (energy deep-dive, news, map, journal, paper portfolio) | Not started; see Product Direction |

---

## Product Direction (context only — updated 2026-09-30)

Kutun Terminal is evolving into a **geopolitical policy and investment-scenario research workspace** for horizons of roughly one week to one year. Planned core workflow:

policy question → evidence and competing scenarios → first-, second- and third-order industry effects → market expectations → candidate exposures → timestamped paper deployment decisions → outcome review.

Deferred: full DCF/comps portal, world map, automated trading, leverage optimisation.

### Current features (implemented; see STAGE1B_STATUS.md for verification state)
- Static-snapshot dashboard: commodities, sector ETFs, equities, news, macro-event archive, data-status panel.
- Historical event mode shared by the main terminal and the FX & Commodities tab: event selector, event horizons (1W/1M/3M/6M/Event-year end/1Y/5Y/MAX, observation-based), validated chronological series views, 7-day baseline-age limit, pre-event baseline, multi-series date alignment, event audit table (T+1/T+5/T+22/T+252), Latest Snapshot reset.

### Planned (NOT implemented — do not assume these exist)
- Policy-question intake, evidence log, competing-scenario modelling.
- First/second/third-order industry-effect mapping and market-expectation comparison.
- Candidate-exposure shortlist and timestamped paper deployment decisions.
- Outcome review of past decisions.

### Event-window conventions (provisional quality rules, settled in code and tests as of 2026-09-30)
Archive events are **date-only** (no intraday times, no `canonical_date`/`first_market_session` metadata). Returns are provisional until a methodology decision is made; an after-close event (e.g. the 2011 US rating downgrade at 20:00 EDT) is still measured from a baseline that excludes that day's session.
- **Series integrity:** each series is turned into a validated chronological view (dates and prices paired before sorting, source arrays untouched). Unequal lengths, invalid calendar dates and duplicate dates make that series unavailable with a reason; other series still render. Invalid prices stay in the series as dated gaps, so observation offsets do not shift.
- **Baseline:** latest **finite** price strictly before the event date, searching past null/undefined/non-finite records, at most `MAX_EVENT_BASELINE_AGE_DAYS = 7` calendar days old (exactly 7 allowed). Too old = unavailable, with the candidate date shown and never used. This is a provisional quality threshold, not an exchange-session check. One shared implementation (`buildEventSeriesView` / `selectEventBaseline`) serves event charts, impact panel/audit table and sector/commodity event returns.
- **Percentage returns** need a strictly positive baseline. Zero/negative finite baselines are selected as-is (no search further back), percentage returns are unavailable, the instrument is excluded from percentage charts and rankings, the raw-price barometer chart is kept. A negative endpoint with a positive baseline is a valid arithmetic change.
- **Horizons** 1W/1M/3M/6M/1Y/5Y are fixed observation counts (5/22/63/126/252/1260) over the records present, counted from the baseline; they approximate calendar periods and do not prove complete sessions. Pre-baseline display context (5 records) never counts toward a horizon.
- **YTD in event mode = "Event-year end"** (Dec 31 of the event year; records after it are not plotted). Coverage: *covered* (a record on/after Dec 31 exists), *unverified* (series ends within the final 7 days before Dec 31), *incomplete* (ends earlier). The return uses the final record on/before Dec 31 and needs a valid price within 7 days of the boundary (no substitution of an earlier price). Only covered + valid results are ranked. "Covered" is not a claim that every session exists. Snapshot-mode YTD is unchanged.

### Latest Snapshot conventions (settled in code and tests as of 2026-09-30, snapshot-calculation checkpoint)
- **One formula:** every snapshot percentage goes through `isValidPrice` / `computePriceReturn` (the event path uses the same pair). A valid price is a finite JavaScript number: `null`, `undefined`, `NaN`, +/-`Infinity` and numeric strings are never coerced; they are gaps or N/A. They can never become 0, -100%, Infinity% or NaN%.
- **Strictly positive baseline:** a zero or negative baseline makes the percentage unavailable (N/A with a reason); no later or earlier price is substituted. A finite negative endpoint with a positive baseline is a valid change. Finite negative raw prices are displayed as `-$x.xx`.
- **Valid zero is not unavailable:** an unchanged valid price is a real `0.00%` (and plotted as `0`), distinct from N/A.
- **Sector/commodity trailing returns** (`calculateSectorSnapshot`, `snapshotTrailingCells`): 1D/1W/1M/1Y = 1/5/22/252 observations before the LATEST observation (observation counts, not verified calendar periods; history shorter than the horizon = N/A). If the latest observation itself is invalid every horizon is N/A (no search for an earlier "latest"). N/A cells carry the reason as a tooltip. A malformed record or series gives N/A for that row only.
- **Snapshot master chart** (`computeSnapshotPercentSeries`, `toPercentChange`): the baseline is the FIRST VALID price of the series inside the selected rolling window (invalid earlier records are skipped; a zero/negative first valid price makes the whole series N/A). Unavailable series stay in the legend as `Name (N/A: reason)` with no points; if every selected series is unavailable the chart area shows the reasons. Invalid points are explicit null points and the line BREAKS there (`spanGaps: false` in snapshot charts; this does not detect absent market sessions). Series whose prices are missing or whose labels/prices lengths differ, or with invalid/duplicate dates, are unavailable.
- **Validation before slicing:** every snapshot series (charts, barometer, sector and Gold/WTI trailing rows) goes through `buildEventSeriesView`, the same helper as event mode: dates and prices are paired before sorting, sources are never mutated, unequal lengths / invalid calendar dates / duplicate dates make THAT series unavailable with its own reason (other series still render). Invalid prices stay as dated gaps. Nothing is filled or interpolated.
- **Date alignment:** the master chart's x axis is the sorted union of the usable series' actual dates. Each instrument's dataset has one point per ACTUAL observation at its own date (an invalid price is an explicit null point; a date the instrument lacks is simply absent, not null, so different calendars do not fragment lines). Returns are computed on the instrument's own window records, so another instrument's extra dates never change them. Tooltips show the instrument's own price on that date and say "no observation" vs "invalid price" for empty points.
- **Baseline disclosure (compact line(s) under the chart, `master-snapshot-context` / `barometer-snapshot-context`, created on demand, hidden in event mode):** window and UTC reference date; per instrument `baseline date → last valid price date`; an explicit "DIFFERENT starting dates (not a common investment period)" statement when baselines differ; unavailable instruments with reason and (for zero/negative) the first finite price and date; count of invalid points; and the calendar-gap screen. Baselines are the first finite price in the window and must be strictly positive; no search past a zero/negative one. The baseline point carries an amber marker; isolated valid points are drawn with a small marker.
- **Calendar-gap screen:** consecutive source observations in the displayed window more than `SNAPSHOT_GAP_WARN_DAYS = 7` calendar days apart are reported with the largest gap (dates and days) and the number of gaps. It is a calendar screen, not an exchange-session audit; no weekday prices or trading calendar are inferred. Exactly 7 days is not flagged.
- **Rolling window policy (timezone-stable):** windows are anchored to TODAY'S UTC CALENDAR DATE (the clock), not to each series' latest observation (both charts were already today-based; the old code mixed local-time and UTC arithmetic and sliced each instrument against its own `new Date()`). One reference clock is used per render. The cutoff date is included. 1W = today - 7 days; 1M/3M/6M/1Y/5Y = same day 1/3/6/12/60 months earlier with month-end clamping (2019-03-31 - 1M = 2019-02-28, 2020-03-31 - 1M = 2020-02-29, 2020-02-29 - 1Y = 2019-02-28); YTD = January 1 of today's UTC year; MAX = fixed floor 2005-01-01 (not "all history"); unknown = 5Y. A window with no observations gives an explicit empty-window message (latest available date and window start) and never widens to full history; selecting a populated window recovers normally. Observations dated after today are not excluded. Event-mode horizons are unchanged.
- **Sector/commodity trailing rows** also show the actual latest date and the actual comparison date behind each horizon in the row tooltip.

---

## Stage 2A Data Coverage Diagnosis (2026-09-30 - diagnosis only; see DATA_COVERAGE_AUDIT.md)

**Stage 1 planned chart repairs are delivered** (D1-D8, event-window integrity, snapshot calculation, snapshot date-and-gap integrity); remaining integrity issues are tracked below. **Stage 2A diagnosis is PARTIALLY COMPLETE:** coverage audit, backup comparison, provenance and collector code-reading are done; browser inspection, real tooltip hover, library-version lookup and executed collector-failure probes were not run. No dataset, collector, `app.js` or `index.html` was changed.

- **Audit tool:** `py coverage_audit.py --as-of YYYY-MM-DD` (read-only, explicit audit date required, no collector/yfinance import, no network). Tests: `py tests/test_coverage_audit.py` (26 tests, offline fixtures for gaps, single observations, duplicates, invalid values, future dates, unequal lengths, windows, read-only behaviour).
- **Coverage as of 2026-09-30:** 14 commodities end 2026-09-15 (15 days old); 11 sectors end 2026-03-13 (**201 days, stale**); 61 equities end 2026-09-17/18. No invalid dates, duplicates, null/non-finite prices, future-dated records or unequal lengths in any of the 86 series. WTI has 1 finite negative price.
- **Platinum/Palladium:** long history but sparse 2005-2009/2010 (absent dated records, no invalid prices); 19 and 21 calendar gaps over 7 days, largest 63 days (2006-07-27 to 2006-09-28) and 64 days (2007-09-26 to 2007-11-29). By code reading, `spanGaps:false` does not break lines at absent dates, and the category axis gives every union label equal width, so elapsed time is compressed.
- **Lumber:** one record (2023-04-10, 380.6). Windows 1W-1Y have no observations ("no data in period"); 5Y/MAX include the lone record and show a plain legend with a single `0.00%` marker. That is the expected result of the window policy but is misleading (one observation is not a zero return). Recommended, not implemented: a distinct "single observation; return unavailable" state with its date.
- **Demonstrated data loss:** a read-only comparison of `_pre_refresh_20260916_214324\commodities_data.json` with the current file shows Lumber went from 4,597 records (2005-01-03 to 2023-05-15) to 1; Gold has 1,389 shared dates with different prices (2020-05-29 to 2026-03-13), cause and size unmeasured; the other 12 instruments only gained 127 dates.
- **Sectors:** XLRE has 2,711 and XLC 3,389 identical leading values (through 2015-10-08 and 2018-06-19), consistent with `bfill()` in `macro_engine.py`; original versus filled cannot be told apart from the stored file.
- **Provenance is not recorded in the saved files** (no provider version, price-field/adjustment settings, units or retrieval time except the equity sidecar, which says the current equity file came from the repair script). Futures construction (continuous contract, rolls, adjustment) is unknown; price changes are not investable returns.
- **Collector safety (code reading only):** `commodity_tracker.py` can write `{}` on an empty response, drops failed instruments, has no shorter-history guard, is not atomic and could write an `Infinity` token; `macro_engine.py` back-fills, swallows errors and always reports completion; `equity_engine.py` is the best protected but accepts an empty history as success. No collector has an automated failure-path test.
- **Mixed-date tooltip: UNVERIFIED.** Hypothesis from code reading: Chart.js 4.4.0 `interaction.mode:'index'` applies one data-array index to datasets of different lengths. Manual steps are in DATA_COVERAGE_AUDIT.md section 2c.
- **Carried forward, unrepaired:** event-offset issue (invalid pre-event records between a searched-back baseline and the event may count toward "forward" offsets; currently latent because no invalid prices are saved); future-dated snapshot observations not excluded (latent); MAX 2005-01-01 floor (latent); date-only provisional event dates; gap screening is not exchange-calendar validation.
- **Recommended next checkpoint at that time (since delivered in Stage 2B; historical): commodity collector safety** - injectable downloader, last-good fallback, shorter/empty/non-finite candidate rejection, atomic write, sidecar provenance, offline fake-downloader tests; no provider data needed first.

---

## Stage 2B Commodity Collector Failure Safety (2026-09-30 - implemented in `commodity_tracker.py`; offline-tested only)

**No production refresh and no provider request has happened.** `commodities_data.json` is unchanged (Lumber is still the single 2023-04-10 record; restoring it is a separate decision). The collector below has only been exercised with fake downloaders in temporary directories (`py tests/test_commodity_tracker.py`, 55 tests); the real provider function `yfinance_downloader` has never been run.

- **Structure:** importing performs no download or write and does not import `yfinance`/`pandas`; the only provider call is `yfinance_downloader` (lazy import), selected by `main()`. `run_refresh(downloader, output_dir, clock, io, ...)` takes an injectable downloader, output directory, clock (UTC date = as-of and request end date) and atomic writer. The frontend schema `{ "<Name>": { "labels": [...], "prices": [...] } }` and the symbol map are unchanged. `py commodity_tracker.py [--output-dir DIR]` refreshes; `--verify` checks the dataset against its sidecar offline.
- **Validation:** a response is REJECTED ENTIRELY if it is not a mapping, lacks `dates`/`prices`, they are not lists or differ in length, it has zero rows or zero usable observations, any date is not a real ISO date, any date is duplicated, or any date is after the as-of date. Individual ROWS are removed (counted by kind - null / nan / infinite / non_numeric - and disclosed) when the price is null, NaN, infinite or non-numeric (no coercion of strings or booleans); coverage validation then runs on what remains. Unsorted rows are re-sorted with prices kept paired. Nothing is filled or interpolated. Finite zero and negative prices are accepted (collector validity is distinct from percentage-return eligibility; the legitimate negative WTI observation passes). Prices are rounded to 2 decimals as before.
- **History preservation:** the existing dataset is loaded and validated BEFORE any request; if it is unreadable, not strict JSON (NaN/Infinity tokens, duplicate keys), or not an object, nothing is requested or written (exit 3). Against a usable saved series a candidate is REJECTED if it drops any stored date, starts later or ends earlier; the previous series is retained and the reason recorded. Accepted candidates that change prices on shared dates are accepted whole and the revision count, first/last revised date and maximum absolute/relative change are recorded ("cause not inferred"). Failed or rejected instruments keep their previous series and are never described as refreshed; with no usable previous series they are `unavailable` (an unusable saved entry is carried over unchanged and flagged; saved instruments outside the symbol map are carried over). This is a conservative rule, not proof that saved observations are correct; it also blocks legitimate provider corrections that remove dates (no manual-approval switch exists yet).
- **Output:** strict JSON (`allow_nan=False`) to a temporary file in the destination directory, flushed, re-read, verified against the candidate, then `os.replace`. On serialization, temp-write, verification or replacement failure the previous dataset is untouched and the temp file removed. If no instrument is refreshed the dataset is not written at all (byte-identical) and the run is reported unsuccessful.
- **Exit statuses:** 0 all instruments refreshed; 1 unsuccessful (nothing refreshed, dataset untouched); 2 partial (dataset replaced, some retained/unavailable); 3 refused (existing dataset invalid); 4 dataset replaced but sidecar not written; 5 dataset could not be written (previous preserved); 6 `--verify` inconsistent.
- **Sidecar `commodities_data_meta.json`** (not part of the frontend schema): provider, per-instrument symbol and price field, requested start/end, `auto_adjust`/interval recorded as "not passed (library default)", dependency versions from package metadata, attempt times/outcome/exit status, per-instrument status, reasons, removed-row counts, revisions, accepted/retained coverage, `last_successful_refresh_utc` (carried forward only when the previous sidecar's hash matches the previous dataset; otherwise unknown), `dataset_sha256`, and an explicit statement that provenance of records not refreshed by a sidecar-writing run is unknown. The dataset and sidecar are two separate atomic replacements, NOT one transaction: a failure between them leaves a stale sidecar, which `--verify` detects through the hash mismatch and the next successful run repairs.
- **Limitations:** the real yfinance call and its response conversion beyond `frame_to_responses` are untested offline; effective `auto_adjust` is whatever the installed yfinance defaults to (not set by the collector); writes use LF and no trailing newline (earlier text-mode writes on Windows may have used CRLF); the temp file is created with default mkstemp permissions; Windows can refuse `os.replace` while another process holds the file open (reported as a write failure with the previous file preserved); other collectors (`macro_engine.py` sectors and `equity_engine.py`) are unchanged.
- **Test status (2026-09-30):** `py tests/test_commodity_tracker.py` 55 tests OK; `py tests/test_coverage_audit.py` 26 OK; `node tests/test_data_status.js` 35/0; `node tests/test_event_analysis.js` 925/0; both `node --check` commands exit 0. A mutation check (12 deliberate breakages of validation, preservation, atomicity and disclosure rules in a temp copy) was caught by the tests every time.
- **Next bounded step:** done in Stage 2C1 (below).

## Stage 2C1 Controlled Commodity Download and Candidate Comparison (2026-09-30 - STAGED ONLY; production untouched)

- **What happened:** one authorized, bounded yfinance request for the 14 configured symbols, collected into a staged copy of the dataset. Staging directory `staging_stage2c1_20261001_025814` (UTC stamp); full report `staging_stage2c1_20261001_025814\STAGE2C_CANDIDATE_REVIEW.md`; evidence `download_evidence.json` (every returned row, strict JSON), `comparison_report.json`, `comparison_tables.md`. Production `commodities_data.json` (`ACA04DCD...157B`) and all other protected files, `app.js` and `index.html` are unchanged. Nothing was promoted.
- **Download definition (this experiment only):** `auto_adjust=False` and price field `Close`, set explicitly through new optional `download_options` (`commodity_tracker.py --auto-adjust {default,true,false} --price-field {auto,Close,Adj Close}`); defaults are unchanged (no `auto_adjust` passed; "Adj Close if present, else Close"). This is not proof of how the existing saved files were produced.
- **Results:** 13 instruments refreshed (each = production + 11 dates 2026-09-16..2026-09-30, 0 dates removed, 0 revised shared dates after the collector's 2-decimal rounding); Lumber (`LBS=F`) returned 5,478 NaN rows ("possibly delisted"), so the one-record series was retained. Documentation indicates CME delisted `LBS` on 2023-05-16 and replaced it with the different product `LBR` (not requested, not spliced). The staged Gold series equals production, not the backup: the 1,389 backup-to-production Gold differences (2020-05-29..2026-03-13, median 7.0, max 53.4, none before 2020-05-29) are reproduced by comparing the fresh response with the backup, and their cause is still unknown. Production's single Lumber record (2023-04-10, 380.6) disagrees with the backup's value for that date (382.7).
- **Tools/tests:** `stage2c_review.py` (`collect`, `compare --staging NAME`; run from the project root; refuses staging paths that resolve outside the staging directory or onto a production path) with `tests/test_stage2c_review.py` (13 tests); `tests/test_commodity_tracker.py` now 60 tests. Also `py tests/test_coverage_audit.py` 26, `node tests/test_data_status.js` 35/0, `node tests/test_event_analysis.js` 925/0.
- **Frontend:** no change expected from staged data alone (the app does not read staging); none is expected from a later promotion either (schema unchanged), but the displayed last date would change and needs browser verification, which is not yet done.
- **Next recommended checkpoint:** Stage 2C2 (below), now done.

## Stage 2C2 Commodity Promotion (2026-09-30 - production `commodities_data.json` UPDATED; Lumber unchanged)

**Current production commodity state:** `commodities_data.json` is the reviewed Stage 2C1 staged dataset (SHA-256 `5C255BB2F469A9C91C2F79DB8FCCFC3C2AE1FECE9DE0697CD0D26AA18C602DA3`, previously `ACA04DCD...157B`) and a hash-linked sidecar `commodities_data_meta.json` (`1DE04958...3FFB`) now exists in the project root. Thirteen instruments end 2026-09-30 (each = old series + the 11 dates 2026-09-16..2026-09-30; 0 dates lost, 0 prices changed). Lumber is byte-for-byte the old single record (2023-04-10, 380.6), recorded as `retained` with its failed `LBS=F` download disclosed. Sector, equity, news and event files are unchanged.

- **Provenance:** provider retrieval (Stage 2C1) was the one batched request started 2026-10-01T02:58:14Z, `auto_adjust=False`, field `Close`; promotion happened 2026-10-01T03:08:13Z and is NOT a retrieval time. Records not refreshed by a sidecar-writing run have unknown provenance. The sidecar field `dataset_replaced_by_this_attempt: true` refers to the Stage 2C1 staged write.
- **Verification:** `py commodity_tracker.py --verify` consistent (exit 0); `py coverage_audit.py --as-of 2026-09-30` exit 0; commodity tests 60 OK (one Stage 2B fixture pinned the old production hash and "no sidecar"; updated to the promoted hash plus a sidecar consistency check, original backed up); coverage audit 26 OK; stage2c_review 13 OK; data-status 35/0; event/snapshot 925/0; both `node --check` exit 0. All other protected files and `app.js`/`index.html` unchanged.
- **Browser (existing server, no restart):** commodity status range `2023-04-10-2026-09-30`; Gold and WTI Latest Snapshot end 2026-09-30 and match an independent recomputation; 1W/1M/3M windows end 2026-09-30; Fukushima and OPEC selection and horizon switching work; Event -> Latest Snapshot clears event state; Lumber still one 2023-04-10 point and flagged old; sectors unchanged and still `stale`; 0 post-load errors observed (load-time console not capturable). Real clicks for windows, events, tab and checkbox; page text and chart data read by script.
- **Cache caveat:** `app.js` uses plain `fetch(url)`, so a browser holding the old `commodities_data.json` shows the pre-promotion data until a hard reload (observed in the first fresh navigation). `app.js` was not changed.
- **Rollback:** backup `archive\pre_stage2c2_commodity_promotion_20260930_230756\` (copy `commodities_data.json` back, delete `commodities_data_meta.json`; steps in `staging_stage2c1_20261001_025814\STAGE2C2_PROMOTION_RECORD.md`). Staged evidence and earlier archives preserved.
- **Still open (not part of this checkpoint):** Lumber history recovery or contract decision (LBS delisted 2023-05-16 per CME; LBR is a different product; production's 380.6 vs backup 382.7 on 2023-04-10 unexplained); unresolved Gold backup revisions (1,389 dates 2020-05-29..2026-03-13, cause unknown; production = fresh provider response); stale sector data (ends 2026-03-13); stale news; mixed-date tooltip (not exercised); event-offset/event-methodology issues; frontend cache-busting for dataset fetches (optional follow-up).
- **Frontend change:** none made.

---

## Stage 2D1 Isolated Sector Collector (2026-10-01 — implemented in `sector_tracker.py`; offline-tested only; production untouched)

**No provider request has been made and no production file changed.** `sector_historical.json` is byte-identical to before (SHA-256 `E9649245860CB4638E04A983D651201B354DF1B1E4CCAD7543F56A968DB20247`) and remains **uncorrected**. The collector has only run against fake downloaders in temporary directories (`py tests/test_sector_tracker.py`, 52 tests); the real `yfinance_downloader` has never been executed.

- **Structure:** importing performs no request or write and imports neither yfinance nor pandas (lazy, adapter only). It never exports events or fetches news and never imports `macro_engine`. Downloader, output directory, clock and writer are injectable. `py sector_tracker.py --output-dir DIR` is the only collection command; `--output-dir` is required, the directory must already exist, and a directory containing `index.html`/`app.js` is refused unless `--allow-app-directory`. `--verify` checks dataset against sidecar offline. Shared primitives (strict JSON, atomic writer, price-kind classification) are imported from `commodity_tracker.py`, which is unchanged. Frontend schema unchanged: `{ticker: [{x: "YYYY-MM-DD", y: price}]}`; sidecar `sector_historical_meta.json` (`sectors_meta_v1`).
- **No fabricated observations:** each ETF is processed independently; dates and prices are paired before sorting; only actual usable observations are kept. No forward fill, back fill, interpolation, zero substitution or common start date. Nulls created by multi-symbol alignment are removed, never priced. Removed rows are counted by kind (null/nan/infinite/non_numeric/non_positive) and by position (leading/internal/trailing). A first observation is a coverage boundary, not a verified inception date.
- **Rejections:** whole response rejected for non-mapping, missing/non-list `dates`/`prices`, unequal lengths, zero rows or zero usable observations, invalid or duplicate dates, dates after the as-of UTC date (not proof of a complete session), or a `price_field` other than the requested one. Individual rows removed for null, NaN, infinite, non-numeric (strings/booleans never coerced) and non-positive prices.
- **Price definition (candidate, not a claim):** interval `1d`, `auto_adjust=False`, field `Close`, start 2005-01-01, end = as-of date; recorded in the sidecar with the dependency versions. Not claimed to be a total return, not claimed to equal the unknown settings behind the production file, provider split/adjustment treatment unverified.
- **Prior output and fallback:** a supplied existing dataset is loaded as strict JSON before any request; an unreadable one is never overwritten (exit 3). A failed ETF keeps its usable prior series, labelled `retained_legacy_unverified` (or `retained_prior_refresh_known` when a hash-linked sidecar proves an earlier refresh time). With nothing refreshed the dataset is left byte-identical. **Sector-specific rule:** unlike commodities, a clean candidate is NOT rejected for having less history than the old file, and prior dates are NEVER merged back. Every coverage loss (dates lost, before/inside/after the candidate range, contiguous runs), start-later/end-earlier and every shared-date price revision is recorded and the candidate is flagged `review_required` for production use. Revision causes are not inferred.
- **Exit statuses:** 0 all refreshed (review flags may still apply); 1 nothing refreshed (dataset untouched); 2 partial; 3 refused (invalid existing dataset, missing directory or application-folder guard); 4 dataset replaced but sidecar not written; 5 dataset not written (previous kept); 6 `--verify` inconsistent; 7 usage error. Dataset and sidecar are two separate atomic writes (not a transaction); the sidecar carries the dataset SHA-256.
- **Test coverage:** 52 offline tests in 16 groups (multi-ETF success, late start/leading nulls, internal gaps unfilled, differing calendars, unsorted pairing, bad/duplicate/future dates, bad prices, missing columns/empty/failed requests, partial success, all-fail unchanged, legacy coverage loss without restoring filled records, corrupt prior, serialization/write failures, dataset/sidecar consistency, import and sector-only isolation via AST scan, exact provider options). A read-only copy of the real production file is used as a prior to confirm the XLRE/XLC leading-fill flags fire. A module-level snapshot proves the suite never touched the real project files. Deliberate-breakage checks (non-positive kept, wrong field accepted, pairing broken, future dates allowed, leading-null fabricated, corrupt prior overwritten, write when nothing refreshed, options dropped, candidate rejected for lost dates, legacy dates merged back) were each caught.
- **Limitations:** the real provider call, `yfinance_downloader`'s timeout handling and conversion of real pandas frames are exercised only through a stubbed module; real provider behaviour (including delisted or late-listed ETFs) is unknown until 2D2.
- **Backup:** `archive\pre_stage2d1_sector_collector_20261001_222353\` (previous `README.md`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`).
- **Frontend change:** none.

---

## Stage 2D2 Controlled Sector Download and Candidate Review (2026-10-01 local / 2026-10-02 UTC — STAGED ONLY; production untouched)

**Production `sector_historical.json` and every other protected file are unchanged.** Full report: `staging_stage2d2_20261002_023649\STAGE2D2_CANDIDATE_REVIEW.md`.

- **Collection:** one logical `yfinance.download` for the 11 ETFs (start 2005-01-01, end 2026-10-02 as given to the provider, `1d`, `auto_adjust=False`, field `Close`; yfinance 1.2.0, pandas 3.0.1, numpy 2.4.3) at 2026-10-02T02:37:21Z, 5.7 s. Result: 11 refreshed, 0 retained/rejected/unavailable, exit 0, `--verify` consistent. Staged dataset `EEA98904...3345`, sidecar `AAF31C4B...1164`, both inside the staging directory. The latest observation is 2026-10-01; session completeness is not verified. A recording driver wrapped `yf.download` (no logic added) and saved the raw provider frame; it hid the function signature, so the collector's explicit timeout was not passed (yfinance default 10 s applied; no effect on the result).
- **Coverage:** nine long-history ETFs: identical 5,332 dates as production plus 139 new, 0 removed, no NaN rows, annual counts identical, 0 unexplained repeated prices. XLRE: 2,761 records from 2015-10-08 (2,710 leading records removed); XLC: 2,083 from 2018-06-19 (3,388 removed). Issuer pages (SSGA): XLRE inception 2015-10-07, listing 2015-10-08; XLC inception 2018-06-18, listing 2018-06-19; the provider's first observations equal the listing dates. The removed records are exactly the constant-value runs (21.19 and 46.47) that back-filling produces.
- **Price definition (measured vs hypothesised):** on shared dates production equals the fresh provider `Adj Close` times one constant per ETF (1.004-1.024) within 1.1 cent on every date, while production versus `Close` is far from constant and shrinks toward the present (XLK median revision 30% in 2005, 0.3% in 2025). The candidate is higher in every revised case. Proposed cause: production holds dividend-adjusted closes (yfinance default `auto_adjust=True`, taken between 2026-03-13 and the next ex-dividend date); unproven because the original settings were never recorded. The candidate is explicit provider `Close`; it is not total return and provider corporate-action treatment is not independently verified.
- **Event analysis (production JS via `sector_event_coverage.js`, offline; not a browser check):** 10 XLRE/XLC rows for events before listing (previously shown mostly as 0.00%, two with non-zero T+252 from a fabricated baseline) become omitted; the 2026-02-28 event gains T+22 for all 11 ETFs (T+252 still unavailable, 149 observations after the baseline); on overlapping cells endpoint and baseline dates are identical and T+252 returns change by a median 2.16 pp (max 5.48 pp; T+1 max 0.11 pp, T+5 max 0.98 pp, T+22 max 1.10 pp). The known event-offset issue and baseline convention were not altered.
- **Tools added (read-only):** `sector_candidate_compare.py` (date-based comparison; `py sector_candidate_compare.py --production ... --candidate ... --out-json ...`), `sector_event_coverage.js` (production-function harness), `tests/test_sector_candidate_compare.py` (24 tests, 0 skipped). Staging also holds the recording driver, report builder and evidence files.
- **Recommendation:** ACCEPT all 11 series as whole-series replacements, conditional on D1 (price definition) and D2 (authorization to remove 2,710 XLRE and 3,388 XLC pre-listing records). Promotion is NOT done and needs a separate approved step (Stage 2D3: backup, atomic copy of dataset then sidecar, `--verify`, suites, browser check; the real-copy test in `tests/test_sector_tracker.py` expects the old leading fill and must be updated at that time).
- **Backup:** `archive\pre_stage2d2_candidate_review_20261002_025917\` (previous `PROJECT_CONTEXT.md` and `STAGE1B_STATUS.md`).
- **Frontend change:** none.

---

## Stage 2D3 Sector Promotion and Presentation Verification (2026-10-02 UTC — production `sector_historical.json` UPDATED; COMPLETE)

Full record (hashes, timestamps, per-ETF changes, tests, browser checks, rollback): `staging_stage2d2_20261002_023649\STAGE2D3_PROMOTION_RECORD.md`. Backup: `archive\pre_stage2d3_sector_promotion_20261002_031826\` (old dataset `E9649245...0247`; no production sector sidecar existed before).

- **Promotion:** the reviewed staged dataset (`EEA98904...3345`) copied byte-for-byte, then a corrected sidecar (`8C64BFA1...36CB`) — two separate atomic writes with restore-on-failure (rehearsed offline). Promotion time `2026-10-02T03:19:51Z`, kept separate from the retrieval time `2026-10-02T02:37:21Z`. Metadata correction: `request.timeout_seconds` 30 → null (not forwarded; library default applied) with the original staged sidecar hash `AAF31C4B...1164` recorded; the staged sidecar itself is untouched. No provider request, collector change or download rerun.
- **Frontend:** `app.js` only — shared helper `appendSectorPriceDefinitionNote` adds the price-definition line in both modes, plus an event-mode line naming ETFs with no history before the event (display only; formulas, horizons, baselines and skip logic unchanged). README banner corrected.
- **Tests:** sector tracker 56 (was 52; real-shape test repointed to the preserved legacy file, `TPromotedProduction` added), candidate compare 24, commodity 60, coverage audit 26, stage2c review 13, data status 35/0, event analysis 940/0 (was 925; section 18 added), both `node --check` and sector `--verify` clean, coverage audit with `--as-of 2026-10-01` exit 0.
- **Browser (real clicks + live-page reads):** data status ends 2026-10-01; snapshot has 11 rows; Lehman/Fukushima/OPEC show no XLRE/XLC rows and name them unavailable; 2026-02-28 has T+22 for all 11 ETFs and T+252 unavailable; Event → Latest Snapshot clears event state; disclosure visible in both modes; Gold/WTI unchanged; browser values equal the staged production-function results (80 of 80 compared cells); 0 errors during the interaction round trip (page-load errors not captured).
- **Limitations:** the 2026-10-01 observation and provider corporate-action treatment are unverified; price returns exclude distributions; event-mode unavailable horizons show only "N/A"; the mixed-date tooltip and event-offset issues remain; a browser with a cached sector file shows old data until a hard reload (open cache-busting item).

---

## Agreed Roadmap (HISTORICAL — Stage 1A era; superseded by "CURRENT STATE" above)

| Stage | Scope |
|-------|-------|
| **1A** (done) | Operational reliability · Truthful data status · Honest empty states · Corrected labels |
| 1B | Backward-filled historical prices · Event-time baselines · Consistent T+1/T+7/T+30 horizons · Incomplete event windows flag |
| 1C | Safe data refresh workflow · Collector scheduling · Progress reporting |
| 2 | Energy-sector deep-dive (3–5 US/Canada companies) |
| 3 | News ingestion improvements |
| 4 | Geographic event map |
| 5 | Timestamped research journal |
| 6 | Paper-portfolio tools |

*(Historical note: the Stage 1A pass was told not to implement later stages. That limited that pass only and is not a current restriction. This table is kept for the record; the "1B" row's items were delivered or re-planned in later stages — see the current roadmap above.)*

---

## Local Operating Setup

### Folder
The ZIP export contains two nested `Kutun-Terminal-main` folders. The **project root** (contains `index.html`, `app.js`, `tests/`) is the inner one:
```
C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main\
```
(Older notes below that cite the outer path are stale.) The folder is not a Git repository.

### Starting the dashboard
Double-click `start-terminal.cmd`.  
— Requires Python 3.x installed (verified: Python 3.12 via `py` launcher).  
— Serves at `http://127.0.0.1:8000`.  
— Does NOT run data collectors. Opening the dashboard loads whatever JSON files are on disk.

### Stopping the server
Press **Ctrl+C** in the CMD window that `start-terminal.cmd` opened.

### Refreshing data in the browser
Pressing F5 or Ctrl+R reloads the saved JSON files from disk.  
It does NOT fetch new market data. Data is only updated by running the Python collectors manually.

### Updating market data (manual) — see "CURRENT STATE" for which commands are safe
Open a terminal in the project folder and run:

| Collector | Data it writes |
|-----------|---------------|
| `py macro_engine.py` — **UNSAFE as a routine or sector-only refresh** (also rewrites `macro_events.json` and `live_news.json`, back-fills sectors, swallows errors); do not run it to refresh sectors | `live_news.json`, `sector_historical.json`, `macro_events.json` |
| `py sector_tracker.py --output-dir <existing staging dir>` (Stage 2D1; sector-only; also writes `sector_historical_meta.json`; real requests need an approved plan) | `sector_historical.json` (in the staging dir) |
| `py commodity_tracker.py [--output-dir DIR]` (Stage 2B safety rules; also writes `commodities_data_meta.json`) | `commodities_data.json` |
| `py equity_engine.py` | `equity_data.json` |
| `py finance_tracker.py` | `financial_data.csv`, `aapl_income_stmt.csv`, `aapl_balance_sheet.csv` |

**Do not run collectors while reviewing the dashboard.** Wait for them to finish, then refresh the browser.

### Running tests
Requires **Node.js 18+** on PATH (`app.js` uses `findLastIndex`; the new test uses `structuredClone`). No npm packages. Run from the project root:
```
node --check app.js
node tests/test_data_status.js
node tests/test_event_analysis.js
```
- `tests/test_event_analysis.js` executes the real `app.js` in a `node:vm` context with a DOM built from `index.html` and a recording Chart mock. Assertions tagged `[D1]`–`[D8]` are regressions for suspected defects and are intentionally strict. Mocks are **not** visual browser verification.
- `tests/test_stage1b_suite.py` re-implements event logic in Python. It is **not** verification of production JavaScript.
- `tests/check_js_syntax.py` is a bracket-balance heuristic, not a syntax check.
- Verified 2026-09-30 (after the D5/D6/D7 event-window integrity checkpoint): Node v24.21.0 at `C:\Program Files\nodejs\node.exe`. `node --check app.js` and `node --check tests/test_event_analysis.js` exit 0; `tests/test_data_status.js` 35 passed / 0 failed (exit 0); `tests/test_event_analysis.js` 925 passed / 0 failed (exit 0; also 925/0 under TZ=UTC, America/Toronto, Pacific/Auckland and Asia/Kolkata; sections 16a-16f and 17a-17j cover snapshot validity, dates, gaps and UTC windows). Earlier states: 536/4 (D1-D4/D8), 657/0 (D5/D6/D7), 794/0 (snapshot numeric validity). Tests that pinned replaced conventions were updated and are marked "CHANGED" in the test file (list at its top and in STAGE1B_STATUS.md). Browser behaviour was checked 2026-09-30 by scripted DOM interaction against the running local server, including page-load errors via an instrumented hidden copy of the page; this is not a full visual review. Still open: exchange calendars / missing-session detection, event timestamps/canonical dates, KNOWN EVENT-OFFSET ISSUE (invalid pre-event records between a searched-back baseline and the event can count toward "forward" offsets; event methodology is not settled), data coverage (Lumber, sparse metal histories, stale sectors, price-field provenance), collector/data refresh issues (sector history ends 2026-03-13 and is flagged stale). Set `KUTUN_EVIDENCE=1` to print the actual values behind tagged assertions.

---

## Data Files (Stage 1A baseline — HISTORICAL; commodity dates here are outdated, see "CURRENT STATE")

All files are static snapshots. Dates reflect what was collected, not live exchange data.

| File | Instruments | Approx. date range | Collector |
|------|-------------|--------------------|-----------|
| `commodities_data.json` | 14 | 2005–2026-03 | `commodity_tracker.py` |
| `sector_historical.json` | 11 ETFs | 2005–2026-03 | `macro_engine.py` |
| `equity_data.json` | 61 tickers | 2025–2026-03 | `equity_engine.py` |
| `live_news.json` | Variable | Last run | `macro_engine.py` |
| `macro_events.json` | 12 events | 2008–2026 | Manually curated in `macro_engine.py` |

---

## Known Limitations (Stage 1A — HISTORICAL; see Stage 2A/2D1 sections above for current coverage findings)

### Data
- All data is a snapshot. Nothing is streamed from an exchange.
- News publication date ≠ collection date. Collection time is not recorded by `macro_engine.py`.
- Sector ETF forward-fill (`ffill().bfill()`) is applied during collection. This means gaps (weekends/holidays) are back-filled with prior prices. Individual instrument coverage dates may differ.
- Equity data covers only ~1 year (2025-03 to 2026-03). Longer history requires a new collection run.
- The staleness threshold (30 calendar days) is a simple age warning, not an exchange-calendar freshness check.

### Labels
- "1W RETURN" in the Historical Impact Engine is a **5-trading-day price return** (T+5 index offset, not calendar days). It is NOT a total return; dividend adjustment is not verified in the current dataset.
- Retrospective sector/commodity figures in the Historical Impact Engine are **not validated predictive backtests**. They show what prices did after a historical date.

### Charts
- When a selected timeframe contains no observations (e.g., requesting 1W on a dataset last updated months ago), the chart shows "No data in this period — latest available: YYYY-MM-DD" rather than silently showing full history.

### Stage 1B work remaining (deferred) — HISTORICAL checklist from the Stage 1A pass; superseded by the current roadmap
- [ ] Backward-fill missing price history for equities (< 1 year of data for most tickers)
- [ ] Event-time baseline normalisation (T=0 anchoring for cross-asset comparison)
- [ ] Consistent T+1/T+7/T+30 horizon calculation using actual trading-day index rather than fixed offsets (+1, +5, +22)
- [ ] Flag incomplete event windows (where T+30 is beyond the data range)
- [ ] Safe data refresh: write to a temp file, validate, then atomic rename

---

## Stage 1A Changes Summary (HISTORICAL record)

### Files added
- `start-terminal.cmd` — Windows launcher with port detection and server-readiness check
- `PROJECT_CONTEXT.md` — this file
- `tests/test_data_status.js` — unit tests (no external deps)

### Files modified
- `app.js` — robust loading, per-dataset status tracking, correct labels, chart empty-window fix
- `index.html` — data status panel, label corrections, no dummy sector rows
- `README.md` — operational instructions added; unsupported "live" claims corrected

### Files NOT modified (verified by SHA-256)
- `commodities_data.json`, `sector_historical.json`, `equity_data.json`, `live_news.json`, `macro_events.json`

### Backup location
```
C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\_backup\stage1a_20260911_220303\
```
