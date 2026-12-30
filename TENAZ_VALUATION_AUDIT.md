# Tenaz valuation audit, 29 Dec 2026

This audit reviews the existing Base model. Assumptions were not changed to match the share price. Passing tests do not prove the valuation is correct. The frozen baseline files were not overwritten.

## Update, 29 Dec 2026, lease double count

The Q3 2026 MD&A, published 2026-11-04, states that net cash payments on the Triton 10 barge and Shelf Drilling Winner contracts are included in capital expenditures. The same report’s May 6 guidance update added capital for the long-term workover barge. Forecast capex in the Base DCF is taken from that company capex measure. Deducting the C$249.787M lease liability as well counted remaining lease cash twice.

Verified fix: `deductLeases` now defaults to 0. The prior deduction remains a sensitivity. After the fix, Base common equity is C$7.55 and Reserve NAV after tax is C$25.17. The frozen C$7.07 reconstruction still deducts leases, because that was the frozen setting. IFRS cash flow still classifies lease principal as financing; nine-month 2026 principal was C$3.356M. That presentation conflict is disclosed. The liability is 100% of the contracts; partners are billed for their share.

Other unresolved items were not changed to match CAD 46.72: opening Netherlands tax base remains zero; a C$500M tax-base sensitivity raises Base common equity to about C$11.34 and is not adopted. Basic shares remain 33,062 thousand at 2026-09-30. Diluted average shares remain unused. Decline rates and the Q4 production add remain assumptions. An independent growth forecast is in `model/tenaz-growth.js` and is not the Base DCF.

## Observation used

- TNZ raw close: CAD 46.72 on 2026-12-29, Yahoo Finance TNZ.TO, retrieved 2026-12-30T00:40:38Z. Source file: `model/tnz-market.json`.
- Company sources checked on 29 Dec 2026:
  - Q3 2026 report, published 2026-11-04: https://www.tenazenergy.com/s/Q3-2026-Report.pdf
  - Operational update, published 2026-12-14: https://www.tenazenergy.com/s/Operational-Update-and-Increased-Credit-Facility-December-14-2026.pdf
  - 2025 AIF figures already stored in `model/tenaz-data.json`, published 2026-03-11.

## Method comparison

| Method | Result | Why it differs |
|---|---|---|
| Base DCF common equity | C$0.00 | Algebraic residual about -C$0.01. Claims exceed modelled asset value, so common equity is floored at zero. |
| Bull DCF | C$31.57 | TTF +20%, capital efficiency C$16k, all probable developed, risked 2C included. Still below the recorded close. |
| Reserve NAV, after tax, 10% | C$17.62 | Evaluator values at 31 Dec 2025 prices, not the Base TTF path. |
| Comparables | C$32.28 | Vermilion EV/FFO 4.32x only, dated 2026-10-30. Not a peer range. |

These methods answer different questions. The DCF uses a finite booked-reserve forecast, a declining TTF hypothesis, hedges, tax, capex and abandonment. NAV uses the evaluator's 2025 price deck. Comparables use one peer multiple. None of them is fitted to CAD 46.72.

## Production

- Reported fact: Q3 2026 production 22,122 boe/d. Source: Q3 2026 report, 2026-11-04.
- Company guidance: 2026 average 19,500-22,500 boe/d, toward the lower end; 2027 26,000-30,000 boe/d. Same report.
- Model result: 2027 average about 28,145 boe/d, inside guidance.
- Model result: Q4 2026 about 24,639 boe/d. If the first nine months stayed at the Q3 rate, full-year 2026 would be about 22,756 boe/d, slightly above the 2026 guidance high. That is a calibration concern, not a proven arithmetic error. The +3,000 boe/d Netherlands add is an assumption.
- PDP, PDNP, PUD and probable are separate increments. 2C is excluded from Base. Production continues through 2033 and stops in 2034 when booked caps are reached. The economic-limit test does not bind on the Base path.
- Netherlands decline 18% and Canada decline 25% are assumptions, not disclosed rates.
- Capacity cap is an assumption. The 14 Dec 2026 release says the K17-FA-1 platform is at about 40 MMcf/d gross, and that combined well deliverability is expected to exceed throughput during most of 2027.

