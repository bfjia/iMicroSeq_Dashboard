// Clinical validation of wastewater SARS-CoV-2 wave detection (2021-2026):
//   1. Extended unaliased Pango clade takeovers (all sequences & baseline surveillance, 2021-2026)
//   2. Rule-free clinical genomic turnover (weekly raw-lineage JSD), clinical PCR Ct rebound (Hay et al. 2021),
//      and local baseline sequencing surge — including head-to-head validation of discordant waves missed by 196-d LOESS
//   3. Sampling-frequency invariance check (Spearman rho & dense-to-weekly subsampling)
// Input: analysis/variant-takeovers/clade-weekly.csv, clinical-weekly.csv, and the newest loess-span snapshot.
// Output: public/analysis/variant-takeovers/results.json and public/analysis/index.json entry.
// Usage: node analysis/variant-takeovers/run.mjs            (under a minute)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { rng, median, quantile } from '../loess-span/lib.mjs';
import { METHODS, waves, covered, match } from '../wave-characteristics/lib.mjs';
import {
  day, iso, parseClades, parseClinical, byProvince, clinicalByProvince, takeovers, isOrdered, dominant,
  ctWindow, ctRebound, jsdAt, seqSurge, longestRun, chanceHit, chanceSwitch, shiftNull,
  excess, ci, sum, mean, clusterMean, signTest, spearman, OTHER, NO_PROVINCE,
} from './lib.mjs';

const HERE = import.meta.dirname, PUB = join(HERE, '..', '..', 'public', 'analysis');
const SARS2 = 'Severe acute respiratory syndrome coronavirus 2';
const SEED = 20261230, BOOT = 2000;
const MIN_WEEK = 10;      // sequences a week needs before its shares are used
const LOW = 0.25, HIGH = 0.5;
const MIN_WEEKS = 150;
const MIN_TAKE = 3;
const MIN_WINDOW = 365;
const LABEL_WITHIN = 21;
const AFTER = 120, AFTERS = [90, 120, 180];
const MIN_UNIT = 5;
const EX_MARGIN = 90;
const WAYS = [
  { id: 'reml', spec: 'reml:3:0.02:2', label: 'REML spline', setting: 'minimum log10 λ = 3, 2-fold', note: 'recommended for SARS-CoV-2' },
  { id: 'loess', spec: 'logwin:196:0.003:2', label: '196-day LOESS', setting: '196-day window, 2-fold', note: 'recommended for influenza and RSV' },
  { id: 'whitd', spec: 'whitd:4.5:0.02:2', label: 'Density-weighted spline', setting: 'log10 λ = 4.5, gap weights, 2-fold', note: 'sampling-frequency-invariant spline' },
  { id: 'loess112', spec: 'logwin:112:0.02:2', label: '112-day LOESS', setting: '112-day window, 2-fold', note: 'shorter fixed-day LOESS' },
];
const ENTRY = {
  id: 'variant-takeovers',
  title: 'Clinical variant takeovers and PCR Ct dynamics as external validation of SARS-CoV-2 wave detection (2021–2026)',
  summary: 'Detected wastewater SARS-CoV-2 waves (2021–2026) were validated against unaliased Pango clade takeovers, rule-free clinical genomic turnover and clinical PCR Ct dynamics from 652,778 Canadian genomes, including a direct test of the extra rapid waves missed by the 196-day LOESS.',
};

const fit = (spec, x, y) => { const [m, v, k, F] = spec.split(':'); return waves(METHODS[m].fit(x, y, Number(v), Number(k) || 0.01), x[0], Number(F)); };
const cache = (P) => { const m = new Map(); return (d) => { const k = Math.round(d); if (!m.has(k)) m.set(k, dominant(P, k, LABEL_WITHIN)); return m.get(k); }; };
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null);
const pack = (o) => ({ n: o.n, observed: r4(o.observed), expected: r4(o.expected), excess: r4(o.excess) });
const clus = (v) => { const c = clusterMean(v); return { n: c.n, mean: r4(c.mean), sd: r4(c.sd), ci: c.ci.map(r4) }; };

function load() {
  const dir = join(HERE, '..', 'loess-span', 'snapshot');
  const file = readdirSync(dir).filter((f) => f.endsWith('.json.gz')).sort().at(-1);
  const snap = JSON.parse(gunzipSync(readFileSync(join(dir, file))));
  const clades = parseClades(readFileSync(join(HERE, 'clade-weekly.csv'), 'utf8'));
  const clinical = parseClinical(readFileSync(join(HERE, 'clinical-weekly.csv'), 'utf8'));
  const all = snap.series.filter((s) => s.kind === 'site' && s.organism === SARS2 && s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365);
  const one = Object.values(Object.groupBy(all, (s) => s.id)).map((v) => v.reduce((a, b) => (b.x.length > a.x.length ? b : a)));
  return { file, snap, clades, clinical, all, series: one };
}

