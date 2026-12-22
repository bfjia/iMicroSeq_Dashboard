// SARS-CoV-2 test bench (rules: PLAN.md): simulated regions whose sites share waves, at the real sites' sampling dates.
// Every site has its own lag, so the bench also shows whether a method that borrows from neighbours erases true lags.
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { rng, gauss, quantile } from '../loess-span/lib.mjs';
import { parseRvd, RVD_FILES, VIRUS } from '../loess-span/peaks.mjs';
import { waves, match, covered, daily } from '../wave-characteristics/lib.mjs';
import { siteNoise, clinicalCurves, curveFor, observe } from '../wave-characteristics/sim.mjs';

const SPAN = join(import.meta.dirname, '..', 'loess-span'), SEED = 20261222, PM = 'Pepper mild mottle virus';
export const SETS = ['C1', 'C2', 'C3'], CORE = 1.5, GREY = 1.2, CUT = 42;

export function load() {
  const file = readdirSync(join(SPAN, 'snapshot')).filter((f) => f.endsWith('.json.gz')).sort().at(-1);
  const snap = JSON.parse(gunzipSync(readFileSync(join(SPAN, 'snapshot', file))));
  const curves = clinicalCurves(RVD_FILES.flatMap((f) => parseRvd(readFileSync(join(SPAN, 'reference', f), 'utf8'))));
  const long = (s) => s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365;
  const all = snap.series.filter((s) => s.kind === 'site' && VIRUS[s.organism] && long(s));
  // The halves of ../wave-characteristics/run.mjs; the tuning half is split again into data (seen by the agents) and gate (not seen).
  const r = rng(SEED), ids = [...new Set(all.map((s) => s.id))].sort();
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const part = new Map(ids.map((id, i) => [id, i >= ids.length >> 1 ? 'test' : i % 2 ? 'gate' : 'data']));
  const one = new Map(); // one SARS-CoV-2 series per site: the longest
  for (const s of all) if (VIRUS[s.organism] === 'SARS-CoV-2' && !(one.get(s.id)?.x.length >= s.x.length)) one.set(s.id, s);
  const pm = new Map(snap.series.filter((s) => s.kind === 'site' && s.organism === PM && s.x.at(-1) - s.x[0] >= 365).map((s) => [s.id, s]));
  return { snap, curves, pm, sites: [...one.values()], part };
}

// Regional waves: 60 to 200 d apart, asymmetric, over a base level that never falls to zero.
function region(a, b, r) {
  const u = (p, q) => p + (q - p) * r(), w = [];
  for (let c = a - u(0, 200); c < b + 100; c += u(60, 200)) w.push({ c, h: Math.exp(0.6 * gauss(r)), up: Math.LN2 / u(7, 28), down: Math.LN2 / u(10, 45) });
  return { w, base: u(0.03, 0.2) };
}
// A site's own version: a lasting lag (SD 5 d), a lag per wave (SD 5 d), height and base level of its own.
// own: share of waves that do not follow the region but fall 45 to 100 d earlier or later (confirm.mjs, shared waves).
function local({ w, base }, lag, r, own) {
  const move = () => (own && r() < own ? (r() < 0.5 ? -1 : 1) * (45 + 55 * r()) : 0);
  const v = w.map((o) => ({ ...o, c: o.c + lag + 5 * gauss(r) + move(), h: o.h * Math.exp(0.3 * gauss(r)) })), b = base * Math.exp(0.3 * gauss(r));
  return (t) => v.reduce((s, { c, h, up, down }) => s + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), b);
}

