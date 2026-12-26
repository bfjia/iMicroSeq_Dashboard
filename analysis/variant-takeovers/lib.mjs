// Variant takeovers: pure functions for dating lineage replacements, labelling detected waves and testing whether
// takeovers fall between neighbouring wave peaks more often than chance. No I/O, no randomness except where passed in.
// Day numbers are days since 1970-01-01, as everywhere else in analysis/.
import { quantile } from '../loess-span/lib.mjs';

export { quantile };
export const day = (t) => Date.parse(t) / 864e5;
export const iso = (d) => new Date(Math.round(d) * 864e5).toISOString().slice(0, 10);

// ─── Weekly lineage table ────────────────────────────────────────────────────
// lineage-weekly.csv: province,week_start,lineage_group,sequences,week_total,share. Shares are recomputed from the
// counts (the groups partition the week: the counts sum to week_total). A week is dated at its midpoint, Thursday.
export const WEEK_MID = 3;
export const OTHER = 'Other/unassigned'; // not a lineage: sequences with no group
export const NO_PROVINCE = 'Unspecified';

export function parseWeekly(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const at = Object.fromEntries(head.map((k, i) => [k, i]));
  for (const k of ['province', 'week_start', 'lineage_group', 'sequences', 'week_total']) {
    if (at[k] === undefined) throw new Error(`lineage-weekly.csv has no column ${k}`);
  }
  return lines.slice(1).map((l) => {
    const f = l.split(',');
    return { province: f[at.province], week: day(f[at.week_start]) + WEEK_MID, group: f[at.lineage_group], n: +f[at.sequences], total: +f[at.week_total] };
  });
}

// -> { province: { weeks: [day], total: Map(day -> n), share: Map('group|day' -> share), groups: [group] } }
export function byProvince(rows, minWeek = 10) {
  const out = {};
  for (const r of rows) {
    if (r.province === NO_PROVINCE) continue;
    const P = (out[r.province] ??= { total: new Map(), share: new Map(), groups: new Set(), weeks: [] });
    P.total.set(r.week, r.total);
    if (r.group !== OTHER) P.groups.add(r.group);
    P.share.set(`${r.group}|${r.week}`, r.total > 0 ? r.n / r.total : 0);
  }
  for (const P of Object.values(out)) {
    P.weeks = [...P.total.keys()].filter((w) => P.total.get(w) >= minWeek).sort((a, b) => a - b);
    P.groups = [...P.groups].sort();
    P.at = (g, w) => P.share.get(`${g}|${w}`) ?? 0;
  }
  return out;
}

// ─── Takeovers ───────────────────────────────────────────────────────────────
// A group takes over in the first week its share reaches `high` after a week in which it was below `low`.
// Only weeks with at least `minWeek` sequences count. One takeover per group unless `repeat` is set, in which case the
// group may take over again once its share has fallen below `low` again.
// date: the midpoint of the crossing week. fine: the day the share passes `high` on a straight line between the two weeks.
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

// Group with the largest share in the week nearest to `d` that has enough sequences, within `within` days. Null if none.
export function dominant(P, d, within = 21) {
  let best = null;
  for (const w of P.weeks) { const q = Math.abs(w - d); if (q <= within && (!best || q < best.q)) best = { w, q }; }
  if (!best) return null;
  let top = null;
  for (const g of [...P.groups, OTHER]) { const s = P.at(g, best.w); if (!top || s > top.share) top = { group: g, share: s }; }
  return top && top.share > 0 ? { ...top, week: best.w } : null;
}

// ─── Windows ─────────────────────────────────────────────────────────────────
// Longest run of days in [a, b] on which a peak could be dated (`ok` is covered(x) from wave-characteristics/lib.mjs).
export function longestRun(a, b, ok) {
  let best = null, start = null;
  for (let d = Math.ceil(a); d <= Math.floor(b) + 1; d++) {
    const good = d <= Math.floor(b) && ok(d);
    if (good && start === null) start = d;
    if (!good && start !== null) { if (!best || d - start > best[1] - best[0] + 1) best = [start, d - 1]; start = null; }
  }
  return best;
}

