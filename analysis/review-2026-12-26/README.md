# Verification of the six published wastewater trend analyses

Reviewed: [LOESS span](../loess-span/README.md), [wave characteristics](../wave-characteristics/README.md), [SARS-CoV-2 waves](../sars-cov-2-waves/README.md), [wave panel](../wave-panel/README.md) with its follow-up on [short waves](../wave-panel/SHORT-WAVES.md), [Bayes panel](../bayes-panel/README.md) and [evolution](../evolution/README.md), as published on `/analysis` on 2026-12-26 (commit f96bd36). Data: snapshot of 2026-12-22. The verification changed no published page, result, graph or dashboard setting; the statements that it found to be wrong were corrected afterwards ([list](#statements-that-need-correction)).

## Summary

**Background.** Six analyses recommend how to draw viral load trends and how to date epidemic waves. The first three were reviewed and corrected on 2026-12-22 ([earlier review](../review-2026-12-22/README.md)). The last three, each based on 200 artificial intelligence (AI) agents, had not been reviewed.

**Objective.** To determine which claims and hypotheses of the six analyses hold, which do not, and which cannot be settled with the available data.

**Methods.** All results were regenerated or recalculated in a separate copy and compared with the published files. The central calculations were written a second time with different algorithms. The main conclusions were then tested on epidemics from a transmission model that none of the analyses had used, and on treatment plants sampled by two programmes. Texts, references, plans and agent records were checked.

**Results.** Every regenerated result was identical to the published one. The conclusions by analysis were:

| Analysis | Main claim | Verdict |
|---|---|---|
| LOESS span | Smoothing should correspond to a number of days, not to a share of the samples | Holds |
| LOESS span | A fixed window of 70–112 d would suit all four viruses | Not supported by the analysis's own prediction errors, which were lowest at 140 d for SARS-CoV-2 and 168 d for influenza B and RSV |
| Wave characteristics | A 196-day LOESS on the log scale dates waves better than the dashboard's span 0.2 | Holds for influenza and RSV (independent simulation: span 0.2 had 21% higher error, 95% CI 17 to 25%). Not general for SARS-CoV-2 |
| SARS-CoV-2 waves | No specific method for SARS-CoV-2 is supported; the 196-day LOESS remains recommended | Superseded by the wave panel. The page does not say so |
| SARS-CoV-2 waves | The gain from aligning neighbouring sites disappears when about one wave in four is not shared | Holds (no gain at 40% not shared in the new simulations) |
| Wave panel | A REML spline should replace the 196-day LOESS for SARS-CoV-2 | Holds, and more strongly than published: 6–36% lower error in ten independent simulations |
| Wave panel | The winter 2021–22 wave missed by the LOESS was most probably real | Holds |
| Wave panel | For influenza and RSV, the midpoint of a wave is a more accurate date than its peak in simulations; for SARS-CoV-2, the peak is better | First part **not confirmed** (ratio of errors 1.02, 95% CI 0.99 to 1.07; published 0.71). Second part holds |
| Bayes panel | Bayesian methods give a small, consistent gain, below the 10% required | Holds for the neighbour model. The average of two models did better than published (1–24% lower error) |
| Evolution | The winner is more accurate than the REML spline and is proposed for finding SARS-CoV-2 waves | **Not confirmed.** Its error was 17–35% higher in four of ten independent simulations and 6–18% lower in six |
| Evolution | The winner blurs differences in timing between sites | Holds |

**Conclusions.** The published numbers can be reproduced, and the present recommendations are supported: the 196-day LOESS for influenza and RSV, and the REML spline for SARS-CoV-2. The tournament winner should not replace the spline. Two older pages still recommended the 196-day LOESS for SARS-CoV-2, and several smaller statements needed correction ([list](#statements-that-need-correction)).

## Methods

1. **Regeneration.** The published scripts were run in a copy of the repository, so that no published file was overwritten, and every value was compared. For the evolution analysis, the 200 agents' programs were not scored again in full. Its statistics were recalculated from the stored score of each series ([evolution.mjs](evolution.mjs)), one exam series in 13 was analysed again by all five methods, and one-twentieth of the exam series was simulated again from its random seed ([replay.mjs](replay.mjs)).
2. **Second implementation** ([own.mjs](own.mjs), [code.mjs](code.mjs)). LOESS, the REML spline, the wave definition and the score (GOSPA) were rewritten with other algorithms, because regenerating a result does not reveal an error in the code that produced it.
3. **Independent simulation, SARS-CoV-2** ([independent.mjs](independent.mjs)). All published simulations are built from curves fitted to the observed data or from idealized waves, and the methods were tuned on them. Here, epidemics came from a transmission model with successive variants and waning immunity. Noise was taken from observed series: either the residuals from a trend, or the variation of pepper mild mottle virus (PMMoV), which is always present in human stool and has no epidemics. Five scenes combined two wave frequencies (usual, dense), the two types of noise, and 10% or 40% of variants not shared between sites. All was repeated with a second set of epidemics, which gave ten runs of 378–756 series each.
4. **Independent simulation, influenza and RSV** ([seasonal.mjs](seasonal.mjs)). One epidemic was simulated per winter, with a second in one winter of five, at the sampling dates and with the noise of 190 observed series, five times each (2,972 true waves). The errors of peak date and midpoint were compared on these epidemics and on those of step 3 ([midpoint.mjs](midpoint.mjs)).
5. **Realism** ([realism.mjs](realism.mjs)). Waves per year and variability were compared between simulated and observed series.
6. **Winter 2021–22** ([winter.mjs](winter.mjs)). Series with and without this wave were simulated with measured noise in place of the formula used in the wave panel.
7. **Plants sampled twice** ([plants.mjs](plants.mjs)). At four Toronto plants, two programmes measured SARS-CoV-2 with their own samples over a total of 8.5 years. A wave present in both series is unlikely to be noise. Methods that use neighbouring sites were left out, because shared neighbours alone make two series agree.
8. **Agent records** ([votes.mjs](votes.mjs)). The answers of all agents were counted again, and commands flagged as possible access to results were read.
9. **Texts and sources.** Numbers in the texts were compared with the result files, references were looked up, and dates of plans were compared with those of results in the version history.

The primary outcome is that of the analyses: wave timing error, the error in peak date plus 21 d for each missed or false wave, per true wave. A method that reports no waves scores 21 d. In the new simulations of steps 3 and 4, a true wave was a peak of the simulated curve before noise was added, with a rise and fall of at least 2-fold and ≥10% of the highest level; waves of 1.2- to 2-fold were neither rewarded nor penalized. Ratios below 1 favour the first method. Intervals are 95% bootstrap intervals over sites. All checks were designed during this review and are exploratory.

## Results

### Published numbers

| Analysis | Values compared | Different |
|---|---|---|
| LOESS span (three files) | 52,828 | 0 |
| Wave characteristics (three files) | 23,068 | 0 |
| SARS-CoV-2 waves | 3,989 | 0 |
| Wave panel and short waves | 9,470 | 0 |
| Bayes panel | 10,650 | 0 |
| Evolution | Errors of the five methods in the exam, from stored scores | 0 |

For the evolution analysis, 660 of 660 series analysed again gave the stored score with all five methods, and 440 of 440 series simulated again were identical. The second implementation agreed with the published code for the trends, the spline penalty, the wave dates (666 of 666 lists) and the score (280 of 280 series and 3,000 of 3,000 random lists). All 131 unit tests passed.

The recount of 17 questions in the three agent analyses matched the published counts. In the evolution analysis, five agents had flagged commands; none of them opened project results. This check rests on stored commands, which are cut at 400 characters.

### Influenza and RSV

Ratio of wave timing error to that of the 196-day LOESS, independent epidemics:

| Method | Influenza A | Influenza B | RSV | All |
|---|---|---|---|---|
| Dashboard, span 0.2 | 1.29 (1.23–1.37) | 1.09 (1.04–1.15) | 1.26 (1.20–1.33) | 1.21 (1.17–1.25) |
| REML spline | 1.02 (0.98–1.06) | 1.05 (1.01–1.09) | 1.02 (0.98–1.06) | 1.03 (1.01–1.06) |
| LOESS, 112 d | 1.12 (1.07–1.17) | 1.02 (0.97–1.06) | 1.08 (1.04–1.13) | 1.07 (1.04–1.10) |

The 196-day LOESS had the lowest or nearly the lowest error for each virus. This supports the published recommendation, and the use of the REML spline for SARS-CoV-2 only.

**Midpoint and peak date.** The wave panel reported a smaller error for the midpoint of influenza and RSV waves (SD 8.4 d against 11.9 d). With independent epidemics, the two were equally accurate (12.6 d and 12.3 d; ratio 1.02, 95% CI 0.99 to 1.07). The published simulations probably favoured the midpoint through the shape of their waves; the panel itself found no clear advantage in observed series. For SARS-CoV-2, the midpoint was worse (ratio 1.36–1.63), as published. Peak date therefore remains the better primary outcome for all four viruses, as first recommended.

### SARS-CoV-2

Ratios in the five scenes, first and second set of epidemics:

| Scene (frequency, noise, variants not shared) | REML spline / 196-day LOESS | Neighbour model / REML spline | Average of two models / REML spline | Tournament winner / REML spline |
|---|---|---|---|---|
| Usual, residuals, 10% | 0.77, 0.78 | 0.96, 0.95 | 0.93, 0.92 | **1.17, 1.19** |
| Usual, PMMoV, 10% | 0.76, 0.90 | 0.99, 0.98 | 0.99, 0.98 | 0.94, 0.89 |
| Dense, residuals, 10% | 0.87, 0.94 | 0.85, 0.83 | 0.76, 0.76 | 0.85, 0.82 |
| Dense, PMMoV, 10% | 0.64, 0.68 | 0.98, 0.95 | 0.95, 0.96 | 0.93, 0.88 |
| Usual, residuals, 40% | 0.81, 0.85 | 0.93, 0.97 | 0.90, 0.91 | **1.26, 1.35** |

**REML spline.** It had lower error than the 196-day LOESS in all ten runs, and the 95% CI excluded 1 in nine. The published gains were 16% for close waves and 3% for ordinary waves.

**Dashboard trend.** Span 0.2 was worse than the REML spline in all ten runs (ratio 1.16–1.88). Compared with the 196-day LOESS, it was worse with residual noise (1.08–1.49), similar with PMMoV noise at the usual frequency (0.98 and 1.04) and better with PMMoV noise and dense waves (0.79 and 0.85). The published advantage of the 196-day LOESS over the dashboard is therefore not general for SARS-CoV-2.

**Bayesian models.** The neighbour model never had a higher error than the spline. Its gain was 1–7% in eight runs and 15–17% with dense waves and residual noise, which agrees with the published 4%. The average of the growth model and the Bayesian spline gained 1–24%, against 1% as published, and had the lowest or nearly the lowest error in most runs.

**Tournament winner.** Its advantage depended on the scene. It had 6–18% lower error with dense waves or PMMoV noise (95% CI excluding 1 in five of six runs), and 17–35% higher error with waves at the usual frequency and residual noise. In the first of these scenes, more of its waves were false (5–6% against 2%) and its dates were shifted towards those of other sites. With 40% of variants not shared, it also missed more waves (sensitivity 0.76 against 0.83–0.84). Without neighbour data, its ratio was 0.85–1.07.

Recalculation of the published exam gave four further results that are not in its text:

- The 10% criterion was met only because misleading records had a weight of 25%. The ratio was 0.926 at a weight of 0%, 0.905 at 10% and 0.896 at 15%, so that a weight of at least about 13% was needed.
- On misleading records, the 196-day LOESS (20.9 d) had lower error than the winner (22.9 d) and the spline (29.0 d). This comparison favours the LOESS, because no records were aimed at it. Reporting no waves scores 21 d, so these records mostly show how methods fail.
- Compared with the best Bayesian model of the previous analysis, the winner's gain was 6% over all groups and 3% without misleading records.
- Sites of a province share simulated waves. Resampling the 11 provinces in place of the sites left the interval of the published ratio almost unchanged (0.86–0.88).

**Timing between sites.** The winner retained 63–74% of a site's true lead or lag when 10% of variants were not shared (published 62%). All other methods tested here retained 86–110%.

**Winter 2021–22.** In series simulated without the wave, the REML spline reported one in 0.7–3.8% of cases; in series with it, in 31–80%. The observed share was 76%. With the 196-day LOESS, the shares were 0.2–1.1% and 16–60%, against 43% observed. The wave was therefore most probably real, although the published false rate of ≤1% rises to about 4% with PMMoV noise. Clinical cases and wastewater in Ontario and nationally also peaked in January 2022.

**Plants sampled twice.** Of the waves found by the REML spline, 88% appeared in the series of both programmes (15 waves; 4 in only one), against 61% for the 196-day LOESS (7 waves; 9 in only one). The mean difference in date was 7 d and 13 d. The additional waves found by the spline were thus mostly confirmed by independent samples. The winner without neighbour data gave the same result as the spline (88%, 7 d), and the average of two Bayesian models a similar one (90%, 6 d). These numbers are small and come from one city.

### Statements that need correction

**Status.** All statements in the table, and the statement on the midpoint of influenza and RSV waves in the wave panel, were corrected on 2026-12-26 on the pages and in the write-ups. No result file was changed. The table quotes the texts as they were before.

The first two concern recommendations. The others change no conclusion.

| Where | Statement | Problem |
|---|---|---|
| SARS-CoV-2 waves and wave characteristics, pages and list of analyses | The 196-day LOESS is recommended for SARS-CoV-2 | The wave panel later proposed the REML spline. A reader of these pages is not told |
| Evolution, recommendations | "The winner met the criterion and is proposed for finding SARS-CoV-2 waves" | Not supported by independent epidemics. The text should also give the effect of the weight of misleading records |
| Wave characteristics, page | "Median width of the accepted range 0.75" | Value from before the correction of 2026-12-22; the current value is 0.85 |
| Wave characteristics, page | The gain came "from better onsets and durations" | Onset and duration are not part of the score. The gain came from detecting the correct waves |
| LOESS span, README and PEAKS.md | A window of 70–112 d would suit all four viruses | Supported by the clinical comparison only, and there not for influenza A at single sites (rerun of 2026-12-22: MAD 22.5 d at 70 d, 95% CI of the best window 10–21 d); see Summary |
| LOESS span, page | The interval to clinical peaks varied "without a steady direction" | It moved later with span for influenza A and earlier for influenza B, as PEAKS.md states |
| LOESS span, PEAKS.md | Leads of 14–21 d for SARS-CoV-2 in Ottawa [8] | The figure refers to influenza A and is cited in reference 7. "About 3 weeks ahead" rests on it |
| LOESS span, PLAN.md | No deviation "changed a pre-specified setting" | Deviation 5 changed the primary outcome of the clinical comparison (disclosed in PEAKS.md) |
| SARS-CoV-2 waves, robustness scripts 76 and 84 | – | Do not run as committed, because their import paths are broken. With repaired paths, results were close to those published |

### Definition of a true wave (added on 2026-12-30)

This verification reused the definitions of a true wave without examining them. They differ:

| Analysis | True wave | Smaller waves, if reported |
|---|---|---|
| LOESS span | Highest day within 45 d of the centre of a simulated wave, ≥20% of the highest peak; no minimum rise or fall | Not counted |
| Wave characteristics, wave panel | Rise and fall of ≥2-fold, ≥10% of the highest level | False |
| SARS-CoV-2 waves | ≥1.5-fold, ≥10% | 1.2- to 1.5-fold neutral |
| Bayes panel, evolution | ≥2-fold, ≥10% | False; 1.2- to 2-fold neutral in regional series |
| This verification | ≥2-fold, ≥10% | 1.2- to 2-fold neutral |

Sensitivity and PPV should therefore not be compared between analyses. One published verdict depended on the definition: the wave panel and the Bayes panel had judged a 1.5-fold rule against true waves of at least 2-fold. With true waves of at least 1.5-fold, the 1.5-fold rule had slightly lower error instead of higher ([true-waves.mjs](../wave-panel/true-waves.mjs)). Both pages were corrected on 2026-12-30. The recommendations did not change.

### Claims that cannot be settled

- **Best window for SARS-CoV-2.** A 112-day LOESS performed about as well as the REML spline in most independent runs (ratio 0.92–1.08) and better with dense waves and residual noise (0.65 and 0.67). The residuals were taken from a 112-day LOESS, which favours that window, so its advantage is uncertain. At the four Toronto plants, it agreed between programmes as well as the spline did (88%, 5 d).
- **True frequency of SARS-CoV-2 waves.** Observed series lay between the "usual" and "dense" scenes (REML spline: 1.4 waves per year). No simulation, published or new, matched the observed counts for every method. The winner's advantage depends on this frequency.
- **Whether plans preceded results.** The version history confirms this for the short-waves, Bayes panel and evolution plans. The other plans were first saved together with their results.
- **Peak dates of RSV from one preprint.** The page could not be opened. Two of three dates agreed with official data.

## Limitations

- The new simulations were designed by the reviewer after the published results were known. They are another set of assumptions, not the truth, and the transmission model was adjusted once so that its waves resembled observed series.
- Intervals describe differences between sites, not between possible epidemics. Two sets of epidemics gave the same direction in nearly all comparisons, but sizes differed by up to 14 percentage points.
- Noise from residuals omits slow disturbances; noise from PMMoV may exaggerate them for SARS-CoV-2.
- The statement that the probabilities of the Bayesian models are not calibrated was regenerated but not tested on the new epidemics.
- The work of the 200 agents was not repeated. A new group of agents could give other answers.
- The reviewer and the analysts are AI systems of the same family and may share errors.

## Recommendations

1. The REML spline should be kept for SARS-CoV-2 and the 196-day LOESS for influenza and RSV.
2. The tournament winner should not replace the spline. If it is shown for trial, its waves should not be used to compare sites.
3. If information beyond a single trend is wanted, the average of two Bayesian models is the best candidate for a further test, planned in advance on independent epidemics.
4. The two older pages should state that the recommendation for SARS-CoV-2 has changed, and the statements listed above should be corrected (done on 2026-12-26).
5. Future comparisons should include at least one set of epidemics that is not derived from the data used for tuning.

## Reproduction

```bash
node analysis/review-2026-12-26/code.mjs         # second implementation against the published code
node analysis/review-2026-12-26/independent.mjs  # about 5 minutes: independent.json (FIRST=3: independent-3.json)
node analysis/review-2026-12-26/seasonal.mjs     # seconds: seasonal.json
node analysis/review-2026-12-26/midpoint.mjs     # seconds: midpoint.json
node analysis/review-2026-12-26/realism.mjs      # comparison of simulated with observed series
node analysis/review-2026-12-26/winter.mjs       # winter 2021-22
node analysis/review-2026-12-26/plants.mjs       # seconds: plants sampled by two programmes
node analysis/review-2026-12-26/evolution.mjs    # needs analysis/evolution/arena/ (not in the repository): evolution.json
node analysis/review-2026-12-26/replay.mjs       # needs the same folder
node analysis/review-2026-12-26/votes.mjs        # recount of the agents' answers
```

The published scripts overwrite published results. They should be regenerated only in a copy of the repository.
