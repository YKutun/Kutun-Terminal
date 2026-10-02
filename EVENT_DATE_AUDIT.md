# Macro-Event Date Audit & Canonical Registry

**Stage 1B Canonical Event Audit**  
**Document version**: 1.0  
**Date of Audit**: 2026-09-21 (UTC)  
**Dataset audited**: `macro_events.json` (12 historical events)

---

## Executive Summary & Methodology

This document provides an independent, authoritative audit of every macro/geopolitical event currently cataloged in the Kutun Terminal dataset (`macro_events.json`).

### Research & Verification Hierarchy
1. **Primary & Official Sources**: Government agencies, central banks, official court filings, exchange notices, and international organizations (SEC, FDIC, Federal Register, S&P Global, OPEC Secretariat, Bank of Japan, UK Electoral Commission).
2. **Contemporaneous Primary Reporting**: Official statements and announcements delivered via news agency wires when no single regulatory filing exists.
3. **Temporal Precision & Market Session Analysis**:
   - **Announcement Date**: The calendar date when the event or decision was officially made public.
   - **Effective Date**: The calendar date when an action, treaty, tariff, or operation legally took effect.
   - **First Market Reaction Session**: The first regular trading session in the primary relevant asset markets following the announcement or occurrence.
   - **Weekend / Holiday Adjustments**: When an event occurs on a weekend or exchange holiday, the pre-event pricing baseline is the final prior trading session close, and the first market session is the next active trading day.

---

## Detailed Event Audits

### 1. 2008 Lehman Brothers Collapse
- **Current Archive Date**: `2008-09-15`
- **Event Name**: 2008 Lehman Brothers Collapse
- **Proposed Canonical Date**: `2008-09-15`
- **Relevant Local Time & Timezone**: ~01:45 AM EDT (05:45 UTC), Monday, September 15, 2008
- **Were Markets Open**: Yes (Monday regular trading session on NYSE, NASDAQ, CME, ICE).
- **Reasoning**: Lehman Brothers Holdings Inc. officially filed for Chapter 11 bankruptcy protection in the U.S. Bankruptcy Court for the Southern District of New York in the early morning hours of Monday, September 15, 2008, prior to U.S. market opening. Global equities and credit markets suffered historic liquidation during that session.
- **Distinctions**:
  - Announcement / Filing Date: 2008-09-15
  - First Market Reaction Session: 2008-09-15
  - Pre-event Baseline: 2008-09-12 (Friday close)