function main() {
  const D = load();
  const P = byProvince(D.clades, MIN_WEEK);
  const Pbase = byProvince(D.clades, MIN_WEEK, { baseline: true });
  const Cprov = clinicalByProvince(D.clinical);

  // Source counts
  const weekSeen = new Set(), unplaced = new Set();
  let sequences = 0, baselineSeq = 0, unplacedN = 0;
  for (const r of D.clades) {
    const k = `${r.province}|${r.week}`;
    if (r.province === NO_PROVINCE) { if (!unplaced.has(k)) { unplaced.add(k); unplacedN += r.total; } continue; }
    if (!weekSeen.has(k)) { weekSeen.add(k); sequences += r.total; baselineSeq += r.baseTotal; }
  }
  const ctTotal = sum(D.clinical.map((r) => r.ctN));
  const ctProvinces = Object.entries(Cprov).filter(([, rows]) => sum(rows.map((r) => r.ctN)) >= 1000).map(([p]) => p).sort();

  // Provinces, takeovers, canonical national order, cross-province synchrony
  const provinces = [];
  for (const [name, p] of Object.entries(P).sort()) {
    const T = takeovers(p, { low: LOW, high: HIGH });
    const ok = p.weeks.length >= MIN_WEEKS && T.length >= MIN_TAKE;
    provinces.push({
      name, weeks: p.weeks.length, sequences: sum(p.weeks.map((w) => p.total.get(w))), used: ok,
      takeovers: T.map((t) => ({ group: t.group, date: iso(t.date), fine: iso(t.fine), day: t.date, fineDay: r2(t.fine), from: r4(t.from) })),
      window: ok ? [iso(T[0].date), iso(T.at(-1).date)] : null,
      ordered: null,
    });
  }
  const used = provinces.filter((q) => q.used);
  const byGroup = new Map();
  for (const q of used) for (const t of q.takeovers) { const a = byGroup.get(t.group) ?? []; a.push(t.day); byGroup.set(t.group, a); }
  const canonical = [...byGroup.entries()].filter(([, d]) => d.length > used.length / 2)
    .map(([g, d]) => ({ group: g, n: d.length, median: median(d), sd: d.length > 1 ? Math.sqrt(sum(d.map((v) => (v - mean(d)) ** 2)) / (d.length - 1)) : null }))
    .sort((a, b) => a.median - b.median);
  const rank = new Map(canonical.map((c, i) => [c.group, i]));
  for (const q of provinces) q.ordered = isOrdered(q.takeovers, rank);
  const synchrony = {
    groups: canonical.map((c) => ({ group: c.group, n: c.n, median: iso(c.median), sd: r2(c.sd) })),
    medianSd: r2(median(canonical.map((c) => c.sd).filter(Number.isFinite))),
    minSd: r2(Math.min(...canonical.map((c) => c.sd).filter(Number.isFinite))),
    maxSd: r2(Math.max(...canonical.map((c) => c.sd).filter(Number.isFinite))),
  };
  const win = Object.fromEntries(used.map((q) => [q.name, [q.takeovers[0].day, q.takeovers.at(-1).day]]));
  const dates = Object.fromEntries(used.map((q) => [q.name, q.takeovers.map((t) => t.day)]));

  // Precompute detected peaks once per site across the whole record
  const allPeaks = new Map();
  for (const s of D.series) {
    allPeaks.set(s.id, Object.fromEntries(WAYS.map((way) => [way.id, fit(way.spec, s.x, s.y).map((v) => v.peak).sort((u, v) => u - v)])));
  }

  // ─── Per site (takeover validation) ────────────────────────────────────────
  const drop = { noProvince: 0, shortWindow: 0, noWindow: 0 };
  const sites = [];
  for (const s of D.series) {
    const w = win[s.province];
    if (!w) { drop.noProvince++; continue; }
    const a0 = Math.max(w[0], s.x[0] + 28), b0 = Math.min(w[1], s.x.at(-1) - 28);
    if (b0 - a0 < MIN_WINDOW) { drop.shortWindow++; continue; }
    const run = longestRun(a0, b0, covered(s.x));
    if (!run || run[1] - run[0] < MIN_WINDOW) { drop.noWindow++; continue; }
    const [a, b] = run, all = provinces.find((q) => q.name === s.province).takeovers;
    const T = dates[s.province].filter((t) => t > a && t < b), Tcirc = dates[s.province].filter((t) => t >= a && t < b);
    const group = new Map(all.map((t) => [t.day, t.group]));
    const dom = cache(P[s.province]), lab = (d) => dom(d)?.group ?? null;
    const site = { id: s.id, province: s.province, city: s.city, site: s.site, a, b, samples: s.x.filter((t) => t >= a && t <= b).length, takeovers: T.length, ways: {} };
    for (const way of WAYS) {
      const peaks = allPeaks.get(s.id)[way.id].filter((p) => p >= a && p <= b);
      const labels = peaks.map((p) => dom(p));
      const intervals = [];
      for (let i = 1; i < peaks.length; i++) {
        const L = peaks[i] - peaks[i - 1];
        intervals.push({
          len: L, hit: T.some((t) => t > peaks[i - 1] && t < peaks[i]), chance: chanceHit(L, T, a, b),
          swHit: labels[i - 1] && labels[i] ? labels[i - 1].group !== labels[i].group : null, swChance: chanceSwitch(L, lab, a, b),
        });
      }
      const wobj = { peaks: peaks.map((p) => iso(p)), labels, intervals, shift: shiftNull(peaks, Tcirc, a, b) };
      for (const W of AFTERS) {
        wobj[`after${W}`] = T.filter((t) => t + W <= b).map((t) => {
          const next = peaks.filter((p) => p > t && p < t + W);
          return { group: group.get(t), hit: next.length > 0, lag: next.length ? next[0] - t : null, chance: chanceHit(W, peaks, a, b) };
        });
      }
      site.ways[way.id] = wobj;
    }
    sites.push(site);
  }

  // ─── Takeover statistics ───────────────────────────────────────────────────
  const r = rng(SEED);
  const grab = (S, id, k) => S.flatMap((q) => q.ways[id][k]);
  const hitOf = (S, id) => excess(grab(S, id, 'intervals'));
  const swOf = (S, id) => excess(grab(S, id, 'intervals').filter((o) => o.swHit != null).map((o) => ({ hit: o.swHit, chance: o.swChance })));
  const afterOf = (W) => (S, id) => excess(grab(S, id, `after${W}`));
  const shiftOf = (S, id) => {
    const v = S.map((q) => q.ways[id].shift).filter(Boolean), n = sum(v.map((o) => o.n));
    if (!n) return { n: 0, observed: null, expected: null, excess: null };
    const observed = sum(v.map((o) => o.observed * o.n)) / n, expected = sum(v.map((o) => o.expected * o.n)) / n;
    return { n, observed, expected, excess: observed - expected };
  };
  const STATS = { hit: hitOf, sw: swOf, shift: shiftOf, ...Object.fromEntries(AFTERS.map((W) => [`after${W}`, afterOf(W)])) };
  const norm = (o) => (o.expected == null || o.expected >= 1 ? null : o.excess / (1 - o.expected));
  const S_DRAWS = Array.from({ length: BOOT }, () => sites.map(() => sites[Math.floor(r() * sites.length)]));
  const ciSite = (f) => ci(S_DRAWS.map(f).filter(Number.isFinite)).map(r4);
  const PROV = Object.entries(Object.groupBy(sites, (q) => q.province)).sort();
  const perProv = (k, id) => PROV.filter(([, S]) => STATS[k](S, id).n >= MIN_UNIT).map(([, S]) => STATS[k](S, id).excess);

  const methods = WAYS.map((way) => {
    const flat = sites.flatMap((q) => q.ways[way.id].peaks.map((p, i) => ({ peak: day(p), label: q.ways[way.id].labels[i] })));
    const lens = grab(sites, way.id, 'intervals').map((o) => o.len);
    const lags = grab(sites, way.id, `after${AFTER}`).map((o) => o.lag).filter((v) => v != null);
    const out = {
      ...way, waves: flat.length, perSite: r2(flat.length / sites.length), medianInterval: lens.length ? median(lens) : null,
      unlabelled: flat.filter((v) => !v.label).length, majority: r4(flat.filter((v) => v.label && v.label.share >= 0.5).length / flat.length),
      lag: lags.length ? median(lags) : null, lagRange: lags.length ? [quantile(lags, 0.25), quantile(lags, 0.75)] : null,
    };
    for (const [k, f] of Object.entries(STATS)) {
      const e = f(sites, way.id);
      out[k] = { ...pack(e), ciSite: ciSite((S) => f(S, way.id).excess), byProvince: clus(perProv(k, way.id)), norm: r4(norm(e)) };
    }
    out.byTakeover = Object.entries(Object.groupBy(grab(sites, way.id, `after${AFTER}`), (o) => o.group))
      .map(([group, v]) => ({ group, n: v.length, hit: r4(v.filter((o) => o.hit).length / v.length), chance: r4(mean(v.map((o) => o.chance))), lag: v.some((o) => o.lag != null) ? median(v.filter((o) => o.lag != null).map((o) => o.lag)) : null }))
      .sort((x, y) => y.n - x.n);
    out.labels = Object.entries(Object.groupBy(flat.filter((v) => v.label), (v) => v.label.group))
      .map(([group, v]) => ({ group, n: v.length, median: iso(median(v.map((o) => o.peak))), range: [iso(Math.min(...v.map((o) => o.peak))), iso(Math.max(...v.map((o) => o.peak)))], share: r4(median(v.map((o) => o.label.share))) }))
      .sort((x, y) => y.n - x.n);
    return out;
  });

  const compare = Object.fromEntries(Object.entries(STATS).map(([k, f]) => {
    const dif = (S) => f(S, 'reml').excess - f(S, 'loess').excess;
    const both = PROV.filter(([, S]) => f(S, 'reml').n >= MIN_UNIT && f(S, 'loess').n >= MIN_UNIT);
    const d = both.map(([, S]) => dif(S)), e = f(sites, 'reml'), g = f(sites, 'loess');
    return [k, {
      diff: r4(dif(sites)), ciSite: ciSite(dif), byProvince: { ...clus(d), ...signTest(d), provinces: both.map(([p]) => p) },
      normDiff: r4(norm(e) - norm(g)),
    }];
  }));

  // ─── Clinical Ct rebound, rule-free JSD turnover, baseline surge & discordant waves ───
  const clinEval = evaluateClinical(D, P, Cprov, allPeaks);

  // ─── Sampling-frequency invariance check ───────────────────────────────────
  const sampling = evaluateSampling(D.series, allPeaks);

  // ─── Sensitivity ───────────────────────────────────────────────────────────
  const sens = sensitivity(D, P, Pbase, allPeaks, provinces);

  // ─── Per province ──────────────────────────────────────────────────────────
  const byProv = used.map((q) => {
    const S = sites.filter((v) => v.province === q.name);
    return {
      name: q.name, sites: S.length, takeovers: q.takeovers.length, window: q.window,
      ways: Object.fromEntries(WAYS.map((w) => [w.id, { waves: sum(S.map((v) => v.ways[w.id].peaks.length)), ...pack(hitOf(S, w.id)), after: pack(afterOf(AFTER)(S, w.id)) }])),
    };
  }).filter((q) => q.sites);

  // ─── Worked example ────────────────────────────────────────────────────────
  const clean = sites.filter((q) => {
    const v = D.series.find((z) => z.id === q.id);
    return /copies per/.test(v.unit) && v.x.every((t, i) => t < q.a || t > q.b || v.y[i] > 0);
  });
  const ex = (clean.length ? clean : sites).reduce((p, q) => ((q.b - q.a) * 1e4 + q.samples > (p.b - p.a) * 1e4 + p.samples ? q : p));
  const s = D.series.find((v) => v.id === ex.id);
  const from = ex.a - EX_MARGIN, to = ex.b + EX_MARGIN, keep = s.x.map((t, i) => i).filter((i) => s.x[i] >= from && s.x[i] <= to);
  const example = {
    id: ex.id, site: s.site, city: s.city, province: s.province, unit: s.unit, window: [iso(ex.a), iso(ex.b)],
    drawn: [iso(Math.max(from, s.x[0])), iso(Math.min(to, s.x.at(-1)))], margin: EX_MARGIN,
    dates: keep.map((i) => s.dates[i]), y: keep.map((i) => r4(s.y[i])), samples: keep.length, all: s.x.length,
    takeovers: provinces.find((q) => q.name === s.province).takeovers.filter((t) => t.day >= from && t.day <= to),
    ways: Object.fromEntries(['reml', 'loess'].map((id) => {
      const w = WAYS.find((q) => q.id === id), [m, v, k] = w.spec.split(':'), f = METHODS[m].fit(s.x, s.y, Number(v), Number(k));
      return [id, { trend: keep.map((i) => r4(f[s.x[i] - s.x[0]])), waves: ex.ways[id].peaks.map((p, i) => ({ date: p, height: r4(f[day(p) - s.x[0]]), label: ex.ways[id].labels[i]?.group ?? null })) }];
    })),
  };

  const res = {
    title: ENTRY.title, ranAt: new Date().toISOString(), dataAsOf: D.snap.generatedAt, snapshot: D.file,
    settings: { minWeek: MIN_WEEK, low: LOW, high: HIGH, minWeeks: MIN_WEEKS, minTakeovers: MIN_TAKE, minWindow: MIN_WINDOW, labelWithin: LABEL_WITHIN, after: AFTER, afters: AFTERS, minUnit: MIN_UNIT, boot: BOOT, seed: SEED },
    source: {
      sequences, baselineSequences: baselineSeq, unplaced: unplacedN, rows: D.clades.length, weeks: new Set(D.clades.map((q) => q.week)).size,
      from: iso(Math.min(...D.clades.map((q) => q.week))), to: iso(Math.max(...D.clades.map((q) => q.week))),
      groups: [...new Set(D.clades.map((q) => q.group))].filter((g) => g !== OTHER).length,
      otherShare: r4(sum(D.clades.filter((q) => q.group === OTHER).map((q) => q.n)) / (sequences + unplacedN)),
      ctSequences: ctTotal, ctProvinces,
    },
    counts: {
      seriesAll: D.all.length, sitesAll: D.series.length, sites: sites.length, drop,
      provinces: used.length, provincesAll: provinces.length,
      takeovers: sum(used.map((q) => q.takeovers.length)),
      siteTakeovers: sum(sites.map((q) => q.takeovers)),
      windowDays: Math.round(median(sites.map((q) => q.b - q.a))),
      period: [iso(Math.min(...used.map((q) => q.takeovers[0].day))), iso(Math.max(...used.map((q) => q.takeovers.at(-1).day)))],
    },
    provinces, synchrony, methods, compare, clinical: clinEval, sampling, byProvince: byProv, sensitivity: sens, example,
    sites: sites.map((q) => ({ id: q.id, province: q.province, window: [iso(q.a), iso(q.b)], takeovers: q.takeovers, waves: Object.fromEntries(WAYS.map((w) => [w.id, q.ways[w.id].peaks.length])) })),
  };
  const out = join(PUB, ENTRY.id);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'results.json'), JSON.stringify(res));
  const listPath = join(PUB, 'index.json'), list = JSON.parse(readFileSync(listPath, 'utf8')).filter((q) => q.id !== ENTRY.id);
  list.unshift({ ...ENTRY, dataAsOf: res.dataAsOf, ranAt: res.ranAt });
  writeFileSync(listPath, `${JSON.stringify(list, null, 2)}\n`);
  print(res);
}

