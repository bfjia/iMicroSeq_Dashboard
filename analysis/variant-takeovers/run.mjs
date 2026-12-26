// Variant takeovers analysis: do clinical lineage replacements fall between neighbouring wastewater wave peaks more
// often than chance, and does the REML spline or the 196-day LOESS separate SARS-CoV-2 waves better? Methods and
// results: README.md. Input: analysis/variant-takeovers/lineage-weekly.csv and the loess-span snapshot.
// Output: public/analysis/variant-takeovers/results.json and this analysis' entry in public/analysis/index.json.
// Usage: node analysis/variant-takeovers/run.mjs            (under a minute)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { rng, median, quantile } from '../loess-span/lib.mjs';
import { METHODS, waves, covered } from '../wave-characteristics/lib.mjs';
import {
  day, iso, parseWeekly, byProvince, takeovers, dominant, longestRun,
  chanceHit, chanceSwitch, shiftNull, excess, ci, sum, mean, clusterMean, signTest, OTHER, NO_PROVINCE,
} from './lib.mjs';

const HERE = import.meta.dirname, PUB = join(HERE, '..', '..', 'public', 'analysis');
const SARS2 = 'Severe acute respiratory syndrome coronavirus 2';
const SEED = 20261226, BOOT = 2000;
const MIN_WEEK = 10;      // sequences a week needs before its shares are used
const LOW = 0.25, HIGH = 0.5; // a group takes over when its share reaches HIGH having been below LOW
const MIN_WEEKS = 150;    // weeks of sequencing a province needs
const MIN_TAKE = 3;       // takeovers a province needs
const MIN_WINDOW = 365;   // days a site's window must span
const LABEL_WITHIN = 21;  // days from a peak to the week whose dominant group labels it
const AFTER = 120, AFTERS = [90, 120, 180]; // days after a takeover in which a wave counts as following it
const MIN_UNIT = 5;       // observations a province needs before it counts as an independent unit
const EX_MARGIN = 90;     // days drawn either side of the window in the worked example
// The two methods compared, in the notation of analysis/wave-panel/short.mjs: smoother:setting:offset:prominence.
const WAYS = [
  { id: 'reml', spec: 'reml:3:0.02:2', label: 'REML spline', setting: 'minimum log10 λ = 3, 2-fold', note: 'recommended for SARS-CoV-2' },
  { id: 'loess', spec: 'logwin:196:0.003:2', label: '196-day LOESS', setting: '196-day window, 2-fold', note: 'recommended for influenza and RSV' },
];
const ENTRY = {
  id: 'variant-takeovers',
  title: 'Clinical variant takeovers as an external check on SARS-CoV-2 wave detection in wastewater',
  summary: 'Waves detected in wastewater were labelled with the SARS-CoV-2 variant dominant at their peak, and tested against the dates on which each variant took over in clinical sequencing. Two wave-detection methods were compared on how often a takeover separated neighbouring waves.',
};

const fit = (spec, x, y) => { const [m, v, k, P] = spec.split(':'); return waves(METHODS[m].fit(x, y, Number(v), Number(k) || 0.01), x[0], Number(P)); };
// dominant() scans every week and the chance calculations ask for one label a day: keep the answers.
const cache = (P) => { const m = new Map(); return (d) => { const k = Math.round(d); if (!m.has(k)) m.set(k, dominant(P, k, LABEL_WITHIN)); return m.get(k); }; };
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null);
const pack = (o) => ({ n: o.n, observed: r4(o.observed), expected: r4(o.expected), excess: r4(o.excess) });

// ─── Input ───────────────────────────────────────────────────────────────────
function load() {
  const dir = join(HERE, '..', 'loess-span', 'snapshot');
  const file = readdirSync(dir).filter((f) => f.endsWith('.json.gz')).sort().at(-1);
  const snap = JSON.parse(gunzipSync(readFileSync(join(dir, file))));
  const rows = parseWeekly(readFileSync(join(HERE, 'lineage-weekly.csv'), 'utf8'));
  // One series per site: the one with the most sampling dates (several genes are reported at some sites).
  const all = snap.series.filter((s) => s.kind === 'site' && s.organism === SARS2 && s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365);
  const one = Object.values(Object.groupBy(all, (s) => s.id)).map((v) => v.reduce((a, b) => (b.x.length > a.x.length ? b : a)));
  return { file, snap, rows, all, series: one };
}

