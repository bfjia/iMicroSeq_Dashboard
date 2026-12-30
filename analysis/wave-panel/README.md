# Recovery of epidemic wave characteristics: majority and minority findings of 200 AI analysts

Plan and deviations: [PLAN.md](PLAN.md). Results page: `/analysis?a=wave-panel`. All figures on the page are read from `public/analysis/wave-panel/results.json`. This analysis repeats [../wave-characteristics/README.md](../wave-characteristics/README.md) with many analysts and divided data.

## Abstract

**Background.** The published analysis recommended LOESS with a 196-day window on the log scale for dating epidemic waves. One analyst made all choices on all data.

**Objective.** To determine whether independent analysts with different backgrounds, each given only part of the data, reach the same conclusions, and whether minority arguments hold on all data.

**Methods.** 442 series from 220 sites (snapshot of 2026-12-22) were divided into 50 parts of 6–11 series without overlap. Each part was analysed by four of 200 agents (Claude Sonnet 5.6), one from each of four groups of 50 backgrounds. The agents were not told the published conclusions. Every recommended setup was scored on 8,440 simulated series that no agent had seen. The outcome was wave timing error (GOSPA metric, cut-off 42 d). A true wave was a peak of the simulated curve before noise was added, with a rise and fall of at least 2-fold and ≥10% of the highest level; smaller waves counted as false if reported. Minority arguments were tested on all data.

**Results.** All 200 agents finished.

| Question | Majority | Minority | Result on all data |
|---|---|---|---|
| Type of smoother | Penalized spline, 169 | LOESS, 27; average of several, 4 | Best spline: error ratio to the published LOESS 0.96 (95% CI 0.95–0.97) |
| Dashboard trend (span 0.2) good enough? | No, 200 | None | Confirmed: all 67 recommended setups had lower error |
| Switch from LOESS? | No clear difference, 125 | Yes, 68; LOESS better, 7 | Majority supported: 4% lower error at best, 10% required |
| Most reliable characteristic | Peak date, 108 | Midpoint, 92 | Depended on the virus: midpoint for influenza and RSV in simulated series (not confirmed later, see below), peak date for SARS-CoV-2 |
| One setup for all? | Yes, 160 | One per virus, 40 | Majority supported: ratio 1.00 (0.99–1.01) |
| Lasting differences between sites measurable? | Under conditions, 126 | No, 74 | Repeatability 0.15 (0.01–0.28) for influenza and RSV, −0.02 (−0.14 to 0.12) for SARS-CoV-2 |

- **Supported minority arguments.** (1) Strong smoothing erases real waves: a SARS-CoV-2 wave in winter 2021–22 was found in 43% of 190 series with the published LOESS and in 76% with a REML spline with a low minimum penalty. With noise measured at the site, however, 25% of the waves of that spline were false, against 19%. (2) Splines date onset 3–6 d too early when sampling is weekly. (3) The minimum penalty, not REML, gives the REML spline its accuracy.
- **Partly supported.** The error score gives nearly the same value to a method that finds almost no waves, but doubling its penalty did not change the comparisons. The advantage of the midpoint for influenza and RSV was not demonstrated in observed series. It was not confirmed on independently simulated epidemics either (ratio of errors 1.02, 95% CI 0.99–1.07; [verification](../review-2026-12-26/README.md) of 2026-12-26), so that the peak date remains the primary outcome for all four viruses.
- **Not supported.** Splines should replace LOESS; LOESS is better than splines; one setup per virus; averages of smoothers; greater repeatability of the dashboard trend; site timing that depends on the smoother.
- **Not settled: counting 1.5-fold waves (updated 2026-12-30).** The first version listed this argument as not supported. With true waves of at least 2-fold, the published LOESS had higher error at 1.5-fold than at 2-fold (ratio 1.04 (95% CI 1.03–1.05)), but true waves of 1.5- to 2-fold counted as false. With true waves of at least 1.5-fold, the ratio was 0.98 (95% CI 0.97–0.99); with waves of 1.2- to 2-fold neutral, 0.99 (95% CI 0.98–0.99). For the REML spline, the three ratios were 1.07, 1.00, 1.01. The verdict thus depended on the definition. The comparison of methods did not: for SARS-CoV-2, the ratio of the spline to the LOESS was 0.97 and 0.97.
- **Data or background.** Agents with the same part of the data agreed more often than others with the same virus (type of smoother: 84% against 79%, P < 0.001). Agents of the same background group did not (P ≥ 0.20 for all questions).

**Follow-up on short, closely spaced waves** ([SHORT-WAVES.md](SHORT-WAVES.md)). On simulated waves 70–100 d apart, with the shape of the winter 2021–22 wave, the error ratio of the REML spline to the published LOESS was 0.84 (95% CI 0.82–0.86); on ordinary SARS-CoV-2 waves it was 0.97 (0.95–0.99). In replicas of the pooled curve, the LOESS found the winter wave in 29% and the spline in 61%; with that wave removed, both found one in ≤1%. The LOESS therefore missed real waves. LOESS windows of 84–140 d also found more close waves but had 9–47% higher error on ordinary waves. The spline still found only 26% of waves 90 d apart.

**Conclusions.** The main published conclusions were reproduced. The exception is SARS-CoV-2: the published window misses short, closely spaced waves, and a REML spline (minimum log10 λ = 3) is proposed instead. The published analyses and the dashboard were not changed.

## Reproduction

```bash
node analysis/wave-panel/make.mjs                 # seconds; parts/ (not committed, seeded)
node analysis/wave-panel/brief.mjs A017           # role and task of one agent
node analysis/wave-panel/tool.mjs p17 help        # the program the agents used
node analysis/wave-panel/collect.mjs <folder>     # agents' transcripts to answers.json
node analysis/wave-panel/evaluate.mjs             # about 3 minutes; results and index entry
node analysis/wave-panel/evaluate.mjs --reuse     # statistics only, from parts/scores.json
node analysis/wave-panel/short.mjs                # follow-up on short, close waves; a few minutes at most
node analysis/wave-panel/true-waves.mjs           # seconds; other definitions of a true wave, also for ../bayes-panel
```

The evaluation repeats exactly. The agents' answers would differ in a new run. After a rerun of the evaluation, update the figures above.

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Plan, written before the agents were started, and deviations |
| [make.mjs](make.mjs) | Division of the data, simulated series |
| [brief.mjs](brief.mjs) | Backgrounds, temperaments, habits and task |
| [tool.mjs](tool.mjs) | The agents' only program |
| [collect.mjs](collect.mjs) | Reads the transcripts, checks the rules |
| [answers.json](answers.json) | All answers, commands outside the rules (none), number of runs |
| [evaluate.mjs](evaluate.mjs) | Tallies, scores and tests |
| [SHORT-WAVES.md](SHORT-WAVES.md), [short.mjs](short.mjs) | Follow-up on short, closely spaced waves: plan and run |
| [true-waves.mjs](true-waves.mjs) | Post hoc: the 1.5-fold rule under other definitions of a true wave |

## Limitations

- Votes are not independent evidence: all agents used one language model, one program and the same type of simulated series.
- The error score and simulated waves were taken from the published analysis, so that a weakness in them affects both.
- 171 of 200 agents exceeded the limit of 20 runs of the program (median 28).
- The tests of minority arguments were chosen after the answers had been read, and the intervals were not adjusted for multiple comparisons.
- The numbers of agents that raised an argument in free text were counted by words and are approximate.

References are listed on the results page.
