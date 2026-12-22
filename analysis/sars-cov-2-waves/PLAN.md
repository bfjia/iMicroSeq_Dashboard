# Analysis plan: a specific approach for SARS-CoV-2

Status: written on 2026-12-22, after the references below had been scored on the tuning set and before any candidate method was scored. Deviations are listed at the end.

## Rationale

The recommended method (LOESS of degree 2 on log concentrations, 196-day window, waves of at least 2-fold prominence) was chosen for four viruses together. In simulated series it detected 86–97% of influenza and RSV waves but 66% of SARS-CoV-2 waves. At observed sites, 61% of SARS-CoV-2 clinical peaks had no wave within 42 d, against 8–20% for the other viruses. Three explanations were considered:

1. **Smoother.** SARS-CoV-2 waves follow each other within 2–7 months, so a window suited to yearly waves may merge them.
2. **Wave definition.** SARS-CoV-2 does not disappear between waves. Provincial test positivity had about twice as many peaks of ≥1.15-fold as of ≥2-fold prominence.
3. **Reference.** SARS-CoV-2 test positivity forms broad plateaus (duration often 100–200 d), so its peak date is poorly defined. With the current trend, 39% of clinical peaks had a wave within 42 d, against 26% for random dates.

## Test bench ([world.mjs](world.mjs))

Regions of sites were simulated at the observed sampling dates of the SARS-CoV-2 series (one series per site, ≥60 dates, ≥365 d). Sites in a region shared the same waves, each with its own lasting lag (SD 5 d), lag per wave (SD 5 d), height and base level.

- **C1.** Asymmetric waves 60–200 d apart (doubling 7–28 d, halving 10–45 d) over a base level of 3–20% of a typical wave; lognormal noise as in [../wave-characteristics/PLAN.md](../wave-characteristics/PLAN.md).
- **C2.** Provincial test positivity for SARS-CoV-2, shifted per site.
- **C3.** C1 waves multiplied by the site's own PMMoV series (real noise).

Realism check: waves per year found by the current trend at folds of 1.05, 1.2, 1.5, 2 and 3 were 1.95, 1.64, 1.34, 1.04 and 0.73 in observed series and 1.87, 1.55, 1.27, 0.96 and 0.52 in C1.

**True waves** were maxima of the noise-free curve with ≥1.5-fold prominence and height ≥10% of the maximum. Waves of 1.2- to 1.5-fold were neither rewarded nor penalized. All results are also given for ≥2-fold waves only, because the threshold of 1.5 favours methods that detect shallow waves.

**Parts.** Tuning half of the sites: `data` (seen by the agents) and `gate` (not seen). Evaluation half: used once, for the methods that pass both, on new random numbers.

## References

- **Current:** 196 d, κ = 0.003, *P* = 2 (17.97 d on `data`; detecting nothing scores 21).
- **Retuned LOESS:** the best window, κ and *P* for SARS-CoV-2 (168 d, κ = 0.03, *P* = 1.5: 17.40 d on `data`).

## Swarm

At least 100 automated agents (a small language model): single-site smoothers, wave detectors, methods that borrow information from neighbouring sites, wave definitions, robustness checks, and reviewers. A method was discarded unless it had lower error than the retuned LOESS on both `data` and `gate`. Scores were recalculated from the submitted code.

## Outcomes and decision rule

Primary: wave timing error (GOSPA, cut-off 42 d), mean of the three sets.

A specific approach for SARS-CoV-2 is recommended only if, on the evaluation half, it meets all of the following against the current method:

1. primary error ≥10% lower, 95% CI of the ratio (bootstrap over regions and sites) below 1;
2. error not higher when only ≥2-fold waves are scored;
3. site lags preserved: the share of a site's true lag that passes into its estimated peak dates is ≥0.8 (a method that borrows from neighbours could otherwise erase the differences the socioeconomic analysis is looking for);
4. noise-only series: at most 0.25 more false waves per year;
5. observed series: split-half error not >10% worse, and the excess of clinical peaks matched over chance not lower by >5 percentage points.

A retuned LOESS that meets the rule is preferred to any other method, unless the other method has ≥10% lower error than the retuned LOESS. If nothing meets the rule, the current method is kept for SARS-CoV-2 and its limits are stated.

## Deviations from the plan

1. **Agents stopped.** 103 agents were started. An automated safety filter of the language model stopped 22 of them (numbers in [README.md](README.md), Limitations). Their instructions were not reworded and the tasks were not repeated. 61 methods, 16 checks and 4 literature searches were completed.
2. **No independent review.** All four reviews of the bench, the scoring and this rule were among the agents stopped.
3. **Shared-waves check (post hoc).** After the evaluation, the closeness of neighbouring sites was compared between observed and simulated series, and the methods were rescored with an increasing share of waves that a site does not share with its region.
4. **Site-timing check (post hoc).** The share of a site's distance from its neighbours that a method retains was compared between observed and simulated series, after the worked example had shown a consistent shift at one site.
5. **Folder.** The analysis was moved from `analysis/wave-characteristics/sars/` to its own folder when it became a separate entry on the results page. The evaluation was rerun with the same random numbers and gave the same scores.
6. **Corrected inputs and rerun (2026-12-22).** Averages without a site name and a laboratory blank were excluded, and the removal of values above 2,000 was replaced by a limit that depends on the unit (see the [independent review](../review-2026-12-22/README.md)). The evaluation was repeated on the snapshot of 2026-12-22 for the methods already retained. The division of sites was kept, and methods were not tuned or screened again.
