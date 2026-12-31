# Private holdings

`data/private/holdings.json` is personal transaction data. It is not a research fixture and it is not committed.

The application reads that file when Portfolio opens. GitHub does not carry it, because `data/private/` is listed in `.gitignore`. Opening the project on another computer shows these holdings only if the file is there. OneDrive can do that when the project folder is the same synced folder. Otherwise copy the file yourself. Keep a backup. A cleared browser does not delete this file, and a new browser does not recreate it.

To add a trade, add one object to the `holdings` array, with a new `id`. Do not type a market value into the file. The screen calculates market value from a dated quote. A later sale can be another transaction with `"side": "sell"` and a positive quantity. The screen subtracts that quantity. It does not calculate tax lots.

Fees `null` means unknown, not zero. The schema name is `kutun_holdings_v1`. Existing equity rows stay valid without `instrument_type`. An option row uses `instrument_type` `call` or `put`, `quantity` as contracts, and stores `strike`, `expiry` and `multiplier`. Do not record a long call as 100 shares. Adding a row with a new `id` leaves earlier rows unchanged. Repeating the same `id` is a duplicate and is rejected.

`data/private/ledger.json` is optional. Create it only when cash, deposits, withdrawals, dividends, fees or dated account values are actually known. Do not invent a balance. The schema name is `kutun_ledger_v1`.

```json
{
  "schema": "kutun_ledger_v1",
  "cash": { "amount": 0, "currency": "CAD", "asOf": "2026-12-24" },
  "flows": [
    { "id": "dep-1", "date": "2026-12-14", "type": "deposit", "amount": 421.70, "currency": "CAD", "amountCad": 421.70 }
  ],
  "valuations": [
    { "date": "2026-12-14", "accountValueCad": 421.70 },
    { "date": "2026-12-24", "accountValueCad": 479.90 }
  ]
}
```

`type` is `deposit`, `withdrawal`, `dividend`, `fee`, `buy` or `sell`. `amountCad` may be omitted when `currency` is `CAD`. A missing file leaves cash, contributions, account value and account returns as not recorded. Buys and sells in this ledger are cash movements; the share record stays in `holdings.json`. Account time-weighted and money-weighted returns use `valuations` together with deposits and withdrawals. Current holdings are not projected backward to fill a missing valuation.

`data/private/reviews.json` stores daily review snapshots, planning assumptions, attribution notes, and catalyst-date revisions. A saved review id is not rewritten by a later refresh. The schema name is `kutun_reviews_v1`.

`data/private/coverage.json` stores research coverage candidates, claim status, and optional hypothetical allocation previews. Those records are not holdings and not trades. The schema name is `kutun_coverage_v1`.

`data/private/research-queue.json` stores reviewed flags and short notes for the Valuation research queue. Those records are not trades. The schema name is `kutun_research_queue_v1`.

`data/private/thesis.json` is the same kind of private file for the personal thesis and its revisions. The schema name is `kutun_thesis_v1`. The application reads it when Research opens. If the file is missing and this browser still has a thesis, Research offers a one-time import and does not overwrite a file that already has records. A later save from the thesis screen writes the file again. GitHub does not carry it. Copy the file, or use the same OneDrive folder, to open it on another computer. Keep a backup. Public copy actions omit holdings and journal text unless a private include option is checked.