// ─── Chance ──────────────────────────────────────────────────────────────────
// Every placement of an interval of length L inside [a, b], one per day. -> [startDay].
const placements = (L, a, b) => {
  const out = [];
  for (let u = Math.ceil(a); u + L <= b; u++) out.push(u);
  return out;
};
// Probability that an interval of length L placed uniformly in [a, b] holds at least one of the dates in T.
export function chanceHit(L, T, a, b) {
  const U = placements(L, a, b);
  if (!U.length) return null;
  return U.filter((u) => T.some((t) => t > u && t < u + L)).length / U.length;
}
// Probability that the dominant group differs between the two ends of such an interval. `lab(d)` -> group or null;
// placements whose ends are not both labelled are left out, as observed intervals without labels are.
export function chanceSwitch(L, lab, a, b) {
  const U = placements(L, a, b).map((u) => [lab(u), lab(u + L)]).filter(([p, q]) => p && q);
  if (!U.length) return null;
  return U.filter(([p, q]) => p !== q).length / U.length;
}

// Share of neighbouring-peak intervals that hold a takeover when the whole set of peaks is moved by d days and
// wrapped around inside [a, b]: the spacing of the peaks is kept, their position against the takeovers is not.
// -> { observed, expected, shifts } with the expectation over every whole-day shift.
export function shiftNull(peaks, T, a, b) {
  const span = b - a;
  if (peaks.length < 2 || !(span > 0)) return null;
  const share = (P) => {
    const s = [...P].sort((u, v) => u - v);
    let hit = 0;
    for (let i = 1; i < s.length; i++) if (T.some((t) => t > s[i - 1] && t < s[i])) hit++;
    return hit / (s.length - 1);
  };
  const shifts = [];
  for (let d = 0; d < span; d++) shifts.push(share(peaks.map((p) => a + ((p - a + d) % span))));
  return { observed: share(peaks), expected: shifts.reduce((x, y) => x + y, 0) / shifts.length, n: peaks.length - 1 };
}

// ─── Aggregation ─────────────────────────────────────────────────────────────
export const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
export const sum = (a) => a.reduce((p, q) => p + q, 0);
// Observed share, expected share and their difference over a list of { hit, chance }.
export function excess(items) {
  const v = items.filter((o) => o.chance != null);
  if (!v.length) return { n: 0, observed: null, expected: null, excess: null };
  return { n: v.length, observed: mean(v.map((o) => (o.hit ? 1 : 0))), expected: mean(v.map((o) => o.chance)), excess: mean(v.map((o) => (o.hit ? 1 : 0) - o.chance)) };
}
// Percentile interval of a bootstrap sample.
export const ci = (b) => [quantile(b, 0.025), quantile(b, 0.975)];

// Two-sided 97.5th percentile of Student's t, df 1 to 30; beyond that the normal value.
const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131,
  2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
// Mean of a few cluster values with a t interval. Clusters (provinces here) are the unit, so a handful of them gives
// a wide interval; that is the price of sites within a province sharing their epidemic and their takeover dates.
export function clusterMean(values) {
  const v = values.filter(Number.isFinite), n = v.length;
  if (n < 2) return { n, mean: n ? v[0] : null, sd: null, ci: [null, null] };
  const m = mean(v), sd = Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (n - 1)), se = sd / Math.sqrt(n);
  const t = T975[Math.min(n - 2, T975.length - 1)];
  return { n, mean: m, sd, ci: [m - t * se, m + t * se] };
}
// Two-sided sign test on paired cluster differences: exact binomial, ties split.
export function signTest(diffs) {
  const v = diffs.filter(Number.isFinite), pos = v.filter((d) => d > 0).length, neg = v.filter((d) => d < 0).length, n = pos + neg;
  if (!n) return { pos, neg, p: null };
  const c = (a, b) => { let q = 1; for (let i = 0; i < b; i++) q = (q * (a - i)) / (i + 1); return q; };
  let tail = 0;
  for (let k = 0; k <= n; k++) if (Math.min(k, n - k) <= Math.min(pos, neg)) tail += c(n, k);
  return { pos, neg, p: Math.min(1, tail / 2 ** n) };
}
