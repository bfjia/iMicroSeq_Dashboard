# Selection of the LOESS span for wastewater viral load trend lines

Pre-specified plan: [PLAN.md](PLAN.md). Clinical comparison: [PEAKS.md](PEAKS.md). Results page: `/analysis` ([public/analysis.html](../../public/analysis.html), [public/js/analysis-loess-span.js](../../public/js/analysis-loess-span.js)). All figures on the page are read from `public/analysis/loess-span/results.json` and `public/analysis/loess-span/peaks.json`.

For extraction of wave characteristics (onset, peak date, duration), this analysis is superseded by [../wave-characteristics/README.md](../wave-characteristics/README.md).

## Summary

**Objective.** To select the LOESS span of the dashboard's viral load trend lines by out-of-sample prediction error rather than visual judgement, and to test whether an alternative smoother performed better.

**Methods.** 770 series (snapshot 2026-12-22; 641 single sites, 129 city or province aggregates) were fitted at 15 spans (0.05–1) and 13 fixed windows (14–365 d). Prediction error was estimated by blocked cross-validation (14-day blocks, 10 folds). Spans within 1 SE of a series' minimum were treated as equivalent. Peak timing was assessed in 419 simulated series and against provincial laboratory test-positivity peaks (2023-24 to 2025-26).

**Results.**

- **Single sites.** Span 0.2 was within 1 SE of the series minimum in 78.5% of 641 series, the highest proportion of any span. Spans 0.1–0.2 were within 2 percentage points of it, and 7-day blocks selected 0.1. The default is therefore one of several equivalent spans.
- **Combined series.** Span 0.05 was within 1 SE in 75.2% of 129 series, against 69.0% for 0.1. The difference was +6.2 percentage points (95% CI −4.7 to +17.1), and 28-day blocks selected 0.1.
- **Width of the equivalence interval.** At single sites, the median width of the 1-SE span interval was 0.85.
- **Alternative smoothers.** None met the pre-specified replacement criterion. The rolling mean and the penalized smoother came closest at single sites, with median errors 3.7% and 3.6% lower than LOESS and ≥10% lower error in 32% and 29% of series.
- **Span against series length.** The optimal span decreased with series length (Spearman ρ = −0.51), whereas the optimal window in days changed little (ρ = −0.19). For single-site series, one 140-day window gave a median relative error of 1.14 (90th percentile 1.64); one span of 0.2 gave 1.17 (2.15).
- **Simulation.** Median peak-date error was smallest at spans 0.2–0.25 (8.5 d), compared with 12 d at 0.05 and 26–45 d at spans ≥0.5. At 0.2, 4 further weeks of data changed the fitted value at the last date by a median 37% of the series mean.
- **Clinical comparison.** For influenza A, influenza B and RSV, the defaults were among the spans with the most consistent wastewater–clinical offset. For SARS-CoV-2 they were not: at 0.2, no local maximum lay within ±6 weeks of the clinical peak in 57% of single-site pairs. A 70-day window gave the most consistent SARS-CoV-2 offset (MAD 15 d at single sites, 13 d combined).

- **12-month display window (post hoc).** On fits restricted to 365-day windows, as the viral load chart draws by default since 2026-12-21, span 0.35 was within 1 SE in 77.6% of 1,538 single-site views, against 67.6% for 0.2 (difference +10.0 percentage points, 95% CI +7.4 to +12.8). In 456 combined views, span 0.25 was within 1 SE in 73.0%, against 27.4% for 0.1 (+45.6, 95% CI +39.7 to +51.3).

**Conclusions.** The defaults were retained: 0.2 for single sites and 0.1 for combined series. LOESS was retained. The appropriate degree of smoothing corresponded to a duration rather than a fraction of observations. No single window was best for all viruses: at single sites, prediction error was lowest at 112 d for influenza A, 140 d for SARS-CoV-2 and 168 d for influenza B and RSV, whereas a 70-day window agreed best with clinical peaks for SARS-CoV-2. Adopting a fixed window on the dashboard is a separate decision, and the dashboard was not changed. On fits restricted to a 12-month window, both defaults were too small and spans of 0.25–0.35 performed best; the choice of default for the viral load chart (Full-series LOESS off) is pending.

