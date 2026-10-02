# DATA_COVERAGE_AUDIT.md - Stage 2A (2026-09-30)

Diagnosis only. No dataset, collector, `app.js` or `index.html` was changed, no collector was run, no market data was downloaded.

**Evidence labels used below:** `[EXECUTED]` = produced by a command run in this pass (audit script, read-only backup comparison, tests); `[CODE]` = read from source, not executed; `[UNVERIFIED]` = hypothesis or not checked; `[BLOCKED]` = check refused by automatic review or not run.

## 0. Reproduce

```
py coverage_audit.py --as-of 2026-09-30 --annual Gold,Platinum,Palladium,Lumber
py coverage_audit.py --as-of 2026-09-30 --json          (full per-series report incl. all windows)
py tests/test_coverage_audit.py                          (26 fixture tests)
```

- The audit date is a required argument; every age, future-date and window result is relative to it (this report: **2026-09-30**).
- The script only reads the three price datasets, never writes, never imports a collector or `yfinance`, and makes no network call (these properties are tested).
- Not covered by the audit: `financial_data.csv`, `aapl_*.csv` (not dashboard price histories), `live_news.json`, `macro_events.json`.
- Vocabulary: a *calendar gap* is two consecutive usable observations more than 7 calendar days apart; it is **not** a confirmed missing trading session. A *usable observation* has a real ISO date and a finite price (zero and negative are usable and reported separately). Windows use the documented Latest Snapshot policy (inclusive cutoff, calendar-month arithmetic with month-end clamping, MAX floor 2005-01-01) with `--as-of` as "today"; this is an independent re-implementation for diagnosis.

## 1. Coverage summary [EXECUTED, as-of 2026-09-30]

| Dataset | Series | Records each | First .. latest | Latest-price age | Flags |
|---|---|---|---|---|---|
| commodities | 14 | 4,761-5,460 (Lumber 1) | 2005-01-03 .. 2026-09-15 (Brent from 2007-07-30; Lumber 2023-04-10 only) | 15 days (Lumber 1,269) | gaps: Platinum, Palladium, Brent; negative prices: WTI; Lumber single + stale |
| sector | 11 | 5,332 | 2005-01-03 .. 2026-03-13 | **201 days (stale)** | XLRE, XLC leading flat run |
| equity | 61 | 250 (US) / 252 (.TO) | 2025-09-18/19 .. 2026-09-17/18 | 12-13 days | none |

Across all 86 series: **no** invalid dates, duplicate dates (including duplicate JSON keys), unequal date/value lengths, null / non-numeric / non-finite prices, zero prices or future-dated records. Source order is ascending in 85 series (Lumber's single record has no order). WTI Crude has 1 finite negative price (reported, not treated as an error). Equity metadata contains no currency field although US (USD) and `.TO` (CAD) tickers are mixed.

## 2. Reconciling the user's screenshots

### 2a. Platinum and Palladium
- **Long history:** both start 2005-01-03 and end 2026-09-15. [EXECUTED]
- **Absent dated observations, not invalid records:** both series have 0 null/invalid prices; every record is finite. The gaps are dates with no record at all. [EXECUTED]
- Exact counts reproduced from saved data: Platinum **19** gaps over 7 days, largest **63 days, 2006-07-27 -> 2006-09-28**; Palladium **21** gaps, largest **64 days, 2007-09-26 -> 2007-11-29**. (Brent Crude has one 17-day gap, 2009-04-14 -> 2009-05-01.) [EXECUTED]
- Annual usable observations (descriptive context only; Gold is **not** an exchange calendar): [EXECUTED]

| Year | 2005 | 2006 | 2007 | 2008 | 2009 | 2010 | 2011 |
|---|---|---|---|---|---|---|---|
| Gold | 248 | 250 | 252 | 253 | 252 | 252 | 252 |
| Platinum | 213 | 136 | 128 | 115 | 107 | 252 | 252 |
| Palladium | 236 | 175 | 104 | 136 | 180 | 236 | 252 |

  Platinum is sparse 2005-2009 and Palladium 2005-2010; both look dense from 2010/2011 on.
- **Does the renderer draw across the gaps?** [CODE] Yes. Snapshot datasets hold one `{x, y}` point per actual observation. `spanGaps:false` only breaks the line at an explicit `y:null` point (an invalid price). An absent date is not a null point, so the line connects directly from the last point before the gap to the first after it.
- **Does the display compress elapsed time?** [CODE] Yes, also. The x axis is `type:'category'` whose labels are the sorted union of the selected series' dates, so every label gets equal width regardless of calendar distance. A date that no selected series has takes no space at all; a 63-day gap is one step, or a few steps if other selected instruments have dates inside it. Both effects together make sparse years look continuous. The "gap screen" line under the chart is the only on-screen signal. (Rendered pixels were not re-inspected in this pass: browser automation was skipped at the user's request.)
- Plain-English: the history really is long, but for part of it there are far fewer observations than Gold, and the chart neither draws a break nor shows elapsed time for them.

