# Handover

For whoever continues this project with no earlier context, person or AI agent. State on 2026-12-30. Read this first, then `CLAUDE.md` (rules and file list), [ARCHITECTURE.md](ARCHITECTURE.md) (how the code works) and [SOP.md](SOP.md) (step-by-step procedures). Details of each analysis are in its own README.

## 1. What this is

1. **A dashboard** for the Canadian iMicroSeq Data Portal: pages in `public/`, one Cloudflare Worker in `cf-worker/`.
2. **Seven analyses** of the wastewater viral load data, at `/analysis`, run by hand from `analysis/`.

The work so far evaluates how to smooth viral load series and date epidemic waves reliably and comparably between sites.

## 2. State on 2026-12-30

| Item | State |
|---|---|
| Code | `main` and `dev` hold the same content, up to the true-wave corrections and this document (2026-12-30) |
| Data portal | **Not answering** when checked on 2026-12-30: the API and the explorer timed out from the owner's computer, and the API through the production site. The portal's front page worked |
| Staging, `imicroseq-dashboard.bfjia.net` | **Every build since 2026-12-25 failed** (9 of 9), so it still shows the version of 2026-12-22 (merge 0bcdba0). Missing there: wave panel, Bayes panel, evolution, variant takeovers, the spline and ▲ on `/beta`, and the corrections of 2026-12-26 and 2026-12-30 |
| Production, `dashboard.imicroseq-dataportal.ca` | Live since about 2026-11-19, from the repo `brinkmanlab/iMicroSeqDataPortal_Dashboard`. Last updated 2026-12-22 (d72b112), viral data of the same day. It shows only the first two analyses, in the version before the corrections, and still has the old SARS-CoV-2 limit of 2,000 |

**Likely cause of the failed builds:** the build downloads the viral loads from the portal. Run locally on 2026-12-30, both build scripts failed with connection timeouts after 83 s, which fits the staging builds (each failed after about 2 minutes); the tests pass in a clean clone. The Cloudflare build logs, which would prove it, need the owner's login.

**When the portal is back:** retry the latest staging build ([SOP.md](SOP.md), section 3, "Publish a change"), then update production, which is the owner's step ([SOP.md](SOP.md), section 9). Until a build succeeds, "on main" does not mean "on the site". Check the result of a build without logging in:

```bash
curl -s https://api.github.com/repos/bfjia/iMicroSeq_Dashboard/commits/main/check-runs | grep -E '"(conclusion|completed_at)"'
```

Staging shows automated browsers a human check, so view pages locally instead.

## 3. Working on it

Setup is in [SOP.md](SOP.md), sections 1 and 2. On the owner's Windows computer, Git, Node 24 (nvm) and `node_modules` are in WSL, not in Windows:

```bash
cd /mnt/d/OneDrive/ProjectiMicroSeq
. ~/.nvm/nvm.sh && nvm use
npm test                 # seconds
npm run dev              # http://localhost:8787, restart after adding files
```

From PowerShell, put longer commands in a script and run `wsl -e bash <script>`: quotes inside `wsl -e bash -lc '…'` get mangled.

**Publishing.** Work on `dev`. Finished, tested work goes to `main` without asking (owner, 2026-12-22), unless a rule in section 4 says otherwise.

1. `npm test`, view the changed pages at desktop and phone width.
2. Commit on `dev`, push it.
3. Merge `dev` into `main` with a merge commit in a separate clone, run `npm test` there, push. A clean clone catches files that exist only on the owner's computer. Don't switch branches in the shared folder: other sessions may be using it.
4. Check the build (section 2).

## 4. Decisions and rules

