// Bayesian models of one viral load series. Each returns random draws of the true curve that are consistent with the
// samples; waves, their probability and the interval of their dates are read from the draws. Pure functions, no I/O.
import { rng, gauss, quantile, median } from '../loess-span/lib.mjs';
import { daily, offset, diffSd, whittaker, draw, waves } from '../wave-characteristics/lib.mjs';
import { floorShare } from '../wave-characteristics/sim.mjs';

// ─── Growth model ────────────────────────────────────────────────────────────
// Prior: the log viral load rises or falls at a constant rate that changes now and then (on average every `days` days).
// Hidden states: level (steps of H) x growth rate (KS x H per DT days), so the posterior is exact on that grid.
export const DT = 3, H = 0.06, KS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], NK = KS.length;
const PRIOR = (() => { const p = KS.map((k) => Math.exp(-Math.abs(k) / 4)), s = p.reduce((a, b) => a + b); return p.map((v) => v / s); })();
const erfc = (x) => { const z = Math.abs(x), t = 1 / (1 + 0.5 * z), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; };

// opt: days, sigma (multiples of the noise SD tried, weighted by their likelihood), corr (samples closer than this many
// days share their weight, because their errors are related), draws, seed, slopes + weight (what neighbours showed:
// share of each growth rate per step from day `from`, and how much of the prior it replaces).
export function grow(x, y, { days = 30, sigma = [0.8, 1.1, 1.5], corr = 5, draws = 100, seed = 1, slopes = null, weight = 0 } = {}) {
  const pos = y.filter((v) => v > 0), low = Math.min(...pos), { floor } = floorShare(y), lim = Math.max(floor, low);
  const z = y.map((v) => Math.log(Math.max(v, lim))), cens = y.map((v) => v <= floor || v <= 0);
  const s0 = Math.min(1.2, Math.max(0.2, diffSd(x, z, (i) => !cens[i]) ?? 0.6));
  const top = Math.max(...z) + 0.5, base = quantile(z, 0.01) - 1, L = Math.ceil((top - base) / H) + 1, T = Math.floor((x.at(-1) - x[0]) / DT) + 2, q = 1 - Math.exp(-DT / days);
  // samples of each step; weight of a sample = share of `corr` days it stands for
  const at = Array.from({ length: T }, () => []);
  x.forEach((t, i) => { const g = ((x[i + 1] ?? t + 7) - (x[i - 1] ?? t - 7)) / 2; at[Math.round((t - x[0]) / DT)].push([i, Math.min(1, g / corr)]); });
  const pri = Array.from({ length: T }, (_, t) => { const k = slopes ? t + Math.round((x[0] - slopes.from) / DT) : -1, n = slopes?.p[k]; return n && weight ? PRIOR.map((p, j) => (1 - weight) * p + weight * n[j]) : PRIOR; });
  const runs = sigma.map((m) => {
    const s = m * s0, A = new Float32Array(T * L * NK), e = new Float64Array(L), tot = new Float64Array(L);
    let ll = 0;
    for (let t = 0; t < T; t++) {
      e.fill(0);
      for (const [i, w] of at[t]) for (let l = 0; l < L; l++) {
        const u = (z[i] - base - l * H) / s;
        e[l] += w * (cens[i] ? Math.log(0.97 * 0.5 * erfc(-u / Math.SQRT2) + 0.03) : -2.5 * Math.log(1 + (u * u) / 4) - Math.log(s));
      }
      let mx = -Infinity;
      if (at[t].length) { for (const v of e) if (v > mx) mx = v; } else mx = 0;
      for (let l = 0; l < L; l++) e[l] = Math.exp(e[l] - mx);
      const o = t * L * NK, p = o - L * NK;
      let sum = 0;
      if (!t) for (let l = 0; l < L; l++) for (let k = 0; k < NK; k++) sum += A[o + l * NK + k] = PRIOR[k] * e[l];
      else {
        for (let l = 0; l < L; l++) { let v = 0; for (let k = 0; k < NK; k++) v += A[p + l * NK + k]; tot[l] = v; }
        for (let k = 0; k < NK; k++) { const j = KS[k], a = q * pri[t][k]; for (let l = Math.max(0, j); l < Math.min(L, L + j); l++) sum += A[o + l * NK + k] = e[l] * ((1 - q) * A[p + (l - j) * NK + k] + a * tot[l - j]); }
      }
      for (let i = o; i < o + L * NK; i++) A[i] /= sum;
      ll += Math.log(sum) + mx;
    }
    return { A, ll };
  });
  const best = Math.max(...runs.map((r) => r.ll)), W = runs.map((r) => Math.exp(r.ll - best)), sw = W.reduce((a, b) => a + b), r = rng(seed), n = x.at(-1) - x[0] + 1, out = [], rate = Array.from({ length: T }, () => new Float32Array(NK));
  const pick = (w, tot) => { let u = r() * tot; for (let i = 0; i < w.length; i++) if ((u -= w[i]) <= 0) return i; return w.length - 1; }, cond = new Float64Array(NK);
  for (let d = 0; d < draws; d++) {
    const { A } = runs[pick(W, sw)], path = new Float64Array(T);
    let c = pick(A.subarray((T - 1) * L * NK), 1), l = Math.floor(c / NK), k = c % NK;
    for (let t = T - 1; t >= 0; t--) {
      path[t] = l; rate[t][k] += 1 / draws;
      if (!t) break;
      l = Math.min(L - 1, Math.max(0, l - KS[k]));
      let s = 0;
      for (let j = 0; j < NK; j++) s += cond[j] = A[(t - 1) * L * NK + l * NK + j] * ((j === k ? 1 - q : 0) + q * pri[t][k]);
      k = s > 0 ? pick(cond, s) : k;
    }
    out.push(Float64Array.from({ length: n }, (_, i) => { const t = Math.floor(i / DT), f = i / DT - t; return Math.exp(base + H * (path[t] * (1 - f) + path[Math.min(T - 1, t + 1)] * f)); }));
  }
  return { x0: x[0], draws: out, slopes: { from: x[0], p: rate }, ll: best + Math.log(sw / W.length) };
}