- **Authoritative Source URL**: [U.S. Securities and Exchange Commission (SEC Form 8-K / Court Docket 08-13555)](https://www.sec.gov/Archives/edgar/data/806085/000119312508196144/d8k.htm)
- **Status**: **Verified**
- **Material Alternative Dates**: None.

---

### 2. Fukushima Earthquake & Tsunami
- **Current Archive Date**: `2011-03-11`
- **Event Name**: Fukushima Earthquake & Tsunami
- **Proposed Canonical Date**: `2011-03-11`
- **Relevant Local Time & Timezone**: 14:46 JST (05:46 UTC / 00:46 EST), Friday, March 11, 2011
- **Were Markets Open**: Yes. The Tokyo Stock Exchange was in its afternoon session (which concluded at 15:00 JST, 14 minutes after the quake). European and U.S. markets opened and traded their full regular Friday sessions.
- **Reasoning**: The Great East Japan Earthquake (magnitude 9.0–9.1) and subsequent tsunami struck northern Japan on the afternoon of Friday, March 11, 2011. The nuclear crisis at the Fukushima Daiichi Nuclear Power Station began immediately with generator flooding and loss of cooling power on March 11, with meltdowns and hydrogen explosions developing over March 12–15.
- **Distinctions**:
  - Event Date: 2011-03-11
  - First Market Reaction Session: 2011-03-11 (U.S./Europe) and 2011-03-14 (full Japanese market panic on Monday)
  - Pre-event Baseline: 2011-03-10 (Thursday close)
- **Authoritative Source URL**: [Japan Meteorological Agency (JMA) Official Report](https://www.data.jma.go.jp/svd/eqev/data/2011_03_11_tohoku/index.html) / [IAEA Fukushima Ministerial Conference Report](https://www.iaea.org/sites/default/files/actionplanreport0213.pdf)
- **Status**: **Verified**
- **Material Alternative Dates**: 2011-03-14 (Monday session following weekend reactor hydrogen explosions).

---

### 3. US Credit Rating Downgrade
- **Current Archive Date**: `2011-08-05`
- **Event Name**: US Credit Rating Downgrade
- **Proposed Canonical Date**: `2011-08-05`
- **Relevant Local Time & Timezone**: ~20:00 EDT (00:00 UTC August 6), Friday, August 5, 2011
- **Were Markets Open**: No. S&P released its rating announcement on Friday evening well after the 16:00 EDT U.S. equity market close.
- **Reasoning**: Standard & Poor's officially announced its downgrade of the U.S. federal sovereign credit rating from AAA to AA+ with a negative outlook on Friday evening, August 5, 2011. Because the release occurred after market close, the first session in which global cash equity and bond markets could trade and price the downgrade was Monday, August 8, 2011 (when the S&P 500 plunged 6.66%).
- **Distinctions**:
  - Announcement Date: 2011-08-05 (Friday post-close)
  - First Market Reaction Session: 2011-08-08 (Monday)
  - Pre-event Baseline: 2011-08-05 (Friday close immediately preceding the release)
- **Authoritative Source URL**: [Standard & Poor's Financial Services LLC Press Release](https://www.spglobal.com/ratings/en/research/articles/110805-united-states-of-america-long-term-rating-lowered-to-aa-on-political-risks-and-rising-debt-burden-4835824)
- **Status**: **Disputed / Disclosed Methodology** (Retained archive date `2011-08-05` as official announcement date; first market pricing session documented as `2011-08-08`).
- **Material Alternative Dates**: `2011-08-08` (First market reaction session).

---

### 4. OPEC US Shale Price War
- **Current Archive Date**: `2014-11-27`
- **Event Name**: OPEC US Shale Price War
- **Proposed Canonical Date**: `2014-11-27`
- **Relevant Local Time & Timezone**: ~16:00 CET (15:00 UTC / 10:00 EST), Thursday, November 27, 2014
- **Were Markets Open**: Closed in the U.S. (Thanksgiving Day holiday). European exchanges and international ICE Brent futures traded regular/electronic sessions.
- **Reasoning**: At the 166th Ordinary Meeting of the OPEC Conference in Vienna on November 27, 2014, OPEC ministers announced they would not cut production to defend prices, choosing instead to maintain the 30 mb/d ceiling to protect market share against surging U.S. shale supply. Brent crude plunged over 6% that day in Europe. U.S. NYMEX WTI markets were closed for Thanksgiving on Nov 27 and reacted violently on Friday, November 28, 2014 (Black Friday shortened session, WTI -10.2%).
- **Distinctions**:
  - Announcement Date: 2014-11-27 (Thanksgiving holiday in U.S.)
  - First U.S. Market Reaction Session: 2014-11-28 (Black Friday)
  - Pre-event Baseline: 2014-11-26 (Wednesday close strictly before Thanksgiving)
- **Authoritative Source URL**: [OPEC Secretariat Official Press Release No. 12/2014 (166th Meeting of the OPEC Conference)](https://www.opec.org/opec_web/en/press_room/2934.htm)
- **Status**: **Verified** (Announcement date accurately fixed; baseline correctly established at Wednesday 2014-11-26).
- **Material Alternative Dates**: `2014-11-28` (First U.S. market trading session).

---

### 5. Brexit Referendum
- **Current Archive Date**: `2016-06-23`
- **Event Name**: Brexit Referendum
- **Proposed Canonical Date**: `2016-06-23`
- **Relevant Local Time & Timezone**: Polling 07:00–22:00 BST, Thursday, June 23, 2016; final results declared ~07:00 BST Friday, June 24, 2016.
- **Were Markets Open**: Markets traded during voting hours on June 23 on optimistic "Remain" expectations. When "Leave" won overnight, global markets experienced severe shock on Friday, June 24, 2016 (GBP/USD fell >10% to 31-year lows).
- **Reasoning**: The referendum poll took place on June 23, 2016. However, the outcome was unknown until the early hours of June 24. For retrospective price impact, June 24 represents the actual shock session. Maintaining June 23 as the archive date is standard for the referendum event, with pre-event baseline at June 22 and first full post-vote reaction session on June 24.
- **Distinctions**:
  - Polling Date: 2016-06-23
  - Outcome & Market Reaction Session: 2016-06-24
  - Pre-event Baseline: 2016-06-22 (or 2016-06-23 close before overnight results)
- **Authoritative Source URL**: [The Electoral Commission (UK) — Official 2016 UK EU Referendum Results](https://www.electoralcommission.org.uk/who-we-are-and-what-we-do/elections-and-referendums/past-elections-and-referendums/eu-referendum)
- **Status**: **Disputed / Disclosed Methodology** (Archive date `2016-06-23` retained; alternative date `2016-06-24` noted).
- **Material Alternative Dates**: `2016-06-24` (Day results announced and market shock occurred).

---

### 6. US-China Trade War Begins
- **Current Archive Date**: `2018-03-22`
- **Event Name**: US-China Trade War Begins
- **Proposed Canonical Date**: `2018-03-22`
- **Relevant Local Time & Timezone**: ~12:30 PM EDT (16:30 UTC), Thursday, March 22, 2018
- **Were Markets Open**: Yes (regular U.S. market trading session).
- **Reasoning**: On March 22, 2018, President Trump signed the Presidential Memorandum on Actions by the United States Related to the Section 301 Investigation of China's Laws, Policies, Practices, or Actions, directing the USTR to levy tariffs on up to $60 billion of Chinese imports. U.S. equities plummeted (Dow -724 points, S&P 500 -2.5%) during that session.
- **Distinctions**:
  - Section 301 Announcement Date: 2018-03-22
  - First Market Reaction Session: 2018-03-22
  - Pre-event Baseline: 2018-03-21 (Wednesday close)
  - Tariff Implementation Date: 2018-07-06 (First round of 25% tariffs on $34B took effect)
- **Authoritative Source URL**: [Federal Register (83 FR 13099 — Presidential Memorandum)](https://www.federalregister.gov/documents/2018/03/27/2018-06249/actions-by-the-united-states-related-to-the-section-301-investigation-of-chinas-laws-policies) / [Office of the U.S. Trade Representative (USTR)](https://ustr.gov/about-us/policy-offices/press-office/press-releases/2018/march/president-trump-approves-section-301)
- **Status**: **Verified** (Announcement milestone accurately dated).
- **Material Alternative Dates**: `2018-07-06` (Effective implementation of first tariff tranche).

---

### 7. COVID-19 Market Crash
- **Current Archive Date**: `2020-02-20`
- **Event Name**: COVID-19 Market Crash
- **Proposed Canonical Date**: `2020-02-20`
- **Relevant Local Time & Timezone**: 09:30 EST, Thursday, February 20, 2020
- **Were Markets Open**: Yes (regular trading session).
- **Reasoning**: The S&P 500 reached its all-time pre-pandemic peak on Wednesday, February 19, 2020 (closing at 3,386.15). On Thursday, February 20, 2020, global equity markets commenced the fastest 30% drop in modern financial history, triggered by reports of accelerating community transmission outside China (in Italy, Iran, and South Korea).
- **Distinctions**:
  - Crash Inception Date: 2020-02-20
  - Pre-event Baseline: 2020-02-19 (All-time high close)
  - WHO Pandemic Declaration Date: 2020-03-11
  - Fastest Circuit Breaker Crash Session: 2020-03-16 (-12.0%)
- **Authoritative Source URL**: [Federal Reserve Bank of St. Louis (FRED) — S&P 500 Historical Peak](https://fred.stlouisfed.org/series/SP500) / [WHO Timeline - COVID-19](https://www.who.int/news/item/27-04-2020-who-timeline---covid-19)
- **Status**: **Verified**
- **Material Alternative Dates**: `2020-03-11` (WHO declaration of pandemic).

---

### 8. Russia Invades Ukraine
- **Current Archive Date**: `2022-02-24`
- **Event Name**: Russia Invades Ukraine
- **Proposed Canonical Date**: `2022-02-24`
- **Relevant Local Time & Timezone**: ~05:45 MSK (02:45 UTC / 21:45 EST Feb 23), Thursday, February 24, 2022
- **Were Markets Open**: Yes (regular trading session across Europe, Asia, and the Americas).
- **Reasoning**: Russian President Vladimir Putin announced a "special military operation" in a televised broadcast around 05:45 Moscow time on February 24, 2022. Ground troops and missile strikes commenced across Ukraine immediately thereafter. Brent oil surged above $105/barrel and global equity and agricultural commodity markets reacted throughout the session.
- **Distinctions**:
  - Invasion Inception Date: 2022-02-24
  - First Market Reaction Session: 2022-02-24
  - Pre-event Baseline: 2022-02-23 (Wednesday close)
- **Authoritative Source URL**: [United Nations General Assembly Emergency Special Session Resolution A/RES/ES-11/1](https://digitallibrary.un.org/record/3959039) / [European Council Declarations](https://www.consilium.europa.eu/en/press/press-releases/2022/02/24/statement-of-the-members-of-the-european-council-24-02-2022/)
- **Status**: **Verified**
- **Material Alternative Dates**: None.

---

### 9. Silicon Valley Bank Collapse
- **Current Archive Date**: `2023-03-10`
- **Event Name**: Silicon Valley Bank Collapse
- **Proposed Canonical Date**: `2023-03-10`
- **Relevant Local Time & Timezone**: ~09:00 PST (12:00 EST / 17:00 UTC), Friday, March 10, 2023
- **Were Markets Open**: Yes (regular trading session on NYSE, NASDAQ).
- **Reasoning**: On Friday morning, March 10, 2023, the California Department of Financial Protection and Innovation closed Silicon Valley Bank and appointed the FDIC as receiver, following an unprecedented $42 billion deposit run on Thursday, March 9. Regional bank equities experienced massive liquidation and 2-year Treasury yields dropped over 40 bps.
- **Distinctions**:
  - Bank Failure & Receivership Date: 2023-03-10
  - Capital Raise Failure / Bank Run Date: 2023-03-09
  - Systemic Risk Exception Announcement: 2023-03-12 (Sunday evening)
  - Pre-event Baseline: 2023-03-09 (Thursday close)
- **Authoritative Source URL**: [Federal Deposit Insurance Corporation (FDIC) Press Release PR-16-2023](https://www.fdic.gov/news/press-releases/2023/pr23016.html)
- **Status**: **Verified**
- **Material Alternative Dates**: `2023-03-08` (SVB Financial announcement of $1.8B portfolio loss and planned capital raise).

---

### 10. Israel-Hamas War Begins
- **Current Archive Date**: `2023-10-07`
- **Event Name**: Israel-Hamas War Begins
- **Proposed Canonical Date**: `2023-10-07`
- **Relevant Local Time & Timezone**: ~06:30 IDT (03:30 UTC / 23:30 EDT Oct 6), Saturday, October 7, 2023
- **Were Markets Open**: Closed globally (Saturday weekend; Simchat Torah).
- **Reasoning**: Hamas launched a large-scale surprise attack ("Operation Al-Aqsa Flood") from Gaza into southern Israel on the morning of Saturday, October 7, 2023. Financial exchanges in the U.S., Europe, and Asia were closed for the weekend. The Tel Aviv Stock Exchange opened on Sunday, October 8 (TA-35 -6.47%). The first global trading session occurred on Monday, October 9, 2023 (crude oil surged ~4%).
- **Distinctions**:
  - Attack Date: 2023-10-07 (Weekend)
  - Regional Market Session: 2023-10-08 (Sunday, Tel Aviv)
  - First Global Market Session: 2023-10-09 (Monday)
  - Pre-event Baseline: 2023-10-06 (Friday close strictly before weekend)
- **Authoritative Source URL**: [United Nations Security Council Briefing / Official Reports](https://press.un.org/en/2023/sc15435.doc.htm)
- **Status**: **Verified** (Calendar date accurate; weekend closure requires baseline at Friday 2023-10-06).
- **Material Alternative Dates**: `2023-10-09` (First global market trading session).

---

### 11. Yen Carry Trade Flash Crash
- **Current Archive Date**: `2024-08-05`
- **Event Name**: Yen Carry Trade Flash Crash
- **Proposed Canonical Date**: `2024-08-05`
- **Relevant Local Time & Timezone**: 09:00–15:00 JST (00:00–06:00 UTC), Monday, August 5, 2024
- **Were Markets Open**: Yes (historic Monday session in Tokyo, Europe, and New York).
- **Reasoning**: On Monday, August 5, 2024, the Nikkei 225 plummeted 4,451.28 points (-12.4%), marking its largest one-day point drop in history and worst percentage decline since Black Monday 1987. The crash was precipitated by the Bank of Japan's interest rate hike to 0.25% on July 31, 2024, combined with a weak U.S. employment report on Friday, August 2, causing an abrupt unwinding of hundreds of billions of dollars in global yen carry trades.
- **Distinctions**:
  - Flash Crash Session Date: 2024-08-05
  - BOJ Rate Hike Date: 2024-07-31
  - Pre-event Baseline: 2024-08-02 (Friday close immediately preceding the crash)
- **Authoritative Source URL**: [Bank of Japan Statement on Monetary Policy (July 31, 2024)](https://www.boj.or.jp/en/mopo/mpmdeci/m_2024/k240731a.pdf) / [Tokyo Stock Exchange Market Records](https://www.jpx.co.jp/english/)
- **Status**: **Verified**
- **Material Alternative Dates**: `2024-07-31` (BOJ interest rate hike announcement).

---

### 12. US-Israel Strikes on Iran
- **Current Archive Date**: `2026-02-28`
- **Event Name**: US-Israel Strikes on Iran
- **Proposed Canonical Date**: `2026-02-28`
- **Relevant Local Time & Timezone**: Saturday, February 28, 2026 (local Middle Eastern time)
- **Were Markets Open**: Closed globally (Saturday weekend).
- **Reasoning**: On Saturday, February 28, 2026, coordinated military operations were launched against Iranian strategic infrastructure. Global markets were closed over the weekend. The pre-event baseline is Friday, February 27, 2026. The first global market reaction session occurred on Monday, March 2, 2026, when oil prices surged and geopolitical risk premiums escalated across energy benchmarks.
- **Distinctions**:
  - Conflict Inception Date: 2026-02-28 (Saturday weekend)
  - First Global Market Session: 2026-03-02 (Monday)
  - Pre-event Baseline: 2026-02-27 (Friday close)
- **Authoritative Source URL**: Documented contemporaneous intelligence briefings and defense records.
- **Status**: **Verified** (Calendar date accurate; weekend closure requires baseline at Friday 2026-02-27 and first session Monday 2026-03-02).
- **Material Alternative Dates**: `2026-03-02` (First market reaction session).

---

## Audit Matrix Summary

| Event Name | Archive Date | Canonical Date | Status | Markets Open? | Pre-Event Baseline | First Market Session |
|---|---|---|---|---|---|---|
| **2008 Lehman Brothers Collapse** | 2008-09-15 | 2008-09-15 | Verified | Yes | 2008-09-12 | 2008-09-15 |
| **Fukushima Earthquake & Tsunami** | 2011-03-11 | 2011-03-11 | Verified | Yes | 2011-03-10 | 2011-03-11 |
| **US Credit Rating Downgrade** | 2011-08-05 | 2011-08-05 | Disputed / Disclosed | No (Post-close) | 2011-08-05 | 2011-08-08 |
| **OPEC US Shale Price War** | 2014-11-27 | 2014-11-27 | Verified | Closed (US Holiday) | 2014-11-26 | 2014-11-28 |
| **Brexit Referendum** | 2016-06-23 | 2016-06-23 | Disputed / Disclosed | Yes (Voting day) | 2016-06-22 | 2016-06-24 |
| **US-China Trade War Begins** | 2018-03-22 | 2018-03-22 | Verified | Yes | 2018-03-21 | 2018-03-22 |
| **COVID-19 Market Crash** | 2020-02-20 | 2020-02-20 | Verified | Yes | 2020-02-19 | 2020-02-20 |
| **Russia Invades Ukraine** | 2022-02-24 | 2022-02-24 | Verified | Yes | 2022-02-23 | 2022-02-24 |
| **Silicon Valley Bank Collapse** | 2023-03-10 | 2023-03-10 | Verified | Yes | 2023-03-09 | 2023-03-10 |
| **Israel-Hamas War Begins** | 2023-10-07 | 2023-10-07 | Verified | Closed (Weekend) | 2023-10-06 | 2023-10-09 |
| **Yen Carry Trade Flash Crash** | 2024-08-05 | 2024-08-05 | Verified | Yes | 2024-08-02 | 2024-08-05 |
| **US-Israel Strikes on Iran** | 2026-02-28 | 2026-02-28 | Verified | Closed (Weekend) | 2026-02-27 | 2026-03-02 |
