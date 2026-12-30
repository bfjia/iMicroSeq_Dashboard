# Clinical variant takeovers and PCR Ct dynamics as external validation of SARS-CoV-2 wave detection (2021–2026)

Results page: `/analysis?a=variant-takeovers`. Every figure on that page is read from `public/analysis/variant-takeovers/results.json`. This analysis uses the wastewater snapshot of 2026-12-22, shared with [../loess-span/README.md](../loess-span/README.md), [../wave-characteristics/README.md](../wave-characteristics/README.md), [../sars-cov-2-waves/README.md](../sars-cov-2-waves/README.md), [../wave-panel/README.md](../wave-panel/README.md), [../bayes-panel/README.md](../bayes-panel/README.md) and [../evolution/README.md](../evolution/README.md).

## Abstract

**Background.** Wastewater SARS-CoV-2 wave detectors were previously evaluated primarily on simulated series, and an initial coarse-lineage check ended in January 2024 because broad constellation calls (`scorpio_call`) stopped separating lineages after JN.1 and merged BQ.1\* into BA.5. Whether the extra rapid waves detected by the REML spline (and missed by the 196-day LOESS) represent genuine clinical epidemics remained unresolved.

**Objective.** To validate four wastewater wave detectors across five years (2021–2026) against three independent clinical signals aggregated from Canadian genome metadata: unaliased Pango clade takeovers, rule-free clinical genomic turnover (Jensen–Shannon divergence, JSD), and clinical PCR Ct dynamics (Hay et al. 2021), including a head-to-head test of discordant waves missed by the 196-day LOESS.

**Methods.** Strictly aggregated weekly provincial tables from 652,778 Canadian SARS-CoV-2 genomes (641,603 with province; 540,175 random baseline surveillance; 226,624 Ct values across 6 provinces, suppressed whenever a province-week has fewer than 10 Ct values; 2020-02 to 2026-06; no individual records) provided 24 unaliased Pango clades, weekly raw-lineage JSD across ±4 weeks, and weekly weighted mean Ct. Four smoothers — REML spline (`reml:3:0.02:2`), 196-day LOESS (`logwin:196:0.003:2`), density-weighted Whittaker spline (`whitd:4.5:0.02:2`) and 112-day LOESS (`logwin:112:0.02:2`) — were evaluated across 203 wastewater sites on (1) takeover separation between neighbouring peaks (vs. exact placement chance and rigid circular shifts of observed intervals), (2) clinical PCR Ct rebound across each peak (`[+7, +42 d]` minus `[−42, −7 d]` relative to site background), (3) rising-limb genomic turnover (JSD 28 d before peak), and (4) dense-to-weekly subsampling stability.

**Results.**