// ─── Clinical Ct rebound, rule-free JSD turnover & discordant-wave test ──────
function evaluateClinical(D, P, Cprov, allPeaks) {
  const r = rng(SEED + 2);
  const startDay = day('2021-01-01'), endDay = day('2026-05-01');
  // Precompute site-level background averages on a 14-day grid inside each site's usable 2021-2026 window
  const siteInfo = [];
  for (const s of D.series) {
    const crows = Cprov[s.province];
    if (!crows) continue;
    const ok = covered(s.x), a = Math.max(s.x[0] + 42, startDay), b = Math.min(s.x.at(-1) - 42, endDay);
    if (b - a < MIN_WINDOW) continue;
    const grid = [];
    for (let d = a; d <= b; d += 14) grid.push(d);
    const ctG = grid.map((d) => ctRebound(crows, d)).filter((v) => v != null);
    const jsdG = grid.map((d) => jsdAt(crows, d - 28)).filter((v) => v != null);
    const sgG = grid.map((d) => seqSurge(crows, d)).filter((v) => v != null);
    siteInfo.push({
      s, crows, ok, a, b, dom: P[s.province] ? cache(P[s.province]) : () => null,
      ctBg: ctG.length >= 5 ? mean(ctG) : null,
      jsdBg: jsdG.length >= 5 ? mean(jsdG) : null,
      sgBg: sgG.length >= 5 ? mean(sgG) : null,
    });
  }

  const scoreGroup = (id, label, pickPeaks) => {
    const perSite = [];
    const cladeCounts = new Map();
    let totalWaves = 0;
    for (const info of siteInfo) {
      const pks = pickPeaks(allPeaks.get(info.s.id)).filter((p) => p >= info.a && p <= info.b && info.ok(p));
      if (!pks.length) continue;
      totalWaves += pks.length;
      const ct = [], jsd = [], sg = [];
      for (const p of pks) {
        const lbl = info.dom(p)?.group;
        if (lbl) cladeCounts.set(lbl, (cladeCounts.get(lbl) || 0) + 1);
        if (info.ctBg != null) { const v = ctRebound(info.crows, p); if (v != null) ct.push(v - info.ctBg); }
        if (info.jsdBg != null) { const v = jsdAt(info.crows, p - 28); if (v != null) jsd.push(v - info.jsdBg); }
        if (info.sgBg != null) { const v = seqSurge(info.crows, p); if (v != null) sg.push(v - info.sgBg); }
      }
      perSite.push({ site: info.s.id, province: info.s.province, ct, jsd, sg });
    }
    const summarise = (key, roundFn) => {
      const all = perSite.flatMap((q) => q[key]);
      if (!all.length) return { n: 0, excess: null, ciSite: [null, null], byProvince: { n: 0, mean: null, sd: null, ci: [null, null] } };
      const withData = perSite.filter((q) => q[key].length);
      const bootVals = Array.from({ length: 1000 }, () => {
        const draw = Array.from({ length: withData.length }, () => withData[Math.floor(r() * withData.length)]).flatMap((q) => q[key]);
        return draw.length ? mean(draw) : NaN;
      }).filter(Number.isFinite);
      const byP = Object.values(Object.groupBy(withData, (q) => q.province))
        .map((g) => g.flatMap((q) => q[key])).filter((v) => v.length >= MIN_UNIT).map(mean);
      const c = clusterMean(byP);
      return {
        n: all.length, excess: roundFn(mean(all)), ciSite: ci(bootVals).map(roundFn),
        byProvince: { n: c.n, mean: roundFn(c.mean), sd: roundFn(c.sd), ci: c.ci.map(roundFn) },
      };
    };
    const topClades = [...cladeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([group, n]) => ({ group, n }));
    return { id, label, waves: totalWaves, ct: summarise('ct', r3), jsd: summarise('jsd', r4), surge: summarise('sg', r3), topClades };
  };

  const byMethod = WAYS.map((w) => scoreGroup(w.id, w.label, (o) => o[w.id]));
  const discordant = [
    scoreGroup('shared_reml', 'Shared (REML spline and 196-day LOESS)', (o) => o.reml.filter((p) => o.loess.some((q) => Math.abs(p - q) <= 42))),
    scoreGroup('extra_reml', 'REML spline only (missed by 196-day LOESS)', (o) => o.reml.filter((p) => !o.loess.some((q) => Math.abs(p - q) <= 42))),
    scoreGroup('extra_whitd', 'Density-weighted spline only (missed by 196-day LOESS)', (o) => o.whitd.filter((p) => !o.loess.some((q) => Math.abs(p - q) <= 42))),
    scoreGroup('extra_loess112', '112-day LOESS only (missed by 196-day LOESS)', (o) => o.loess112.filter((p) => !o.loess.some((q) => Math.abs(p - q) <= 42))),
  ];

  // Ontario clinical Ct lag profile (-56 d to +56 d in 7-day steps, relative to each wave's ±56 d weighted mean Ct)
  const lags = Array.from({ length: 17 }, (_, i) => (i - 8) * 7);
  const onRows = Cprov.Ontario;
  const ctProfile = Object.fromEntries(WAYS.map((w) => {
    const bins = lags.map(() => []);
    for (const info of siteInfo) {
      if (info.s.province !== 'Ontario') continue;
      for (const p of allPeaks.get(info.s.id)[w.id]) {
        if (!info.ok(p) || p < startDay || p > endDay) continue;
        const base = ctWindow(onRows, p - 56, p + 56, 50);
        if (base == null) continue;
        lags.forEach((lag, idx) => {
          const v = ctWindow(onRows, p + lag - 3.5, p + lag + 3.5, 10);
          if (v != null) bins[idx].push(v - base);
        });
      }
    }
    return [w.id, lags.map((lag, idx) => ({ lag, ct: bins[idx].length ? r3(mean(bins[idx])) : null, n: bins[idx].length }))];
  }));

  return { byMethod, discordant, ctProfile };
}

