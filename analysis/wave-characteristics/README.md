# Recovery of epidemic wave characteristics from wastewater viral load series

Plan and deviations: [PLAN.md](PLAN.md). Results page: `/analysis`. All figures on the page are read from `public/analysis/wave-characteristics/results.json`. This analysis reassesses the span selection in [../loess-span/README.md](../loess-span/README.md) for a different use: extraction of wave characteristics for comparison between sites.

## Abstract

**Background.** Trend lines on the dashboard are fitted by LOESS with a span chosen by prediction error. Whether they recover the timing of epidemic waves had not been established.

**Objective.** To assess whether LOESS and its default spans recover the onset, peak date, height and duration of epidemic waves accurately, and comparably between sites.

**Methods.** Ten smoothers were tuned on simulated series with known waves at 103 sites and evaluated at 117 other sites (4,480 simulated series; SARS-CoV-2, influenza A, influenza B, RSV). The primary outcome was wave timing error (GOSPA metric, cut-off 42 d): the absolute peak-date error of matched waves plus 21 d per missed or false wave, per true wave. A true wave was a peak of the simulated curve before noise was added, with a rise and fall of at least 2-fold and ≥10% of the highest point; smaller waves counted as false if reported. Repeatability, a negative control (PMMoV) and agreement with clinical peaks were assessed in observed series. A further 71 methods were screened by automated agents ([swarm/](swarm/)).

**Results.**

- **Default spans.** Wave timing error was 17.7 d at span 0.2, 19.1 d at 0.15 and 23.0 d at 0.1, against 21 d if no wave were detected.
- **Best LOESS.** A 196-day window on log-transformed concentrations gave 15.4 d (ratio to span 0.2: 0.87, 95% CI 0.85–0.89) and met the pre-specified replacement criterion. Degree 1 with a 112-day window was equivalent: it had marginally lower error at the tuning sites (ratio of 196 d to 112 d: 1.017, 0.997–1.039) and marginally higher error at the evaluation sites. The setting published first was retained (PLAN.md, deviation 10).
- **Alternatives.** Penalized splines had the lowest error (14.5 d; REML spline, ratio to the best LOESS 0.94, 95% CI 0.93–0.96), which did not reach the required 10% reduction. Weekly instead of denser sampling shifted onset estimates of the REML spline by −5.6 d.
- **Further methods.** Of 71 methods, 51 were discarded on screening. None of the remaining 20 met the 10% criterion on new simulated series (best: Gaussian process, ratio to the best LOESS 0.95, 95% CI 0.93–0.96).
- **Robustness.** With waves that were Gaussian on the original scale, the error of span 0.2 was 1.51 times that of the best LOESS (95% CI 1.38–1.63). In noise-only series, the best LOESS detected 0.45 waves per year, span 0.2 0.33 and the REML spline 0.03. A tenfold increase in wave height changed LOESS onset by +5.3 d and duration by −10.6 d, but peak date by <0.1 d.
- **Peak date.** The SD of peak-date error was 11.8–15.4 d for all methods.
- **Comparability.** Under span 0.2, observed wave duration was correlated with record length (Spearman ρ = 0.81, 95% CI 0.74–0.85, n = 399 site-seasons), against 0.09 (−0.03 to 0.21, n = 375) with the fixed window.
- **Repeatability.** The correlation of a site's seasonal peak date between seasons, relative to its province, was 0.26 (95% CI 0.13–0.39; 55 sites, 211 pairs of seasons). It ranged from 0.13 to 0.29 across log-scale smoothers. Split-half reliability within a season was 0.86 (0.76–0.92).
- **Sample size.** To detect a correlation of 0.3 between a site factor and lasting timing, about 332 sites (222–669) are required with one season and 168 (131–280) with three; 60–65 named sites were available per seasonal virus. The first version gave 109 sites, because it used the reliability within a season.

**Conclusions.** LOESS was retained, but the default spans are not suitable for extracting wave characteristics. A fixed 196-day window on the log scale is recommended for that purpose, with peak date as the primary timing outcome. The dashboard was not changed.

