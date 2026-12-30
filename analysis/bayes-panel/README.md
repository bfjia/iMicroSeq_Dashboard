# Bayesian detection of SARS-CoV-2 waves in wastewater: majority and minority findings of 200 AI analysts

Plan and deviations: [PLAN.md](PLAN.md). Results page: `/analysis?a=bayes-panel`. All figures on the page are read from `public/analysis/bayes-panel/results.json`. This analysis follows [../wave-panel/README.md](../wave-panel/README.md), which proposed a REML spline for SARS-CoV-2.

## Abstract

**Background.** SARS-CoV-2 waves can be short and close together. The REML spline finds few waves less than 100 d apart and treats every wave on its curve as certain. Bayesian methods can add knowledge of epidemic growth, information from neighbouring sites, and a probability for each wave.

**Objective.** To determine whether Bayesian methods detect SARS-CoV-2 waves better than the REML spline, and whether independent analysts who see only part of the data agree.

**Methods.** Four Bayesian models were developed: a growth model, a Bayesian spline, their average, and a neighbour model (the average with growth rates informed by up to eight neighbouring sites). 252 series (snapshot of 2026-12-22) were divided into 50 parts of 3–6 series without overlap. Each part was analysed by four of 200 agents (Claude Sonnet 5.6), one from each of four groups of 50 backgrounds. Every recommended setup was scored on simulated series with 22,346 known waves that no agent had seen. The outcome was wave timing error (GOSPA metric, cut-off 42 d), averaged over ordinary, close and regional waves. A true wave was a peak of the simulated curve before noise was added, with a rise and fall of at least 2-fold and ≥10% of the highest level; smaller waves counted as false if reported, except in regional series, where waves of 1.2- to 2-fold were neutral. A Bayesian method had to reduce it by ≥10% to replace the REML spline.

**Results.** All 200 agents finished.

| Question | Majority | Minority | Result on all data |
|---|---|---|---|
| Type of method | Bayesian, 177 | Not Bayesian, 18; own combination, 5 | The 19 setups with the lowest errors were Bayesian |
| Switch from the REML spline? | Yes, 101 | No clear difference, 94; no, 5 | 4% lower error at best among candidates: ratio 0.96 (95% CI 0.95–0.96); 10% required |
| Most valuable part | Probability of each wave, 101 | Interval for the date, 49; neighbours, 39; growth rates, 10; none, 1 | Neighbours reduced error most; probabilities needed correction |
| Use neighbouring sites? | Under conditions, 159 | No, 40; yes, 1 | Supported for waves shared between sites |
| Count waves <100 d apart? | Some, 200 | None | At p ≥ 0.5, 44% of waves 90 d apart were found, against 27% with the REML spline |
| Compare the number of waves between sites? | No, 107 | Under conditions, 93 | Not testable directly; 59% of waves were found at p ≥ 0.5 |

- **Decision rule.** Not met by any candidate. Error ratios to the REML spline at p ≥ 0.5: neighbour model 0.97 (0.96–0.98), average 0.99 (0.98–1.00), Bayesian spline 1.00 (0.99–1.01), growth model 1.08 (1.06–1.09).
- **Most recommended setup** (neighbour model, p ≥ 0.6). Ratio 0.98 for ordinary, 0.97 for close and 0.91 for regional waves. It found the winter 2021–22 wave in 73% of replicas, against 62% with the REML spline, and in <1% of replicas without that wave.
- **Supported minority arguments.** (1) Stated probabilities are not calibrated: 14% stated corresponded to 32% real, 96% stated to 90% real (neighbour model). A correction fitted on other sites reduced the mean difference from 11.6 to 1.4 percentage points. (2) The 90% intervals were too narrow: they contained the true date in 84% (neighbour model). (3) Bayesian models gave slightly more false waves in pure noise: 0.11–0.19 per year with the neighbour model, against 0.04.
- **Partly supported.** Tuned splines that are not Bayesian (ratio to the REML spline 1.00 for both tested) equalled the Bayesian spline at p ≥ 0.5, but not the neighbour model; with true waves of at least 2-fold, the probability threshold mattered more than the smallest rise that a method counts as a wave (see the update below); the growth prior improves prediction of hidden samples (ratio 0.92) but not wave timing alone.
- **Not supported.** An immediate switch; loss of site timing by the use of neighbours (95% of the true lead or lag was retained, 95% CI 84–105%); no benefit from neighbours; a conclusion that depends on the score's low penalty for silence.
- **Update (2026-12-30): smallest rise that counts as a wave.** With true waves of at least 2-fold, the REML spline had higher error at 1.5-fold than at 2-fold (ratio 1.06 (95% CI 1.05–1.07)). With true waves of at least 1.5-fold, it had lower error (0.97 (95% CI 0.97–0.98); [true-waves.mjs](../wave-panel/true-waves.mjs), post hoc). The verdict thus depended on the definition. The ratio of the spline to the 196-day LOESS was 0.93 and 0.92. The Bayesian models were not scored again.
- **Data or background.** Agents with the same part of the data agreed more often than others (switch: 83% against 47%, P < 0.001). Agents of the same background group did not (P ≥ 0.36 for all questions).

**Conclusions.** Bayesian methods gave a small, consistent improvement, mainly through neighbouring sites, but did not meet the criterion for replacing the REML spline. Their main additional value is a probability for each wave, which must be corrected before use. The earlier analyses, the beta graphs and the dashboard were not changed.

## Reproduction

```bash
node analysis/bayes-panel/dev.mjs                 # tuning of the models on their own simulated series
node analysis/bayes-panel/dev-regions.mjs         # the same for the neighbour model
node analysis/bayes-panel/make.mjs                # parts/ (not committed, seeded)
node analysis/bayes-panel/brief.mjs B017          # role and task of one agent
node analysis/bayes-panel/collect.mjs <folder>    # agents' transcripts to answers.json
node analysis/bayes-panel/evaluate.mjs            # about 12 minutes; results and index entry
node analysis/bayes-panel/evaluate.mjs --reuse    # statistics only, from parts/scores.json
node analysis/wave-panel/true-waves.mjs           # seconds; other definitions of a true wave
```

The agents' answers would differ in a new run. After a rerun of the evaluation, update the figures above.

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Plan, written before the agents were started, and deviations |
| [bayes.mjs](bayes.mjs) | The Bayesian models |
| [setups.mjs](setups.mjs) | All methods by name, scoring and checks |
| [make.mjs](make.mjs) | Division of the data, simulated series |
| [dev.mjs](dev.mjs), [dev-regions.mjs](dev-regions.mjs) | Tuning |
| [brief.mjs](brief.mjs), [tool.mjs](tool.mjs) | The agents' roles, task and only program |
| [collect.mjs](collect.mjs), [answers.json](answers.json) | All answers, commands outside the rules (none), number of runs |
| [evaluate.mjs](evaluate.mjs) | Tallies, scores and tests |

## Limitations

- Votes are not independent evidence: all agents used one language model, one program and the same type of simulated series.
- Accuracy, probabilities and their corrections were measured on simulated waves and may not hold for observed waves.
- The gain from neighbours depends on how many waves are shared between sites (90% in the simulation).
- 58 of 200 agents exceeded the limit of 25 runs of the program (median 24).
- The tests of minority arguments were chosen after the answers had been read, and the intervals were not adjusted for multiple comparisons.

References are listed on the results page.
