# Development handoff — 23 Dec 2026

Portfolio and Watchlist redesign. The landing screen is now a compact holdings dashboard. The daily review report moved into Research / Theses. Nothing was committed or pushed. Market data was not refreshed for this pass.

The previous handoff said HEAD was `8d57346` with four unstaged equity and commodity files. That was stale. This pass started on `main` at `0544928`, with a clean tree. `0544928` already recorded the 23 Dec market refresh.

## 1. Git

Branch `main`. HEAD `0544928` (`Record the 23 Dec 2026 market refresh so the equity history and the partial commodity snapshot stay with their sidecars.`). Not committed. Not pushed.

Changed files:

- `app.js`
- `holdings.js`
- `index.html`
- `research/review.js`
- `tests/test_private_holdings.js`
- `ui/design.css`
- `DEVELOPMENT_HANDOFF.md`

## 2. Default Portfolio screen

The opening screen now contains:

- Header **Portfolio**, a secondary **Refresh** action that reloads the saved holding and observation, and a **More** menu.
- Three summary values: recorded holdings value, cost before fees, and unrealized price P&L with percentage.
- One quote-date/status line. When fees are unknown it says **Before fees** once. It also says cash is not included.
- A holdings table with Company and ticker, Shares, Bought, Entry price, Current price, and Return as percentage plus currency amount.
- An ownership card labeled **Ownership of recorded portfolio**, with owner bar **Developer · 100%**, a compact donut, and legend **Developer**.
- A compact watchlist with an empty state and one **Add to watchlist** action. The form stays closed until that action is used.

The review report is no longer on this screen. Price source, currency, basis, freshness, and retrieval details sit behind **Price details**. Backup, reload, market-data jobs, and storage notes sit in **More**.

On the saved Tenaz lot and the eligible 22 Dec 2026 observation, the screen rendered CAD 485.40, CAD 421.70, CAD 63.70 and 15.11% from the data. Those figures are not hardcoded in the page.

## 3. Where research and review moved

**What changed since my last review?** now lives in Research / Theses.

- Research header has **Position review**.
- A holding row opens a compact drawer with **Open research**, **Open valuation**, and **Review position**, plus owner, cost, and lot lines.
- Disclosures, catalyst editors, attribution notes, model limitations, evidence gaps, planning assumptions, scenario copies, and review save/packet controls remain in that review view.
- Existing review, thesis, valuation, and private records were reused. The review workspace is not nested inside a holding card.

## 4. Scrolling defect and fix

The Portfolio tab could not scroll. `body` and `main` use `overflow: hidden`, `.tab-content` is `height: 100%`, and `#portfolio` had no vertical overflow. The long review report sat inside the same tab, so content taller than the viewport was clipped. `#portfolio-root` only allowed horizontal overflow.

Fix: `#portfolio.tab-content.active` is the single vertical scroll surface (`overflow-y: auto`, `overflow-x: hidden`, `min-height: 0`). Portfolio CSS is scoped to `#portfolio`. Research keeps its own overflow rules. The relocated review view scrolls inside `#research-review`.

Keyboard Page Down, Page Up, Home, and End move that Portfolio surface. Expanding a row increases the scroll height, and End reaches the watchlist.

## 5. Ownership chart

The chart uses Chart.js, already loaded by the app. It reads recorded holdings market value by owner. The stored owner id remains `Me`. The display label is **Developer**. The current one-owner book shows 100%. Empty or unpriced books show no fake allocation.

This chart is attribution of recorded assets. It is not sector allocation, position weighting, or future pooled-fund ownership. Trade authorship is not treated as fund ownership. A later multi-owner book would be labeled as a share of recorded holdings value. Actual fund ownership needs a separate contribution or unit ledger and is outside this milestone.

The personal holding is still read from `data/private/holdings.json`. It is not hardcoded into the Portfolio paint path.

## 6. Private records

Confirmed unchanged after reload and tests:

- `data/private/holdings.json` — 397 bytes, SHA256 `2EFD84D41819827B4B6DF91036F915655633D02CA76522C5885DA238F3FAD134`
- `data/private/thesis.json` — 9076 bytes, SHA256 `F526DD94DD50F09E014A438C22E9BE1701103A22F26E95F394CD57FA3AC7E29F`
- `data/private/reviews.json` — 2026 bytes, SHA256 `570157E145CA56147EAE1D9D7B1E7354838D0FC404C822C65C964305742A2AE0`

The saved Tenaz lot is still one transaction, owner `Me`, 10 shares, entry CAD 42.17. The saved review snapshot `review-2026-12-23T17:25:08.979Z` is still present. Reload kept the holding on screen. No automatic download ran.

## 7. Tests and viewport checks

Passed:

- `node tests/test_private_holdings.js`
- `node tests/test_review_workspace.js`
- `node tests/test_quote_and_peers.js`
- `py tests/test_holdings_file.py`
- `py tests/test_review_file.py`

Added checks cover Developer display, one-owner 100% attribution, and empty or unpriced ownership.

Browser checks at 100% zoom, using the saved holding and eligible observation:

- 1440×900: one Tenaz row, required columns present, Developer 100%, no review report, Portfolio overflow-y auto, no page horizontal scrollbar.
- 1920×1080: same holdings and ownership; the landing content fitted without leftover page overflow.
- 768×900: summary cards stacked, table columns remained measurable, no page horizontal scrollbar, ownership and watchlist reachable by scrolling.

Research opened the saved Tenaz thesis. Position review opened the relocated report and scrolled. Valuation still opened the Tenaz workspace.

## 8. Screenshots

Before, 1440×900 pane:

- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-before-1440.png`

After:

- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-after-1440-full.png`
- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-after-1920-full.png`
- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-after-768-full.png`
- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-after-768.png`
- `C:\Users\yigit\AppData\Roaming\Cursor\browser-screenshots\portfolio-after-768-scrolled.png`

The Cursor browser pane is narrower than 1440 and 1920, so those pane captures crop the right side. The full-viewport files above are the 100% zoom captures used for layout review.

## 9. Startup

```
py material_feed.py --serve 8765
```

Open `http://127.0.0.1:8765/` and choose Portfolio & WL.

## 10. Remaining issues and next milestone

- The review view is still a long working report. That is intentional now that it is off the Portfolio landing screen.
- Trusted mouse-wheel input was not separately confirmed in the automation pane. The Portfolio tab is the overflow surface, keyboard scrolling worked, and scrolling a nested control moved that same pane.
- Future pooled-fund ownership is still undefined. Do not infer it from the current owner bar.

Next recommended milestone: keep the relocated review workspace easy to scan, then add a contribution or unit ledger only if pooled-fund ownership becomes a real requirement.
