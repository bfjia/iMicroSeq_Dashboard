// Variant takeovers & clinical validation: pure functions for dating Pango clade replacements, labelling detected
// waves, testing alignment against chance and rigid circular shifts, evaluating clinical PCR Ct rebounds (Hay et al.
// 2021) and rule-free genomic turnover (JSD), and cluster-level uncertainty. No I/O, no randomness except passed in.
// Day numbers are days since 1970-01-01, as everywhere else in analysis/.
import { quantile } from '../loess-span/lib.mjs';

export { quantile };
export const day = (t) => Date.parse(t) / 864e5;
export const iso = (d) => new Date(Math.round(d) * 864e5).toISOString().slice(0, 10);

// ─── Weekly clade & clinical tables ──────────────────────────────────────────
// clade-weekly.csv: province,week_start,clade,sequences,baseline_sequences,week_total,baseline_total.
// clinical-weekly.csv: province,week_start,jsd,ct_n,ct_mean,ct_sd,baseline_n (Ct suppressed whenever ct_n < 10).
// Every week is dated at its midpoint, Thursday (week_start + 3).
export const WEEK_MID = 3;
export const OTHER = 'Other/unassigned';
export const NO_PROVINCE = 'Unspecified';

export function parseClades(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const at = Object.fromEntries(head.map((k, i) => [k, i]));
  for (const k of ['province', 'week_start', 'clade', 'sequences', 'baseline_sequences', 'week_total', 'baseline_total']) {
    if (at[k] === undefined) throw new Error(`clade-weekly.csv has no column ${k}`);
  }
  return lines.slice(1).map((l) => {
    const f = l.split(',');
    return {
      province: f[at.province], week: day(f[at.week_start]) + WEEK_MID, group: f[at.clade],
      n: +f[at.sequences], baseN: +f[at.baseline_sequences], total: +f[at.week_total], baseTotal: +f[at.baseline_total],
    };
  });
}

export function parseClinical(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const at = Object.fromEntries(head.map((k, i) => [k, i]));
  for (const k of ['province', 'week_start', 'jsd', 'ct_n', 'ct_mean', 'ct_sd', 'baseline_n']) {
    if (at[k] === undefined) throw new Error(`clinical-weekly.csv has no column ${k}`);
  }
  return lines.slice(1).map((l) => {
    const f = l.split(',');
    return {
      province: f[at.province], week: day(f[at.week_start]) + WEEK_MID,
      jsd: f[at.jsd] === '' ? null : +f[at.jsd],
      ctN: f[at.ct_n] === '' ? 0 : +f[at.ct_n],
      ctMean: f[at.ct_mean] === '' ? null : +f[at.ct_mean],
      ctSd: f[at.ct_sd] === '' ? null : +f[at.ct_sd],
      baselineN: +f[at.baseline_n],
    };
  });
}

// -> { province: { weeks: [day], total: Map(day -> n), share: Map('group|day' -> share), groups: [group], at(g, w) } }
// baseline = true uses only baseline-surveillance (random sampling) sequences.
export function byProvince(rows, minWeek = 10, { baseline = false } = {}) {
  const out = {};
  for (const r of rows) {
    if (r.province === NO_PROVINCE) continue;
    const tot = baseline ? r.baseTotal : r.total;
    const cnt = baseline ? r.baseN : r.n;
    const P = (out[r.province] ??= { total: new Map(), share: new Map(), groups: new Set(), weeks: [] });
    P.total.set(r.week, tot);
    if (r.group !== OTHER && cnt > 0) P.groups.add(r.group);
    if (tot > 0 && cnt > 0) P.share.set(`${r.group}|${r.week}`, cnt / tot);
  }
  for (const P of Object.values(out)) {
    P.weeks = [...P.total.keys()].filter((w) => P.total.get(w) >= minWeek).sort((a, b) => a - b);
    P.groups = [...P.groups].sort();
    P.at = (g, w) => P.share.get(`${g}|${w}`) ?? 0;
  }
  return out;
}

export function clinicalByProvince(rows) {
  const out = {};
  for (const r of rows) {
    if (r.province === NO_PROVINCE) continue;
    (out[r.province] ??= []).push(r);
  }
  for (const arr of Object.values(out)) arr.sort((a, b) => a.week - b.week);
  return out;
}

