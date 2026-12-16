# Kutun Terminal Development Handoff

Date: 2026-12-16

## 1. Objective and completed workflows

Open Portfolio and read a holding with its owner, dates, entry, fees state, and price change. Add the reported Tenaz lot once. Open the linked thesis, valuation, or timeline. Validate market datasets without replacing them. Record a future catalyst, change only the expected date, and keep the previous window.

## 2. Branch and files

`main` at `07b0f08`. This milestone is uncommitted and was not pushed. `commodities_data.json` and `commodities_data_meta.json` were already dirty and were not edited here.

Changed for this milestone: `holdings.js`, `index.html`, `equity_engine.py` (adds Yahoo `TNZ.TO` for canonical `tsx:TNZ`), `material_feed.py`, `refresh_market_data.py`, `world/timeline-core.js`, `world/timeline.js`, `world/analogues.js`, `world/tenaz-catalysts.json`, `tests/test_workspace.js`, `tests/test_timeline.js`, `tests/test_refresh_market_data.py`, `PROJECT_CONTEXT.md`, `STAGE1B_STATUS.md`.

## 3. Whose browser was written

The holding and the three Tenaz catalyst cards were saved in the browser used to check the app. That is not your own browser profile. In your browser, Portfolio still needs **Add my reported Tenaz position** once. Repeating it does not create a second lot.

## 4. Holding

Owner Me. Account blank. Entered by is separate and was left blank. TSX:TNZ, `tsx:TNZ`. 10 shares on 2026-12-14 at CAD 42.17. Cost before fees CAD 421.70. Fees unknown, not treated as zero. Dated observation CAD 42.11 on 2026-12-15 from TMX Money / QuoteMedia, also printed on stockanalysis.com and ldmicro.com. Market value CAD 421.10. Price change CAD -0.60, or -0.142281%, before fees. Not a total return and not the model value. Storage is `localStorage` key `kutun.holdings.v1` for `http://127.0.0.1:8765` only. Schema 1 books migrate to schema 2 with owner Me. Backup and restore sit under **Backup, owners, and market-data refresh**.

## 5. Commands

App: `py material_feed.py --serve 8765` at `http://127.0.0.1:8765/`.

Validation only: `py refresh_market_data.py --validate-only`.

Market refresh: `py refresh_market_data.py`. Commodities and equities use their own collectors. Sectors are staged and compared, and the production sector file is not replaced. `macro_engine.py` is not run.

News only: `py material_feed.py`.

The new `POST /refresh-market-data` route is in `material_feed.py`. The server process that was already listening on port 8765 was started before that route existed, so the button will not work until that process is restarted. This session did not stop it.

## 6. Coverage and observation dates

Validation on 16 Dec 2026 reported commodities and sectors consistent, and `equity_data.json` readable. Commodity sidecar `as_of_utc_date` is 2026-12-16. Those two commodity files are the uncommitted local edits. Sector latest observation in the sidecar is 2026-10-01. Equity latest valid date in the sidecar is 2026-09-18. `TNZ.TO` is now on the equity request list and is not yet in the saved history. There is no FX collector. Commodity series are not FX. Holdings quotes remain `POST /refresh-quote` (Alpha Vantage `TNZ.TRT`, not OTC). News cache last fetched 2026-12-15T23:41:25Z.

## 7. Timeline and history

World Monitor gains a Timeline. Lanes are monetary policy, elections and policy, geopolitics, supply and demand, and company catalysts. The Tenaz cards are user beliefs or a reporting cycle, not observed December 2026 facts. Market-consensus dates are "not established". Saving an expected date keeps the previous window. Official dates are not edited. A proposed model change is copied only into a new valuation scenario. Base is not edited. The analogue helper uses the last finite price strictly before the event date and does not fill missing prices with zero. Volatility is omitted below 20 return observations. The existing event archive was not repaired in this pass, and no Tenaz historical window was calculated from `equity_data.json` because that symbol is not in the file yet.

## 8. Checks

`node tests/test_workspace.js`, `node tests/test_timeline.js`, and `py -m unittest tests.test_refresh_market_data` passed. `py refresh_market_data.py --validate-only` passed. In the test browser the Tenaz row survived reload, including owner Me, CAD 42.17, CAD 42.11 on 2026-12-15, and -0.142281%. A second add did not duplicate the lot. The gas-stress expected date moved from 2027-01-01 to 2027-05-01 and the previous date stayed on the revision. No download ran by itself.

## 9. Valuation backlog, still open

Full peer pages. Enterprise-value bridges for Serica, Kistos, Harbour, and Ithaca using the latest disclosed share count, known later issuance or buybacks, and the dates of both. LTM metrics rather than six- or nine-month figures. EBITDA, EBITDAX, FFO, cash from operations, and free cash flow kept distinct. A WACC worksheet. The undisclosed Netherlands opening tax base and Canadian pool continuity. NAV versus DCF reconciliation. Only Vermilion is in the Canadian multiple.

## 10. Limitations

Your browser does not yet contain the holding. The in-app refresh button needs a server restart. Pointer dragging on the timeline was not built; the date control is the edit. Sector production data is not auto-promoted. FX is absent. The equity file has no Tenaz history until a refresh succeeds. The historical event engine's older window defects were not closed.

## 11. Walkthrough

Restart the server if you want the refresh button. Open Portfolio. Press **Add my reported Tenaz position** if the row is absent. Read the summary line, then Thesis, Valuation, or Timeline. On the timeline, press **Add Tenaz research catalysts**, change an expected date, and save it. Use **Save as a new scenario copy** only when you want a separate scenario. Base stays as it is.

## 12. Next milestone

Build the four non-Canadian enterprise-value bridges from the latest disclosed share count and any known subsequent issuance or buybacks, with the share-count date and the price date both shown. That is the largest unfinished piece of the comparable-company work, and it does not require pretending the share count was measured on the price date.