| Rule | Origin |
|---|---|
| Work only in the owner's local folder; nothing may exist only in the cloud | Owner, 2026-12-21 |
| Finished, tested work goes to `main` by default. This replaced an earlier "never push without approval" | Owner, 2026-12-22; confirmed 2026-12-28 |
| Methods, spans or visuals of the live graphs change only with the owner's explicit approval; `/beta` is the place for trials | Owner, 2026-12-21 |
| Stay on LOESS unless a method is significantly better. Applied as: at least 10% lower error, fixed before testing | Owner, 2026-12-21; the 10% is from the first plan, which the owner approved |
| `/analysis` and write-ups: journal style, abstract first, recommendations last, readable by a first-year PhD student from another field, terms defined in pop-ups. Other public text: short, for a general audience | Owner, 2026-12-21 and 2026-12-22 |
| Reports of many agents give majority and minority findings, including losing arguments, in one report | Owner, 2026-12-25 |
| Disclaimers stay word for word. If a change makes one obsolete, keep it and say so | Owner, 2026-11-11 |
| Plain, minimal code; few, short documents; procedures for non-developers in one file | Owner, 2026-11-11 |
| Free Cloudflare tier only, no domain names in code, no framework, never deploy production from here | Project constraints |
| Find samples: Claude Haiku, bot check, $5 a month, questions logged, no chat or analysis. Ask before changing | Owner, 2026-12-01 |
| The sequence metadata behind the variant takeovers analysis are private: never open to extract rows, commit or publish them. Weekly totals may be public | Owner, 2026-12-26 |
| Many agents only when the owner asks. Older limits on number and model were replaced by the later requests | Owner, 2026-11-11 to 2026-12-25 |

## 5. History

| Date | What and why |
|---|---|
| 2026-01-28 | First commit |
| 2026-11-11 to 11-19 | Redesign as static pages and one Worker; builds moved from GitHub Actions to Cloudflare; production switched over and its 522 errors fixed ([SOP.md](SOP.md), section 9, step 6) |
| 2026-11-27 to 12-18 | Compare sites; Find samples (state before it: 18b6ce4); backup numbers for when the portal is down |
| 2026-12-21 | LOESS span analysis, because people kept asking for other spans; check against clinical peaks; Compare sites span 0.15. Wave characteristics analysis, because comparing sites needs comparable wave dates, not good-looking curves |
| 2026-12-22 | Beta graphs; SARS-CoV-2 waves analysis; first independent review. It found that the limit of 2,000 on SARS-CoV-2 values ignored units and that averages were counted as sites. Both fixed, three analyses rerun |
| 2026-12-25 | Wave panel (200 agents) and its follow-up: the 196-day LOESS misses short, close SARS-CoV-2 waves, so `/beta` got the REML spline for that virus. Bayes panel (200 agents) |
| 2026-12-26 | Evolution (200 agents); verification of all six analyses; wrong statements corrected; the evolution winner put on `/beta` on trial (▲); variant takeovers |
| 2026-12-29 to 12-30 | Definitions of a "true wave" compared. They differ, and one verdict depended on them, so two pages were corrected and every page now states its rule (section 7). This document written |

## 6. Analyses

**Current recommendation.** Influenza and RSV: LOESS, degree 2, log scale, fixed 196-day window. SARS-CoV-2: REML penalized spline (minimum log10 λ 3, offset c 0.02). A wave rises and falls at least 2-fold and reaches 10% of the record's highest level. Use the **peak date** as the main outcome; onset and duration depend on wave height. The live graphs still use LOESS spans (0.2 one site, 0.1 combined, 0.15 Compare sites); the recommended methods are only on `/beta`.

Errors below are wave timing errors: days off per wave, with 21 days for each missed or false one.

