// Second way to find SARS-CoV-2 wave peaks, on trial beside the spline on the beta page (beta.html): the winner of the
// evolution analysis (finder T148, code in public/analysis/evolution/results.json). Many slightly different curves are
// fitted to the site and to other sites of its province; a day with peaks in enough of them is a wave.
// Same result as the analysis code: test/vote.test.js checks. Not for comparing dates between sites: other sites pull its dates.
import { SPLINE, trendAt, whittaker, peaksOf, covered, quantile } from './waves.js';

export const VOTE_MIN_DATES = 60, VOTE_MIN_DAYS = 365; // shorter series were not tested
const MIN_POSITIVE = 10;
export const VOTE_PEERS = 8; // other sites used, at most...
const PEER_OVERLAP = 180; // ...that share at least this many days with the site

const DAY = 86400000;
const dayNo = (d) => Date.parse(d) / DAY;
const median = (a) => { const s = [...a].sort((p, q) => p - q), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const offset = (y, share) => Math.max(share * quantile(y, 0.95), 1e-9 * Math.max(...y), 1e-12);
const logs = (y, share) => { const c = offset(y, share); return y.map((v) => Math.log(v + c)); };

// Small seeded random number generator (mulberry32): same data, same peaks.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Is the series (rows sorted by date) long enough?
export const canVote = (rows) => rows.length >= VOTE_MIN_DATES && dayNo(rows.at(-1).date) - dayNo(rows[0].date) >= VOTE_MIN_DAYS
  && rows.filter((r) => r.value > 0).length >= MIN_POSITIVE;

// Scheduled build: sites [{ id, province, rows }] -> { id: [ids of the other sites used, longest overlap first] }.
export function votePeers(sites) {
  const S = sites.filter((s) => canVote(s.rows)).map((s) => ({ ...s, a: dayNo(s.rows[0].date), b: dayNo(s.rows.at(-1).date) }));
  return Object.fromEntries(S.map((s) => [s.id, S
    .filter((o) => o.id !== s.id && o.province === s.province)
    .map((o) => [Math.min(o.b, s.b) - Math.max(o.a, s.a), o.id])
    .filter(([d]) => d >= PEER_OVERLAP)
    .sort((p, q) => q[0] - p[0])
    .slice(0, VOTE_PEERS)
    .map(([, id]) => id)]));
}

// ─── Growth model ────────────────────────────────────────────────────────────
// The log viral load rises or falls at a steady rate that changes now and then. -> 100 daily curves that fit the samples.
// Same maths as grow() in analysis/bayes-panel/bayes.mjs with its default settings.
const STEP = 3, H = 0.06; // days per step; log units per level
const KS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], NK = KS.length; // growth rates, levels per step
const RATES = KS.map((k) => Math.exp(-Math.abs(k) / 4)), RATE_SUM = RATES.reduce((a, b) => a + b);
const PRIOR = RATES.map((v) => v / RATE_SUM);

