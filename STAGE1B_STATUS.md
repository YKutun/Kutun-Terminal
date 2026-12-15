# Current Status and Backlog

**Last updated:** 2026-12-15 (Stage 3B2.2)
**Working folder:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main`
**Git:** local `main`; `origin` is GitHub `YKutun/Kutun-Terminal` (`stage2-foundation` pushed, not merged)
**Recovery ZIP:** `C:\Users\yigit\OneDrive\Desktop\Kutun-Terminal-main\Kutun-Terminal-main_recovery_20261002_161057.zip`

Stage 1B chart/event/snapshot integrity work is delivered. This file is the concise status/backlog, not a full transcript. Pre-cleanup history: recovery ZIP (`Kutun-Terminal-main/STAGE1B_STATUS.md`, `PROJECT_CONTEXT.md`, `DATA_COVERAGE_AUDIT.md`, `EVENT_DATE_AUDIT.md`) and Git `7f9b987`.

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
| `app.js` | `72F7D17C580DA29C121A8DEBE0A0CDDB67F1228EFDA1526E67894EE9295F0D88` | world-tab hook only |
| `index.html` | `6E77EAF18490D62BA489FEE65EBDD08A248ACBBE02E50CC7524D9313BF2B9950` | World Monitor shell |
| `thesis.js` | `2CFB861064C3583B11FBEE7A593133C036DC8D57C47B1FED9F8C4AD1AAE100E5` | Stage 3A; unchanged in 3B1 |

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