- **Takeovers (2021–2026).** 138 clade takeovers were dated across 9 provinces between 2021-02-04 and 2026-03-05, resolving BQ.1\*, EG.5\*, HV.1\*, KP.2\*, KP.3\*, KP.3.1.1\*, XEC\*, LP.8.1\*, XFG\* and NB.1.8.1\*. The 15 major clades followed the same chronological order in 8 of 9 provinces (in British Columbia, NB.1.8.1\* reached 50% in May 2025 ahead of XFG\* in July 2025). Cross-province takeover SD had a median of 26.8 d (4.7 d for BA.1\*, 6.8 d for BA.5\*, 101.4 d for NB.1.8.1\*). Prince Edward Island was excluded (40 informative weeks; non-monotone order).
- **Takeover separation.** REML spline found 639 waves (95.9% of intervals held a takeover vs. 86.3% expected; excess +9.6 pp pooled, province mean +3.8 pp, 95% CI +0.2 to +7.5, n = 8; rigid circular shift +11.3 pp; median takeover-to-peak lag 32 d), compared with 440 waves for 196-day LOESS (98.0% vs. 95.0%; +3.0 pp pooled, province mean +2.7 pp, −2.8 to +8.2; lag 49 d), 592 for the density-weighted spline (+7.3 pp pooled; province mean +3.7 pp, +0.2 to +7.1; lag 36 d), and 715 for 112-day LOESS (+7.3 pp pooled; province mean +3.6 pp, −2.3 to +9.6; lag 34 d). Restricting to random baseline surveillance gave +10.5 pp (REML) vs. +4.1 pp (LOESS).
- **Clinical PCR Ct dynamics and JSD.** In Ontario, clinical Ct plunged to −0.19 Ct at −21 d before REML peaks, crossed zero on day 0, and rebounded to +0.23 Ct at +35 d. Overall Ct rebound was +0.187 Ct (95% site CI +0.146 to +0.231, n = 529) for REML, +0.162 Ct for 112-day LOESS, +0.153 Ct for the density-weighted spline, and +0.092 Ct (+0.031 to +0.149, n = 348) for 196-day LOESS. Rising-limb JSD was +0.055 (+0.042 to +0.068) for REML versus +0.004 (−0.012 to +0.020) for 196-day LOESS.
- **Discordant waves (decisive test).** The 249 extra waves detected by REML and missed by 196-day LOESS showed a stronger clinical Ct rebound (+0.224 Ct, 95% site CI +0.167 to +0.285, n = 215) and five times higher rising-limb genomic turnover (JSD +0.111, +0.090 to +0.131, n = 249) than the 436 shared waves (+0.161 Ct, JSD +0.022). Almost all missed waves were rapid 2022–2023 Omicron sub-lineage sweeps: BA.5\* (60), BA.1\* (58), BA.2\* (55) and BQ.1\* (35). Extra waves found by the density-weighted spline (+0.198 Ct, JSD +0.100) and 112-day LOESS (+0.180 Ct, JSD +0.091) were similarly confirmed.
- **Sampling-frequency caveat.** Across all 220 SARS-CoV-2 sites, REML wave rate correlated strongly with sampling frequency (Spearman ρ = +0.55), and thinning densely sampled sites (≥2.5/wk) to weekly reduced REML wave counts by −39.6% (318 → 192 waves; mean peak shift 6.9 d). Density-weighted spline (+4.5%, ρ = +0.26, shift 4.0 d) and 112-day LOESS (+8.0%, ρ = +0.29, shift 4.4 d) were far more stable.

**Conclusions.** Independent clinical genomics and PCR Ct dynamics strongly validate wastewater SARS-CoV-2 wave detection through 2026 and confirm that the rapid waves missed by the 196-day LOESS are genuine variant-driven epidemics rather than noise. The REML spline remains supported over the 196-day LOESS, with the caveat that its wave count depends on sampling frequency; density-weighted splines and 112-day LOESS avoid that bias while retaining clinical validity. The dashboard was not changed.

## Methods

### Privacy-safe clinical aggregates

Two weekly provincial tables were aggregated outside the repository from private Canadian VirusSeq metadata [1]; no individual record, sample ID, daily date or sub-provincial location is committed or read by this analysis:

- `clade-weekly.csv` (10,308 rows): `province,week_start,clade,sequences,baseline_sequences,week_total,baseline_total`, partitioning each province-week across 24 unaliased Pango clades [2] plus `Other/unassigned`.
- `clinical-weekly.csv` (2,801 rows): `province,week_start,jsd,ct_n,ct_mean,ct_sd,baseline_n`. `jsd` is the base-2 Jensen–Shannon divergence [6] between pooled raw Pango lineage distributions in `[w − 35 d, w − 7 d]` and `[w + 7 d, w + 35 d]` (computed only when each side holds ≥20 sequences). Ct statistics are strictly suppressed (blank) whenever `ct_n < 10`.

Each ISO week is dated at its midpoint (Thursday).

### Takeovers, clinical Ct rebound, JSD and sampling check

