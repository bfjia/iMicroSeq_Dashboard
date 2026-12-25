# Analysis plan: short, closely spaced SARS-CoV-2 waves

Status: written on 2026-12-25, after the evaluation of the 200 agents ([PLAN.md](PLAN.md)) and before any series described here was simulated. Deviations are listed at the end.

## Rationale

The published LOESS (log scale, 196 d) found a wave in winter 2021–22 in 43% of 190 observed SARS-CoV-2 series, and a REML spline (minimum log10 λ = 3) in 76%. The simulated series used so far did not show this difference. It is not known whether the LOESS missed real waves or the spline found false ones. Simulated waves with the shape and spacing of that winter can separate the two.

## Shape of the observed waves

Only the pooled curve was examined before this plan was written: the weekly median, over 181 SARS-CoV-2 series, of the log viral load relative to the median of each series. No smoother is involved. The winter wave peaked in the week of 11 January 2022, with a doubling time of about 9 d, a halving time of about 15 d, and a rise of about 5- to 8-fold. The next peak followed 84 d later. The published simulations used distances of 90–210 d, doubling times of 7–21 d and halving times of 10–35 d.

## Simulated sets

All at the sampling dates of the 252 observed SARS-CoV-2 series, with 10 replicates and the noise model of the published analysis.

- **W1, replica.** True curve: the pooled curve itself (weeks with ≥50 series), shifted per replicate by a site lag (SD 5 d).
- **W0, replica without the winter wave.** As W1, but the curve between 30 November 2021 and 22 February 2022 is replaced by a straight line on the log scale. A wave found in that winter is false.
- **W2, artificial.** Waves 70–100 d apart, doubling time 7–11 d, halving time 10–18 d, height varying with SD 0.3 (log), base 0.1–0.3 of the typical height.
- **W3, artificial with measured noise.** The waves of W2 multiplied by the PMMoV series of the site.
- **W4, distance.** The wave shape of W2 (9 and 14 d, base 0.2) at mean distances of 70, 90, 110, 140 and 180 d (±10%), 3 replicates each.

True waves are those with ≥2-fold prominence in the true curve.

## Methods compared

- Primary comparison: REML spline (minimum log10 λ = 3, c = 0.02) against the published LOESS (log scale, 196 d, c = 0.003), both with 2-fold waves.
- Secondary: dashboard trend (span 0.2); penalized splines with fixed penalty (log10 λ 4 and 4.5); log-scale LOESS with windows of 84, 112, 140 and 168 d (c = 0.02), to see whether a shorter window solves the problem.

## Outcomes and decision rule

1. **Primary.** Wave timing error (GOSPA, cut-off 42 d), mean of W2 and W3. The spline is better if its error is ≥10% lower and the 95% CI of the ratio is below 1 (bootstrap over sites, 2,000 resamples).
2. **Was the winter wave missed or false?** Share of series with a wave between 15 December 2021 and 28 February 2022 in W1 (true) and W0 (false), beside the observed share.
3. **Secondary.** Sensitivity, PPV, and sensitivity by distance (W4).

Interpretation fixed in advance: if the primary criterion is met, and the error of the spline on the ordinary SARS-CoV-2 series of the main evaluation is not higher, the spline is proposed for SARS-CoV-2. If it is not met, the 196-day recommendation stands, with the measured limits stated. The dashboard is not changed in either case.

## Deviations from the plan

Recorded on 2026-12-25, after the first run.

1. **Ordinary waves and pure noise for all setups.** The first run showed that shorter LOESS windows also did well on close waves. All setups were therefore also scored on the ordinary SARS-CoV-2 series of the main evaluation and on pure noise. The primary comparison was not changed.

## Result

The criterion was met: error ratio 0.84 (95% CI 0.82–0.86) on close waves and 0.97 (0.95–0.99) on ordinary SARS-CoV-2 waves. The winter wave was found in 29% (LOESS) and 61% (spline) of replicas that contained it, and in at most 1% of replicas that did not. Under the interpretation fixed in advance, the REML spline is proposed for SARS-CoV-2.
