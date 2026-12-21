# LOESS span analysis

Which LOESS span should the viral load charts use, and does any other smoother beat LOESS by enough to matter? The approved plan is in [PLAN.md](PLAN.md). The results are shown at `/analysis` ([public/analysis.html](../../public/analysis.html), page part [public/js/analysis-loess-span.js](../../public/js/analysis-loess-span.js)). Every number on that page comes from `public/analysis/loess-span/results.json`.

## Short answer (data as of 2026-11-15, 829 series)

- **One site: keep 0.2.** It is as good as the best span in 72.8% of the 710 single-site series, more than any other span. Spans 0.1 to 0.25 are within 2 points of it, so they are effectively tied.
- **Combined sites (city or province): keep 0.1.** 0.05 scores 72.3% against 68.1% for 0.1. The difference (+4.2 points, 95% bootstrap interval −8.4 to +15.1) is a tie, and 28-day blocks pick 0.1.
- **At most sites, "X or Y?" has no objective answer.** The median single-site range of spans that are as good as the best is 0.75 wide.
- **LOESS stays.** No alternative passes the bar that was set in advance (at least 10% lower held-out error in more than half the series, and no worse at peaks). The closest is the penalized smoother: 4.7% lower median error, and at least 10% better in 34% of series.
- **A span is a share of the points, not a length of time.** Longer series need smaller spans (Spearman −0.58 between best span and length), but the best window in days barely changes (−0.21). One 140-day window for every single-site series has a median relative error of 1.15× and 1.67× at the worst 10% of series. One span of 0.15 gives 1.19× and 2.38×. The best window is 112 to 168 days for SARS-CoV-2, influenza and RSV, while the best span ranges from 0.1 to 0.3. Switching the dashboard to a fixed window in days is a separate decision. The dashboard code is unchanged.
- **Peaks and the latest weeks** (simulation): the peak date is closest at span 0.2 (median 8 days off). It is 12 days off at 0.05 and 25 to 45 days off at 0.5 and above. At 0.2, the trend at the latest date moves by a median 36% of the series mean once 4 more weeks of data arrive.
- **Checked against clinical peaks** ([PEAKS.md](PEAKS.md), [peaks.mjs](peaks.mjs)): the wastewater trend's peak is compared with the week of highest test positivity in the same province, from PHAC laboratory surveillance for 2023-24 to 2025-26. There are 591 season peaks across 334 series. Wastewater is known to peak first, so the main score asks how steady the lead or lag is, not how close it lands to the clinical week. For influenza A, influenza B and RSV, the defaults (0.2 for one site, 0.1 combined) are among the steadiest spans. They also stay among the closest with an assumed lead of 0, 7, 14 or 21 days. Wastewater peaks about 10 days before laboratory positivity for influenza and about 4 days after it for RSV, whatever the span. **SARS-CoV-2 is the exception.** At 0.2, its curve has no peak near the clinical wave in 59% of cases, and only spans 0.05 to 0.1 track its waves. A fixed 70-day window is at least as steady as any span for SARS-CoV-2 and is steady for influenza and RSV too. This is a second argument, after point 6 above, for a fixed window in days rather than a span.

## Method

1. **Snapshot.** [snapshot.mjs](snapshot.mjs) freezes every series that the dashboard can draw, from `public/data/viral/`. That means each site × organism × gene × unit, plus the combined city (two or more sites) and province series. It keeps the same per-date means the dashboard plots, through `siteSeries` and `statSeries` from [public/js/viral.js](../../public/js/viral.js). A series is kept only if it has at least 30 dates and at least 10 values above 0. The snapshot is written to `snapshot/<date>.json.gz`.
2. **Held-out error.** For each series, the dates are cut into 14-day blocks, and block *b* goes to fold *b* mod 10. Each fold is hidden in turn. The smoother is fitted on the other folds and scored by its squared error on the hidden dates. Whole blocks are hidden rather than single dates because neighbouring samples are correlated: hiding one date at a time rewards curves that chase noise.
3. **Zone of indifference (one-SE rule).** Every span whose error is within one standard error (across folds) of the lowest counts as "as good as the best". The recommended default is the span that is as good as the best in the most series. A paired bootstrap over series (2,000 resamples) tests whether that span beats the current default or ties with it.
4. **Fraction versus window.** The same scoring is repeated with the local fit's width set in days: 14 to 365 days, widened wherever too few points fall inside. Each setting's error is divided by the lowest error that any smoother reached on that series (relative error).
5. **Benchmarks.** These are scored on the same folds: LOESS degree 1, robust LOESS (bisquare weights, 3 iterations), LOESS on log(y + c), a penalized smoother (Whittaker, second differences, λ on a log grid) and a centred rolling mean. Each is compared at its own best global setting.
6. **Simulation.** 498 single-site series of SARS-CoV-2, influenza A and B and RSV with at least 100 dates are re-created at their real dates. Each one gets a known true curve: yearly waves for flu and RSV, and waves every 3 to 7 months for SARS-CoV-2. Multiplicative noise is added with the series' own spread and lag-1 correlation, plus occasional spikes. These series give peak date and height errors, and they show how close cross-validation gets to the truly best span (median 7% extra error, 56% at the 90th percentile).
7. **Edge revision.** Every 4 weeks through each series' last year, the trend at a date is fitted twice: with data up to that date, and with 28 more days. The change is averaged over those dates and reported as a share of the series mean.
8. **Reference only.** GCV and AICc assume independent noise and pick spans that are too small: their most common single-site span is 0.05. Splitting replicates (fit on one value per date, score on another) picks 0.05 in 82% of series, because replicates share their sample's noise. These checks measure lab precision, not the trend.

