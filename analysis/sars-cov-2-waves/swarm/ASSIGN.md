# Assignments. Do ONLY your number. First read TASK.md.
## Single-site smoothers (export fit)
01 Spline METHODS.shared: finer grid of tau and kappa, and density weights
02 LOESS log scale, two windows blended: narrow where the slope is large, wide elsewhere
03 LOESS log scale with window 168 and weights that down-weight outliers softly (Huber)
04 Local linear Gaussian kernel on log scale, twicing (bias correction)
05 Gaussian process on log scale, Matern 5/2, one shared length scale and variance ratio
06 Gaussian process with a sum of two kernels (slow level + waves)
07 State-space local linear trend with Student-t noise, Kalman smoother, shared variances
08 Spline on log scale with AR(1) noise (14-day correlation) in the likelihood
09 Third-order difference penalty on log scale, daily grid
10 L1 trend filter on log scale (piecewise-linear growth), then light smoothing
11 Growth-rate model: smooth log growth rate with mean reversion, integrated
12 Weekly geometric means, then spline with shared penalty
13 Band-pass view: remove a slow (over 1 year) log trend, smooth the rest, add back
14 LOESS after subtracting the slow base level (running low quantile), so folds are measured above base
15 Ensemble: average of log fits of LOESS 140/168/196 and the spline
16 Variance-adaptive penalty: lambda scales with the site's own noise (diffSd) with a tuned exponent
17 Median (quantile) smoothing spline on log scale
18 Locally adaptive window by Lepski's rule between 84 and 224 days
19 Penalized regression on asymmetric wave templates (non-negative least squares over many centres and widths)
20 Non-negative deconvolution: infections convolved with a shedding curve (gamma, mean ~10 days), smooth infections, then re-convolve
21 Zero-phase low-pass filter on an interpolated log grid, cut-off tuned
22 Twice-fitted spline: residual outlier removal, then refit
23 Bayesian model average over a grid of penalties, weighted by REML
24 Local likelihood with gamma noise (no log transform), fixed window
## Single-site wave detectors (export detect; start from the best smooths in refs/)
25 Prominence rule scaled by the site's noise and local sample count instead of a fixed fold
26 Prominence as an absolute log difference with separate rise and fall thresholds
27 Prominence threshold plus a minimum time between peaks
28 Prominence threshold plus a minimum duration at half rise
29 Area rule: keep a wave by the area above the line joining its two troughs
30 Two smooths: wide decides which waves exist, narrow dates the peak
31 Two smooths: narrow proposes, wide confirms within 42 days
32 Scale-space persistence across windows 84-280 days
33 Posterior probability of a wave: draws from the spline (draw in lib.mjs), keep waves present in a tuned share of draws
34 Likelihood-ratio test per candidate: local fit with and without the wave
35 Parametric bootstrap significance per wave against autocorrelated noise
36 Growth-rate rule: sustained growth then sustained decline, with hysteresis
37 CUSUM on standardised log changes, up then down
38 Hidden Markov model with states growing, declining, flat
39 Dynamic programming: best piecewise log-linear up/down path with a penalty per turn (turning points = peaks and troughs)
40 As 39, with Student-t errors and minimum phase length
41 Mixture of asymmetric waves on a base, number chosen by BIC, greedy addition
42 As 41, backward elimination from many candidates
43 Peak date as centre of the top 20% of the wave; waves from the best smooth
44 Peak date as weighted average of dates from several windows
45 Majority vote of LOESS 140, LOESS 168 and two splines (wave kept if 3 of 4 have it within 28 days)
46 Merge rule: neighbouring peaks separated by a trough shallower than a tuned fold are merged into the higher
47 Mann-Whitney test of samples around the peak against samples around each trough
48 Matched filter with asymmetric wave templates on the detrended log series
49 Local maxima of 28-day geometric means with trough tests
50 Logistic score from prominence, duration, sample count and noise with 4 hand-tuned weights (fit on data.json allowed for these 4 weights only)
## Methods that use the neighbours (peers)
51 Regional curve: standardise log values of site and peers, smooth together; take waves from it, then date each in the site's own smooth (nearest maximum within 28 days)
52 As 51, but date each wave by local cross-correlation of the site's samples against the regional curve
53 Site curve = regional curve + smooth site deviation (two-level penalized spline)
54 Two-level Gaussian process: shared + own
55 Site's own detector, but fold threshold lowered (e.g. 2 to 1.25) where peers have a wave within 28 days
56 As 55, with a smooth prior: threshold depends on the share of peers with a wave nearby
57 Regional waves confirmed by a rise-and-fall test in the site's own samples
58 Weighted LOESS on pooled standardised samples with peer weight tuned between 0 and 1
59 Peers aligned to the site first (best lag -30..30 days per peer by cross-correlation), then pooled smooth
60 As 59, iterated alignment per wave
61 First principal component of the smoothed peers as a template, regressed on the site with local stretch
62 Median of peers' peak dates per wave as candidate; site date shrunk by its uncertainty (empirical Bayes); keep lagKept >= 0.8
63 Clustering of all peaks from site and peers (gap 30 days); a cluster is a wave if enough sites agree
64 Shape-invariant model: site = a + b x regional(t - lag), lag estimated per wave
65 Peers weighted by correlation with the site's own smooth
66 Peers used only where the site has few samples (gaps, weekly sampling)
67 Peers used only to set the site's smoothing penalty (REML pooled over the region)
68 Poisson-like voting of growth-rate signs across region, site-specific dating
69 Dynamic time warping of the regional curve to the site's smooth, bounded to +-30 days
70 Simple version for practice: average of standardised LOESS 168 curves of site and peers for detection; own LOESS 168 for dating
71 Regional detection with leave-one-out peers only (site excluded), own dating within 35 days, own fold >= 1.15
72 Kalman smoother with a common factor and site-specific deviation
73 Robust regional curve (median across sites per week), then 51
74 Combine best single-site spline waves with regional waves by a tuned score threshold
75 Free choice: read the best ideas above and design your own neighbour method
## Checks
76 By true fold (1.5-2, 2-3, over 3): share of waves found by each of the three methods
77 By spacing to the nearest true wave (under 75, 75-120, over 120 days): share found
78 By noise SD (0.3, 0.6, 0.9): score of each method and the best LOESS window at each
79 By sampling interval (daily, 3 per week, weekly, every 2 weeks) on the same truth
80 Best window for true folds of at least 1.5 and of at least 2, C1 only, windows 84-280
81 Best fold threshold per window: 1.1 to 3 in steps, windows 112, 140, 168, 196
82 False waves per year in noise-only series, by method and fold threshold
83 Record of 1, 2 and 4 years: score and best window
84 Waves twice as fast or half as fast: which window is then best?
85 Base level 1%, 10%, 40% of a wave: share found, by method
86 Site lags: true lag SD 0, 5, 10 days; how well does the mean peak date per site recover the lag (correlation, slope)?
87 Averaging: error of a site's mean lag against the region after 1, 3, 5 and 8 waves
88 Power to detect a 7-day later peak in half of 60 sites, by method, with 4 waves each
89 Does a height difference between sites (2-fold) shift the detected peak date or the number of waves?
90 Peak date, 50% onset, midpoint, and centre of mass: which is most accurate for these waves?
91 Shift between two sites by cross-correlation of their smooths against difference in peak dates: which recovers a known lag better?
92 Is a 42-day matching cut-off sensible for waves 60-200 days apart? Repeat scores with 21, 28 and 42
93 Share of found waves that match by chance: match found waves to true waves of an unrelated simulated site
94 Two overlapping waves 40-70 days apart: what do the methods report?
95 Step change in level (laboratory change, 2-fold): false waves caused
## Reviewers (read PLAN.md at analysis/sars-cov-2-waves/PLAN.md, world.mjs, score.mjs; write nothing; at most 3 small read-only runs)
96 Find errors or unfair choices in world.mjs that would favour one class of methods. List only defects you can prove with a line number and a number
97 Find errors in score.mjs and judge() (matching, grey waves, lagKept). Prove each with a small example
98 Is the decision rule in PLAN.md sound? Which condition could pass a bad method or fail a good one?
99 Can neighbour methods leak truth in this bench (shared lag, same region random numbers)? Prove or refute
100 WebSearch allowed (max 5 searches): published methods to define or detect SARS-CoV-2 waves in wastewater or cases, with thresholds used. Give authors, year, journal, URL. Only what you opened or saw in results
101 WebSearch allowed (max 5): published evidence on the lead or lag between wastewater and test positivity or hospital admission for SARS-CoV-2 after 2022. Same citation rule
102 WebSearch allowed (max 5): published smoothing methods for SARS-CoV-2 wastewater by public health agencies (PHAC, CDC NWSS, RKI, RIVM) with window lengths. Same citation rule
103 WebSearch allowed (max 5): SARS-CoV-2 wave or variant-driven wave dates in Canada 2021-2025 from public sources, by month and variant. Same citation rule