// ─── Takeovers ───────────────────────────────────────────────────────────────
// A clade takes over in the first week its share reaches `high` after a week in which it was below `low`.
// Only weeks with at least `minWeek` sequences count. One takeover per clade unless `repeat` is set.
export function takeovers(P, { low = 0.25, high = 0.5, repeat = false } = {}) {
  const out = [];
  for (const g of P.groups) {
    let below = false, prev = null, done = false;
    for (const w of P.weeks) {
      const s = P.at(g, w);
      if (below && s >= high && !(done && !repeat)) {
        const [pw, ps] = prev ?? [w, s];
        const t = s > ps ? pw + ((w - pw) * (high - ps)) / (s - ps) : w;
        out.push({ group: g, week: w, date: w, fine: Math.min(w, Math.max(pw, t)), from: ps });
        below = false;
        done = true;
      }
      if (s < low) below = true;
      prev = [w, s];
    }
  }
  return out.sort((a, b) => a.date - b.date || a.group.localeCompare(b.group));
}

// Check whether a province's takeover sequence follows a canonical clade order (Map: clade -> rank).
export function isOrdered(list, rank) {
  let last = -1;
  for (const t of list) {
    const r = rank.get(t.group);
    if (r === undefined) continue;
    if (r < last) return false;
    last = r;
  }
  return true;
}

// Clade with the largest share in the week nearest to `d` that has enough sequences, within `within` days.
export function dominant(P, d, within = 21) {
  let best = null;
  for (const w of P.weeks) { const q = Math.abs(w - d); if (q <= within && (!best || q < best.q)) best = { w, q }; }
  if (!best) return null;
  let top = null;
  for (const g of [...P.groups, OTHER]) { const s = P.at(g, best.w); if (!top || s > top.share) top = { group: g, share: s }; }
  return top && top.share > 0 ? { ...top, week: best.w } : null;
}

// ─── Clinical weekly helpers (Ct rebound, JSD turnover, baseline surge) ──────
// Weighted mean Ct over provincial weeks whose midpoint lies in [lo, hi], requiring at least `minN` Ct values.
export function ctWindow(rows, lo, hi, minN = 15) {
  if (!rows) return null;
  let wSum = 0, nSum = 0;
  for (const r of rows) {
    if (r.week < lo || r.week > hi || r.ctMean == null || !r.ctN) continue;
    wSum += r.ctMean * r.ctN;
    nSum += r.ctN;
  }
  return nSum >= minN ? wSum / nSum : null;
}

// Clinical Ct rebound across a candidate peak day `p`: post-peak [p+7, p+42] minus pre-peak [p-42, p-7].
// Under Hay et al. (2021), growing epidemics have lower Ct (new infections) and declining ones higher Ct -> positive rebound.
export function ctRebound(rows, p, minN = 15) {
  const pre = ctWindow(rows, p - 42, p - 7, minN);
  const post = ctWindow(rows, p + 7, p + 42, minN);
  return pre != null && post != null ? post - pre : null;
}

// Nearest weekly JSD genomic turnover within `within` days of target day `d`.
export function jsdAt(rows, d, within = 14) {
  if (!rows) return null;
  let best = null;
  for (const r of rows) {
    if (r.jsd == null) continue;
    const q = Math.abs(r.week - d);
    if (q <= within && (!best || q < best.q)) best = { v: r.jsd, q };
  }
  return best ? best.v : null;
}

// Local baseline sequencing surge around day `p`: log2(mean baseline seqs in [p-21, p+21] / mean in [p-84, p+84]).
export function seqSurge(rows, p) {
  if (!rows) return null;
  let inS = 0, inN = 0, outS = 0, outN = 0;
  for (const r of rows) {
    const dist = Math.abs(r.week - p);
    if (dist <= 21) { inS += r.baselineN; inN++; }
    if (dist <= 84) { outS += r.baselineN; outN++; }
  }
  if (inN < 3 || outN < 12 || outS < 60 || inS <= 0) return null;
  return Math.log2((inS / inN) / (outS / outN));
}