// ─── Main ────────────────────────────────────────────────────────────────────
function main() {
  const D = load();
  const P = byProvince(D.rows, MIN_WEEK);

  // Sequences behind the table, counted once per province-week.
  const weekSeen = new Set(), unplaced = new Set();
  let sequences = 0, unplacedN = 0;
  for (const r of D.rows) {
    const k = `${r.province}|${r.week}`;
    if (r.province === NO_PROVINCE) { if (!unplaced.has(k)) { unplaced.add(k); unplacedN += r.total; } continue; }
    if (!weekSeen.has(k)) { weekSeen.add(k); sequences += r.total; }
  }

  // Provinces used, their takeovers and their variant-informative window.
  const provinces = [];
  for (const [name, p] of Object.entries(P).sort()) {
    const T = takeovers(p, { low: LOW, high: HIGH });
    const ok = p.weeks.length >= MIN_WEEKS && T.length >= MIN_TAKE;
    provinces.push({
      name, weeks: p.weeks.length, sequences: sum(p.weeks.map((w) => p.total.get(w))), used: ok,
      takeovers: T.map((t) => ({ group: t.group, date: iso(t.date), fine: iso(t.fine), day: t.date, fineDay: r2(t.fine), from: r4(t.from) })),
      window: ok ? [iso(T[0].date), iso(T.at(-1).date)] : null,
      ordered: ok ? T.every((t, i) => !i || t.date >= T[i - 1].date) : null,
    });
  }
  const used = provinces.filter((q) => q.used);
  const win = Object.fromEntries(used.map((q) => [q.name, [q.takeovers[0].day, q.takeovers.at(-1).day]]));
  const dates = Object.fromEntries(used.map((q) => [q.name, q.takeovers.map((t) => t.day)]));

  // ─── Per site ──────────────────────────────────────────────────────────────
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
    const T = dates[s.province].filter((t) => t > a && t < b), group = new Map(all.map((t) => [t.day, t.group]));
    const dom = cache(P[s.province]), lab = (d) => dom(d)?.group ?? null;
    const site = { id: s.id, province: s.province, city: s.city, site: s.site, a, b, samples: s.x.filter((t) => t >= a && t <= b).length, takeovers: T.length, ways: {} };
    for (const way of WAYS) {
      const peaks = fit(way.spec, s.x, s.y).filter((v) => v.peak >= a && v.peak <= b).map((v) => v.peak).sort((u, v) => u - v);
      const labels = peaks.map((p) => dom(p));
      const intervals = [];
      for (let i = 1; i < peaks.length; i++) {
        const L = peaks[i] - peaks[i - 1];
        intervals.push({
          len: L, hit: T.some((t) => t > peaks[i - 1] && t < peaks[i]), chance: chanceHit(L, T, a, b),
          swHit: labels[i - 1] && labels[i] ? labels[i - 1].group !== labels[i].group : null, swChance: chanceSwitch(L, lab, a, b),
        });
      }
      // Each takeover inside the window: is a peak detected in the AFTER days that follow it? The chance exchanges the
      // roles: an interval of AFTER days placed anywhere in the window, and the peaks of this method inside it.
      const w = { peaks: peaks.map((p) => iso(p)), labels, intervals, shift: shiftNull(peaks, T, a, b) };
      for (const W of AFTERS) {
        w[`after${W}`] = T.filter((t) => t + W <= b).map((t) => {
          const next = peaks.filter((p) => p > t && p < t + W);
          return { group: group.get(t), hit: next.length > 0, lag: next.length ? next[0] - t : null, chance: chanceHit(W, peaks, a, b) };
        });
      }
      site.ways[way.id] = w;
    }
    sites.push(site);
  }

  // ─── Statistics ────────────────────────────────────────────────────────────
  const r = rng(SEED);
  const grab = (S, id, k) => S.flatMap((q) => q.ways[id][k]);
  const hitOf = (S, id) => excess(grab(S, id, 'intervals'));
  const swOf = (S, id) => excess(grab(S, id, 'intervals').filter((o) => o.swHit != null).map((o) => ({ hit: o.swHit, chance: o.swChance })));
  const afterOf = (W) => (S, id) => excess(grab(S, id, `after${W}`));
  const shiftOf = (S, id) => { // weighted by the intervals each site contributes
    const v = S.map((q) => q.ways[id].shift).filter(Boolean), n = sum(v.map((o) => o.n));
    if (!n) return { n: 0, observed: null, expected: null, excess: null };
    const observed = sum(v.map((o) => o.observed * o.n)) / n, expected = sum(v.map((o) => o.expected * o.n)) / n;
    return { n, observed, expected, excess: observed - expected };
  };
  const STATS = { hit: hitOf, sw: swOf, shift: shiftOf, ...Object.fromEntries(AFTERS.map((W) => [`after${W}`, afterOf(W)])) };
  // Share of the room above chance that the method captured: 0 is chance, 1 is every interval. The plain difference is
  // bounded by 1 - expected, so a method whose intervals are long cannot show a large one.
  const norm = (o) => (o.expected == null || o.expected >= 1 ? null : o.excess / (1 - o.expected));
  // Two levels of uncertainty. Sites within a province share its epidemic and its takeover dates, so the bootstrap
  // over sites states only how precise the pooled estimate would be if they did not. The province is the independent
  // unit: each province gives one value, and those few values carry the inference (t interval, and a sign test for
  // the difference between the two methods).
  const S_DRAWS = Array.from({ length: BOOT }, () => sites.map(() => sites[Math.floor(r() * sites.length)]));
  const ciSite = (f) => ci(S_DRAWS.map(f).filter(Number.isFinite)).map(r4);
  const PROV = Object.entries(Object.groupBy(sites, (q) => q.province)).sort();
  const enough = (k, id) => PROV.filter(([, S]) => STATS[k](S, id).n >= MIN_UNIT);
  const perProv = (k, id) => enough(k, id).map(([, S]) => STATS[k](S, id).excess);
  const clus = (v) => { const c = clusterMean(v); return { n: c.n, mean: r4(c.mean), sd: r4(c.sd), ci: c.ci.map(r4) }; };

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
  // The two methods on the same sites: pooled difference, and the paired difference province by province.
  const compare = Object.fromEntries(Object.entries(STATS).map(([k, f]) => {
    const dif = (S) => f(S, 'reml').excess - f(S, 'loess').excess;
    const both = PROV.filter(([, S]) => f(S, 'reml').n >= MIN_UNIT && f(S, 'loess').n >= MIN_UNIT);
    const d = both.map(([, S]) => dif(S)), e = f(sites, 'reml'), g = f(sites, 'loess');
    return [k, {
      diff: r4(dif(sites)), ciSite: ciSite(dif), byProvince: { ...clus(d), ...signTest(d), provinces: both.map(([p]) => p) },
      normDiff: r4(norm(e) - norm(g)),
    }];
  }));

  // ─── Sensitivity ───────────────────────────────────────────────────────────
  const sens = sensitivity(D, P, sites, provinces);

  // ─── Per province ──────────────────────────────────────────────────────────
  const byProv = used.map((q) => {
    const S = sites.filter((v) => v.province === q.name);
    return {
      name: q.name, sites: S.length, takeovers: q.takeovers.length, window: q.window,
      ways: Object.fromEntries(WAYS.map((w) => [w.id, { waves: sum(S.map((v) => v.ways[w.id].peaks.length)), ...pack(hitOf(S, w.id)), after: pack(afterOf(AFTER)(S, w.id)) }])),
    };
  }).filter((q) => q.sites);

  // ─── Worked example ────────────────────────────────────────────────────────
  // The longest window among sites whose samples are concentrations with no zeros, then the one with the most samples.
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
    ways: Object.fromEntries(WAYS.map((w) => {
      const [m, v, k] = w.spec.split(':'), f = METHODS[m].fit(s.x, s.y, Number(v), Number(k));
      return [w.id, { trend: keep.map((i) => r4(f[s.x[i] - s.x[0]])), waves: ex.ways[w.id].peaks.map((p, i) => ({ date: p, height: r4(f[day(p) - s.x[0]]), label: ex.ways[w.id].labels[i]?.group ?? null })) }];
    })),
  };

  // ─── Output ────────────────────────────────────────────────────────────────
  const res = {
    title: ENTRY.title, ranAt: new Date().toISOString(), dataAsOf: D.snap.generatedAt, snapshot: D.file,
    settings: { minWeek: MIN_WEEK, low: LOW, high: HIGH, minWeeks: MIN_WEEKS, minTakeovers: MIN_TAKE, minWindow: MIN_WINDOW, labelWithin: LABEL_WITHIN, after: AFTER, afters: AFTERS, minUnit: MIN_UNIT, boot: BOOT, seed: SEED },
    source: {
      sequences, unplaced: unplacedN, rows: D.rows.length, weeks: new Set(D.rows.map((q) => q.week)).size,
      from: iso(Math.min(...D.rows.map((q) => q.week))), to: iso(Math.max(...D.rows.map((q) => q.week))),
      groups: [...new Set(D.rows.map((q) => q.group))].filter((g) => g !== OTHER).length,
      otherShare: r4(sum(D.rows.filter((q) => q.group === OTHER).map((q) => q.n)) / (sequences + unplacedN)),
    },
    counts: {
      seriesAll: D.all.length, sitesAll: D.series.length, sites: sites.length, drop,
      provinces: used.length, provincesAll: provinces.length,
      takeovers: sum(used.map((q) => q.takeovers.length)),
      siteTakeovers: sum(sites.map((q) => q.takeovers)),
      windowDays: Math.round(median(sites.map((q) => q.b - q.a))),
      period: [iso(Math.min(...used.map((q) => q.takeovers[0].day))), iso(Math.max(...used.map((q) => q.takeovers.at(-1).day)))],
    },
    provinces, methods, compare, byProvince: byProv, sensitivity: sens, example,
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

// ─── Sensitivity: the same primary statistic under other choices ─────────────
// Each variant rebuilds the takeover dates (and where needed the windows) and recomputes the excess for both methods.
function sensitivity(D, P, sites, provinces) {
  const r = rng(SEED + 1), out = [];
  const run = (name, note, datesOf, winOf, keep) => {
    const rows = [];
    for (const q of sites) {
      if (keep && !keep(q)) continue;
      const T0 = datesOf(q.province), w = winOf ? winOf(q.province) : null;
      const a = w ? Math.max(q.a, w[0]) : q.a, b = w ? Math.min(q.b, w[1]) : q.b;
      if (b - a < MIN_WINDOW) continue;
      const T = T0.filter((t) => t > a && t < b), ways = { province: q.province };
      for (const way of WAYS) {
        const peaks = q.ways[way.id].peaks.map(day).filter((p) => p >= a && p <= b);
        ways[way.id] = [];
        for (let i = 1; i < peaks.length; i++) {
          const L = peaks[i] - peaks[i - 1];
          ways[way.id].push({ hit: T.some((t) => t > peaks[i - 1] && t < peaks[i]), chance: chanceHit(L, T, a, b) });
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
      name, note, sites: rows.length, provinces: G.length,
      reml: pack(of(rows, 'reml')), loess: pack(of(rows, 'loess')),
      diff: r4(dif(rows)), ciSite: ci(samples.map(dif).filter(Number.isFinite)).map(r4),
      byProvince: { ...(({ n, mean: m, sd, ci: c }) => ({ n, mean: r4(m), sd: r4(sd), ci: c.map(r4) }))(clusterMean(d)), ...signTest(d) },
    });
  };
  const base = Object.fromEntries(provinces.filter((q) => q.used).map((q) => [q.name, q]));
  run('Pre-specified rule', 'A group\'s share reaches 50% having been below 25%; the week dated at its midpoint. This is the main analysis.', (p) => base[p].takeovers.map((t) => t.day));
  run('Interpolated crossing', 'The day the share passes 50% on a straight line between the two weeks, instead of the midpoint of the crossing week.', (p) => base[p].takeovers.map((t) => t.fineDay));
  run('Rare below 10%', 'A group counts as having been rare below 10% rather than 25%.', (p) => takeovers(P[p], { low: 0.1, high: 0.5 }).map((t) => t.date));
  run('Takeover at 75%', 'A takeover requires 75% of weekly sequences rather than 50%.', (p) => takeovers(P[p], { low: 0.25, high: 0.75 }).map((t) => t.date));
  run('30 sequences a week', 'Weeks need 30 sequences rather than 10 before their shares are used.', (p) => takeovers(byProvince(D.rows, 30)[p], { low: LOW, high: HIGH }).map((t) => t.date));
  run('Repeated takeovers', 'A group may take over again once its share has fallen below 25%, which adds the rise of the group labelled BA.2 from 2025.', (p) => takeovers(P[p], { low: LOW, high: HIGH, repeat: true }).map((t) => t.date));
  run('Omicron era only', 'Window starts at the BA.1 takeover, when waves followed each other most closely.', (p) => base[p].takeovers.map((t) => t.day), (p) => [base[p].takeovers.find((q) => q.group === 'BA.1')?.day ?? -Infinity, Infinity]);
  run('Before 2024', 'Window ends on 2023-12-31, before sequencing thinned.', (p) => base[p].takeovers.map((t) => t.day), () => [-Infinity, day('2023-12-31')]);
  run('Ontario excluded', 'Ontario contributes most of the sites; this repeats the analysis without it.', (p) => base[p].takeovers.map((t) => t.day), null, (q) => q.province !== 'Ontario');
  run('Ontario only', 'The province with the densest wastewater network and the most sequences.', (p) => base[p].takeovers.map((t) => t.day), null, (q) => q.province === 'Ontario');
  return out;
}

function print(R) {
  console.log(R.counts, R.source);
  console.table(Object.fromEntries(R.provinces.map((q) => [q.name, { weeks: q.weeks, seq: q.sequences, used: q.used, n: q.takeovers.length, window: q.window?.join(' .. '), order: q.ordered }])));
  const show = (o) => `${(100 * o.observed).toFixed(0)} vs ${(100 * o.expected).toFixed(0)} = ${(100 * o.excess).toFixed(1)} site[${o.ciSite.map((v) => (100 * v).toFixed(1))}] prov ${(100 * o.byProvince.mean).toFixed(1)}[${o.byProvince.ci.map((v) => (100 * v).toFixed(1))}] n${o.byProvince.n} norm ${o.norm}`;
  for (const m of R.methods) {
    console.log(`\n${m.id}: ${m.waves} waves, ${m.perSite}/site, median interval ${m.medianInterval} d, lag ${m.lag} d, majority ${m.majority}`);
    for (const k of Object.keys(m)) if (m[k] && m[k].observed !== undefined) console.log(`  ${k.padEnd(8)} ${show(m[k])}`);
    console.log('  by takeover:', m.byTakeover.map((o) => `${o.group} ${(100 * o.hit).toFixed(0)}%/${(100 * o.chance).toFixed(0)}% lag ${o.lag} n${o.n}`).join(' | '));
  }
  console.log('\ncompare (REML - LOESS)');
  for (const [k, c] of Object.entries(R.compare)) console.log(`  ${k.padEnd(8)} ${(100 * c.diff).toFixed(1)} site[${c.ciSite.map((v) => (100 * v).toFixed(1))}] prov ${(100 * c.byProvince.mean).toFixed(1)}[${c.byProvince.ci.map((v) => (100 * v).toFixed(1))}] n${c.byProvince.n} +${c.byProvince.pos}/-${c.byProvince.neg} p=${c.byProvince.p?.toFixed(3)} norm ${c.normDiff}`);
  console.table(Object.fromEntries(R.sensitivity.map((s) => [s.name, { sites: s.sites, reml: r2(100 * s.reml.excess), loess: r2(100 * s.loess.excess), diff: r2(100 * s.diff), site: s.ciSite.map((v) => r2(100 * v)).join(' to '), prov: `${r2(100 * s.byProvince.mean)} [${s.byProvince.ci.map((v) => r2(100 * v)).join(' to ')}] +${s.byProvince.pos}/-${s.byProvince.neg}` }])));
  console.table(Object.fromEntries(R.byProvince.map((q) => [q.name, { sites: q.sites, t: q.takeovers, remlW: q.ways.reml.waves, loessW: q.ways.loess.waves, remlHit: r2(100 * q.ways.reml.excess), loessHit: r2(100 * q.ways.loess.excess) }])));
  console.log('example', R.example.id, R.example.window, Object.fromEntries(Object.entries(R.example.ways).map(([k, v]) => [k, v.waves.length])));
  console.log('labels', JSON.stringify(R.methods.map((m) => [m.id, m.labels])));
}

main();