| Analysis (`/analysis?a=…`) | Question | Result | Status |
|---|---|---|---|
| [loess-span](../analysis/loess-span/README.md) | Which span predicts unseen samples best? | 0.2 and 0.1 kept, but 0.1–0.2 are about equal; smoothing should be a number of days. For 12-month views, 0.25–0.35 did better | Holds |
| [wave-characteristics](../analysis/wave-characteristics/README.md) | Which smoother dates waves best and fairly? | 196-day LOESS: 13% lower error than span 0.2. 71 more methods screened, none 10% better | Holds for influenza and RSV |
| [sars-cov-2-waves](../analysis/sars-cov-2-waves/README.md) | Does SARS-CoV-2 need its own method? | Neighbouring sites help by only about 7% at realistic wave sharing | Its LOESS recommendation was replaced by the spline |
| [wave-panel](../analysis/wave-panel/README.md) | Do 200 analysts with part of the data agree? | Yes, mostly. Follow-up ([SHORT-WAVES.md](../analysis/wave-panel/SHORT-WAVES.md)): spline 16% better on short, close waves | Source of the spline; holds |
| [bayes-panel](../analysis/bayes-panel/README.md) | Do Bayesian methods find SARS-CoV-2 waves better? | 4% lower error; 10% needed | Not adopted |
| [evolution](../analysis/evolution/README.md) | Can agents invent a better method? | Winner T148: 12% lower error, 7% without misleading records; it blurs site timing | Not confirmed by the verification; on trial on `/beta`, never on Compare sites |
| [variant-takeovers](../analysis/variant-takeovers/README.md) | Do clinical variant takeovers, genomic turnover and PCR Ct dynamics validate detected SARS-CoV-2 waves (2021–2026)? | 138 fine-clade takeovers (2021–2026) and 226,624 Ct values validate wastewater waves; the 249 extra REML waves missed by 196-day LOESS have +0.22 Ct rebound and 5× higher rising-limb JSD; REML wave count drops 40% under weekly thinning (vs. +4.5% for density-weighted spline) | Upgraded & verified 2026-12-30 |

Reviews, without a page: [review-2026-12-22](../analysis/review-2026-12-22/README.md) (first three analyses) and [review-2026-12-26](../analysis/review-2026-12-26/README.md) (first six; all published numbers reproduced).

**Site-to-site timing repeatability.** A site's peak timing repeats weakly between seasons (correlation 0.26 for influenza and RSV; ~0 for SARS-CoV-2), so detecting a correlation of 0.3 with a lasting site factor needs about 332 sites with one season or 168 with three, whereas 60–65 named sites exist per seasonal virus. Average several seasons, adjust for laboratory, province and record length, and exclude single buildings.

### Rerunning

Commands and run times are in each README under "Reproduction".

- **Rerun in a copy of the repository, never in place.** The scripts overwrite the published results and `public/analysis/index.json`.
- Most scripts use the **newest** file in `analysis/loess-span/snapshot/`, so adding a snapshot changes later reruns. All published pages use `analysis/loess-span/snapshot/2026-12-22.json.gz`.
- Random numbers are seeded: the same snapshot gives the same results. On 2026-12-30 the LOESS span summary, clinical peaks and 12-month results, wave characteristics (`--reuse`), worked examples and variant takeovers were rerun in clean copies, and all were identical to the published files. The longer runs were last repeated on 2026-12-26, also identical.
- A new analysis needs a folder in `analysis/`, a page part in `public/js/`, results and an entry in `public/analysis/`, terms in `public/js/glossary.js`, a test, and lines in `CLAUDE.md` and [ARCHITECTURE.md](ARCHITECTURE.md). State its true-wave rule.

### Runs with many agents

The answers of a new run would differ; the committed answers (such as `analysis/wave-panel/answers.json`) are the record. How the 200-agent runs were done:

1. Write and commit a plan (PLAN.md) with the decision rule before any agent starts.
2. Divide the data (`analysis/wave-panel/make.mjs`). Print one agent's role and task, which is its whole prompt (`analysis/wave-panel/brief.mjs`). `analysis/wave-panel/tool.mjs` is the only program it may use. The other two runs have the same files.
3. Start a few agents as a trial, then groups (about 60 at once). Use read-only agents: general-purpose ones load `CLAUDE.md` and so learn the published conclusion.
4. `analysis/wave-panel/collect.mjs`, given the folder of transcripts, writes the answers and checks for commands outside the rules.
5. Score every recommendation on simulated data that no agent has seen (`analysis/wave-panel/evaluate.mjs`; for evolution, `analysis/evolution/rounds.mjs` and `analysis/evolution/exam.mjs`), then write up.

Usage limits interrupted these runs, so save after each group and continue without repeating finished agents. A safety filter stopped 22 of 103 agents in the SARS-CoV-2 run: tasks were not reworded, and what was lost is listed as untested.

## 7. What counts as a true wave

Always a peak of the simulated curve before noise is added, never a vote; real series have no known true waves. The size required differs, so percentages of waves found or false cannot be compared between analyses. Checked against the code on 2026-12-30. Every analysis page and the verification report of 2026-12-26 state their rule.