## Cash flow

- Base TTF path starts at EUR 85/MWh and falls toward the mid-30s. It is a hypothesis, not the 15 Dec 2026 forward screen.
- Q4 2026 model hedge settlement is about -C$173.7M. The Q3 report recorded a realized pre-tax hedge loss of C$54.4M for Q3. The model settlement matches a leg-by-leg recalculation of the stored book.
- 2027 model sales about C$1,556M, hedge about -C$380M, cash tax about C$321M, capex about C$325M. 2027 capex is inside the C$300-350M guidance.
- Opening Netherlands tax base is undisclosed and set to zero. UK losses of C$82.9M are disclosed and unused because the forecast has no UK taxable income.
- After production ends, 2034-2036 cash flow is abandonment spending. That is included in the DCF. Later years are zero.

## Equity bridge

Base enterprise value is about C$526.9M. Applied claims include the stub, November coupon, working-capital deficit, notes carrying value C$311.5M, and lease liabilities C$249.8M. Associate book value is added.

Q3 2026 report: current lease obligations C$80.815M and non-current C$168.972M, total C$249.787M. Company net debt of C$366.1M excludes current leases. The same report says the net cash payments on the Triton 10 barge and Shelf Drilling Winner contracts are included in capital expenditures. The 6 May 2026 guidance update also added capital for the long-term workover barge.

The model deducts leases because `deductLeases` defaults to 1, on the note that lease payments are financing cash flows and are not inside forecast capex. Forecast capex is set from company capex guidance. Forecast UFCF has no separate lease line. That combination can count remaining lease cash twice if guided capex already includes those payments. It is not treated as a verified arithmetic fix in this pass, because:

- the non-GAAP capex reconciliation is still cash-flow exploration and evaluation plus property and equipment;
- nine-month 2026 lease principal of C$3.356M is shown in financing cash flow;
- the lease liability is 100% of the contracts, while Tenaz working interest is 45.6% to 60% and partners are billed for their share.

With the lease deduction turned off, and nothing else changed, Base algebraic value is about C$7.55 per share. That sensitivity is not a new Base case and was not used to match the share price.

Derivative liability C$358.6M, decommissioning C$353.2M and earn-out C$26.1M are not deducted again, because settlements, abandonment and the earn-out are in the forecast. Tests confirm that changing those balances does not change value.

Shares: 33,062 thousand basic at 2026-09-30. The Q3 diluted weighted average is disclosed and not used.

## Discounting and life

- Discount rate 12% is a judgment, not a measured WACC.
- Cash flows are nominal. Discounting uses mid-period timing from the valuation date 2026-12-15.
- EUR amounts convert at the model EUR/CAD of 1.61.
- There is no terminal value. Life ends with booked reserves.
- Raising the discount rate can raise value because late abandonment is a large negative cash flow. The reverse solve therefore does not treat discount rate as a simple lever.

## Verified calculation errors

None were confirmed as arithmetic errors in this pass. No calculation fix was made.

The lease treatment is a disclosure conflict and a possible double count. It remains an unresolved methodology item, separate from any assumption change.

## Unresolved assumptions

- Netherlands opening tax base.
- Decline rates and the Q4 production add.
- Lease treatment versus guided capex.
- Base TTF path versus forwards.
- 2C conversion economics: timing, capex, operating cost, tax and abandonment are not separately modelled. Company chance of development is 63% and is not a guaranteed conversion rate.
- Year-end 2026 reserves are not yet in the file.
- Diluted share count is disclosed and not used.
- Whether McDaniel reserve NPVs already deduct rig and barge lease cash is not stated in the stored AIF extracts.

## What would justify the recorded price

On the tested one-variable ranges, a constant TTF shift of about +32.1 EUR/MWh matches CAD 46.72. Decline, capital efficiency, discount rate and full 2C conversion do not. The price is not uniquely identified by one assumption.