`lib.mjs` matches the dashboard's `loess()` exactly whenever a local fit has 3 or more points with weight. With very few points (span × dates ≤ 3 or 4 neighbours, for example span 0.05 with fewer than about 70 dates), the dashboard's curve is unstable, because its singular-fit fallback depends on rounding. The page warns about this for such series. When every weight in a local fit is 0, a case the dashboard never reaches because it fits only at data points, `lib.mjs` falls back to a fit without robustness weights, then to the plain mean of the neighbours. LOESS on the log scale can still overflow when back-transformed: this happens at span 0.05 in 4 of 829 series and at 0.1 in 1. Those series are left out of that method's medians at those spans, which are not its best spans.

## Rerun

```bash
npm run build:data                       # only if public/data/viral/ is missing or should be newer
node analysis/loess-span/snapshot.mjs    # freeze today's data: snapshot/<date>.json.gz
node analysis/loess-span/run.mjs         # a few minutes; newest snapshot unless one is named
node analysis/loess-span/run.mjs --summary   # redo only the summary from raw/ (seconds)
node analysis/loess-span/peaks.mjs       # check against clinical peaks (about 10 s): peaks.json
LIMIT=40 node analysis/loess-span/run.mjs     # quick trial on 40 series: overwrites results.json but not raw/, so run --summary afterwards
```

All the settings are at the top of [run.mjs](run.mjs), and they were fixed before the results were seen. After a rerun, update the numbers in "Short answer" above. The page reads its numbers from the results file, so it needs no changes.

## Files

| Path | What |
|---|---|
| [PLAN.md](PLAN.md) | The plan approved before the analysis |
| [snapshot.mjs](snapshot.mjs) | Freezes the series from `public/data/viral/` |
| [lib.mjs](lib.mjs) | Smoothers and scoring: pure functions, tested in [test/analysis.test.js](../../test/analysis.test.js) |
| [run.mjs](run.mjs) | Full run (worker threads) and summary |
| `snapshot/` | Frozen data (1.9 MB per snapshot) |
| `raw/` | Per-series results cached by the full run (4.9 MB, rebuilt by `run.mjs`) |
| `public/analysis/loess-span/results.json` | Summary the page reads |
| `public/analysis/loess-span/series.csv` | One row per series: best span, zone, best window, GCV/AICc and replicate spans, relative error at every span |
| [PEAKS.md](PEAKS.md) | Literature on wastewater versus clinical peaks, and the rules for the clinical check, written before comparing |
| [reference/clinical-peaks.json](reference/clinical-peaks.json) | Clinical peaks by province or region, virus and season, derived from PHAC data (sources inside); `peaks.mjs --clinical` rebuilds it |
| `reference/RVD_WeeklyData_<season>.csv` | PHAC's weekly laboratory data for 2023-24 to 2025-26, saved unchanged (URLs in [PEAKS.md](PEAKS.md)) |
| [peaks.mjs](peaks.mjs) | Clinical check: wastewater peak per span and window against those peaks |
| `public/analysis/loess-span/peaks.json` | Clinical check results the page reads |
| `public/analysis/index.json` | List of analyses on `/analysis`; `run.mjs` updates this analysis' entry |
