# Plan: choosing the LOESS span objectively

Status: draft for j's approval. Nothing built yet.

## The question

People pick a span because the peaks "look better" at one site. The analysis replaces that with one test: **which span predicts data the curve has not seen?** A span that is too small chases noise and fails on held-out data; one that is too large flattens real peaks and fails too. LOESS stays the method unless an alternative beats it by a margin fixed in advance (see step 5).

## What the data looks like (snapshot of 2026-11-15)

- 720 series (site x organism x gene x unit) with at least 30 dates; median 200 dates over about 2 years.
- 44% of series have 2 or more replicate values on the same date. These give an independent check on noise.
- **The span is a fraction of the points, not a time window.** At the default 0.2 on a full series, each local fit covers a median of about 155 days, ranging from 27 to 437 days depending on how long the site has reported. The same 0.2 means a very different curve at a new site than an old one, and changes when "Full-series LOESS" is switched off. This is probably most of why people disagree about spans, and the analysis tests it directly.

## Method

1. **Freeze the data.** Copy the current `public/data/viral/site/` files into a dated snapshot so the results can be reproduced. Use the per-date means the dashboard plots, on both the linear and log scale.
2. **Score every span with blocked cross-validation.** For each series and each span from 0.05 to 1, hide contiguous 2-week blocks, fit the dashboard's own `loess()` on the rest, and measure the error on the hidden blocks. Blocks, not single points, because neighbouring days are correlated and leave-one-out would always favour spans that are too small. Repeat with the replicate split where replicates exist (fit on one replicate, score on another). Report the GCV / AICc span (the standard textbook selector) alongside, for reference.
3. **Find the zone of indifference.** For each series, every span whose error is within one standard error of the best is "equally good" (the 1-SE rule). If X and Y are both in that zone at a site, there is no objective reason to prefer either, and the page says so. That is the answer to most of the "should it be X instead of Y" questions.
4. **Fraction versus window in days.** Repeat step 2 with the window set in days (for example 14 to 180 days) instead of a fraction. If the best window in days is much more stable across sites than the best fraction, recommend switching the dashboard to a fixed window (a change to `withTrend`, kept for a separate decision).
5. **Check peaks and the latest weeks.** Two things viewers care about:
   - Peaks: simulate seasonal curves with a known true peak, add noise resampled from the real residuals, and measure peak date and height error for each span. This shows whether the span that "looks" sharpest is the one that gets the peak right.
   - The right edge: how much the trend at a date changes once two to four more weeks of data arrive. Small spans move a lot at the edge.
6. **Benchmarks, not replacements.** On the same folds, compare LOESS degree 2 (current), degree 1, robust LOESS (downweights outliers), LOESS on the log scale, a penalized spline with automatic smoothing, and a 7-day rolling mean. **Bar for switching:** at least 10% lower held-out error in a majority of series, and no worse at peaks. Below that bar, LOESS stays and the result is noted.
7. **Recommend.** One global default (single site and combined), the per-series indifference zones, and whether the default should depend on series length or organism.

## What gets built

- `analysis/loess-span/`: the run script, the frozen data snapshot, this plan, and a README with methods and how to rerun. Run by hand, never during deploy.
- `public/analysis/loess-span/results.json` (and CSV): precomputed results, committed as plain files so deploys serve them as they are. Nothing new in the Workers build.
- `public/analysis.html` + `public/js/analysis.js` at `/analysis`: a list of analyses, starting with this one. For the span analysis: the recommendation, the error-vs-span curve with the indifference zone, a site picker so anyone can look up their own site, the span in days explanation, and the benchmark table. Same header, footer and disclaimers as the other pages, vanilla JS, no new dependencies.
- Tests for the analysis page's data loading, and the docs updated (`ARCHITECTURE.md`, `SOP.md`, `CLAUDE.md` layout table).

Nothing is committed or pushed without j's go-ahead.

## Open questions for j

1. **Language for the run script.** Recommended: Node, reusing the dashboard's exact `loess()` so results match what is drawn, with the spline and rolling mean written in plain JS. Alternative: R (`loess`, `mgcv`), if R is installed locally, as an extra cross-check.
2. **Page visibility.** In the top menu, or unlinked like `/beta` until reviewed? Recommended: unlinked at first.
3. **Scope.** All 720 series, or only the organisms people look at most (SARS-CoV-2, flu A/B, RSV; PMMoV left out as it is a normaliser)? Recommended: all, with results filterable by organism.