| Analysis | True wave | Smaller waves | Code |
|---|---|---|---|
| LOESS span | Highest day within 45 days of a simulated wave's centre, at least 20% of the highest peak; no fold rule | Ignored | `analysis/loess-span/run.mjs` |
| Wave characteristics, wave panel | 2-fold and 10% of the highest level | False if detected | `analysis/wave-characteristics/lib.mjs`, `analysis/wave-panel/make.mjs` |
| SARS-CoV-2 waves | 1.5-fold and 10% | 1.2- to 1.5-fold: neutral | `analysis/sars-cov-2-waves/world.mjs` |
| Bayes panel, evolution | 2-fold and 10% | False; in regional series 1.2- to 2-fold are neutral | `analysis/bayes-panel/make.mjs`, `analysis/evolution/arena.mjs` |
| Verification of 2026-12-26 | 2-fold and 10% | 1.2- to 2-fold: neutral | `analysis/review-2026-12-26/independent.mjs` |
| Variant takeovers | None: compares detected peaks with takeover dates | | `analysis/variant-takeovers/run.mjs` |

Except in the LOESS span analysis, a detected wave matches a true one if it is less than 42 days away, one to one.

**Corrected on 2026-12-30 with the owner's approval.** The wave panel and Bayes panel pages had said that counting 1.5-fold waves is not supported. That was tested against 2-fold true waves, so real 1.5-fold waves counted as false. `analysis/wave-panel/true-waves.mjs` (seconds) scores all test series again: the 1.5-fold rule had 4% (LOESS) and 6–7% (spline) higher error with 2-fold true waves, but 0–3% lower error with 1.5-fold ones. The pages now say "not settled". The recommendations did not change: the choice of the spline does not depend on the definition.

## 8. Open items

Waiting for the owner:

1. **Should the live graphs use the methods on `/beta`?**
2. **Keep the ▲ peaks on `/beta`?** The owner was asked to try sites they know well.
3. **Default span of the viral loads graph** for its 12-month view: 0.25–0.35 predicted better than the current 0.2 and 0.1.
4. **Update production**, once the portal is back.
5. PMMoV normalisation: scientific sign-off (`?norm_pmmov=1` shows it).
6. Contacts marked `<fill in>` in [SOP.md](SOP.md).

Work not started:

7. A planned test of the average of two Bayesian models, the best candidate in the verification.
8. A wave height rule that does not depend on the length of the record: the 10% rule changes when a record grows.
9. University of Guelph residence samples, April to July 2021, have viral loads filed under the unit "count". To be corrected in the portal, not here.

## 9. Files that are not in the repository

They exist only in the owner's folder.

| Path | What | If lost |
|---|---|---|
| `.dev.vars` | Keys for local use (map, Claude, bot check) | Create again: [SOP.md](SOP.md), sections 1 and 10 |
| `public/data/viral/`, `public/data/backup.json` | Built data | `npm run build:data`, about 10 minutes, needs the portal |
| `analysis/wave-panel/parts/`, `analysis/bayes-panel/parts/` | Divided data and cached scores | Run make.mjs, then evaluate.mjs, in that analysis folder |
| `analysis/sars-cov-2-waves/swarm/data.json`, `analysis/sars-cov-2-waves/swarm/gate.json` | Screening data | Run make.mjs in that folder |
| `analysis/evolution/arena/` (613 MB) | Series and scores of the tournament | Series and exam scores can be rebuilt; the round scores need the agents' programs. Two verification scripts read this folder |
| `analysis/evolution/entries/` (370 MB) | Every attempt of every agent | **Cannot be rebuilt.** The final programs are in `analysis/evolution/answers.json` |
| `analysis/variant-takeovers/raw/` | Private sequence metadata | Only the owner has them. The analysis runs without them, from `analysis/variant-takeovers/clade-weekly.csv` and `analysis/variant-takeovers/clinical-weekly.csv` |
| `data_specification/`, `query_examples/` | Field descriptions, example API client | Ask the data portal team |

Secrets of the live site are stored on the Cloudflare Worker and in the owner's password manager, never in the repository. Names and uses: [ARCHITECTURE.md](ARCHITECTURE.md), "Secrets".
