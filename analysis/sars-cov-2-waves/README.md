# Detection of SARS-CoV-2 waves: is a virus-specific method needed?

Plan, decision rule and deviations: [PLAN.md](PLAN.md). Results page: `/analysis?a=sars-cov-2-waves`. All figures on the page are read from `public/analysis/sars-cov-2-waves/results.json`. This analysis follows [../wave-characteristics/README.md](../wave-characteristics/README.md) and uses the same snapshot (2026-11-15).

## Abstract

**Background.** The 196-day LOESS recommended for four viruses together detected SARS-CoV-2 waves less reliably than influenza or RSV waves.

**Objective.** To determine whether SARS-CoV-2 requires its own method, and whether the smoother, the wave definition or data from neighbouring sites matters most.

**Methods.** Regions of sites with known waves were simulated at the observed sampling dates. Automated agents wrote and tuned 61 methods. The 37 that had lower error than a LOESS retuned for SARS-CoV-2 on two sets of tuning sites were scored once at 119 evaluation sites (2,300 simulated series) against five pre-specified criteria.

**Results.**

- **Current method.** Wave timing error 18.7 d (detecting nothing: 21 d); sensitivity 56%, PPV 87%.
- **Retuned LOESS** (168 d, 1.5-fold). Ratio 1.00 (95% CI 0.97–1.04); more waves found (72%), but 1.14 instead of 0.45 false waves per year in noise.
- **Single-site methods.** None of 21 reached a 10% reduction (best: 7%, ratio 0.93, 0.90–0.95).
- **Neighbour methods.** 7 of 16 met all five criteria. The best, a spline fitted to the site and its time-aligned neighbours (`m59`), had an error of 14.9 d (ratio 0.80, 0.77–0.83), sensitivity 71% and PPV 92%.
- **Shared waves (post hoc).** Waves at observed sites coincided with those of a neighbour (≤21 d) 27 percentage points more often than by chance (95% CI 19–43), against 30 points in simulation. At that degree of sharing, the reduction by `m59` was about 15%; at the lower limit, about 4%.
- **Observed series.** Split-half error was lower (ratio 0.72, 0.58–0.91). Agreement with clinical peaks was not measurably better (+2 points, −3 to 9, n = 94).
- **Site timing (post hoc).** `m59` retained 73% of the mean difference between a site and its neighbours in observed series (95% CI 41–120%, n = 58 sites), against 79% in simulation.

**Conclusions.** A specific approach for SARS-CoV-2 is supported, provisionally: information from neighbouring sites helps, whereas a different smoother or wave definition does not. The dashboard was not changed.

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

These figures were reported by the agents that ran the scripts in `swarm/checks/` and were not recalculated. They did not enter the decision.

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
- The safety filter of the language model stopped 22 of 103 agents: 14 methods (08, 11, 20, 26, 39, 41, 42, 56, 57, 60, 61, 64, 72, 73), four checks (79, 86, 92, 95) and all four reviews of the bench (96–99), including the review for information leaking between simulated sites. These remain untested.
- The shared-waves and site-timing checks were designed after the main results had been seen.
- The snapshot does not include the start of the 2026-27 winter.
- Heights of the `m59` trend partly follow the neighbours and should not be used.

## Recommendations

1. SARS-CoV-2 waves should be dated with the aligned spline (`m59`, ≥1.75-fold), provisionally, with the 196-day LOESS reported beside it.
2. The 196-day LOESS remains recommended for influenza and RSV, for sites without neighbours, and for wave heights.
3. Site timing should be averaged over several waves. An association with socioeconomic factors should be accepted only if it is present under both methods.
4. The result should be repeated on newer data before the dashboard is changed.

References are listed on the results page.
