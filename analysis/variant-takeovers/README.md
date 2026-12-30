# Clinical variant takeovers as an external check on SARS-CoV-2 wave detection in wastewater

Results page: `/analysis?a=variant-takeovers`. Every figure on that page is read from `public/analysis/variant-takeovers/results.json`. This analysis uses the wastewater snapshot of 2026-12-22, shared with [../loess-span/README.md](../loess-span/README.md), [../wave-characteristics/README.md](../wave-characteristics/README.md), [../sars-cov-2-waves/README.md](../sars-cov-2-waves/README.md), [../wave-panel/README.md](../wave-panel/README.md), [../bayes-panel/README.md](../bayes-panel/README.md) and [../evolution/README.md](../evolution/README.md).

## Abstract

**Background.** The methods that date SARS-CoV-2 waves in wastewater have so far been compared only on simulated series, where the true waves are known by construction, and against clinical test positivity, whose peaks are poorly defined. A [verification](../review-2026-12-26/README.md) of the published analyses recommended that the REML spline, which replaced the 196-day LOESS for SARS-CoV-2 on 2026-12-26, be checked against an independent marker.

**Objective.** To label each detected wastewater wave with the SARS-CoV-2 lineage dominant at its peak, and to test whether the dates on which lineages replaced one another in clinical sequencing fall between neighbouring wave peaks more often than chance, with and without each of the two detection methods.

**Methods.** Weekly counts of clinical SARS-CoV-2 genomes by province and lineage group (652,778 sequences, 2020-02 to 2026-06, aggregated before this analysis; no individual records) gave takeover dates: the week in which a group's share of weekly sequences first reached 50% having been below 25%, counting only weeks with at least 10 sequences. Waves were detected at 169 wastewater sites in 9 provinces with the REML spline (minimum log10 λ of 3, 2-fold prominence) and with the 196-day LOESS (2-fold). For each pair of neighbouring peaks, the observed presence of a takeover between them was compared with the probability that an interval of the same length placed at random inside the same site window would contain one. Uncertainty was taken from the 6–8 provinces, not from the sites, because sites of a province share both the epidemic and the takeover dates.

**Results.**

- **Takeovers.** 78 takeovers in 9 provinces between 2021-02-04 and 2024-01-18, in the same order in every province: B.1.1.7, B.1.617.2, BA.1, BA.2, BA.5, XBB.1.5, XBB.1, JN.1\*. Prince Edward Island was excluded (40 informative weeks; its order was not monotone).
- **Labelling.** The spline found 547 waves (3.24 per site), the LOESS 334 (1.98). Every wave could be labelled; the dominant group held a majority of that week's sequences for 94.9% of spline waves and 93.1% of LOESS waves. The BA.5 era (2022-07 to 2023-02) contained the most waves (196 and 107).
- **Takeovers between neighbouring peaks (primary).** Spline: 83.3% of 384 intervals contained a takeover against 74.2% expected, an excess of 9.2 percentage points (province mean 9.9, 95% CI 5.4 to 14.3, n = 6). LOESS: 96.6% of 178 intervals against 90.3%, an excess of 6.3 points (province mean 7.7, 95% CI 2.7 to 12.7).
- **Method comparison.** The difference between the methods was 2.2 points in favour of the spline (95% CI −1.3 to 5.6; 4 of 6 provinces, sign test P = 0.69). Expressed as the share of the room above chance that each captured, the LOESS was higher (0.65 against 0.36), because its longer intervals leave less room. No difference was demonstrated on either scale.
- **Time-shift control.** Moving each site's whole set of peaks by a random number of days gave the same picture: excess 9.6 points for the spline and 10.0 for the LOESS (difference 1.5, 95% CI −1.9 to 4.9).
- **A wave after each takeover (post hoc).** Within 120 days of a takeover the spline had a peak at 60.1% of site–takeover pairs (chance 53.2%) and the LOESS at 38.4% (chance 34.6%); the excesses were 3.3 points for both (province means). The result depended on the window: at 90 days the excesses were 7.3 and 4.6 points, at 180 days 3.9 and 4.2. The median time from a takeover to the next peak was 30.5 days with the spline (IQR 24–58) and 49 days (31–83) with the LOESS, so a takeover typically fell partway up the new wave rather than before it.
- **Which takeovers produced a wave.** With the spline, a peak followed within 120 days for 91.5% of BA.1 takeovers (chance 55.1%) and 73.5% of BA.2 takeovers (54.3%), but for only 23.8% of B.1.617.2 (Delta) takeovers (52.5%) and 22.9% of XBB.1 takeovers (45.3%). Lineage replacement therefore does not reliably produce a wastewater wave within four months.