### 2b. Lumber: zero observations versus one observation
- Current file: **1 record, 2023-04-10, price 380.6**, usable, age 1,269 days. Annual counts: 2023: 1. [EXECUTED]
- Window audit, as-of 2026-09-30, one reference date: [EXECUTED for counts; legend/drawing derived from `app.js` [CODE] and consistent with the user's screenshots]

| Window | Cutoff | Finite obs | First/last valid | Legend | Drawn | Percentage |
|---|---|---|---|---|---|---|
| 1W | 2026-09-23 | 0 | - | `Lumber (no data in period)` | nothing | none |
| 1M | 2026-08-30 | 0 | - | same | nothing | none |
| 3M | 2026-06-30 | 0 | - | same | nothing | none |
| 6M | 2026-03-30 | 0 | - | same | nothing | none |
| YTD | 2026-01-01 | 0 | - | same | nothing | none |
| 1Y | 2025-09-30 | 0 | - | same | nothing | none |
| 5Y | 2021-09-30 | 1 | 2023-04-10 / 2023-04-10 | `Lumber` (plain) | one amber baseline marker | `0.00%` |
| MAX | 2005-01-01 | 1 | 2023-04-10 / 2023-04-10 | `Lumber` (plain) | one amber baseline marker | `0.00%` |

- This is the **expected consequence** of the window policy: the lone 2023-04-10 record falls inside the 5Y and MAX windows, so it is a usable first-valid baseline. It is not a calculation bug.
- **Presentation limitation:** a single normalised baseline point shows `0.00%`, which reads as "unchanged"; one observation is not evidence of a zero return over a holding period. The plain legend also hides that the series ends in 2023.
- **Recommendation (not implemented):** a distinct state such as `Lumber (single observation 2023-04-10; return unavailable)`: no 0% point or percentage, date shown. "No data" must not be used where one real observation exists.
- **Why one record at all** - see 3c: the previous saved file held 4,597 Lumber records.

### 2c. Suspected mixed-date tooltip - **UNVERIFIED, NOT REPRODUCED**
- Reported: tooltip header 2005-01-03 with Platinum/Palladium (sometimes Gold) at baseline, plus Lumber at $380.60 although Lumber's only date is 2023-04-10.
- **[BLOCKED / not run]** The browser inspection (live chart config, per-item raw date, parsed x, data index, real canvas hover) was skipped at the user's request, and browser tooling has no hover action (CDP `Input.*` is denied), so a real hover could not have been done in any case. Nothing about the tooltip was verified at runtime.
- **[CODE] hypothesis (strong, unverified):**
  - `index.html` pins Chart.js **4.4.0**. The master chart uses `interaction: { mode: 'index', intersect: false }`, a category x axis whose `labels` are the union of dates, and per-dataset `{x, y}` points of **different lengths**.
  - As recalled from the Chart.js source (not re-read in this pass): `index` mode finds the nearest element, takes its **data-array index**, and then takes `meta.data[index]` from every dataset. That pairs the *i*-th record of each series, not the same date. Lumber's only point (index 0, 2023-04-10) is therefore pulled in whenever any other series' index 0 (2005-01-03) is hovered. The tooltip title comes from the first item (`items[0].label`), and the body label shows no date, so the header date is implied for every row.
  - This matches the screenshot exactly. It would also predict smaller mis-pairings between Gold and Platinum/Palladium wherever their record counts diverge (for example 5Y: Gold 1,247 vs Platinum 1,246 observations): same array index, different dates.
  - Classification if confirmed: **correct plot (x resolved by label) but incorrect tooltip grouping/title**, not misaligned plotting. If not confirmed: another cause. Both remain open.
- **Exact manual reproduction** (http://127.0.0.1:8000, existing server):
  1. FX & COMMODITIES -> Latest Snapshot. Tick Platinum, Palladium, Lumber only; timeframe MAX.
  2. Hover the left-most point. Read the tooltip title and every row. In DevTools console run `masterChart.tooltip.dataPoints.map(p => [p.dataset.label, p.dataIndex, p.label])` and record each row's `label` (its own date) versus the title.
  3. Add Gold and repeat. Then at 5Y hover several x positions after 2006 with Gold + Platinum; compare each row's `p.label` and `p.dataIndex`.
  4. Pass criterion: every row's own date equals the header date, or each row states its own date.
- Not fixed in this pass.

## 3. Provenance (current collector configuration is not proof of how the saved files were made)

### 3a. Collector table [CODE]
| Output | Collector | Provider / symbols | Range / frequency | Price field | Fill / filter | Write | Timestamp / units |
|---|---|---|---|---|---|---|---|
| `commodities_data.json` | `commodity_tracker.py` | yfinance `yf.download`: GC=F, SI=F, PL=F, PA=F, HG=F, ZS=F, BZ=F, CL=F, NG=F, CC=F, **LBS=F**, SB=F, ZC=F, ZW=F | 2005-01-01 .. today, library-default interval (daily) | `Adj Close` if present else `Close`; `auto_adjust` not set, so it depends on the installed yfinance default | `dropna(how='all').ffill()` per series (the ffill is a no-op after dropna); `round(float,2)` | whole-file replace, plain `open(...,'w')` | none; no currency/unit |
| `sector_historical.json` | `macro_engine.py` | yfinance: XLK XLF XLV XLE XLI XLY XLP XLU XLB XLRE XLC | 2005-01-01 .. today, daily | `["Close"]` | **`ffill().bfill()` over the whole frame**, then `dropna` per ticker | whole-file replace | none |
| `equity_data.json` (+`equity_data_meta.json`) | `equity_engine.py` (hardened) | yfinance `Ticker.history(period="1y")` + `info` for 61 tickers | 1 year daily | `Close` (adjustment = library default) | non-finite closes dropped | candidate -> validate -> `os.replace`; sidecar meta | meta has retrieval time; no currency field |
| `financial_data.csv`, `aapl_*.csv` | `finance_tracker.py` | yfinance: ^GSPC, AAPL | 5 years | `Adj Close` else `Close` | none | `to_csv` overwrite | none |

- **Saved-file provenance is weaker than the configuration.** No file records provider version, symbol list, `auto_adjust`, or retrieval time (except the equity sidecar). File modification times are all identical (extraction time) and are not provenance. yfinance/pandas versions are unknown (the version lookup was blocked; there is no requirements file).
- The current `equity_data.json` was **not** produced by the hardened engine: its sidecar says `repair_equity_data.py`, "retrieval time not recorded", 50 non-finite observations removed (all dated 2026-09-18, one per US ticker; the US series end 2026-09-17, the `.TO` series 2026-09-18).
- **Futures:** the `=F` symbols are Yahoo continuous-contract symbols, but no local evidence states roll rule, adjustment or construction -> **unknown**. Price change must not be read as investable total return. Local evidence of instability: between the two saved commodity files, Gold has 1,389 shared dates with different prices (see 3b).

### 3b. Backup-to-current comparison [EXECUTED, read-only]
Files: `_pre_refresh_20260916_214324\commodities_data.json` (SHA-256 `D1BEDA34...`) versus `commodities_data.json` (`ACA04DCD...`). (`_pre_refresh_20260916_214406` holds the same file.) Dates and counts only; no prices were printed. Chronology note: the backup is treated as the earlier save because it ends 2026-03-13 and the current file ends 2026-09-15; the folder names and the older `_pre_repair_checksums.json` could not be fully reconciled with this ordering.

| Instrument | Old records (first..last) | New records (first..last) | Only in old | Only in new | Shared dates with different price |
|---|---|---|---|---|---|
| Gold | 5,327 (2005-01-03..2026-03-13) | 5,455 (..2026-09-15) | 0 | 128 (2023-11-23..2026-09-15) | **1,389** (2020-05-29..2026-03-13; by year 2020:143, 2021:240, 2022:233, 2023:240, 2024:242, 2025:243, 2026:48) |
| **Lumber** | **4,597 (2005-01-03..2023-05-15)** | **1 (2023-04-10)** | **4,596 (2005-01-03..2023-05-15)** | 0 | 1 (2023-04-10) |
| 12 others | 4,634-5,333 (..2026-03-13) | 4,761-5,460 (..2026-09-15) | 0 | 127 each (2026-03-16..2026-09-15) | 0 |

- A refresh **replaced Lumber's 4,597-record history with one record** and nothing in `commodity_tracker.py` objected: demonstrated data loss. The old Lumber history exists in the backup; it was not restored.
- Gold's overlapping history changed on 1,389 dates while the other 12 did not. Cause unknown (provider revision, symbol/contract handling, or adjustment). **Magnitude of the Gold changes and Lumber's old 2023-04-10 price were not measured** (a follow-up query was blocked by review).

### 3c. Specific investigations
- **Lumber (`LBS=F`):** local evidence explains *when* the loss happened (3b) but not *why*. [CODE] consistent explanations, none proven: the multi-ticker download returned almost all-NaN for `LBS=F`, `dropna` kept one row, and the script wrote it over the old history. The collector that produced the earlier 4,597-record save is not preserved, so the earlier symbol is unknown. Precise questions for a later, separate lookup (no replacement symbol is suggested here): (1) What history does the provider return today for `LBS=F` on its own versus inside the 14-ticker request? (2) Which symbol/series produced the 2005-01-03..2023-05-15 save? (3) Is `LBS=F` the intended lumber contract and is it continuous front-month? (4) Is 2023-04-10 genuine?
- **Sparse Platinum/Palladium:** [CODE] the collector drops rows where a ticker is NaN and does not fill them, so sparse years are not filled values; they are dates with no usable provider row (or rows lost in the multi-ticker frame). Which of the two cannot be told from local files. Later check: single-ticker `PL=F`/`PA=F` history for 2005-2010 versus the saved rows.
- **Sectors:** [EXECUTED] XLRE has 2,711 identical leading values ending 2005-01-03 .. 2015-10-08 (first change 2015-10-09); XLC 3,389 through 2018-06-19 (first change 2018-06-20); the nine other ETFs have a leading run of 1. [CODE] this is what `bfill()` produces for pre-inception dates. Original versus filled **cannot be distinguished from the stored data**: the stored file has no flag; the flat run is inference, and internal `ffill` values are indistinguishable from real unchanged prices. Removing `bfill` from code will not repair the stored file. Consequence: snapshot MAX/5Y baselines and old-event returns for XLRE/XLC (e.g., 2008 Lehman) start from invented prices. All sectors end 2026-03-13 (201 days old at the audit date).
- **Equity collector protections:** present [CODE]: last-good load, per-ticker fallback, `MIN_VALID_TICKERS = 30`, `allow_nan=False`, strict re-parse, atomic `os.replace`, sidecar. Missing: no empty-history rejection, no shorter-history guard, no tests for any failure path (none of `tests/` mentions a collector other than this audit's own test).

## 4. Collector failure safety [CODE only; no collector was imported or run]

| Path | `commodity_tracker.py` | `macro_engine.py` (sectors) | `equity_engine.py` |
|---|---|---|---|
| Exception / timeout in download | uncaught; process fails before the write, prior file kept. No timeout argument | caught, prints error, prior file kept; run still ends "completed", exit 0 | per ticker caught -> last-good fallback |
| Empty response | every instrument skipped with "Warning"; **writes `{}` over production** and prints "Successfully saved 0" | `["Close"]` on an empty frame raises, caught, file kept (empty-but-with-columns frames: tickers become empty series and are written) | empty history still returns success; **empty record replaces last-good** |
| One instrument fails | omitted from output; **prior history for it is lost** (replace, no merge) - matches the Lumber loss | ticker with all-NaN written as `[]` (replace) | last-good fallback for that ticker |
| Missing columns / bad values / dates | missing column -> skipped; no date validation | missing ticker column skipped; no validation | non-finite closes dropped; no date validation beyond key length in clean helper |
| Materially shorter history | **no check** (demonstrated by Lumber) | no check | no check |
| NaN / Infinity serialisation | NaN removed; `inf` would be written as the token `Infinity` (invalid strict JSON, breaks `JSON.parse` in the page) | same | `allow_nan=False` + re-parse; safe |
| Interrupted / failed write | non-atomic: file opened for write first, so truncation is possible | non-atomic | atomic via candidate + `os.replace` |
| Can a failed refresh look successful? | yes ("Successfully saved N") | yes (always "Tasks Completed", exit 0) | partial: fallbacks are reported in console/sidecar; exit 1 below threshold |
| Import safety for offline tests | main guarded, but `import yfinance, pandas` at top; download is inside one function, not injectable | same; also `urlopen` without timeout; rewrites `macro_events.json` from a hard-coded list every run | imports only stdlib at top; `yfinance` imported inside `fetch_ticker` (can be stubbed) |

Also [CODE]: `macro_engine.py` regenerates `macro_events.json` from a list in code, so manual edits to the JSON would be overwritten when it runs. [UNVERIFIED, inferred] The documented `py equity_engine.py` begins with `#!/usr/bin/env python3`; the same shebang made `py` fail on this machine for the new audit script (removed there), so the launcher may fail for the existing collectors too. **Executed tests of collectors: none** (no failure-path probes were run; offered and not selected).

## 5. Known open issues carried forward (not repaired here)
| Issue | Production example now (as-of 2026-09-30) |
|---|---|
| Invalid pre-event records may count toward "forward" event offsets | Latent: the audit finds **zero** invalid prices in all 86 series. Not triggered by current saved data |
| Snapshot future-dated observations are not excluded | Latent: zero future-dated records |
| MAX uses a fixed 2005-01-01 floor | Latent: earliest record is 2005-01-03 |
| Event dates are provisional date-only inputs | 12 events, no times/canonical dates |
| Gap screening is not exchange-calendar validation | Platinum 19 / Palladium 21 / Brent 1 flagged gaps; none are confirmed missing sessions |
| Single-observation presentation | Lumber at 5Y/MAX: lone 0.00% point |
| Mixed-date tooltip | UNVERIFIED (section 2c) |
| Invented pre-inception sector prices | XLRE, XLC (section 3c) |

## 6. Ranked next step
| # | Issue | Evidence | User-facing consequence | Files | Offline regression needed | New provider data? |
|---|---|---|---|---|---|---|
| 1 | **Commodity collector can replace good history with degraded data** | Lumber 4,597 -> 1 between saves [EXECUTED]; `{}` write, no fallback, no shrink guard, non-atomic, `Infinity` token [CODE] | Silent loss of an instrument's history; a failed refresh looks successful | `commodity_tracker.py` | fake-downloader tests: empty response, one failed instrument, shorter history, NaN/inf, interrupted write, prior data preserved | No |
| 2 | Sector collector back-fills pre-inception and is stale | XLRE/XLC flat runs; ends 2026-03-13 [EXECUTED] | Invented baselines in MAX/5Y/old events; stale sector view | `macro_engine.py`, stored `sector_historical.json` | same guards + no `bfill` + flag/trim policy | Re-collection needed to repair stored data |
| 3 | Tooltip may attribute different dates to one header | Code reading only [UNVERIFIED] | Misstated dates in multi-series snapshot tooltips | `app.js` | mock cannot prove it; needs real-hover check first | No |
| 4 | Lumber single-observation presentation | 2b [EXECUTED/CODE] | `0.00%` implies no change | `app.js` | window-state test | No |
| 5 | Gold price revisions between saves; futures construction unknown | 1,389 changed dates [EXECUTED] | Returns may shift between refreshes | collectors/metadata | provenance fields | Yes (provider lookup) |
| 6 | Equity engine accepts empty history | [CODE] | Last-good history overwritten by empty record | `equity_engine.py` | stubbed-yfinance test | No |

**Recommended single checkpoint: "Commodity collector safety" (item 1).** Refactor `commodity_tracker.py` so the downloader is injectable; load last-good before any request; per-instrument fallback; reject a candidate whose instrument history is materially shorter than last-good, empty, non-finite or has invalid dates; write a candidate with `allow_nan=False`, re-parse, then `os.replace`; record retrieval time, symbols, price field and explicit `auto_adjust` in a sidecar; non-zero exit on rejection; offline tests with a fake downloader for every row of the table in section 4. No provider data and no refresh are needed first. Lumber's old history can be restored from the backup as a separate, explicit decision. Do **not** refresh everything before those tests pass. Verify the tooltip manually (section 2c) in parallel; it needs no code.

## 7. What this pass did not do
Browser inspection and real hover (skipped by request); executed collector failure probes; yfinance/pandas version lookup; magnitude of Gold changes; any repair.

## 8. Implementation note - Stage 2B (2026-09-30; findings above are unchanged)

Section 6 item 1 (commodity collector can replace good history with degraded data) was addressed in `commodity_tracker.py`: injectable downloader, existing-dataset validation before any request, candidate validation, rejection of candidates that drop stored dates / start later / end earlier, per-instrument retention, strict-JSON atomic write, hash-linked sidecar, exit statuses. Verified only with fake downloaders in temporary directories (`py tests/test_commodity_tracker.py`, 55 tests OK); the earlier section-4 collector findings remain code-reading findings about the OLD collector. No refresh was run, `commodities_data.json` is unchanged and Lumber has not been restored. Items 2-6 of section 6 are untouched. See PROJECT_CONTEXT.md "Stage 2B" and STAGE1B_STATUS.md.