# Detection of SARS-CoV-2 waves: is a virus-specific method needed?

Plan, decision rule and deviations: [PLAN.md](PLAN.md). Results page: `/analysis?a=sars-cov-2-waves`. All figures on the page are read from `public/analysis/sars-cov-2-waves/results.json`. This analysis follows [../wave-characteristics/README.md](../wave-characteristics/README.md) and uses the same snapshot (2026-12-22).

## Abstract

**Background.** The 196-day LOESS recommended for four viruses together detected SARS-CoV-2 waves less reliably than influenza or RSV waves.

**Objective.** To determine whether SARS-CoV-2 requires its own method, and whether the smoother, the wave definition or data from neighbouring sites matters most.

**Methods.** Regions of sites with known waves were simulated at the observed sampling dates. A true wave rose and fell at least 1.5-fold and reached ≥10% of the highest level; waves of 1.2- to 1.5-fold were neither rewarded nor penalized. Automated agents wrote and tuned 61 methods. The 37 that had lower error than a LOESS retuned for SARS-CoV-2 on two sets of tuning sites were scored at 108 evaluation sites (2,270 simulated series) against five pre-specified criteria.

**Results.**

- **Current method.** Wave timing error 18.9 d (detecting nothing: 21 d); sensitivity 57%, PPV 87%.
- **Retuned LOESS** (168 d, 1.5-fold). Ratio 1.04 (95% CI 1.00–1.08); more waves found (72%), but 1.17 instead of 0.46 false waves per year in noise.
- **Single-site methods.** None of 21 reached a 10% reduction (best: 5%, ratio 0.95, 0.92–0.98).
- **Neighbour methods.** 3 of 16 met all five criteria. The best, a spline fitted to the site and its time-aligned neighbours (`m59`), had an error of 14.9 d (ratio 0.79, 0.77–0.82), sensitivity 73% and PPV 93%.
- **Shared waves (post hoc).** Waves at observed sites coincided with those of a neighbour (≤21 d) 22 percentage points more often than by chance (95% CI 15–39), against 31 points in simulation. At that degree of sharing, the reduction by `m59` was about 7%; at the lower limit, about 1%.
- **Observed series.** Split-half error was lower (ratio 0.68, 0.53–0.88). Agreement with clinical peaks was not better (0 points, −4 to 6, n = 70).
- **Site timing (post hoc).** `m59` retained 59% of the mean difference between a site and its neighbours in observed series (95% CI 29–96%, n = 49 sites), against 69% in simulation.

**Conclusions.** A specific method for SARS-CoV-2 is not supported at present. Information from neighbouring sites helped more than a different smoother or wave definition, but at the observed degree of sharing the gain fell short of the required 10%. The 196-day LOESS remains recommended. The dashboard was not changed.

**Correction (2026-12-22).** The first version, on the snapshot of 2026-11-15, counted averages without a site name as sites and neighbours, and used data from which values above 2,000 had been removed whatever their unit. It estimated a gain of about 15% and recommended `m59` provisionally. The figures above are from the rerun on corrected data (PLAN.md, deviation 6; [review](../review-2026-12-22/README.md)).

**Update (2026-12-26).** The 196-day LOESS is no longer recommended for SARS-CoV-2. The [wave panel](../wave-panel/README.md) showed that it misses real waves that are short and close together, and proposed a REML spline, which also uses one site at a time. On independently simulated epidemics ([verification](../review-2026-12-26/README.md)), the spline had 6–36% lower error.

## Reproduction

```bash
node analysis/sars-cov-2-waves/confirm.mjs   # about 6 minutes; newest loess-span snapshot
```

Random numbers are seeded, so results repeat exactly on the same snapshot. After a rerun, update the figures above.

To repeat the screening, which scores the methods in the folder it is run from:

```bash
cd analysis/sars-cov-2-waves/swarm
node make.mjs                          # writes data.json and gate.json (about 3 MB, not committed)
node score.mjs ../survivors/m59.mjs gate
```

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Plan, decision rule and deviations |
| [world.mjs](world.mjs) | Simulated regions and scoring (tests: [test/sars.test.js](../../test/sars.test.js)) |
| [confirm.mjs](confirm.mjs) | Evaluation, checks on observed series, shared-waves check, worked example |
| [cull.json](cull.json) | Scores of all 61 methods and three references on the tuning (`data`) and screening (`gate`) sets |
| `survivors/` | The 37 methods that passed screening, as written by the agents (import paths changed) |
| [swarm/TASK.md](swarm/TASK.md), [swarm/ASSIGN.md](swarm/ASSIGN.md) | Instructions and assignments of the 103 agents |
| `swarm/checks/` | Scripts of the robustness checks |
| `../loess-span/snapshot/` | Frozen data, shared by all three analyses |

The smoothers, wave detection and noise model are in [../wave-characteristics/lib.mjs](../wave-characteristics/lib.mjs) and [../wave-characteristics/sim.mjs](../wave-characteristics/sim.mjs).

## Robustness checks reported by agents

These figures were reported by the agents that ran the scripts in `swarm/checks/` and were not recalculated for this analysis. They did not enter the decision. Scripts 76 and 84 did not run as first committed, because of wrong import paths; these were repaired on 2026-12-26. In the [verification](../review-2026-12-26/README.md), the repaired scripts gave results close to those listed.

| Check | Result |
|---|---|
| 76, size of wave | Waves of 1.5–2, 2–3 and >3-fold found: current method 18, 55 and 79%; retuned LOESS 52, 79 and 86% |
| 77, spacing | Waves 75–120 d apart found: current method 35%, retuned LOESS 53% |
| 78, noise | Best LOESS window 140–168 d at a noise SD of 0.3 and 196–224 d at 0.9 |
| 83, record length | Best window 224 d for one-year records and 168 d for 2–4 years |
| 84, speed | Best window 84 d for waves twice as fast and 280 d for waves half as fast |
| 88, power | A 7-day later peak at 30 of 60 sites, four waves each: power 81% (current method) and 89% (retuned LOESS) |
| 90, choice of date | Mean absolute error of the peak date 10.6 d, centre of mass 12.9 d, midpoint 15.5 d |
| 93, chance matches | About 20% of waves found matched an unrelated site within 42 d and 10% within 21 d |
| 94, overlapping waves | No method separated two waves 40–70 d apart |

## Limitations

- Lower error was shown in simulation only; clinical peaks did not confirm it.
- The safety filter of the language model stopped 22 of 103 agents: 14 methods (08, 11, 20, 26, 39, 41, 42, 56, 57, 60, 61, 64, 72, 73), four checks (79, 86, 92, 95) and all four reviews of the bench (96–99), including the review for information leaking between simulated sites. The later [review](../review-2026-12-22/README.md) found no leakage; the others remain untested.
- The shared-waves and site-timing checks were designed after the main results had been seen.
- Waves of the 2026-27 winter were too recent to be dated.
- Heights of the `m59` trend partly follow the neighbours and should not be used.

## Recommendations

1. SARS-CoV-2 waves should be dated with the REML spline (minimum log10 λ = 3, c = 0.02), not with the 196-day LOESS, as first recommended here (updated 2026-12-26).
2. The aligned spline (`m59`, ≥1.75-fold) can be reported as a sensitivity analysis, for dates only.
3. Site timing should be averaged over several waves. An association with socioeconomic factors should be accepted only if it is present with a method that uses one site at a time, now the REML spline.
4. No change to the dashboard is recommended.

References are listed on the results page.
