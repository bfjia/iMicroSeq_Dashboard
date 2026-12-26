# Analysis plan: evolution of SARS-CoV-2 wave finders by 200 agents

Status: written on 2026-12-25, after the program had been built and tested, and before any agent was started. Deviations are listed at the end.

## Rationale

In two earlier analyses ([../wave-panel/README.md](../wave-panel/README.md), [../bayes-panel/README.md](../bayes-panel/README.md)), agents judged methods that had been given to them. The best, a Bayesian neighbour model, had 4% lower wave timing error than the REML spline; 10% was required for a change. The main weakness of the spline is waves less than about 100 d apart. This analysis determines whether agents that invent, combine and alter their own methods can find a better one.

## Design

- 200 agents (Claude Sonnet 5.6), each with its own background, temperament and working habit (backgrounds of the wave panel, new combinations). 160 write wave finders in four rounds, 40 write test series ("forgers").
- **Round 1 (80 agents).** Each agent starts from another idea: ten families of eight ideas from other fields ([brief.mjs](brief.mjs)).
- **Selection.** After every round, all finders are scored on 1,758 simulated series that no agent has seen, new in every round. Kept are the best finders by error and some of the best from families not yet represented, so that the pool does not narrow to one idea: 14 + 6 after round 1, 9 + 3 after round 2, 6 + 2 after round 3. Finders of earlier rounds compete again.
- **Rounds 2–4 (40, 24, 16 agents).** Each agent receives two surviving finders from different families where possible and one of four tasks: cross, mutate, simplify, repair. The neighbour model of the Bayesian analysis (p ≥ 0.6) is added to the parents of round 2, so that the evolution can build on the best earlier method.
- **Champion.** The finder with the lowest error on the selection series after round 4. It is fixed before any forger that attacks it starts.
- **Forgers (40 agents).** Each writes a generator of realistic but misleading records: 20 against the REML spline, 20 against the champion. Attacking both keeps the exam fair to both. Writers of finders do not see the forgeries.

Agents use one program ([tool.mjs](tool.mjs)), with at most 25 attempts. Finders run in a separate process without rights to write files or start programs, cannot keep information between series, and may take 150 ms per series on average. Agents are not told earlier results and are of a type that does not receive the project's instructions or memory. Every attempt is stored, so an interrupted round can be resumed.

## Data

Simulated series with known waves at the sampling dates and with the noise of 252 observed SARS-CoV-2 series (snapshot of 2026-12-22), as in the Bayesian analysis: ordinary (O1–O3), close (W2, W3) and regional waves (R1, R3). New random numbers are used for practice, for each selection and for the exam. Practice and selection use a random half of the sites; the exam uses all sites.

**Realism of forged records.** A generator is used only if (1) the true level doubles in no less than 4 d and halves in no less than 5 d; (2) there are 1–6 true waves per year; (3) distortion of measurements is at most 4-fold, and above 1.5-fold on at most 25% of days; (4) samples without noise and distortion give the true waves with an error of ≤10 d, so that the record can be solved; and (5) the medians of five properties (spread, noise share, similarity over four weeks, upper and lower tail) lie between the 1st and 99th percentiles of observed series. All generators that pass are used, whatever their effect.

## Final exam

1. **Primary outcome.** Wave timing error (GOSPA, cut-off 42 d), averaged over four groups: ordinary, close, regional, and forged. The forged group is the mean of the records forged against the spline and those forged against the champion. Five replicates for the first three groups; 60 records per generator for the fourth.
2. **Decision rule.** The champion is proposed as a replacement of the REML spline (minimum log10 λ = 3, c = 0.02, 2-fold) if its error is ≥10% lower, the 95% CI of the ratio is below 1 (bootstrap over sites, 2,000 resamples), and it is not worse in any of the four groups.
3. **Secondary.** The same without the forged group, comparable with the earlier analyses; only sites not used for practice; every finder of the last pool, the neighbour model and the 196-day LOESS on the same series; the two forged halves separately.
4. **Checks without simulated curves.** Winter wave of 2021–22 in observed series and in replicas with and without it; false waves in pure noise; agreement between two halves of observed samples.
5. **Further checks.** Double penalty for missed and false waves; share of a site's true lead or lag retained; waves found by distance between waves; difference between practice, selection and exam error (over-tuning); error of the spline on the same series without noise, as an estimate of what remains to be gained.
6. **Arguments.** All answers are counted; majority and minority answers are reported, with the arguments of finders that were dropped. Testable arguments are tested and reported whatever the result.

Votes are not independent evidence: the agents share one language model and one program.

The earlier analyses, the beta graphs and the dashboard are not changed. If the results argue for a change, it is reported.

## Deviations from the plan

- Four agents of round 1 (T001, T010, T049, T073) were run first as a pilot; their submissions were kept. The other agents were started in groups.
- While round 1 ran, scoring was changed to 2 processes per run instead of 4 and at most 6 runs at once, and the speed limit was measured in processor time instead of elapsed time, to limit the load on the computer. The error scores do not depend on these settings.
- Round 1 was interrupted on 2026-12-25 at about 19:30 local time, when 44 of 80 agents had submitted. The other 36 were resumed from their saved attempts and conversations.
- Round 2 was stopped by a usage limit within minutes of its start (one agent had made 3 attempts, the others none) and resumed about 20:30 the same day.
- The 20 forgers against the champion were stopped by a usage limit during their work and resumed from their saved attempts at about 01:35 on 2026-12-26.
- Scoring of round 4 and the exam used 12 processes at once instead of 20, to limit the load on the computer. The scores do not depend on it.
- Three generators (T181, T191, T195) passed the realism checks when submitted, but narrowly failed one or two of them on the new records of the exam. All records were kept; the result without these generators is also reported.
- Added after the exam (post hoc): the champion without data from neighbouring sites, because it had retained only 62% of the true lead or lag of a site; the ratio with only the records forged against the champion; and resampling of the generators instead of the sites.
- After the agents had finished, their commands were checked by a program and, where flagged, by reading. Five agents had used commands other than the permitted program (T002, T020, T033 and T145 for harmless tests of the command line, T068 for a temporary file of its own). None had opened results, other agents' work or other project files.
