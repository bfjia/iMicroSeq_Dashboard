# Analysis plan: Bayesian detection of SARS-CoV-2 waves, assessed by 200 agents on divided data

Status: written on 2026-12-25, after the models had been developed on their own simulated series and before any agent was started or any evaluation series was simulated. Deviations are listed at the end.

## Rationale

The wave panel analysis ([../wave-panel/README.md](../wave-panel/README.md)) proposed a REML spline for SARS-CoV-2, because the 196-day LOESS missed short, closely spaced waves. The spline still found only about a quarter of waves 90 d apart. It gives one curve and treats every wave on it as certain. Bayesian models can add three things: prior knowledge of how epidemics grow and decline, information from neighbouring sites, and a probability for every wave with an interval for its date. This analysis determines whether any of these improves the detection of SARS-CoV-2 waves.

## Models

All in [bayes.mjs](bayes.mjs). Each yields 100 random draws of the true curve that are consistent with the samples. A wave is reported if at least a share p of the draws has a ≥2-fold peak within the same 42 days; its date is the median of those peaks, its interval their 5th to 95th percentile.

- **Growth model (`grow`).** The log viral load rises or falls at a constant rate that changes on average every 30 d. Student-t errors; values at the detection limit are treated as censored; samples less than 5 d apart share their weight.
- **Bayesian spline (`bspl`).** The penalized spline with its penalty averaged over the posterior (prior of log10 λ: mean 3.5, SD 0.5) instead of fixed at one estimate.
- **Average (`avg`).** Draws of both models together, in equal numbers.
- **Neighbour model (`near`).** As `avg`, but the prior of the growth rate at each date is replaced to 80% by the growth rates estimated at up to 8 neighbouring sites.

Settings were chosen on simulated series used for nothing else ([dev.mjs](dev.mjs), [dev-regions.mjs](dev-regions.mjs)). There, the average had about 3% lower error than the REML spline and the neighbour model about 8% (regional series only).

## Data

- The 252 SARS-CoV-2 series of the wave panel analysis (snapshot of 2026-12-22), divided into 50 parts of neighbouring sites without shared series.
- Simulated series with known waves at the same sampling dates, in three groups: **ordinary** waves (O1–O3: sets S1–S3 of the published analysis), **close** waves 70–100 d apart (W2, W3 of the wave panel follow-up), and **regional** waves (R1, R3: waves shared between sites, with 10% of waves not shared, which reproduces the sharing measured in observed series). In addition, replicas of the pooled curve with (W1) and without (W0) the winter wave of 2021–22.
- Separate random numbers for development, for the agents, and for the evaluation.

## Agents

- 200 agents (Claude Sonnet 5.6), each with its own background and a unique combination of temperament and working habit, in the four groups of 50 of the wave panel analysis. Combinations and parts are new. Each part is analysed by one agent of each group.
- They use one tool ([tool.mjs](tool.mjs)), which reads their part only and refuses more than 30 runs. They are not told earlier conclusions, are asked to consider Bayesian and other methods without preference, and are of a type that does not receive the project's instructions or memory. Transcripts are checked for access to other files.

## Questions put to every agent

1. Recommended setup.
2. Is a Bayesian method worth switching to from the REML spline?
3. Which part of the Bayesian approach is worth most: growth prior, neighbours, probabilities, intervals, or none?
4. Should information from neighbouring sites be used?
5. Can waves less than 100 d apart be counted?
6. Can the number of waves per site be compared between sites?
7. Main argument, strongest counter-argument, and an unusual finding.

## Evaluation

1. **Tally** of all answers; the most frequent answer is the majority, all others are minority answers.
2. **Primary outcome.** Wave timing error (GOSPA, cut-off 42 d): pooled within each set, averaged over the sets of a group, then over the three groups. Every recommended setup and the four models are scored on new series, 5 replicates.
3. **Decision rule.** A Bayesian method replaces the REML spline (minimum log10 λ = 3, c = 0.02, 2-fold) if its error is ≥10% lower, the 95% CI of the ratio is below 1 (bootstrap over sites, 2,000 resamples), and it is not worse in any of the three groups. The candidates for this rule are the four models at p = 0.5 and the setup recommended most often.
4. **Probabilities and intervals.** Share of waves that are true, by reported probability; share of true peak dates inside the 90% interval. An interval is called reliable if it contains 85–95%.
5. **Checks without simulated curves.** Winter wave of 2021–22 in observed series, beside replicas with and without it; agreement between two halves of the observed samples; prediction of held-out observed samples (blocks of 14 d).
6. **Neighbours.** Error with 0, 10 and 40% of waves not shared; share of a site's true lead or lag behind its neighbours that is retained.
7. **Data or background.** Agreement of agents with the same part and of the same group, by permutation.
8. **Minority arguments** that can be tested are tested on all data and reported whatever the result.

Votes are not independent evidence: the agents share one language model and one tool.

The earlier analyses, the beta graphs and the dashboard are not changed. If the results argue for a change, it is reported.

## Deviations from the plan

- **Start of the agents.** Four agents were started first as a trial of the procedure; their answers were kept. A usage limit then stopped the start of the others for a time. The agents were started in groups, because the program that runs them allows a limited number at once (at most 68 were recorded together).
- **Number of runs.** 58 of 200 agents made more than the 25 runs allowed by their instructions. The tool refused runs beyond 30; two agents attempted more, and the refused attempts are included in the counts.
- **Trial of the scoring script.** The script was run once on the answers of four agents to test that it completed. Its results were not read and were replaced.
- **Tests chosen afterwards (post hoc).** Twice the penalty for missed and false waves; correction of the probabilities and intervals, fitted on half of the sites and tested on the other half; the setups `logwin:140`, `whit:4`, `reml:4` and the REML spline with 1.5-fold and 3-fold waves, scored and checked whether or not an agent recommended them; probability thresholds of 0.2 to 0.8 for all models.