**Correction (2026-12-22).** The first version used the snapshot of 2026-11-15, counted averages without a site name as sites, and used SARS-CoV-2 data from which values above 2,000 had been removed whatever their unit. The figures above are from the rerun on corrected data (PLAN.md, deviations 8–10; [review](../review-2026-12-22/README.md)).

**Update (2026-12-26).** The 196-day window is now recommended for influenza and RSV only. For SARS-CoV-2, it misses short, closely spaced waves, and the [wave panel](../wave-panel/README.md) proposed a REML spline instead. On independently simulated epidemics ([verification](../review-2026-12-26/README.md)), the spline had 6–36% lower error than the 196-day LOESS for SARS-CoV-2. No tested method was clearly better than this LOESS for influenza and RSV.

## Reproduction

```bash
node analysis/wave-characteristics/run.mjs           # about 2 minutes; newest loess-span snapshot
node analysis/wave-characteristics/run.mjs --reuse   # keep the tuning stage (raw/), about 20 s
node analysis/wave-characteristics/examples.mjs      # seconds; worked examples on the page (after run.mjs)
node analysis/wave-characteristics/swarm/confirm.mjs # about 9 minutes; further methods and robustness checks
```

Random numbers are seeded, so results repeat exactly. After a rerun, update the figures above. The page reads its figures from the results file.

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Plan, definitions, decision rule and deviations |
| [lib.mjs](lib.mjs) | Smoothers, wave detection, matching (tests: [test/waves.test.js](../../test/waves.test.js)) |
| [sim.mjs](sim.mjs) | Simulated series |
| [run.mjs](run.mjs) | Full run and statistics |
| [split.mjs](split.mjs), [split.json](split.json) | Fixed division of the sites into tuning and evaluation halves |
| [examples.mjs](examples.mjs) | Worked examples: real influenza A and SARS-CoV-2 series, with the waves found under span 0.2 and the fixed window, on full and 12-month records |
| [swarm/confirm.mjs](swarm/confirm.mjs) | Confirmation of the screened methods on new series, and robustness checks |
| [swarm/cull.json](swarm/cull.json) | Scores of all 71 methods and four references on the tuning (`data`) and screening (`gate`) sets |
| `swarm/survivors/` | The 20 methods that passed screening, as written by the agents |
| `raw/` | Cached tuning stage |

## Limitations

- The primary outcome depends on the simulated wave shapes, noise and penalty for missed waves.
- Waves within 28 d of either end of a record were excluded from the primary outcome. At most 31% (LOESS 6%) of waves that peaked in the last 28 d were detected.
- Screened methods were implemented automatically with a limited tuning budget; a discarded method may perform better in another implementation.
- Some settings were added after a first run in which the evaluation sites had been scored (PLAN.md, deviations 1–3).
- City and province aggregates were not simulated.
- Approximate intervals of the peak date from the REML spline covered the true date in 81% of waves, not 95%.
- The 10% height rule depends on the highest value of the whole record, so earlier waves can be lost when a larger season is added.

## Recommendations

1. For influenza and RSV, wave characteristics should be extracted with degree 2 LOESS on log-transformed concentrations and a fixed 196-day window, identical for all sites and seasons. For SARS-CoV-2, the REML spline (minimum log10 λ = 3, c = 0.02) is recommended (updated 2026-12-26).
2. Waves should be defined by a prominence of at least 2-fold and a height ≥10% of the series maximum.
3. Peak date should be the primary timing outcome; onset and duration should be adjusted for wave height.
4. Waves within 28 d of either end of a record, or near sampling gaps >21 d, should be excluded.
5. Waves found with LOESS in series without a clear seasonal pattern should be confirmed with the REML spline.
6. Site-to-site timing comparisons should adjust for record length, sampling frequency, wave height, noise and laboratory, stratify by virus, season and province, average several seasons per site, and exclude single buildings.
7. Site comparisons should be repeated with a density-weighted spline, and with permuted site labels as a negative control.
8. The dashboard's default spans should be reviewed if chart trend lines are to be used to date waves.

References are listed on the results page.