// All series of one part and set. -> [{ set, region, site, x, y, lag, truth, grey, peers }], peers: indexes of up to 8 other
// sites of the region that overlap by at least 180 days.
export function world(D, part, set, rep, salt, own = 0) {
  const mine = D.sites.filter((s) => D.part.get(s.id) === part), out = [];
  Object.entries(Object.groupBy(mine, (s) => s.province)).sort().forEach(([prov, list], g) => {
    const r = rng(salt + 1e4 * rep + 100 * g + SETS.indexOf(set)), from = out.length;
    const src = set === 'C3' ? list.map((s) => D.pm.get(s.id)).filter(Boolean) : list;
    if (!src.length) return;
    const R = region(Math.min(...src.map((s) => s.x[0])), Math.max(...src.map((s) => s.x.at(-1))), r), c = curveFor(D.curves, list[0]), all = Math.round(60 * r() - 30);
    for (const s of src) {
      const lag = 5 * gauss(r), scale = Math.exp(gauss(r));
      let x = s.x, f, y;
      if (set === 'C2') {
        if (!c) continue;
        const d = Math.round(all + lag + 5 * gauss(r));
        x = s.x.filter((t) => t - d >= c.from && t - d <= c.to);
        if (x.length < 60 || x.at(-1) - x[0] < 365) continue;
        f = (t) => c.at(t - d);
      } else f = local(R, lag, r, own);
      if (set === 'C3') { const m = quantile(s.y, 0.5); y = s.y.map((v, i) => (v / m) * f(x[i])); } else y = observe(x, f, siteNoise(s), r);
      const curve = Float64Array.from(daily(x[0], x.at(-1)), f), ok = covered(x), core = waves(curve, x[0], CORE);
      const grey = waves(curve, x[0], GREY).map((w) => w.peak).filter((p) => !core.some((w) => Math.abs(w.peak - p) < 5));
      const two = waves(curve, x[0], 2).map((w) => w.peak);
      out.push({ set, region: `${prov}|${rep}`, site: s.id, x, y: y.map((v) => v * scale), lag, grey, truth: core.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50, dur: w.dur, ok: ok(w.peak), deep: two.some((p) => Math.abs(p - w.peak) < 5) })) });
    }
    for (let i = from; i < out.length; i++) {
      const s = out[i], over = (o) => Math.min(o.x.at(-1), s.x.at(-1)) - Math.max(o.x[0], s.x[0]);
      s.peers = out.slice(from).map((o, k) => [over(o), from + k]).filter(([d, k]) => k !== i && d >= 180).sort((p, q) => q[0] - p[0]).slice(0, 8).map((p) => p[1]);
    }
  });
  return out;
}

// Timing error of the waves found: as ../wave-characteristics/lib.mjs compare(), but a wave found within 21 d of a shallow true wave (1.2- to
// 1.5-fold) is neither rewarded nor penalized. deep: score only true waves that at least double (the rest become shallow).
export function judge(s, found, deep = false) {
  const ok = covered(s.x), T = deep ? s.truth.filter((w) => w.deep) : s.truth, grey = deep ? [...s.grey, ...s.truth.filter((w) => !w.deep).map((w) => w.peak)] : s.grey;
  const F = [...found].sort((a, b) => a.peak - b.peak), P = match(T.map((w) => w.peak), F.map((w) => w.peak), CUT), mt = new Set(P.map((p) => p[0])), mf = new Set(P.map((p) => p[1]));
  const pairs = P.filter(([i]) => T[i].ok).map(([i, j]) => [T[i], F[j]]), miss = T.filter((w, i) => w.ok && !mt.has(i));
  const extra = F.filter((w, j) => !mf.has(j) && ok(w.peak) && !grey.some((g) => Math.abs(g - w.peak) <= 21)).length;
  return { pairs, miss: miss.length, extra, n: pairs.length + miss.length, cost: pairs.reduce((c, [t, f]) => c + Math.abs(t.peak - f.peak), 0) + (CUT / 2) * (miss.length + extra), deepFound: pairs.filter(([t]) => t.deep).length, deepN: pairs.filter(([t]) => t.deep).length + miss.filter((t) => t.deep).length };
}
export const peersOf = (W, s) => s.peers.map((k) => ({ x: W[k].x, y: W[k].y }));