// Mean share of each growth rate over neighbours, aligned to the steps of a site that starts on day `from`.
export function pool(list, from, T) {
  return { from, p: Array.from({ length: T }, (_, t) => {
    const v = list.map((s) => s.p[t + Math.round((from - s.from) / DT)]).filter(Boolean);
    return v.length >= 2 ? KS.map((_, k) => v.reduce((a, b) => a + b[k], 0) / v.length) : null;
  }) };
}

// ─── Bayesian spline ─────────────────────────────────────────────────────────
// The penalized spline with its penalty averaged over the posterior instead of fixed at one estimate (REML).
// Prior of log10 penalty: normal, mean `centre`, SD 0.5.
export function spline(x, y, { centre = 3.5, spread = 0.5, c = 0.02, draws = 100, seed = 1 } = {}) {
  const k = offset(y, c), z = y.map((v) => Math.log(v + k)), x0 = x[0], m = x.at(-1) - x0 + 1, r = rng(seed), g = () => gauss(r), G = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  let w = z.map(() => 1), F;
  for (let i = 0; i < 3; i++) {
    F = G.map((l) => { const f = whittaker(x, z, w, x0, m, 10 ** l); return { f, lp: -f.reml / 2 - (l - centre) ** 2 / (2 * spread ** 2) }; });
    const b = F.reduce((a, o) => (o.lp > a.lp ? o : a)).f;
    if (i < 2) w = z.map((v, j) => 5 / (4 + (v - b.f[x[j] - x0]) ** 2 / b.s2));
  }
  const best = Math.max(...F.map((o) => o.lp)), W = F.map((o) => Math.exp(o.lp - best)), sw = W.reduce((a, b) => a + b);
  return { x0, draws: Array.from({ length: draws }, () => { let u = r() * sw, i = 0; while (i < W.length - 1 && (u -= W[i]) > 0) i++; return draw(F[i].f, g).map((v) => Math.max(0, Math.exp(Math.min(v, 700)) - k)); }) };
}

// ─── From draws to waves ─────────────────────────────────────────────────────
// Every draw has its own waves. Dates on which many draws have a peak are waves: taken greedily, most probable first.
// near: peaks within this many days are the same wave. -> [{ peak, p, lo, hi, on50, off50, mid, dur, height }], by date.
export const peaksOf = (post, fold = 2) => post.draws.map((f) => waves(f, post.x0, fold));
export function agree(W, prob = 0.5, near = 21) {
  const all = W.flatMap((w, d) => w.map((o) => ({ ...o, d }))).sort((a, b) => a.peak - b.peak), left = W.map(() => new Set()), out = [], N = W.length;
  all.forEach((o, i) => left[o.d].add(i));
  for (;;) {
    const live = all.map((_, i) => i).filter((i) => left[all[i].d].has(i));
    if (!live.length) break;
    let best = 0, from = 0, to = 0; // window of 2 x near days that holds a peak of the most draws
    const n = new Int32Array(N);
    for (let a = 0, b = 0, c = 0; b < live.length; b++) {
      if (!n[all[live[b]].d]++) c++;
      while (all[live[b]].peak - all[live[a]].peak > 2 * near) if (!--n[all[live[a++]].d]) c--;
      if (c > best) { best = c; from = a; to = b; }
    }
    if (best < prob * N || best < 2) break;
    const mid = median(live.slice(from, to + 1).map((i) => all[i].peak)), use = new Map();
    for (const i of live.slice(from, to + 1)) { const o = all[i], u = use.get(o.d); if (u == null || Math.abs(o.peak - mid) < Math.abs(all[u].peak - mid)) use.set(o.d, i); }
    const S = [...use.values()].map((i) => all[i]), q = (k, v = 0.5) => quantile(S.map((o) => o[k]), v);
    for (const i of live.slice(from, to + 1)) left[all[i].d].delete(i);
    out.push({ peak: q('peak'), p: S.length / N, lo: q('peak', 0.05), hi: q('peak', 0.95), on50: q('on50'), off50: q('off50'), mid: q('mid'), dur: q('dur'), height: q('height') });
  }
  return out.sort((a, b) => a.peak - b.peak);
}
export const curve = (post) => { const n = post.draws[0].length; return Float64Array.from({ length: n }, (_, i) => median(post.draws.map((d) => d[i]))); };
export { daily };