**Correction (2026-12-22).** The first version used the snapshot of 2026-11-15, counted averages without a site name as single sites, and used SARS-CoV-2 data from which values above 2,000 had been removed whatever their unit. The figures above are from the rerun on corrected data ([review](../review-2026-12-22/README.md)). The defaults were retained in both versions. A statement that a window of 70–112 d would suit all four viruses, which rested on the clinical comparison only, was removed on 2026-12-26 ([verification](../review-2026-12-26/README.md)).

## Methods

1. **Data.** [snapshot.mjs](snapshot.mjs) froze the series the dashboard draws, except single-site series without a site name and a laboratory blank, using `siteSeries` and `statSeries` from [public/js/viral.js](../../public/js/viral.js). These are each site × organism × gene × unit, and the city (≥2 sites) and province aggregates, as the plotted per-date means. Series with <30 dates or <10 non-zero values were excluded. Output: `snapshot/<date>.json.gz`.
2. **Cross-validation.** Dates were grouped into 14-day blocks, and block *b* was assigned to fold *b* mod 10. Each fold was withheld in turn, the smoother was fitted to the remainder, and the squared error on withheld dates was summed. Blocks were used because adjacent samples are autocorrelated; leave-one-date-out validation favours undersmoothing.
3. **Selection rule.** Spans with error within 1 SE (across folds) of the series minimum were considered equivalent (one-standard-error rule). The recommended default was the span equivalent to the minimum in the largest proportion of series. Its difference from the current default was tested by paired bootstrap over series (2,000 resamples).
4. **Fixed windows.** Step 2 was repeated with the local-fit width set in days (14–365 d), widened where too few points fell inside. Errors were expressed relative to the lowest error attained by any smoother on the same series.
5. **Alternative smoothers.** These were scored on the same folds, each at its best global setting:
   - LOESS degree 1;
   - robust LOESS (bisquare weights, 3 iterations);
   - LOESS on log(*y* + *c*);
   - a Whittaker smoother (second differences, λ on a logarithmic grid);
   - a centred rolling mean.
6. **Simulation.** 419 single-site series (SARS-CoV-2, influenza A and B, RSV; ≥100 dates) were regenerated at their observed dates with known curves: annual waves for influenza and RSV, and waves every 3–7 months for SARS-CoV-2. Multiplicative noise matched each series' log SD and lag-1 autocorrelation, with occasional spikes. A true peak was the highest day of the known curve within 45 d of the centre of a simulated wave, scored if it reached ≥20% of the highest peak and a sample lay within 14 d; no minimum rise or fall was required, and missed or false waves were not counted. Outcomes were:
   - peak-date error;
   - peak-height error;
   - excess error of cross-validated span selection: median 6%, 90th percentile 48%.
7. **End-point revision.** Every 4 weeks during each series' final year, the fitted value at a date was computed with data to that date and again with 28 further days. The mean absolute change was expressed as a proportion of the series mean.
8. **Secondary selectors (not used).** GCV and AICc assume independent errors, and their modal single-site spans were 0.05 and 0.1. Replicate splitting (fit on one replicate, score on another) selected 0.05 in 83% of series. Replicates share sample-level noise, so this measures analytical precision rather than trend.
9. **12-month display window (post hoc, after the chart default changed on 2026-12-21).** [run-window.mjs](run-window.mjs) cut each series into non-overlapping 365-day windows ending at its last date, kept windows with ≥30 dates and ≥10 non-zero values, and repeated steps 2–4 within each window, fitting only the data inside it. The difference between the recommended span and each default was tested by paired bootstrap over series (clusters), 2,000 resamples. The clinical comparison was repeated with each pair refitted on 365 d of data: the season for influenza and RSV, and a window centred on the clinical peak for SARS-CoV-2. Output: public/analysis/loess-span/results-12m.json.
10. **Clinical comparison.** Wastewater peaks were compared with provincial or regional laboratory test-positivity peaks. The primary outcome was the consistency (MAD) of the offset. Full rules: [PEAKS.md](PEAKS.md).

**Implementation notes.**