**Conclusions.** Waves detected in wastewater by either method fall between clinical variant takeovers more often than chance, which supports both as detectors of real epidemiological events. The external marker does not distinguish the two methods: the spline's additional waves are neither confirmed nor contradicted by it. Nothing here argues against the REML spline recommended for SARS-CoV-2, and nothing supports changing it. The dashboard was not changed.

## Methods

### Sequence data

`lineage-weekly.csv` holds weekly counts of clinical SARS-CoV-2 genomes by province and lineage group, aggregated outside this repository from a private copy of the VirusSeq Canadian metadata that j supplied. Each row is one province, one ISO week and one lineage group; the counts of a province-week sum to the week total, so the groups partition the sequences. The file contains no individual records and no field other than those six. The raw metadata were not read for this analysis and are not in the repository (`analysis/variant-takeovers/raw/` is in `.gitignore`).

The table covers 8,312 province-week-group rows over 330 weeks, 2020-02-27 to 2026-06-18, 652,778 sequences of which 11,175 have no province. 8.4% of sequences carry no lineage group ("Other/unassigned"), almost all of them from 2020 and early 2021. Shares were recomputed from the counts rather than read from the `share` column, which is rounded. A week was dated at its midpoint (Thursday).

### Takeovers

Only weeks with at least 10 sequences were used. A group took over in the first such week in which its share reached 50%, provided that its share had been below 25% in an earlier week. Each group could take over once. A province entered the analysis if it had at least 150 informative weeks and at least 3 takeovers; its variant-informative window ran from its first to its last takeover.

### Wastewater waves

SARS-CoV-2 series of the snapshot of 2026-12-22 with at least 60 sampling dates over at least 365 days were used, one per site: where a site reports several genes, the series with the most dates. No true waves were defined, because those behind observed series are unknown; detected peaks were compared with takeover dates only. Waves were found as in the other analyses ([../wave-characteristics/lib.mjs](../wave-characteristics/lib.mjs)): a peak of the daily trend that rises and falls at least 2-fold and reaches at least 10% of the highest point, at least 28 days from either end of the record and from any gap longer than 21 days. The two methods were those currently recommended, in the notation of [../wave-panel/short.mjs](../wave-panel/short.mjs): `reml:3:0.02:2` and `logwin:196:0.003:2`.

Each site's window was the longest run of days inside both its province's variant-informative window and the part of its record on which a peak can be dated; windows shorter than 365 days were dropped. Of 220 sites, 169 remained: 7 in provinces without takeovers, 39 with too short a window and 5 with no long enough run. The median window was 686 days and held 691 site-takeover pairs.

### Statistics

Three measures were used, each comparing what was observed with what the same site and window would give by chance.

1. **Takeover between neighbouring peaks (primary).** For each pair of neighbouring peaks, whether at least one takeover of that province lay strictly between them. The chance value is the share of all whole-day placements of an interval of the same length inside the site's window that would contain a takeover, computed exactly rather than simulated. Reported as observed share, expected share and their difference in percentage points.
2. **Time shift (control).** The whole set of a site's peaks was moved by every whole number of days and wrapped around inside the window, which keeps the spacing of the peaks but destroys their position relative to the takeovers. The expected share is the mean over all shifts.
3. **A wave after a takeover (post hoc).** For each takeover with 120 days of window left after it, whether the site had a peak in those 120 days, against the share of all placements of a 120-day interval in the window that contain a peak. Windows of 90 and 180 days were also reported.

A fourth measure replaced the takeover dates by the labels themselves: whether the dominant group differed between the two ends of an interval, against the same placement rule. It is reported as a check that does not depend on the takeover rule.

Because the plain difference between observed and expected is bounded above by one minus the expected share, the share of that room which each method captured, (observed − expected) / (1 − expected), is also reported.

Sites in a province share its epidemic and its takeover dates, so they are not independent. The province is therefore the unit of inference: each province with at least 5 observations gives one value, and the mean of those 6 to 8 values is reported with a t interval; the two methods are compared by the paired province differences with a t interval and a sign test. A bootstrap over sites (2,000 resamples) is reported beside it, and is narrower than the data warrant.

Labels: each peak was labelled with the group holding the largest share in the nearest week with at least 10 sequences within 21 days. This is a plurality, not necessarily a majority; the share of waves whose label held a majority is reported.

## Results