// ─── Sampling-frequency invariance check ─────────────────────────────────────
function evaluateSampling(series, allPeaks) {
  let denseSites = 0;
  const denseList = [];
  for (const s of series) {
    const yrs = (s.x.at(-1) - s.x[0]) / 365.25;
    const freq = s.x.length / (yrs * 52.18);
    if (freq >= 2.5) {
      const idx = [];
      let last = -1e9;
      for (let i = 0; i < s.x.length; i++) if (s.x[i] - last >= 6) { idx.push(i); last = s.x[i]; }
      if (idx.length >= 40) { denseSites++; denseList.push({ s, sx: idx.map((i) => s.x[i]), sy: idx.map((i) => s.y[i]) }); }
    }
  }
  const methods = WAYS.map((w) => {
    const freqs = [], rates = [];
    for (const s of series) {
      const yrs = (s.x.at(-1) - s.x[0]) / 365.25, ok = covered(s.x);
      freqs.push(s.x.length / (yrs * 52.18));
      rates.push(allPeaks.get(s.id)[w.id].filter(ok).length / yrs);
    }
    let denseWaves = 0, weeklyWaves = 0;
    const diffs = [];
    for (const { s, sx, sy } of denseList) {
      const okS = covered(sx);
      const Wd = allPeaks.get(s.id)[w.id].filter(okS);
      const Ws = fit(w.spec, sx, sy).map((v) => v.peak).sort((a, b) => a - b).filter(okS);
      denseWaves += Wd.length;
      weeklyWaves += Ws.length;
      for (const [i, j] of match(Wd, Ws, 42)) diffs.push(Math.abs(Wd[i] - Ws[j]));
    }
    return {
      id: w.id, label: w.label, rhoFreq: r3(spearman(freqs, rates)),
      denseWaves, weeklyWaves, changeShare: r4(weeklyWaves / denseWaves - 1),
      matched: diffs.length, meanShiftDays: diffs.length ? r2(mean(diffs)) : null,
    };
  });
  return { totalSites: series.length, denseSites, methods };
}

