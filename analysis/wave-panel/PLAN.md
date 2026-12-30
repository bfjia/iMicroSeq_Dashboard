# Analysis plan: independent reassessment of wave recovery by 200 agents on divided data

Status: written on 2026-12-25, before any agent was started. Deviations are listed at the end.

## Rationale

The published analysis ([../wave-characteristics/README.md](../wave-characteristics/README.md)) was made by one analyst on all data. Its conclusions may depend on the choices of that analyst, or on a few influential series. Here the same question is put to 200 agents with different backgrounds, each of which sees only part of the data and is not told the published conclusions. Majority and minority conclusions are both reported.

## Data

- Snapshot of 2026-12-22 with corrected inputs, as in the published analysis: 442 named-site series (≥60 dates over ≥365 d) from 220 sites.
- **Division.** 50 parts without shared series: 7 each for influenza A, influenza B and RSV, 29 for SARS-CoV-2. A part holds one virus and neighbouring sites. All series of one site and virus are in the same part.
- **Simulated series.** For each series, 3 replicates of sets S1, S2 and S3 of the published analysis (where applicable), with new random numbers.
- **Kept back.** 10 further replicates per series and set, with other random numbers, are used only for evaluation.

## Agents

- 200 agents (Claude Sonnet 5.6), each with its own background, and a unique combination of temperament and working habit ([brief.mjs](brief.mjs)).
- Four groups of 50 backgrounds: methods, public health practice, professional sceptics, and people from unrelated fields. Each part is analysed by one agent of each group, so that the effect of the data can be separated from that of the background.
- Agents use one tool ([tool.mjs](tool.mjs)), which reads their part only. They are of a type that receives neither the project's instructions nor its memory, both of which state the published conclusion. Transcripts are checked for access to other files. An agent that saw earlier conclusions is excluded from the counts and reported.
- An agent stopped by a safety filter, or without a readable answer, does not count as finished. The parts and backgrounds affected are listed.

## Questions put to every agent

1. Recommended setup (smoother, setting, constant, prominence).
2. Is the dashboard's current trend (LOESS, span 0.2) good enough to date waves?
3. Is anything other than LOESS worth switching to?
4. Which characteristic should be relied on most?
5. One setup for everything, per virus, or per site?
6. Can lasting differences between sites be measured?
7. Main argument, strongest counter-argument, and an unusual finding.

## Evaluation

1. **Tally.** All answers are counted. The majority answer is the most frequent one; every other answer with at least one vote is a minority answer.
2. **Setups on new data.** Every recommended setup is scored on the kept-back series of (a) its own part and (b) all other parts. Outcome: wave timing error, as published. The published setup (log-scale LOESS, 196 d) and the dashboard's trend are scored in the same way. Intervals: bootstrap over sites, 2,000 resamples. The decision rule of the published analysis applies (≥10% lower error, 95% CI of the ratio below 1).
3. **Data or background.** Agreement between agents with the same part is compared with agreement between agents of the same group and with that of all pairs, by permutation.
4. **Minority arguments.** Arguments of minority answers that can be tested are tested on all data. The results are reported whether or not they support the argument.
5. **Reported numbers.** The errors quoted by agents are recalculated.

Votes are not independent evidence: the agents share one language model and one tool. A majority shows which conclusion is robust to the part of the data and to the viewpoint, not that it is true.

## Deviations from the plan

All recorded on 2026-12-25, after the agents had finished.

1. **Not all at once.** The agents were started in groups (4, then about 24, 49, 62 and 61), with at most 139 running at the same time.
2. **More runs than allowed.** Each agent was allowed 20 runs of the tool; 171 of 200 made more (median 28, range 16–52), because several runs were combined in one command. The answers were kept. The kept-back series are not affected.
3. **Tests of minority arguments.** The plan required these tests but could not name them before the arguments were known. All were therefore chosen after the answers had been read. The comparison of midpoint and peak date between halves of the observed samples, and the interval of the difference between setups in the winter 2021–22 wave, were added after the first evaluation.
4. **Dashboard with 3-fold waves.** The published analysis scored the dashboard's trend with 3-fold waves, the agents' tool with 2-fold waves. Both are reported.
5. **One setup per virus.** The setups for this comparison were chosen on the agents' simulated series and scored on the kept-back series, which the plan had not specified.
6. **Definition of a true wave (added on 2026-12-30).** The plan took the 2-fold definition of the published analysis without stating it. The verdict on 1.5-fold waves depended on it, so the kept-back series were scored again with other definitions ([true-waves.mjs](true-waves.mjs)), and the verdict was changed from "not supported" to "not settled".