The numbers in the Abstract are the results. The page at `/analysis?a=variant-takeovers` adds per-province figures, the full takeover table, the sensitivity analyses and a worked example (Toronto Humber, 313 samples, 2021-02-04 to 2023-12-28). The example site was chosen by rule, not by eye: of the sites whose measurements are concentrations and hold no zeros inside the window, the one with the longest window, ties broken by the number of samples. Its figure is drawn 90 days either side of the window, with both trends fitted to the whole record.

Sensitivity analyses of the primary comparison (province mean difference, spline minus LOESS, in percentage points): pre-specified rule 2.2 (−1.3 to 5.6); takeover date interpolated between weeks 2.2; "rare" set at 10% instead of 25% 2.2; takeover set at 75% instead of 50% −4.1 (−12.7 to 4.5); 30 sequences a week required 2.2; repeated takeovers allowed 2.0; Omicron era only 2.7; before 2024 only 2.0; Ontario excluded 2.0; Ontario only 2.9. The direction was stable except at the 75% threshold, which leaves fewer and later takeovers.

## Limitations

- **Sequencing volume, not infections.** Counts follow how much was sequenced, so the table gives shares only. It cannot give wave sizes or true peak dates, and nothing here tests whether a method dates a wave correctly: only whether its waves are separated by lineage replacements.
- **Not a gold standard.** A wave need not be caused by a new variant. The BA.5 era alone contained two wastewater waves at many sites, in summer 2022 and in winter 2022–23, with no takeover between them; both methods are penalized for splitting them, although the split is probably right.
- **A missing takeover does not make a wave false, and a takeover can arrive partway up a wave.** The median lag from takeover to peak was 30.5 days (spline), and for Delta and XBB.1 the next peak usually came later than 120 days, so the post hoc measure understates those eras.
- **The ceiling.** The LOESS finds half as many waves, so its intervals are nearly twice as long and already contain a takeover 90% of the time by chance. The plain excess cannot be large for it, and the normalised measure favours it for the same reason. Neither scale is neutral, which is why no difference between the methods is claimed.
- **Few independent units.** Ontario holds 124 of the 169 sites, and only 6 provinces have enough intervals to enter the primary comparison. The t intervals over so few units are wide, and the sign test has little power.
- **Coarse groups after early 2024.** The groups no longer distinguish circulating lineages once JN.1\* is dominant, so no takeover is dated after 2024-01-18 and the analysis ends there, although the wastewater record runs to 2026-12. A later rise of the group labelled BA.2 from 2025 was not counted as a takeover under the pre-specified rule; allowing it changes the comparison by 0.2 points. A parent group can also cross 50% after one of its children, as XBB.1 did in 2023 when descendants outside XBB.1.5 spread; this is a property of the call groups, not a new lineage.
- **Thin coverage.** Sequencing fell from 2025, and Prince Edward Island (1,097 sequences) was excluded. Newfoundland and Labrador, New Brunswick and Quebec contribute one to two sites each.
- **Unplaced sequences.** 11,175 sequences have no province and were left out.
- **Post hoc choices.** Only the primary measure and the takeover rule were fixed before the results were seen. The time-shift control, the measure of a wave after a takeover, the normalised scale and the breakdown by lineage were added afterwards.

## Reproduction

```bash
node analysis/variant-takeovers/run.mjs   # under a minute; newest loess-span snapshot
```

Random numbers are seeded, so results repeat exactly on the same snapshot and the same `lineage-weekly.csv`. After a rerun, update the figures above.

## Files

| Path | Content |
|---|---|
| [lib.mjs](lib.mjs) | Takeovers, labels, chance calculations and the cluster statistics (tests: [test/takeovers.test.js](../../test/takeovers.test.js)) |
| [run.mjs](run.mjs) | The analysis: loads the data, detects waves with both methods, writes `results.json` and the page's index entry |
| [lineage-weekly.csv](lineage-weekly.csv) | Weekly counts of clinical genomes by province and lineage group; no individual records |
| `raw/` | The private sequence metadata and anything derived from it row by row. Not committed (`.gitignore`) |
| `../loess-span/snapshot/` | Frozen wastewater data, shared by all analyses |

## References

1. Canadian COVID-19 Genomics Network (CanCOGeN), VirusSeq Data Portal. Canadian SARS-CoV-2 genome sequences and metadata. Accessed 2026-12-26.
2. Rambaut A, Holmes EC, O'Toole Á, et al. A dynamic nomenclature proposal for SARS-CoV-2 lineages to assist genomic epidemiology. Nat Microbiol. 2020;5(11):1403–1407.
3. Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.
4. Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.