1. **Takeovers.** Weeks with ≥10 sequences were used (≥150 informative weeks and ≥3 takeovers per province; 9 of 10 provinces qualified). A clade took over when its share first reached 50% having been below 25%, once per clade. Province monotonicity was checked non-circularly against the canonical national median order (`isOrdered`).
2. **Wastewater series.** One SARS-CoV-2 series per named site from the 2026-12-22 snapshot (≥60 dates over ≥365 d; 220 sites; 203 with ≥365 d valid run inside their province's takeover window). Four smoothers were tested with identical 2-fold prominence and 10%-of-max rules (`../wave-characteristics/lib.mjs`).
3. **Takeover alignment.** Observed share of neighbouring-peak intervals containing a takeover vs. exact uniform placement chance (`chanceHit`) and rigid circular shift of the $k - 1$ observed intervals around $[a, b)$ (`shiftNull`, preserving exact interval lengths without fabricating a boundary gap). Every sensitivity variant recomputed full site windows from the complete record.
4. **Clinical Ct rebound, JSD and discordant waves.** Across 2021-01-01 to 2026-05-01, each peak $p$ was scored on (i) weighted mean Ct in `[p + 7, p + 42 d]` minus `[p − 42, p − 7 d]` (≥15 Ct values each side), (ii) nearest weekly JSD to `p − 28 d`, and (iii) local baseline sequencing surge $\log_2(\text{mean}_{[p-21,p+21]} / \text{mean}_{[p-84,p+84]})$, each centred on the site's 14-day grid background. Discordant waves (found by REML, `whitd` or `loess112`, with no 196-day LOESS peak within ±42 d) were scored separately.
5. **Sampling-frequency invariance.** Spearman $\rho$ between waves/year and sampling frequency across all 220 sites, plus direct subsampling of dense sites (≥2.5 samples/wk) to ≥6 d spacing (~1/wk).

## Limitations

- **Clinical Ct coverage and cut-offs.** Ct values come from 6 provinces (mostly Ontario) and thin in 2025–2026. Multi-year lab cut-off shifts are removed by local `[+7, +42] − [−42, −7]` differencing, but thin 2025–2026 counts reduce power for recent sparse-site waves.
- **Synchronised provinces.** Even after clustering by province, all Canadian provinces experienced the same national sequence of variant waves within days to weeks (median SD 26.8 d; 4.7 d for BA.1\*), so province-level intervals reflect one shared pandemic rather than independent epidemics.
- **Ceiling compression.** At 138 takeovers across 5 years, 196-day LOESS has a 95% chance baseline on takeover-between-peaks, capping its maximum possible excess.
- **Post hoc extensions.** Fine Pango clade grouping, JSD turnover, clinical Ct rebound, discordant-wave testing and dense-to-weekly subsampling were added after the initial coarse-lineage check.

## Reproduction

```bash
node analysis/variant-takeovers/run.mjs   # ~11 seconds; newest loess-span snapshot
```

Random numbers are seeded, so results repeat exactly on the same snapshot, `clade-weekly.csv` and `clinical-weekly.csv`.

## Files

| Path | Content |
|---|---|
| [lib.mjs](lib.mjs) | Clade takeovers, canonical order check, rigid circular shift, clinical Ct/JSD/surge helpers, cluster statistics (tests: [test/takeovers.test.js](../../test/takeovers.test.js)) |
| [run.mjs](run.mjs) | Full validation run; writes `public/analysis/variant-takeovers/results.json` and updates `public/analysis/index.json` |
| [clade-weekly.csv](clade-weekly.csv) | Weekly provincial counts by 24 unaliased Pango clades (all & baseline surveillance); no individual records |
| [clinical-weekly.csv](clinical-weekly.csv) | Weekly provincial raw-lineage JSD, baseline counts, and Ct summaries (suppressed when `ct_n < 10`); no individual records |
| `raw/` | Private sequence metadata. Never committed (`.gitignore`) |
| `../loess-span/snapshot/` | Frozen wastewater data, shared by all analyses |

## References

1. Canadian COVID-19 Genomics Network (CanCOGeN), VirusSeq Data Portal. Canadian SARS-CoV-2 genome sequences and metadata. Accessed 2026-12-26.
2. Rambaut A, Holmes EC, O'Toole Á, et al. A dynamic nomenclature proposal for SARS-CoV-2 lineages to assist genomic epidemiology. Nat Microbiol. 2020;5(11):1403–1407.
3. Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.
4. Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.
5. Hay JA, Kennedy-Shaffer L, Kanjilal S, et al. Estimating epidemiologic dynamics from cross-sectional viral load distributions. Science. 2021;373(6552):eabh0635.
6. Lin J. Divergence measures based on the Shannon entropy. IEEE Trans Inf Theory. 1991;37(1):145–151.