// ─── Sensitivity (recomputes full site windows for every variant) ────────────
function sensitivity(D, P, Pbase, allPeaks, provinces) {
  const r = rng(SEED + 1), out = [];
  const usedProvs = new Set(provinces.filter((q) => q.used).map((q) => q.name));
  const run = (name, note, datesOf, winOf, keep) => {
    const rows = [];
    let maxEnd = -Infinity;
    for (const s of D.series) {
      if (!usedProvs.has(s.province) || (keep && !keep(s))) continue;
      const T0 = datesOf(s.province);
      if (!T0 || T0.length < MIN_TAKE) continue;
      const w = winOf ? winOf(s.province) : null;
      const a0 = Math.max(T0[0], w ? w[0] : -Infinity, s.x[0] + 28);
      const b0 = Math.min(T0.at(-1), w ? w[1] : Infinity, s.x.at(-1) - 28);
      if (b0 - a0 < MIN_WINDOW) continue;
      const spanRun = longestRun(a0, b0, covered(s.x));
      if (!spanRun || spanRun[1] - spanRun[0] < MIN_WINDOW) continue;
      const [a, b] = spanRun;
      if (b > maxEnd) maxEnd = b;
      const T = T0.filter((t) => t > a && t < b), ways = { province: s.province };
      for (const id of ['reml', 'loess']) {
        const peaks = allPeaks.get(s.id)[id].filter((p) => p >= a && p <= b);
        ways[id] = [];
        for (let i = 1; i < peaks.length; i++) {
          const L = peaks[i] - peaks[i - 1];
          ways[id].push({ hit: T.some((t) => t > peaks[i - 1] && t < peaks[i]), chance: chanceHit(L, T, a, b) });
        }
      }
      rows.push(ways);
    }
    if (rows.length < 2) return;
    const of = (S, id) => excess(S.flatMap((q) => q[id]));
    const G = Object.values(Object.groupBy(rows, (q) => q.province)).filter((g) => g.flatMap((q) => q.reml).length >= MIN_UNIT && g.flatMap((q) => q.loess).length >= MIN_UNIT);
    const samples = Array.from({ length: 500 }, () => rows.map(() => rows[Math.floor(r() * rows.length)]));
    const dif = (S) => of(S, 'reml').excess - of(S, 'loess').excess;
    const d = G.map(dif);
    out.push({
      name, note, sites: rows.length, provinces: G.length, through: iso(maxEnd),
      reml: pack(of(rows, 'reml')), loess: pack(of(rows, 'loess')),
      diff: r4(dif(rows)), ciSite: ci(samples.map(dif).filter(Number.isFinite)).map(r4),
      byProvince: { ...clus(d), ...signTest(d) },
    });
  };
  const base = Object.fromEntries(provinces.filter((q) => q.used).map((q) => [q.name, q]));
  const P30 = byProvince(D.clades, 30);
  run('Pre-specified rule', 'A clade\'s share reaches 50% having been below 25%; week dated at midpoint. Main analysis (2021\u20132026).', (p) => base[p].takeovers.map((t) => t.day));
  run('Baseline surveillance only', 'Random baseline surveillance sequences only (excluding targeted, border and outbreak sampling).', (p) => Pbase[p] ? takeovers(Pbase[p], { low: LOW, high: HIGH }).map((t) => t.date) : []);
  run('Partial sweeps (35%)', 'Takeover at 35% having been below 15%, capturing co-circulating sublineages (KP.2, KP.3, HV.1, LP.8.1).', (p) => takeovers(P[p], { low: 0.15, high: 0.35 }).map((t) => t.date));
  run('Interpolated crossing', 'Day the share passes 50% linearly between consecutive weeks instead of week midpoint.', (p) => base[p].takeovers.map((t) => t.fineDay));
  run('Rare below 10%', 'A clade counts as rare below 10% rather than 25%.', (p) => takeovers(P[p], { low: 0.1, high: 0.5 }).map((t) => t.date));
  run('Takeover at 75%', 'Takeover requires 75% of weekly sequences rather than 50%.', (p) => takeovers(P[p], { low: 0.25, high: 0.75 }).map((t) => t.date));
  run('30 sequences a week', 'Weeks require 30 sequences rather than 10.', (p) => P30[p] ? takeovers(P30[p], { low: LOW, high: HIGH }).map((t) => t.date) : []);
  run('Omicron era only', 'Window starts at the BA.1 takeover (December 2021).', (p) => base[p].takeovers.map((t) => t.day), (p) => [base[p].takeovers.find((q) => q.group === 'BA.1*')?.day ?? -Infinity, Infinity]);
  run('Before 2024', 'Window ends on 2023-12-31, matching the older coarse-group analysis period.', (p) => base[p].takeovers.map((t) => t.day), () => [-Infinity, day('2023-12-31')]);
  run('Post-JN.1 (2024\u201326, 35%)', 'Window from 2024-01-01 onwards using the 35% partial-sweep rule.', (p) => takeovers(P[p], { low: 0.15, high: 0.35 }).map((t) => t.date), () => [day('2024-01-01'), Infinity]);
  run('Ontario excluded', 'Repeats the analysis without Ontario.', (p) => base[p].takeovers.map((t) => t.day), null, (q) => q.province !== 'Ontario');
  run('Ontario only', 'Province with the densest wastewater and clinical Ct coverage.', (p) => base[p].takeovers.map((t) => t.day), null, (q) => q.province === 'Ontario');
  return out;
}