function erfc(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

// The detection limit, if one value is reported often: that value, else 0.
function floorOf(y) {
  const n = new Map();
  for (const v of y) n.set(v, (n.get(v) || 0) + 1);
  let mode = 0, k = 0;
  for (const [v, c] of n) if (c > k) { k = c; mode = v; }
  return k / y.length >= 0.05 && y.filter((v) => v < mode).length / y.length < 0.4 ? mode : 0;
}

function grow(x, y) {
  const floor = floorOf(y), lim = Math.max(floor, Math.min(...y.filter((v) => v > 0)));
  const z = y.map((v) => Math.log(Math.max(v, lim))), low = y.map((v) => v <= floor || v <= 0);
  // Noise: differences between samples up to 8 days apart.
  const d = [];
  for (let i = 1; i < x.length; i++) if (x[i] - x[i - 1] <= 8 && !low[i] && !low[i - 1]) d.push(Math.abs(z[i] - z[i - 1]));
  const noise = Math.min(1.2, Math.max(0.2, d.length < 10 ? 0.6 : median(d) / 0.6745 / Math.SQRT2));
  const base = quantile(z, 0.01) - 1, L = Math.ceil((Math.max(...z) + 0.5 - base) / H) + 1;
  const T = Math.floor((x.at(-1) - x[0]) / STEP) + 2, change = 1 - Math.exp(-STEP / 30);
  const at = Array.from({ length: T }, () => []); // samples of each step, with their weight
  x.forEach((t, i) => {
    const gap = ((x[i + 1] ?? t + 7) - (x[i - 1] ?? t - 7)) / 2;
    at[Math.round((t - x[0]) / STEP)].push([i, Math.min(1, gap / 5)]);
  });
  // Forward pass over level x growth rate, for three noise levels.
  const runs = [0.8, 1.1, 1.5].map((m) => {
    const s = m * noise, A = new Float32Array(T * L * NK), e = new Float64Array(L), tot = new Float64Array(L);
    let ll = 0;
    for (let t = 0; t < T; t++) {
      e.fill(0);
      for (const [i, w] of at[t]) {
        for (let l = 0; l < L; l++) {
          const u = (z[i] - base - l * H) / s;
          e[l] += w * (low[i] ? Math.log(0.97 * 0.5 * erfc(-u / Math.SQRT2) + 0.03) : -2.5 * Math.log(1 + (u * u) / 4) - Math.log(s));
        }
      }
      const top = at[t].length ? e.reduce((a, b) => Math.max(a, b), -Infinity) : 0;
      for (let l = 0; l < L; l++) e[l] = Math.exp(e[l] - top);
      const o = t * L * NK, p = o - L * NK;
      let sum = 0;
      if (!t) {
        for (let l = 0; l < L; l++) for (let k = 0; k < NK; k++) sum += A[o + l * NK + k] = PRIOR[k] * e[l];
      } else {
        for (let l = 0; l < L; l++) { let v = 0; for (let k = 0; k < NK; k++) v += A[p + l * NK + k]; tot[l] = v; }
        for (let k = 0; k < NK; k++) {
          const j = KS[k], a = change * PRIOR[k];
          for (let l = Math.max(0, j); l < Math.min(L, L + j); l++) sum += A[o + l * NK + k] = e[l] * ((1 - change) * A[p + (l - j) * NK + k] + a * tot[l - j]);
        }
      }
      for (let i = o; i < o + L * NK; i++) A[i] /= sum;
      ll += Math.log(sum) + top;
    }
    return { A, ll };
  });
  // Backward: draw curves.
  const best = Math.max(...runs.map((r) => r.ll)), W = runs.map((r) => Math.exp(r.ll - best)), sw = W.reduce((a, b) => a + b);
  const r = rng(1), n = x.at(-1) - x[0] + 1, cond = new Float64Array(NK);
  const pick = (w, tot) => { let u = r() * tot; for (let i = 0; i < w.length; i++) if ((u -= w[i]) <= 0) return i; return w.length - 1; };
  return Array.from({ length: 100 }, () => {
    const { A } = runs[pick(W, sw)], path = new Float64Array(T);
    const c = pick(A.subarray((T - 1) * L * NK), 1);
    let l = Math.floor(c / NK), k = c % NK;
    for (let t = T - 1; t >= 0; t--) {
      path[t] = l;
      if (!t) break;
      l = Math.min(L - 1, Math.max(0, l - KS[k]));
      let s = 0;
      for (let j = 0; j < NK; j++) s += cond[j] = A[(t - 1) * L * NK + l * NK + j] * ((j === k ? 1 - change : 0) + change * PRIOR[k]);
      k = s > 0 ? pick(cond, s) : k;
    }
    return Float64Array.from({ length: n }, (_, i) => {
      const t = Math.floor(i / STEP), f = i / STEP - t;
      return Math.exp(base + H * (path[t] * (1 - f) + path[Math.min(T - 1, t + 1)] * f));
    });
  });
}

// ─── The vote ────────────────────────────────────────────────────────────────

const NEEDED = 1.4; // votes for a wave, of 2.7: refits 1, growth model 1, own + other sites' curve 0.4, spline 0.3

// x: day numbers, ascending; y: values; peers: [{ x, y }] of the other sites -> days of the wave peaks.
export function votePeaks(x, y, peers = []) {
  const first = x[0], last = x.at(-1), n = last - first + 1, nx = x.length;
  const fit = (xs, zs, ws, from, len, lambda) => whittaker(xs.map((t) => t - from), zs, ws, len, lambda).f;
  const peakDays = (f, fold = 2, minHeight = 0.1) => peaksOf(f, fold, minHeight).map((i) => first + i);
  const own = trendAt(x, y, Array.from({ length: n }, (_, i) => first + i), SPLINE);

  // Voter 1: the site's curve, blended with the average curve of the other sites.
  const za = logs(y, 0.5), d = za.slice(1).map((v, i) => Math.abs(v - za[i])), jump = median(d) || 0.5;
  const wa = x.map((t) => {
    const loc = [];
    let c = 0;
    for (let j = 0; j < nx; j++) {
      if (j > 0 && Math.abs(x[j] - t) <= 45) loc.push(d[j - 1]);
      if (Math.abs(x[j] - t) <= 7) c++;
    }
    return jump / (0.5 * (median(loc) || jump) + 0.5 * jump) / Math.sqrt(c);
  });
  const robust = (xs, zs, ws, lambda, from, len) => { // outliers count less
    let w = ws, f;
    for (let round = 0; round < 3; round++) {
      f = fit(xs, zs, w, from, len, lambda);
      w = ws.map((v, i) => { const r = Math.abs((zs[i] - f[xs[i] - from]) / (1.8 * jump)); return v * (r < 1 ? 1 : 1 / r); });
    }
    return f;
  };
  const mix = new Array(n).fill(0);
  for (const lambda of [1000, 3000, 8000]) robust(x, za, wa, lambda, first, n).forEach((v, t) => { mix[t] += v / 3; });
  const half = offset(y, 0.5);
  for (let t = 0; t < n; t++) mix[t] = 0.6 * mix[t] + 0.4 * Math.log(Math.max(0, own[t]) + half);
  if (peers.length) {
    const sum = new Array(n).fill(0), num = new Array(n).fill(0);
    for (const p of peers) {
      const k = p.x.map((_, i) => i).filter((i) => p.x[i] >= first - 30 && p.x[i] <= last + 30);
      if (k.length < 20) continue;
      const px = k.map((i) => p.x[i]), f = robust(px, logs(k.map((i) => p.y[i]), 0.5), px.map(() => 1), 2000, px[0], px.at(-1) - px[0] + 1), m = median(f);
      for (let t = 0; t < n; t++) { const j = first + t - px[0]; if (j >= 0 && j < f.length) { sum[t] += f[j] - m; num[t]++; } }
    }
    const m = median(mix);
    for (let t = 0; t < n; t++) if (num[t]) { const a = (0.5 * num[t]) / (num[t] + 0.5); mix[t] = (1 - a) * mix[t] + a * (m + sum[t] / num[t]); }
  }
  const mixed = peakDays(mix.map(Math.exp), Math.min(2, Math.max(1.2, 1.1 + 0.55 * jump)));

  // Voter 2: 75 refits to the samples of all sites, with the noise flipped at random in blocks of 14 days.
  const off = offset(y, 0.3), z = logs(y, 0.3), mid = median(z), pts = x.map((t, i) => [t, z[i], 1]);
  for (const p of peers) {
    const pz = logs(p.y, 0.3), m = median(pz);
    p.x.forEach((t, i) => { if (t >= first && t <= last) pts.push([t, mid + pz[i] - m, 1.5 / peers.length]); });
  }
  pts.sort((a, b) => a[0] - b[0]);
  const X = pts.map((p) => p[0]), Z = pts.map((p) => p[1]), W = pts.map((p) => p[2]);
  let w = W;
  for (let round = 0; round < 3; round++) {
    const f = fit(X, Z, w, first, n, 2000), r = X.map((t, i) => Z[i] - f[t - first]), s = 1.48 * median(r.map(Math.abs)) + 1e-6;
    w = r.map((v, i) => W[i] * Math.min(1, (1.5 * s) / (Math.abs(v) + 1e-9)));
  }
  const votes = new Float64Array(n), refits = [], r = rng(7);
  const add = (day, a) => { // a vote counts less for days further from its peak, up to 25
    const c = Math.round(day - first);
    for (let e = Math.max(0, c - 25); e <= Math.min(n - 1, c + 25); e++) votes[e] += a * (1 - Math.abs(e - c) / 50);
  };
  for (const lambda of [1500, 4000, 10000]) {
    const g = fit(X, Z, w, first, n, lambda);
    for (let b = 0; b < 25; b++) {
      const sign = {};
      const zb = Z.map((v, i) => { const t = X[i] - first; return g[t] + (sign[Math.floor(t / 14)] ??= r() < 0.5 ? -1 : 1) * (v - g[t]); });
      const f = Array.from(fit(X, zb, w, first, n, lambda), (v) => Math.max(Math.exp(v) - off, off * 0.1));
      for (const p of peakDays(f, 2, 0)) { refits.push(p); add(p, 1 / 75); }
    }
  }

  // Voters 3 and 4: the spline shown on the page, and the growth model.
  const spline = peakDays(own);
  for (const p of spline) add(p, 0.3);
  for (const p of mixed) add(p, 0.4);
  for (const f of grow(x, y)) for (const p of peakDays(f, 2, 0)) add(p, 1 / 100);

  // Waves: the day with most votes first, then the next one over 50 days away, and so on.
  const out = [], used = new Uint8Array(n);
  for (;;) {
    let best = -1, top = NEEDED;
    for (let q = 0; q < n; q++) if (!used[q] && votes[q] > top) { top = votes[q]; best = q; }
    if (best < 0) return out.sort((a, b) => a - b);
    const close = refits.filter((p) => Math.abs(p - first - best) <= 28), find = (list) => list.find((q) => Math.abs(q - first - best) <= 25);
    const s = find(spline), m = find(mixed);
    let day = close.length ? median(close) : first + best;
    if (m !== undefined) day = (day + m + (s ?? day)) / 3;
    else if (s !== undefined) day = (day + s) / 2;
    out.push(day);
    used.fill(1, Math.max(0, best - 50), best + 51);
  }
}

// rows: the site's series sorted by date; peers: rows of each other site -> [{ date, height }], height on the spline.
// Left out, as for the spline: peaks too close to an end of the data or to a gap.
export function voteWaves(rows, peers) {
  if (!canVote(rows)) return [];
  const plain = (s) => ({ x: s.map((r) => dayNo(r.date)), y: s.map((r) => Math.max(0, r.value)) });
  const { x, y } = plain(rows);
  const days = votePeaks(x, y, peers.map(plain)).filter((d) => covered(x, d)).map(Math.round);
  const height = trendAt(x, y, days, SPLINE);
  return days.map((d, i) => ({ date: new Date(d * DAY).toISOString().slice(0, 10), height: height[i] }));
}
