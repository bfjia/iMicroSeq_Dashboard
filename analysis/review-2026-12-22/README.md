# Independent review of the three published wastewater trend analyses

Reviewed: [LOESS span](../loess-span/README.md), [wave characteristics](../wave-characteristics/README.md) and [SARS-CoV-2 waves](../sars-cov-2-waves/README.md), as published on `/analysis`. New data: snapshot of 2026-12-22. The findings below describe the analyses as first published. They were corrected later on 2026-12-22 (see [Corrections made](#corrections-made)).

## Summary

**Background.** The three analyses recommend how to draw viral load trends and how to date epidemic waves. The intended use is to compare wave timing between sites and to test for associations with socioeconomic factors.

**Objective.** To assess whether the methods of the three analyses are sound, and whether their conclusions hold on new data.

**Methods.** The code and plans were read, the scripts were rerun on data of 2026-12-22, and the inputs were checked. Weak points were tested with additional analyses. The two wave analyses were also rerun on corrected inputs.

**Results.**

| Analysis | Main conclusion | Verdict |
|---|---|---|
| LOESS span | Span 0.2 (single sites) and 0.1 (combined) predict best | Not a distinct optimum. On new data the same rule selected 0.1 and 0.05. The finding that smoothing should be a number of days held. |
| Wave characteristics | A fixed 196-day window on the log scale dates waves better than span 0.2 | Held: error ratio 0.87 on new data and 0.86 on corrected inputs (published 0.86). |
| SARS-CoV-2 waves | Adding data from neighbouring sites lowers timing error by 20% | Held in simulation (20–21%), but at the degree of wave sharing measured on corrected inputs the gain was about 8%, not 15%. |

Four problems affected the inputs or the interpretation of all three analyses or of the two wave analyses:

1. **Discarded SARS-CoV-2 values.** The dashboard drops values above 2,000 whatever their unit. This removed 68% of values reported in copies per litre, almost all in Ontario.
2. **Averages counted as sites.** Between 23 and 25 "sites" per virus were city or province averages, and 31 series were copies of another site.
3. **Site timing repeated weakly.** The correlation of a site's timing between seasons was 0.26 (95% CI 0.12–0.39). The number of sites needed for the socioeconomic comparison is therefore about 330 with one season, not 109.
4. **A wave definition that changes with the record.** After the record was extended, 18 of 75 influenza B waves no longer met the definition.

**Conclusions.** The recommended method for influenza and RSV is supported. The method for SARS-CoV-2 should remain provisional. The main obstacles to the socioeconomic comparison are the inputs and the small lasting differences between sites, not the smoother.

## Methods

1. **Snapshot.** All 234,899 RT-PCR records in the portal were fetched on 2026-12-22 and processed by the dashboard's own build. The result comprised 867 series (738 single-site). Relative to 2026-11-15, 325 series were longer, 38 were new, 148 had some revised values at earlier dates and none had been removed.
2. **Reruns on new data.** The published scripts were run on a separate copy, so that no published file was overwritten. For the SARS-CoV-2 analysis, the published division into tuning and evaluation sites was kept, so that no method was scored on sites used to tune it. The wave characteristics script drew a new division.
3. **Corrected inputs.** The two wave analyses were also run without the 2,000 limit, the averages and one laboratory blank. The LOESS span analysis was recalculated without averages from its stored results.
4. **Checks on observed series** ([observed.mjs](observed.mjs)). These covered the limit, averages and copies, treatment plants sampled by two programmes, repeatability of site timing, the wave definition, and noise shared between neighbours.
5. **Checks on simulated series** ([simulated.mjs](simulated.mjs)). In half of the sites, every wave was delayed by 0, 7 or 14 d. The proportion of 60 simulations in which the delay was detected was recorded. Split-half reliability was compared with true reliability.
6. **Checks of the span and clinical comparisons.** The span selection was repeated in resamples of sites ([span.mjs](span.mjs)). Agreement with clinical peaks was compared with that expected from the calendar alone, by pairing each clinical peak with the same site's wastewater peak from another season ([clinical.mjs](clinical.mjs)).

All checks in steps 4–6 were designed during the review and are therefore exploratory.

## Results

### Problems shared by the analyses

**The 2,000 limit on SARS-CoV-2 values.** The limit was inherited from the previous site and ignores units. A value in copies per litre is 1,000 times the same value in copies per millilitre, so the limit removes ordinary values.

| Unit | Sites | Sites losing ≥5% of values | Values dropped |
|---|---|---|---|
| Copies per millilitre | 209 | 3 (see note) | <1% |
| Copies per litre | 31 | 30 | 68% |
| Copies per gram | 5 | 5 | 21% |

Note: the table uses the longest series of each site. Among all 259 series in copies per millilitre, 15 lost ≥5% of their values and 7 lost ≥25% (12 in Ontario, 3 in Alberta), so the limit also removed ordinary values in this unit.

In 30 usable series that lost ≥5% of their values, 32 of the 44 waves in the full data (73%) were not found after the limit was applied, and 15 waves were found only because of it. Dates of waves found in both cases hardly moved (median 1 d). None of the three analyses mentions the limit. It also affects the charts on the dashboard.

*Consequence for the socioeconomic comparison:* the loss was concentrated in one province and one reporting unit, so it could produce or hide differences between communities.

**Averages and copies counted as sites.** Records without a site name were treated as a site called "(blank)", although each such series is an average of a city or province.

| Virus | "Sites" analysed | Of which averages |
|---|---|---|
| Influenza A | 88 | 23 |
| Influenza B | 83 | 23 |
| RSV | 88 | 23 |
| SARS-CoV-2 | 238 | 25 |

In 31 pairs of series, >95% of values were identical. In 15 pairs, one series was used for tuning and its copy for evaluation. A further SARS-CoV-2 "site" was a laboratory blank of ultrapure water, and about 30 were single buildings or institutions rather than communities.

*Consequence:* 60–65 named sites were available per seasonal virus, not 82–87. Copies must be removed before any comparison, because they count the same community twice.

**The wave definition depends on the whole record.** A wave had to reach 10% of the highest value of its series. When a larger season is added, earlier waves can fall below this level. On the new data, 18 of 75 influenza B waves previously found at named sites were lost in this way. In named series, the rule removed 39 influenza B waves and kept 109.

*Consequence:* the number of waves at a site depends partly on how long it was sampled.

**Lasting differences between sites are small.** A socioeconomic factor is a stable property of a community. It can explain only the part of a site's timing that recurs. The published reliability (0.79) measured how well one season's peak was dated, not whether the site was early or late again in the next season.

| Comparison (named sites, relative to the province median) | Correlation (95% CI) |
|---|---|
| Same virus, different seasons (influenza A and B, RSV) | 0.26 (0.12 to 0.39) |
| Different viruses, same season | 0.06 (−0.07 to 0.20) |
| Different viruses, different seasons | −0.04 (−0.20 to 0.11) |
| SARS-CoV-2, different waves (relative to neighbours) | 0.06 (−0.07 to 0.21) |

With a repeatability of 0.26, about 334 sites (222–725) are needed to detect a correlation of 0.3 between a socioeconomic factor and lasting site timing from one season, and about 168 (131–299) if three seasons are averaged. The published figure was 109. Part of the repeatability may reflect laboratories rather than communities.

*Consequence:* with about 65 sites, only strong associations could be detected for influenza and RSV. For SARS-CoV-2, no lasting difference between sites was demonstrated.

### LOESS span

**Sound.** Validation on hidden 14-day blocks was appropriate for autocorrelated data, and the null result for alternative smoothers was reproduced.

**Weak.** The choice of 0.2 rested on differences within chance.

- The published run selected 0.2 in 46% of resamples of sites, 0.15 in 29% and 0.1 in 21%.
- On new data, 0.1 was selected for single sites (within 1 SE of the best in 71.8% of 738 series, against 70.7% for 0.2; difference 1.1 percentage points, 95% CI −2.7 to 5.0) and 0.05 for combined series (difference 3.1 points, −7.8 to 14.0). Neither differed significantly from the defaults.
- For 12-month views, the selected spans changed from 0.3 to 0.35 (single sites) and from 0.3 to 0.25 (combined). The conclusion that the defaults are too small for these views held (+10.8 points, 95% CI 8.2–13.4, and +47.6 points, 41.9–53.4).

**Held.** The best window in days changed little with record length (Spearman ρ = −0.25), whereas the best span decreased (−0.57). A 140-day window again had the lowest error.

**Clinical comparison.** Agreement exceeded that expected from the calendar for influenza A (MAD 17 d, against 40 d for another season) and RSV (11 against 29 d). For influenza B this was not established (11 against 18 d; difference −7 d, 95% CI −14 to 1). The published analysis had no such reference value.

*Consequence:* span-based trends should not be used to compare the timing of sites, because the same span covers a different number of days at each site. This agrees with the published recommendation.

### Wave characteristics

**Sound.** Methods were tuned and evaluated on different sites, the decision rule was specified in advance, and the main result was stable.

| Quantity | Published | New data | Corrected inputs |
|---|---|---|---|
| Best LOESS window | 196 d | 196 d | 196 d |
| Wave timing error, best LOESS | 14.9 d | 15.0 d | 14.9 d |
| Wave timing error, span 0.2 | 17.4 d | 17.2 d | 17.3 d |
| Ratio (95% CI) | 0.86 (0.84–0.88) | 0.87 (0.85–0.89) | 0.86 (0.84–0.88) |
| REML spline, ratio to best LOESS | 0.95 (0.93–0.97) | 0.94 (0.92–0.96) | 0.96 (0.95–0.98) |

No alternative reached the required 10% reduction in any run. Of the 20 further methods, the best had a ratio of 0.94 (0.93–0.95) on new data, as published.

**Weak.**

- The size of the advantage depends on simulated waves and on a penalty of 21 d for each missed or false wave.
- Split-half reliability overstated true reliability when differences between sites were small. In simulation it was 0.50 when the true value was 0.19 (SD of site timing 5 d), and 0.87 when the true value was 0.81 (SD 20 d).
- The required sample size was derived from that reliability and is too low for the intended use (see above).

*Consequence:* the 196-day window is suitable for dating influenza and RSV waves. The planned sample size is not adequate.

### SARS-CoV-2 waves

**Sound.** No information was found to leak between simulated sites: each method received only the dates and values of a site and its neighbours, and evaluation sites had neighbours only from the evaluation half. This closes one of the reviews that the published analysis reported as missing. Neighbour noise was nearly independent (median correlation 0.07), as the simulation assumed.

| Quantity (neighbour spline against 196-day LOESS) | Published | New data | Corrected inputs |
|---|---|---|---|
| Error ratio in simulation (95% CI) | 0.80 (0.77–0.83) | 0.79 (0.76–0.82) | 0.80 (0.77–0.83) |
| Split-half error ratio, observed series | 0.72 (0.58–0.91) | 0.71 (0.55–0.89) | 0.68 (0.53–0.88) |
| Waves shared with a neighbour, above chance | 27 points (19–43) | 27 points (19–43) | 22 points (15–39) |
| Reduction in error at that degree of sharing | about 15% | about 14% | about 8% |
| Difference between a site and its neighbours retained | 73% (41–120) | 66% (26–114) | 59% (29–96) |
| Gain in agreement with clinical peaks | +2 points (−3 to 9) | +2 points (−3 to 9) | 0 points (−4 to 6) |

**Weak.**

- **The gain depends on how far neighbours share waves.** Averages and copies had inflated the observed sharing. With corrected inputs, the estimated gain fell below the 10% required by the decision rule. Its plausible range was about 2–20%.
- **Dates largely reflect the region.** At four Toronto plants sampled by two programmes, the spline was given separate neighbours for each programme. Dates of the same plant differed by an SD of 3.0 d (14 waves), and dates of different plants by 3.5 d (42 waves). The method therefore showed little that was specific to a plant, although the numbers are small.
- **Lower split-half error is not independent evidence**, because both halves borrow from the same neighbours.

**Detection of a group difference.** In simulation, neither method produced false differences more often than expected (3% of runs).

| True delay 7 d | 196-day LOESS | Neighbour spline |
|---|---|---|
| All waves shared: estimated delay; detected | 5.2 d; 53% | 5.8 d; 75% |
| 15% of waves not shared: estimated delay; detected | 6.1 d; 68% | 5.9 d; 67% |

*Consequence:* the neighbour spline does not appear to create false socioeconomic differences, but its advantage in detecting real ones disappeared when some waves were local. An association should be accepted only if the 196-day LOESS also shows it, as the published analysis recommends.

## Limitations

- New data added about five weeks to most series. They mostly repeat the published data and are not an independent sample.
- The start of winter 2026-27 was too recent for its waves to be dated.
- The gain at the measured degree of sharing was interpolated between simulated scenarios.
- Repeatability was estimated from at most three or four seasons and could not be separated from laboratory effects.
- Results for plants sampled by two programmes rest on four Toronto plants and one virus.
- The LOESS span analysis was not refitted without the 2,000 limit.
- The following were not reviewed: 36 of the 37 retained SARS-CoV-2 methods and the 20 retained wave methods line by line, the robustness scripts written by automated agents, the worked examples, the page tests and the glossary. The methods and checks that the published SARS-CoV-2 analysis lists as stopped by a safety filter remain untested, apart from the review for leakage. No filter interrupted this review.

## Recommendations

In order of effect on the socioeconomic comparison:

1. The 2,000 limit should be replaced by one that takes the unit into account, or removed. This would change the dashboard charts.
2. Averages, copies, the laboratory blank and single buildings should be excluded from site-level analyses.
3. The comparison should average several seasons per site, adjust for laboratory and province, and be planned with a repeatability of about 0.26 rather than a reliability of 0.79. More sites or a wider outcome, such as the timing of whole regions, should be considered.
4. The 10% height rule should refer to a fixed period or be replaced by the 2-fold rise alone.
5. The published pages should state that spans 0.1–0.25 are equivalent, that the number of named sites is 60–65 per seasonal virus, and that the gain for SARS-CoV-2 at the observed degree of sharing is about 8%.
6. The neighbour spline should not be adopted on the dashboard at present.

## Corrections made

Made on 2026-12-22, after the review.

1. **Limit.** The limit of 2,000 was replaced by 50,000 copies/ml, or the same concentration in copies per litre (50 million). Other units have no limit. The number of values dropped fell from 51,642 to 19.
2. **Sites.** Series without a site name and the laboratory blank are no longer included in snapshots as sites. No copies remained among named sites. Single buildings were kept in the comparison of smoothers; their exclusion is recommended for the socioeconomic comparison.
3. **Analyses.** All three were rerun on the corrected snapshot of 2026-12-22, and their text was revised. Their current results replace the "published" figures quoted here.
4. **Not changed.** The 10% height rule (recommendation 4) was kept and is stated as a limitation.

## Reproduction

```bash
node analysis/review-2026-12-22/observed.mjs    # under a minute: observed.json
node analysis/review-2026-12-22/simulated.mjs   # about a minute: simulated.json
node analysis/review-2026-12-22/span.mjs        # seconds; needs analysis/loess-span/raw/: span.json
node analysis/review-2026-12-22/clinical.mjs    # seconds: clinical.json
```

The reruns were made in a copy of the repository in which the only snapshot was the new one, because the published scripts use the newest snapshot and overwrite the published results. In that copy, `world.mjs` and `swarm/confirm.mjs` took the list of sites for the division from the November snapshot. For corrected inputs, the snapshot was the one without the limit, less series named "(blank)" and the ultrapure water blank.

| Path | Content |
|---|---|
| `snapshot/2026-12-22.json.gz` | Snapshot as the dashboard processes it. The corrected snapshot of the same date is in `../loess-span/snapshot/`. |
| `snapshot/2026-12-22-no-cap.json.gz` | The same records without the 2,000 limit |
| `reruns/` | Results of the published scripts on new data (`-today`) and corrected inputs (`-cleaned`) |
| [data.mjs](data.mjs) | Shared input and definitions |
