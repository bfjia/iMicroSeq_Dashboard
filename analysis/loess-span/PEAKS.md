# LOESS span: checked against clinical peaks

Status: rules written 2026-12-21, before any wastewater peak was compared with a clinical one.

## Question

Which span puts the wastewater trend's peak closest in time to the peak in clinical laboratory testing? Tests elsewhere in this analysis use simulated data. This one uses real data that is independent of the wastewater.

## What the literature gives

Published reports give national peaks only, by week:

- **Influenza 2022-23:** peaked in week 47, ending 2022-11-26, with 24.3% of tests positive. Source: [PHAC National Influenza Annual Report 2022-23](https://www.canada.ca/en/public-health/services/reports-publications/canada-communicable-disease-report-ccdr/monthly-issue/2023-49/issue-10-october-2023/national-influenza-annual-report-canada-first-fall-epidemic-since-2019.html).
- **Influenza 2023-24:** influenza overall peaked in week 52, ending 2023-12-30, with 18.7% positive. Influenza B peaked in week 14, ending 2024-04-06, with 6.8% positive. Source: [PHAC National Influenza Annual Report 2023-24](https://www.canada.ca/en/public-health/services/reports-publications/canada-communicable-disease-report-ccdr/monthly-issue/2024-50/issue-11-november-2024/national-influenza-annual-report-2023-2024-focus-b.html).
- **RSV and SARS-CoV-2:** I found no official national peak stated in a report. A preprint gives national RSV peak weeks: week 1 of 2022-23, week 49 of 2023-24 and week 52 of 2024-25 ([Research Square rs-6997148](https://www.researchsquare.com/article/rs-6997148/v1), not peer reviewed).

Canadian studies find wastewater anywhere from about 1 week behind clinical data to about 3 weeks ahead of it:

- **Influenza A, Windsor-Essex:** about 1 week behind hospitalizations; synchronous in Detroit ([Corchis-Scott et al. 2024, Emerg Infect Dis 30(8)](https://wwwnc.cdc.gov/eid/article/30/8/24-0225)).
- **Influenza A, Calgary:** correlated best with cases one week later ([PMC10678917](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10678917/)).
- **Influenza A, Ajax:** 5 days ahead of cases ([de Melo et al. 2023, Front Public Health](https://www.frontiersin.org/articles/10.3389/fpubh.2023.1141136/full)).
- **RSV, Ottawa and Hamilton:** 12 days ahead of the paediatric surge ([Front Public Health 2023, doi 10.3389/fpubh.2023.1261165](https://www.frontiersin.org/articles/10.3389/fpubh.2023.1261165/full)).
- **SARS-CoV-2:** published leads of 14 to 21 days are cited for Ottawa in the same paper.

So the literature can't give a "true" peak date for each site. It does say that the wastewater-to-clinical offset should be roughly constant, within a few weeks of zero.

## Reference: clinical laboratory peaks

**Data.** I used PHAC's Respiratory Virus Detection Surveillance System, the weekly laboratory tests, detections and % positive by province or region that sit behind [FluWatch+](https://health-infobase.canada.ca/respiratory-virus-surveillance/explore.html). The files are the season archives of `RVD_WeeklyData.csv` on health-infobase.canada.ca, read 2026-12-21:

- 2023-24: `/src/data/respiratory-virus-detections/archive/2024-09-05/RVD_WeeklyData.csv`
- 2024-25: `/src/data/respiratory-virus-detections/archive/2025-09-12/RVD_WeeklyData.csv`
- 2025-26: `/src/data/respiratory-virus-detections/archive/2026-10-02/RVD_WeeklyData.csv`

2022-23 isn't in these archives. The three files were downloaded on 2026-12-21 and saved unchanged:

- [reference/RVD_WeeklyData_2023-24.csv](reference/RVD_WeeklyData_2023-24.csv)
- [reference/RVD_WeeklyData_2024-25.csv](reference/RVD_WeeklyData_2024-25.csv)
- [reference/RVD_WeeklyData_2025-26.csv](reference/RVD_WeeklyData_2025-26.csv)

The full URLs are the ones listed above, prefixed with `https://health-infobase.canada.ca`.

[reference/clinical-peaks.json](reference/clinical-peaks.json) holds the peaks derived from these files under the rules below, with each peak's week, % positive, tests and detections. `node analysis/loess-span/peaks.mjs --clinical` rebuilds it from the saved files. The rebuild gives the same 96 peaks (86 without Canada) as the first derivation, which was done in the browser.

**Rules, fixed before comparing:**

1. **Weekly signal.** Smooth each geography × virus with a centred 3-week pooled % positive: the sum of detections over the sum of tests across the week and its two neighbours. This stops a single noisy week from becoming "the peak". The peak date is the week-ending date minus 3 days, the middle of the week.
2. **Influenza A, influenza B and RSV.** Take one peak per season, where a season is a file, running from late August to late August. The peak is the week with the highest pooled % positive. It counts only if pooled % positive is at least 3%, the peak week has at least 100 tests, and the peak week has at least 20 detections.
3. **SARS-CoV-2.** This virus has several waves a year. A week counts as a wave peak when all of these hold:
   - its pooled % positive is the highest within ±6 weeks;
   - the pooled % positive is at least 5%;
   - it is at least 1.5 times the lowest pooled % positive in the 8 weeks before it;
   - the peak week has at least 100 tests.
4. **Geographies.** Each wastewater series is matched to its own province's peaks where that province reports the virus. Otherwise it uses its region: Prairies for Alberta, Saskatchewan and Manitoba; Atlantic for New Brunswick, Newfoundland and Labrador, Nova Scotia and Prince Edward Island; Territories for Yukon. "Canada" is used only for the sanity check against the annual reports.

Two clarifications were added after reading the clinical data, but before any wastewater peak was computed:

- PHAC reports influenza and RSV only for whole regions in the Prairies and Atlantic Canada, so the region fallback above applies to every series there.
- SARS-CoV-2 waves are found on the three seasons joined into one weekly series. Splitting the series at late August cut off the waves that straddle the season boundary.

**Sanity check against the annual reports (national).**

| Check | Reported | Pooled peak found here |
|---|---|---|
| Influenza 2023-24 | week 52, ending 2023-12-30 | influenza A, week ending 2023-12-23. The raw weekly peak is the reported week; 3-week pooling moves it one week earlier, because week 51 had nearly the same positivity. |
| Influenza B 2023-24 | week ending 2024-04-06, 6.8% | same week, 6.5% pooled (6.8% raw) |
| RSV 2024-25 (preprint) | week 52 | same week |
| RSV 2023-24 (preprint) | week 49 | week 51 |

The peaks pass the check to within one or two weeks, and that is the precision this comparison can claim.

## Comparison (script: `analysis/loess-span/peaks.mjs`)

1. **Wastewater series.** Take every single-site series and every province series (combined, city left blank) for SARS-CoV-2, influenza A, influenza B and RSV in the frozen snapshot (2026-11-15). Fit each whole series at each span (and each fixed window in days) with the dashboard's LOESS (`loessPredict` in `lib.mjs`). Evaluate the fitted curve daily.
2. **Influenza and RSV matching.** For each clinical peak in the series' province, the wastewater peak is the date of the highest fitted value within the same season's dates. A pair counts only if:
   - the series has data on at least one date in each of the 6 weeks before and the 6 weeks after the clinical peak;
   - the season has at least 12 dates in the series.
3. **SARS-CoV-2 matching.** Each clinical wave peak is matched to the highest fitted value within ±6 weeks of it, under the same data-coverage rule.
4. **Offset.** Offset = wastewater peak date − clinical peak date, in days. Negative means wastewater is ahead.
5. **Per span, virus and kind (single site or combined).** Report:
   - the number of pairs;
   - the median offset;
   - the median absolute offset, which is the main score;
   - the share of pairs within ±14 days;
   - consistency, the median absolute deviation of offsets around their median. A constant lead isn't an error, so this shows whether a span tracks the clinical peak with a stable delay.

   A bootstrap gives 95% intervals: 2,000 resamples, resampling series, not pairs, because one series contributes several seasons.
6. **Verdict.** The "best group" is every span whose median absolute offset is within the bootstrap interval of the lowest. The check passes for a current default (0.2 single site, 0.1 combined) if it is in the best group for each virus.

**Re-scored, 2026-12-21, after the first results.** The score in step 6 rewards a span for landing on the clinical week. Wastewater is known to peak before clinical data, so it can favour a span that pushes the wastewater peak later than it really is. The verdict now rests on a lead-agnostic score, with the old score kept as one of several sensitivity checks.

- **Main score: consistency.** This is the median absolute deviation of the offsets around their own median, so a constant lead or lag costs nothing. A pair whose curve has no peak in the window (its highest point sits on the window's edge) has no lead to be steady about, and it counts as an infinitely large deviation. A span with no peak in half the pairs or more therefore has no score. The 95% interval comes from the same bootstrap over series. The "steadiest group" is every span within the interval of the steadiest one, and the check passes if the default is in that group.
- **Sensitivity: an assumed lead.** The median of |offset − L| for L = 0, −7, −14 and −21 days, each with its own best group. L = 0 is the score in step 6.
- **Sensitivity: offset against span.** How the median offset moves as the span grows.

The no-peak rule was settled after one run, in which spans with more than 10% of pairs without a peak were simply left out. That cap left no eligible span for single-site SARS-CoV-2, and it was a threshold picked after seeing the data, so it was replaced by the rule above, which needs no threshold.

## Caveats, stated in advance

- **Different areas.** Clinical data is province-wide, while a sewershed is one city or part of one. A site can genuinely peak a few weeks before or after its province.
- **Testing behaviour.** % positive depends on who gets tested. Testing changed a lot for SARS-CoV-2 after 2022.
- **Lab methods.** Wastewater labs and assays differ by province.
- **Peak position isn't everything.** This scores where the peak sits in time, not how high it is. Peak heights are covered by the simulation on the main page.

## Results (run 2026-12-21, snapshot 2026-11-15)

There are 591 pairs from 334 series and 86 clinical peaks (Canada excluded). Full tables are in `public/analysis/loess-span/peaks.json` and on the `/analysis` page.

**Main score: how steady is the lead or lag?** "Varies by" is the median absolute deviation of the offsets, in days.

| Series (default) | Virus | Pairs | Steadiest span | As steady (95%) | Varies by, at default | Median offset, at default | No peak near, at default | Steadiest window |
|---|---|---|---|---|---|---|---|---|
| Single site (0.2) | Influenza A | 105 | 0.2 | 0.05–0.4 | 17 | −10 | 1% | 280 days (15) |
| | Influenza B | 116 | 0.25 | 0.1–0.5 | 11 | −10 | 0% | 112 days (10.5) |
| | RSV | 101 | 0.15 | 0.05–0.35 | 10 | +4 | 2% | 84 days (9) |
| | SARS-CoV-2 | 180 | 0.05 | 0.05–0.1 | no peak | +32 | 59% | 70 days (14) |
| Combined (0.1) | Influenza A | 17 | 0.2 | 0.05–0.45 | 18 | −7 | 6% | 42 days (12) |
| | Influenza B | 21 | 0.05 | 0.05–0.5 | 10 | −10 | 0% | 70 days (9) |
| | RSV | 19 | 0.15 | 0.05–0.45 | 10 | +4 | 0% | 42 to 56 days (8) |
| | SARS-CoV-2 | 32 | 0.05 | 0.05 | 33.5 | +11 | 47% | 70 days (12) |

**Sensitivity: closest span after allowing for an expected lead.** An asterisk (*) means the default is outside the 95% interval of that span.

| Series | Virus | No lead | 7 days | 14 days | 21 days |
|---|---|---|---|---|---|
| Single site | Influenza A | 0.05 | 0.2 | 0.2 | 0.25 |
| | Influenza B | 0.25 | 0.25 | 0.25 | 0.45 |
| | RSV | 0.15 | 0.1 | 0.1 | 0.15 |
| | SARS-CoV-2 | 0.05 * | 0.05 * | 0.05 * | 0.45 * |
| Combined | Influenza A | 0.05 | 0.2 | 0.25 | 0.2 |
| | Influenza B | 0.05 | 0.2 | 0.1 | 0.25 |
| | RSV | 0.05 | 0.15 | 0.1 | 0.1 |
| | SARS-CoV-2 | 0.05 * | 0.05 * | 0.05 * | 0.05 |

For influenza and RSV, the default is as close as the best span whatever lead is assumed. With a 21-day lead, the SARS-CoV-2 groups widen to include very large spans. This is an artefact: their curves have no peak, so the "peak" sits on the window's edge, 42 days early, and a 21-day lead brings that edge closer.

**Sensitivity: does a bigger span move the peak later?** Median offset across spans 0.05 to 0.3, single site and then combined:

- Influenza A: −10 to −3 days, and −9 to −3 days.
- Influenza B: −17 to −10, and −17 to −10.
- RSV: +1 to +6, and +4 to +9.
- SARS-CoV-2: +0.5 to +36, and 0 to +37.5.

For influenza and RSV, the offset moves by about a week at most, and not always in the same direction: later for influenza A, earlier for influenza B. RSV is +4 days at both 0.05 and 0.2, and +3 to +5 for every fixed window, so its small lag doesn't come from the span. The ~12-day RSV lead in the literature is measured against paediatric hospital and emergency visits in Ottawa and Hamilton. This check uses laboratory % positive across a whole province, so the two numbers aren't measuring the same thing. For SARS-CoV-2, larger spans do push the peak later, because they lose the wave peak.

**Verdict.**

- **Influenza and RSV: keep 0.2 (single site) and 0.1 (combined).** The defaults are among the steadiest spans, and they stay among the closest under every assumed lead. Wastewater peaks about 10 days before laboratory positivity for influenza, and about 4 days after it for RSV.
- **SARS-CoV-2: the defaults fail on every score.** At 0.2, 59% of single-site curves have no peak within 6 weeks of the clinical wave. SARS-CoV-2 waves last 2 to 4 months, and a span of 0.2 on a 3-to-4-year series covers 7 to 10 months. Only spans 0.05 to 0.1 track the waves.
- **Fixed windows.** A 70-day window is the steadiest window for SARS-CoV-2 at single sites (varies by 14 days) and combined (12 days). Those figures are as good as or better than the best span (16.5 and 17.5 days). Windows of 70 to 112 days are steady for influenza and RSV too. This agrees with the main analysis: a fixed window in days, of roughly 70 to 112 days, would serve every virus. Changing the dashboard is a separate decision.
