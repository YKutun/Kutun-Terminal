"""Which daily bars are completed sessions. Rule-based, no network and no dependency.

Holidays are computed from the published exchange rules, not typed in per year.
Unscheduled closures (mourning days, storms) are not known here: a date the rules call a
session but the provider does not return simply stays absent.

Markets
  NYSE   US equities, ETFs, US indices. Close 16:00 New York; 13:00 on early-close days.
  TSX    Toronto. Close 16:00 Toronto; 13:00 on 24 December.
  CME    US-listed futures. Monday to Friday, day bar complete at 17:00 New York.
         Closed on New Year's Day, Good Friday and Christmas; other US holidays trade short.
  ICEEU  Dutch TTF gas futures. Monday to Friday, complete at 18:00 Amsterdam.
  FX     Spot currencies. Monday to Friday, complete once the London date has passed.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from functools import lru_cache
from zoneinfo import ZoneInfo

MARKETS = {
    "NYSE": ("America/New_York", time(16, 0)),
    "TSX": ("America/Toronto", time(16, 0)),
    "CME": ("America/New_York", time(17, 0)),
    "ICEEU": ("Europe/Amsterdam", time(18, 0)),
    "FX": ("Europe/London", None),
}


def easter(year: int) -> date:
    a, b, c = year % 19, year // 100, year % 100
    d, e = divmod(b, 4)
    g = (8 * b + 13) // 25
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    m = (32 + 2 * e + 2 * i - h - k) % 7
    n = (a + 11 * h + 22 * m) // 451
    month, day = divmod(h + m - 7 * n + 114, 31)
    return date(year, month, day + 1)


def _nth(year, month, weekday, n):
    first = date(year, month, 1)
    return first + timedelta(days=(weekday - first.weekday()) % 7 + 7 * (n - 1))


def _last(year, month, weekday):
    day = date(year + (month == 12), month % 12 + 1, 1) - timedelta(days=1)
    return day - timedelta(days=(day.weekday() - weekday) % 7)


def _us_observed(day):
    if day.weekday() == 5:
        return day - timedelta(days=1)
    if day.weekday() == 6:
        return day + timedelta(days=1)
    return day


def _next_free(day, taken):
    while day.weekday() >= 5 or day in taken:
        day += timedelta(days=1)
    return day


@lru_cache(maxsize=None)
def holidays(market: str, year: int) -> frozenset:
    good_friday = easter(year) - timedelta(days=2)
    if market == "NYSE":
        out = {good_friday, _nth(year, 1, 0, 3), _nth(year, 2, 0, 3), _last(year, 5, 0),
               _us_observed(date(year, 7, 4)), _nth(year, 9, 0, 1), _nth(year, 11, 3, 4),
               _us_observed(date(year, 12, 25))}
        if year >= 2022:
            out.add(_us_observed(date(year, 6, 19)))
        new_year = date(year, 1, 1)
        if new_year.weekday() != 5:      # a Saturday New Year's Day is not observed by NYSE
            out.add(_us_observed(new_year))
        return frozenset(out)
    if market == "TSX":
        may24 = date(year, 5, 24)
        out = {good_friday, _nth(year, 2, 0, 3), may24 - timedelta(days=may24.weekday()),
               _nth(year, 8, 0, 1), _nth(year, 9, 0, 1), _nth(year, 10, 0, 2)}
        out.add(_next_free(date(year, 1, 1), out))
        out.add(_next_free(date(year, 7, 1), out))
        christmas = _next_free(date(year, 12, 25), out)
        out.add(christmas)
        out.add(_next_free(date(year, 12, 26), out))
        return frozenset(out)
    if market in ("CME", "ICEEU"):
        return frozenset({good_friday, date(year, 1, 1), date(year, 12, 25)})
    if market == "FX":
        return frozenset({date(year, 1, 1), date(year, 12, 25)})
    raise KeyError(market)


def is_session(market: str, day: date) -> bool:
    return day.weekday() < 5 and day not in holidays(market, day.year)


def close_time(market: str, day: date):
    if market == "TSX" and (day.month, day.day) == (12, 24):
        return time(13, 0)
    if market == "NYSE":
        thanksgiving = _nth(day.year, 11, 3, 4)
        if (day.month, day.day) in ((12, 24), (7, 3)) or day == thanksgiving + timedelta(days=1):
            return time(13, 0)
    return MARKETS[market][1]


def is_complete(market: str, day: date, now: datetime | None = None) -> bool:
    """True when `day` is a session whose close has passed at `now`."""
    if not is_session(market, day):
        return False
    local = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo(MARKETS[market][0]))
    if day != local.date():
        return day < local.date()
    close = close_time(market, day)
    return close is not None and local.time().replace(tzinfo=None) >= close


def latest_complete(market: str, now: datetime | None = None) -> date:
    moment = now or datetime.now(timezone.utc)
    day = moment.astimezone(ZoneInfo(MARKETS[market][0])).date()
    while not is_complete(market, day, moment):
        day -= timedelta(days=1)
    return day