// ─── Windows & chance ────────────────────────────────────────────────────────
export function longestRun(a, b, ok) {
  let best = null, start = null;
  for (let d = Math.ceil(a); d <= Math.floor(b) + 1; d++) {
    const good = d <= Math.floor(b) && ok(d);
    if (good && start === null) start = d;
    if (!good && start !== null) { if (!best || d - start > best[1] - best[0] + 1) best = [start, d - 1]; start = null; }
  }
  return best;
}

const placements = (L, a, b) => {
  const out = [];
  for (let u = Math.ceil(a); u + L <= b; u++) out.push(u);
  return out;
};
export function chanceHit(L, T, a, b) {
  const U = placements(L, a, b);
  if (!U.length) return null;
  return U.filter((u) => T.some((t) => t > u && t < u + L)).length / U.length;
}
export function chanceSwitch(L, lab, a, b) {
  const U = placements(L, a, b).map((u) => [lab(u), lab(u + L)]).filter(([p, q]) => p && q);
  if (!U.length) return null;
  return U.filter(([p, q]) => p !== q).length / U.length;
}

// Rigid circular shift of the k - 1 observed neighbouring-peak intervals around [a, b). Preserves every interval's
// exact length without fabricating a boundary wrap gap. Pass `T` in [a, b) so a takeover at `a` counts once on wrap.
export function shiftNull(peaks, T, a, b) {
  const span = b - a;
  if (peaks.length < 2 || !(span > 0)) return null;
  const s = [...peaks].sort((u, v) => u - v), n = s.length - 1;
  const hitArc = (u, v) => (u < v ? T.some((t) => t > u && t < v) : T.some((t) => t > u || t < v));
  let obs = 0;
  for (let i = 0; i < n; i++) if (T.some((t) => t > s[i] && t < s[i + 1])) obs++;
  const shifts = [];
  for (let d = 0; d < span; d++) {
    let hit = 0;
    for (let i = 0; i < n; i++) {
      const u = a + ((s[i] - a + d) % span);
      const v = a + ((s[i + 1] - a + d) % span);
      if (hitArc(u, v)) hit++;
    }
    shifts.push(hit / n);
  }
  return { observed: obs / n, expected: shifts.reduce((x, y) => x + y, 0) / shifts.length, shifts, n };
}

// ─── Aggregation & rank correlation ──────────────────────────────────────────
export const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
export const sum = (a) => a.reduce((p, q) => p + q, 0);
export function excess(items) {
  const v = items.filter((o) => o.chance != null);
  if (!v.length) return { n: 0, observed: null, expected: null, excess: null };
  return { n: v.length, observed: mean(v.map((o) => (o.hit ? 1 : 0))), expected: mean(v.map((o) => o.chance)), excess: mean(v.map((o) => (o.hit ? 1 : 0) - o.chance)) };
}
export const ci = (b) => [quantile(b, 0.025), quantile(b, 0.975)];

const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131,
  2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
export function clusterMean(values) {
  const v = values.filter(Number.isFinite), n = v.length;
  if (n < 2) return { n, mean: n ? v[0] : null, sd: null, ci: [null, null] };
  const m = mean(v), sd = Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (n - 1)), se = sd / Math.sqrt(n);
  const t = T975[Math.min(n - 2, T975.length - 1)];
  return { n, mean: m, sd, ci: [m - t * se, m + t * se] };
}
export function signTest(diffs) {
  const v = diffs.filter(Number.isFinite), pos = v.filter((d) => d > 0).length, neg = v.filter((d) => d < 0).length, n = pos + neg;
  if (!n) return { pos, neg, p: null };
  const c = (a, b) => { let q = 1; for (let i = 0; i < b; i++) q = (q * (a - i)) / (i + 1); return q; };
  let tail = 0;
  for (let k = 0; k <= n; k++) if (Math.min(k, n - k) <= Math.min(pos, neg)) tail += c(n, k);
  return { pos, neg, p: Math.min(1, tail / 2 ** n) };
}
export function spearman(a, b) {
  const rank = (arr) => {
    const idx = arr.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
    const r = Array(arr.length);
    for (let i = 0; i < idx.length;) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2;
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const ra = rank(a), rb = rank(b), ma = mean(ra), mb = mean(rb);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : null;
}