- `lib.mjs` reproduced the dashboard's `loess()` exactly whenever a local fit had ≥3 points with non-zero weight. With ≤3–4 neighbours (for example span 0.05 with fewer than about 70 dates), the dashboard fit is numerically unstable, because its singular-fit fallback depends on rounding.
- Where all weights in a local fit were 0, `lib.mjs` fell back to a fit without robustness weights, then to the neighbour mean. The dashboard never reaches this case, because it evaluates the fit only at data points.
- Log-scale LOESS overflowed on back-transformation in 4 of 829 series at span 0.05 and in 1 at 0.1 (first version). These were excluded from that method's medians at those spans, neither of which was its optimum.

## Limitations

- Errors were computed on the original scale, so periods of high concentration carried most weight.
- The primary analysis used whole series. The 12-month analysis covered complete 365-day windows only, not other date ranges a viewer may select. Compare sites fits whole series.
- The data were frozen on 2026-12-22, and the analysis is not rerun with the dashboard.
- Limitations specific to the clinical comparison are listed in [PEAKS.md](PEAKS.md).

## Reproduction

```bash
npm run build:data                            # only if public/data/viral/ is missing or out of date
node analysis/loess-span/snapshot.mjs         # freeze current data: snapshot/<date>.json.gz
node analysis/loess-span/run.mjs              # several minutes; newest snapshot unless one is named
node analysis/loess-span/run.mjs --summary    # recompute the summary from raw/ (seconds)
node analysis/loess-span/peaks.mjs            # clinical comparison (about 10 s): peaks.json
node analysis/loess-span/run-window.mjs       # 12-month display window, post hoc (about 20 s): results-12m.json
node analysis/loess-span/peaks.mjs --clinical # rebuild reference/clinical-peaks.json from the PHAC files
LIMIT=40 node analysis/loess-span/run.mjs     # trial on 40 series: overwrites results.json but not raw/; run --summary afterwards
```

All settings are at the top of [run.mjs](run.mjs) and were fixed before the results were seen. After a rerun, update the figures in the Summary above. The page reads its figures from the results files.

## Files

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Pre-specified analysis plan, with deviations |
| [PEAKS.md](PEAKS.md) | Clinical comparison: literature, rules, results |
| [snapshot.mjs](snapshot.mjs) | Freezes the series from `public/data/viral/` |
| [lib.mjs](lib.mjs) | Smoothers and scoring (pure functions; tests in [test/analysis.test.js](../../test/analysis.test.js)) |
| [run.mjs](run.mjs) | Full run (worker threads) and summary |
| [run-window.mjs](run-window.mjs) | Post hoc analysis on 12-month display windows |
| [peaks.mjs](peaks.mjs) | Clinical comparison, and rebuild of the reference peaks |
| [reference/clinical-peaks.json](reference/clinical-peaks.json) | Clinical peaks by geography, virus and season (sources inside) |
| `reference/RVD_WeeklyData_<season>.csv` | PHAC weekly laboratory data, 2023-24 to 2025-26, unmodified (URLs in [PEAKS.md](PEAKS.md)) |
| `snapshot/` | Frozen data (1.9 MB per snapshot) |
| `raw/` | Per-series results cached by the full run (4.9 MB; rebuilt by `run.mjs`) |
| `public/analysis/loess-span/results.json` | Summary read by the page |
| `public/analysis/loess-span/peaks.json` | Clinical comparison read by the page |
| `public/analysis/loess-span/results-12m.json` | 12-month display-window results read by the page |
| `public/analysis/loess-span/series.csv` | One row per series: optimal span, 1-SE interval, optimal window, GCV/AICc and replicate spans, relative error at every span |
| `public/analysis/index.json` | Analyses listed on `/analysis`; `run.mjs` updates this entry |

## References

1. Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.
2. Hastie T, Tibshirani R, Friedman J. The Elements of Statistical Learning. 2nd ed. Springer; 2009. Section 7.10.
3. Roberts DR, et al. Cross-validation strategies for data with temporal, spatial, hierarchical, or phylogenetic structure. Ecography. 2017;40(8):913–929.
4. Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.
5. Clinical sources: see [PEAKS.md](PEAKS.md).
