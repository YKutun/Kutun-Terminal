"""Independent Python recalculation of one annual cash flow (2029) and the Tenaz DCF value.

The JavaScript engine is run once to obtain its inputs and outputs. Every figure checked here is
recomputed in Python from the raw inputs and model/tenaz-data.json, with its own date arithmetic,
hedge payoffs, unit conversions, discounting and equity bridge.
"""
import json
import math
import os
import shutil
import subprocess
import unittest
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DUMP_JS = r"""
const T = require('./model/tenaz-model.js');
const D = require('./model/tenaz-data.json');
const inputs = T.buildDefaultInputs(D);
const r = T.evaluate(D, inputs);
process.stdout.write(JSON.stringify({
  inputs: inputs,
  baseDate: T.BASE_DATE,
  periods: T.PERIODS.map(p => ({ key: p.key, start: p.start, end: p.end, days: p.days, quarterly: p.quarterly, quarters: p.quarters })),
  rows: r.forecast.rows,
  caps: r.forecast.caps,
  ev: r.dcf.enterpriseValue,
  equity: r.bridge.equityValue,
  perShare: r.perShare
}));
"""


def d(iso):
    return date.fromisoformat(iso)


def year_frac(a, b):
    return (d(b) - d(a)).days / 365.25


def avg_exponential(q0, eff, t0, dt, steps=20000):
    """Average of q0 * (1 - eff) ** t over [t0, t0 + dt] by midpoint integration."""
    h = dt / steps
    return sum(q0 * (1 - eff) ** (t0 + (i + 0.5) * h) for i in range(steps)) / steps


def payoff(kind, strike, price):
    return {
        "swap": strike - price,
        "boughtPut": max(strike - price, 0.0),
        "soldPut": -max(strike - price, 0.0),
        "soldCall": -max(price - strike, 0.0),
        "boughtCall": max(price - strike, 0.0),
    }[kind]