function print(R) {
  console.log(R.counts, R.source);
  console.log('synchrony:', R.synchrony.medianSd, 'd (range', R.synchrony.minSd, '-', R.synchrony.maxSd, ')');
  const show = (o) => `${(100 * o.observed).toFixed(0)}/${(100 * o.expected).toFixed(0)}% = ${(100 * o.excess).toFixed(1)} | prov ${(100 * o.byProvince.mean).toFixed(1)} [${o.byProvince.ci.map((v) => v == null ? 'na' : (100 * v).toFixed(1))}] n=${o.byProvince.n}`;
  for (const m of R.methods) {
    console.log(`\n${m.id}: ${m.waves} waves (${m.perSite}/site), medInt ${m.medianInterval}d, lag ${m.lag}d, maj ${(100 * m.majority).toFixed(1)}%`);
    for (const k of ['hit', 'shift', 'sw', 'after90', 'after120']) console.log(`  ${k.padEnd(8)} ${show(m[k])}`);
  }
  console.log('\ncompare (REML - LOESS):');
  for (const k of ['hit', 'shift', 'sw', 'after90', 'after120']) {
    const c = R.compare[k];
    console.log(`  ${k.padEnd(8)} pooled=${(100 * c.diff).toFixed(1)} site[${c.ciSite.map((v) => (100 * v).toFixed(1))}] prov=${(100 * c.byProvince.mean).toFixed(1)} [${c.byProvince.ci.map((v) => (100 * v).toFixed(1))}] +${c.byProvince.pos}/-${c.byProvince.neg} p=${c.byProvince.p?.toFixed(3)}`);
  }
  console.log('\nclinical Ct & JSD (all methods & discordant):');
  for (const o of [...R.clinical.byMethod, ...R.clinical.discordant]) {
    console.log(`  ${o.id.padEnd(15)} w=${String(o.waves).padStart(3)} | Ct=${o.ct.excess} [${o.ct.ciSite}] (n=${o.ct.n}) | JSD=${o.jsd.excess} [${o.jsd.ciSite}] (n=${o.jsd.n}) | surge=${o.surge.excess}`);
  }
  console.log('\nsampling frequency:');
  for (const m of R.sampling.methods) console.log(`  ${m.id.padEnd(10)} rho=${m.rhoFreq} | ${m.denseWaves}->${m.weeklyWaves} (${(100 * m.changeShare).toFixed(1)}%) | shift=${m.meanShiftDays}d`);
  console.log('\nexample:', R.example.id, R.example.window, Object.fromEntries(Object.entries(R.example.ways).map(([k, v]) => [k, v.waves.length])));
}

main();
