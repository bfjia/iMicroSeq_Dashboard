# Evolution of wave finders for SARS-CoV-2 in wastewater: a tournament of 200 AI agents

Plan and deviations: [PLAN.md](PLAN.md). Results page: `/analysis?a=evolution`. All figures on the page are read from `public/analysis/evolution/results.json`. This analysis follows [../bayes-panel/README.md](../bayes-panel/README.md), in which no method met the criterion for replacing the REML spline.

## Abstract

**Background.** The REML spline proposed for SARS-CoV-2 finds few waves less than 100 d apart. The best alternative so far had 4% lower error; 10% was required for a change.

**Objective.** To determine whether AI agents that invent, combine and alter their own methods can find a better one.

**Methods.** In four rounds, 160 agents (Claude Sonnet 5.6) wrote programs that find waves. After each round, all programs were scored on simulated series that no agent had seen, and the best became the parents of the next round. Another 40 agents wrote realistic but misleading records, 20 against the spline and 20 against the winner. The final exam used new series with 31,552 known waves at the sampling dates of 252 observed series. The outcome was wave timing error (GOSPA metric, cut-off 42 d), averaged over ordinary, close, regional and misleading series. A true wave was a peak of the simulated curve before noise or a disturbance was added, with a rise and fall of at least 2-fold and ≥10% of the highest level; smaller waves counted as false if reported, except in regional series, where waves of 1.2- to 2-fold were neutral. To replace the spline, the winner had to have ≥10% lower error, a 95% CI below 1, and no higher error in any group.

**Results.** All 200 agents finished (3,737 attempts). The winner (T148, a vote among spline refits, a Bayesian growth model and neighbouring sites) met the rule.

| Series | Error ratio of the winner to the REML spline (95% CI) | Winner without neighbours (post hoc) |
|---|---|---|
| All four groups (primary) | 0.88 (0.87–0.89) | 0.95 (0.95–0.96) |
| Without misleading records | 0.93 (0.91–0.94) | 0.97 (0.96–0.98) |
| Ordinary waves | 0.99 (0.97–1.01) | 0.99 (0.97–1.01) |
| Close waves | 0.95 (0.94–0.96) | 0.95 (0.94–0.96) |
| Regional waves | 0.84 (0.81–0.86) | 0.97 (0.96–0.99) |
| Made against the spline | 0.61 (0.58–0.64) | 0.90 (0.88–0.92) |
| Made against the winner | 1.04 (1.02–1.07) | 0.95 (0.93–0.96) |

- **Course.** The median ratio on unseen series was 0.99, 0.94, 0.96 and 0.95 in rounds 1–4. Most of the gain was made by round 2. Practice results were too favourable (round 4: 0.92 in practice, 0.95 on unseen series).
- **Site timing.** With neighbours, the winner retained 62% (95% CI 54–71%) of the true lead or lag of a site, against 91% with the spline and 91% without neighbours.
- **Close waves.** The winner found 38% of waves 90 d apart, against 26% with the spline.
- **False waves.** In pure noise, the winner reported 0.26 waves per year, against 0.05.

| Question | Majority | Minority |
|---|---|---|
| Did the idea or combination help? | Partly, 118 of 160 | Yes, 34; no, 8 |
| Own method worth switching to? | Yes, 84 | No clear difference, 74; no, 2 |
| What limits accuracy? | Noise, 160 | None |
| Use neighbouring sites? | Yes, 101 | Under conditions, 59 |
| Count waves <100 d apart? | Some, 159 | No, 1 |
| Main effect of misleading records (forgers) | False waves, 31 of 40 | Missed waves, 9 |
| Counts usable without a human check? (forgers) | Under conditions, 33 | No, 7 |

- **Supported minority and losing arguments.** (1) No clear gain for ordinary waves. (2) The gain depends on neighbours. (3) Neighbours need a check of common timing: the winner had a higher error than the spline on all 7 sets of records whose neighbours had waves at other times. (4) The misleading records inflate the gain. (5) Simple votes do nearly as well as complex samplers (ratio 0.90 at 10 ms per series).
- **Partly supported.** Gains from combination are luck: true after round 2, but not before.
- **Not supported.** The score's low penalty for silence explains the result (ratio with double penalty 0.86); waves should be sought by a fixed shape.

**Conclusions (updated 2026-12-26).** In the final exam, the winner found SARS-CoV-2 waves more accurately than the REML spline and met the criterion. The criterion was met only because misleading records had a weight of 25%; at least about 13% was needed. The advantage was not confirmed on independently simulated epidemics ([verification](../review-2026-12-26/README.md)): the error of the winner was 17–35% higher than that of the spline in four of ten runs and 6–18% lower in six. The winner also depends on neighbouring sites, which blur differences in timing between sites. The REML spline therefore remains recommended for SARS-CoV-2, and the winner may be shown beside it for trial. The first version of this text proposed the winner for finding waves. This analysis did not change the earlier analyses, the beta graphs or the dashboard.

## Reproduction

```bash
node analysis/evolution/brief.mjs T017            # role and task of one agent
node analysis/evolution/tool.mjs T017 help        # the agents' only program
node analysis/evolution/rounds.mjs 1              # scores a round, chooses the parents of the next
node analysis/evolution/collect.mjs <folder>      # agents' transcripts to answers.json, check of their commands
node analysis/evolution/exam.mjs series           # series of the exam
node analysis/evolution/exam.mjs run              # runs all methods; finished parts are kept
node analysis/evolution/exam.mjs post             # winner without neighbours
node analysis/evolution/exam.mjs                  # statistics, results and index entry
```

The working folders `entries/` and `arena/` are not committed. The final program of every agent is in `answers.json`. A new run of the agents would give other methods. After a rerun of the exam, update the figures above.

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Plan, written before the agents were started, and deviations |
| [arena.mjs](arena.mjs) | Simulated series; runs and scores agents' programs in a restricted process |
| [brief.mjs](brief.mjs), [tool.mjs](tool.mjs) | The agents' roles, ideas, tasks and only program |
| [forge.mjs](forge.mjs) | Misleading records and their realism checks |
| [rounds.mjs](rounds.mjs), [rounds/](rounds/) | Selection, scores of each round, the winner |
| [collect.mjs](collect.mjs), [answers.json](answers.json) | All answers and final programs, commands outside the rules |
| [exam.mjs](exam.mjs) | Final exam, checks and tallies |

## Limitations

- Accuracy was measured on simulated waves, built in the same way as those on which the methods had been developed.
- The misleading records formed one quarter of the outcome. Their disturbances were placed at the most harmful dates, and in most records made against the spline the neighbouring sites were undisturbed, which favours methods that use neighbours.
- Votes are not independent evidence: all agents used one language model, and later agents inherited methods from earlier ones.
- The tournament was run once; several methods were as accurate as the winner.
- The exam without neighbours and the tests of arguments were post hoc, and intervals were not adjusted for multiple comparisons.

References are listed on the results page.