@unittest.skipUnless(shutil.which("node"), "node is required to run the JavaScript engine")
class ValuationCrossCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run(["node", "-e", DUMP_JS], cwd=ROOT, capture_output=True, text=True, check=True)
        cls.m = json.loads(out.stdout)
        with open(os.path.join(ROOT, "model", "tenaz-data.json"), encoding="utf-8") as fh:
            cls.data = json.load(fh)
        cls.S = cls.m["inputs"]["scalars"]
        cls.series = cls.m["inputs"]["series"]
        cls.rows = {r["key"]: r for r in cls.m["rows"]}
        cls.periods = {p["key"]: p for p in cls.m["periods"]}

    def x(self, key, period):
        return self.series[key][period]

    def test_base_production_rate_first_quarter(self):
        S, p = self.S, self.periods["2026Q4"]
        t0 = year_frac(self.m["baseDate"], p["start"])
        dt = p["days"] / 365.25
        uptime = 1 - self.x("downtime", "2026Q4")
        expected = (avg_exponential(S["nlBaseRate"], S["nlBaseDecline"], t0, dt)
                    + avg_exponential(S["caBaseRate"], S["caBaseDecline"], t0, dt)) * uptime
        self.assertAlmostEqual(self.rows["2026Q4"]["baseBoe"], expected, delta=0.01)

    def test_annual_cash_flow_2029(self):
        S, k = self.S, "2029"
        r, p = self.rows[k], self.periods[k]
        days, dt = p["days"], p["days"] / 365.25
        t_start = year_frac(self.m["baseDate"], p["start"])
        infl = (1 + S["inflation"]) ** max(0.0, t_start)

        # prices
        cap = self.x("priceCap", k)
        ttf = min(self.x("ttf", k), cap) if cap > 0 else self.x("ttf", k)
        self.assertEqual(S["ttfMode"], "direct")
        eurcad, usdcad, wti = self.x("eurcad", k), self.x("usdcad", k), self.x("wti", k)
        nl_gas_price = ttf * eurcad * S["mwhPerMcf"] * self.x("nlRealizedFactor", k)
        ngl_price = wti * usdcad * S["nglPctWti"]
        oil_price = (wti - self.x("wcsDiffUsd", k)) * usdcad * S["caOilRealizedFactor"]
        ca_gas_price = self.x("aeco", k) * S["gjPerMcf"] * S["caGasRealizedFactor"]

        # volumes (production rates are taken from the engine; checked separately above)
        nl, ca = r["nlBoe"], r["caBoe"]
        nl_gas = nl * (1 - S["nlNglShare"]) * 6
        nl_ngl = nl * S["nlNglShare"]
        ca_oil, ca_ngl = ca * S["caOilShare"], ca * S["caNglShare"]
        ca_gas = ca * (1 - S["caOilShare"] - S["caNglShare"]) * 6

        sales_nl = (nl_gas * nl_gas_price + nl_ngl * ngl_price) * days / 1000
        sales_ca = (ca_oil * oil_price + ca_ngl * ngl_price + ca_gas * ca_gas_price) * days / 1000
        sales = sales_nl + sales_ca
        royalties = sales_nl * S["nlRoyaltyRate"] + sales_ca * S["caRoyaltyRate"]
        opex = ((S["nlFixedOpexPerYear"] * (nl > 0) + S["caFixedOpexPerYear"] * (ca > 0)) * dt
                + (nl * S["nlVarOpex"] + ca * S["caVarOpex"]) * days / 1000) * infl
        transport = (nl * S["nlTransport"] + ca * S["caTransport"]) * days / 1000 * infl
        ga = S["gaPerYear"] * dt * infl
        ebitda = sales - royalties - opex - transport - ga

        # hedges: 2029 quarters, a quarter of the year's days each
        prices = {"TTF": ttf, "THE": ttf + self.x("theSpread", k), "AECO": self.x("aeco", k), "WTI": wti}
        fx = {"CAD": 1.0, "USD": usdcad, "EUR": eurcad}
        hedge_nl = hedge_ca = 0.0
        contracts = [c for c in self.data["hedges"]["contracts"] if c["q"] in p["quarters"] and (S["includeAfterQ3Hedges"] or not c.get("after"))]
        self.assertTrue(contracts, "2029 should carry hedges entered after Q3 2026")
        for c in contracts:
            part = 0.0
            for kind, vol, strike in c["legs"]:
                part += payoff(kind, strike, prices[c["index"]]) * vol * days / 4 * fx[c["currency"]] / 1000
            if c["index"] in ("TTF", "THE"):
                hedge_nl += part
            else:
                hedge_ca += part
        hedge = hedge_nl + hedge_ca
        extra = self.x("extraSwapVolume", k)
        if extra > 0:
            hedge += (self.x("extraSwapPrice", k) - ttf) * extra * days * eurcad / 1000

        # capital, tax, working capital, abandonment
        self.assertFalse(r["devCapexHalted"])
        capex = self.x("capexMaint", k) + self.x("capexDev", k) + self.x("capexExpl", k)
        windfall = max(0.0, sales_nl - self.x("windfallThreshold", k) * nl_gas * days / 1000) * self.x("windfallRate", k)
        prior = self.rows["2028Q4"]
        wc_change = sales / dt * S["workingCapitalPct"] - prior["sales"] / (prior["days"] / 365.25) * S["workingCapitalPct"]
        spent_before = sum(row["abandonment"] for row in self.m["rows"] if row["start"] < p["start"])
        self.assertLess(spent_before, S["abandonmentTotal"])
        abandonment = self.x("abandonmentSpend", k) * infl
        # tax uses abandonment, so it is recomputed after the spend is known
        share = nl / (nl + ca)
        nl_opex = (S["nlFixedOpexPerYear"] * dt + nl * S["nlVarOpex"] * days / 1000) * infl
        ca_opex = (S["caFixedOpexPerYear"] * dt + ca * S["caVarOpex"] * days / 1000) * infl
        nl_tr = nl * S["nlTransport"] * days / 1000 * infl
        ca_tr = ca * S["caTransport"] * days / 1000 * infl
        nl_capex, nl_ab = capex * share, abandonment * share
        nl_field = sales_nl - sales_nl * S["nlRoyaltyRate"] - nl_opex - nl_tr + hedge_nl - ga * share
        cit_profit = nl_field - S["taxCapexDeduction"] * nl_capex - nl_ab
        uplift = S["spsUpliftCost"] * (nl_opex + ga * share + nl_ab) + S["spsUpliftCapex"] * nl_capex
        sps_profit = cit_profit - uplift
        cit, sps_rate = S["nlCitRate"], S["nlSpsRate"]
        if sps_profit > 0 and sps_rate > 0 and cit < 1:
            sps_tax = sps_profit * (sps_rate - cit) / (1 - cit)
            cit_tax = cit * max(0.0, cit_profit - sps_tax)
        else:
            sps_tax, cit_tax = 0.0, cit * max(0.0, cit_profit)
        ca_field = sales_ca - sales_ca * S["caRoyaltyRate"] - ca_opex - ca_tr + hedge_ca - ga * (1 - share)
        ca_tax = S["caCashTaxRate"] * max(0.0, ca_field - S["taxCapexDeduction"] * capex * (1 - share) - abandonment * (1 - share))
        cash_tax = cit_tax + sps_tax + ca_tax + windfall + max(0.0, ebitda + hedge - S["taxCapexDeduction"] * capex) * self.x("cashTaxRate", k)
        ufcf = ebitda + hedge - cash_tax - capex - wc_change - abandonment

        for name, mine, theirs in [("sales", sales, r["sales"]), ("royalties", royalties, r["royalties"]),
                                   ("opex", opex, r["opex"]), ("transport", transport, r["transport"]),
                                   ("EBITDA", ebitda, r["ebitda"]), ("hedge", hedge, r["hedge"]),
                                   ("cash tax", cash_tax, r["cashTax"]), ("capex", capex, r["capex"]),
                                   ("working capital", wc_change, r["wcChange"]), ("abandonment", abandonment, r["abandonment"]),
                                   ("UFCF", ufcf, r["ufcf"])]:
            with self.subTest(item=name):
                self.assertAlmostEqual(mine, theirs, delta=max(0.01, abs(theirs) * 1e-9))

    def test_dcf_and_equity_bridge(self):
        S = self.S
        val = d(S["valuationDate"])
        ev = 0.0
        stub = 0.0
        for row in self.m["rows"]:
            start, end = d(row["start"]), d(row["end"])
            if end < val:
                continue
            frac = 1.0
            if start < val <= end:
                remain = (end - val).days + 1
                frac = remain / row["days"]
                mid = val + timedelta(days=remain // 2)
                stub += row["ufcf"] * (1 - frac)
            else:
                mid = start + timedelta(days=row["days"] // 2)
            t = max(0.0, (mid - val).days / 365.25)
            ev += row["ufcf"] * frac / (1 + S["discountRate"]) ** t
        self.assertAlmostEqual(ev, self.m["ev"], delta=0.01)

        debt = self.data["debt"]
        bal = self.data["statements"]["data"]["9M2026"]["balance"]
        wc = -sum(c[1] for c in debt["netDebtQ3"]["components"][:3])
        notes = -debt["notes"]["carrying"]
        leases = -(debt["leases"]["current"] + debt["leases"]["nonCurrent"]) if S["deductLeases"] else 0
        associate = next(v for label, v in bal["nonCurrentAssets"] if "associate" in label)
        # derivative liability, decommissioning and the earn-out are already in the cash flows
        equity = ev + stub + wc + notes + leases + associate
        self.assertAlmostEqual(equity, self.m["equity"], delta=0.01)
        self.assertAlmostEqual(equity / S["dilutedShares"], self.m["perShare"], places=6)

    def test_unit_conversions(self):
        S = self.S
        r = self.rows["2027Q1"]
        self.assertAlmostEqual(r["ttfCadMcf"], r["ttf"] * r["eurcad"] * S["mwhPerMcf"], places=9)
        self.assertAlmostEqual(r["gasMcfd"], (r["nlBoe"] * (1 - S["nlNglShare"]) + r["caBoe"] * (1 - S["caOilShare"] - S["caNglShare"])) * 6, places=6)


if __name__ == "__main__":
    unittest.main()
