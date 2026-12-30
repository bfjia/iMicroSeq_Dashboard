// Wave panel: divides the named-site series into 50 parts that share no series, and simulates series with known waves
// for each. Rules: PLAN.md. Output: parts/pNN.json (not committed; seeded, so it repeats exactly).
// Usage: node analysis/wave-panel/make.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { rng } from '../loess-span/lib.mjs';
import { parseRvd, RVD_FILES, VIRUS } from '../loess-span/peaks.mjs';
import { waves, daily } from '../wave-characteristics/lib.mjs';
import { simulate, siteNoise, clinicalCurves, observe } from '../wave-characteristics/sim.mjs';

const HERE = import.meta.dirname, SPAN_DIR = join(HERE, '..', 'loess-span');
export const SNAPSHOT = '2026-12-22.json.gz', SEED = 20261225, SETS = ['S1', 'S2', 'S3'], TRAIN_REPS = 3;
const PM = 'Pepper mild mottle virus', PARTS = { 'Influenza A': 7, 'Influenza B': 7, RSV: 7, 'SARS-CoV-2': 29 };
export const long = (s) => s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365;

export function load() {
  const snap = JSON.parse(gunzipSync(readFileSync(join(SPAN_DIR, 'snapshot', SNAPSHOT))));
  const curves = clinicalCurves(RVD_FILES.flatMap((f) => parseRvd(readFileSync(join(SPAN_DIR, 'reference', f), 'utf8'))));
  const pm = new Map(snap.series.filter((s) => s.kind === 'site' && s.organism === PM && s.x.at(-1) - s.x[0] >= 365).map((s) => [s.id, s]));
  const sites = snap.series.filter((s) => s.kind === 'site' && VIRUS[s.organism] && long(s));
  return { snap, curves, pm, sites };
}

// 50 parts: one virus each, neighbouring sites together (province, city, site), all series of a site in the same part.
export function split(sites) {
  const out = [], name = (s) => `${s.province}|${s.city}|${s.id}`;
  for (const [virus, k] of Object.entries(PARTS)) {
    const S = sites.map((s, i) => ({ s, i })).filter((o) => VIRUS[o.s.organism] === virus).sort((a, b) => (name(a.s) < name(b.s) ? -1 : name(a.s) > name(b.s) ? 1 : a.i - b.i));
    const parts = Array.from({ length: k }, () => []);
    let last = null, at = 0;
    S.forEach((o, n) => { if (o.s.id !== last) at = Math.floor((n * k) / S.length); parts[at].push(o.i); last = o.s.id; });
    parts.forEach((idx) => out.push({ virus, idx }));
  }
  return out;
}

// stream: 0 = given to the agents, 1 = kept back for the evaluation. fold: smallest rise and fall of a true wave (others only in true-waves.mjs).
export function sims(D, i, reps, stream, fold = 2) {
  const s = D.sites[i], C = { curves: D.curves, pmmov: D.pm.get(s.id), noise: siteNoise(s) }, out = [];
  SETS.forEach((set, q) => {
    for (let rep = 0; rep < reps; rep++) {
      const sim = simulate(set, s, C, rng(SEED + 7e6 * stream + 1000 * i + 100 * q + rep));
      if (!sim) break;
      out.push({ set, x: sim.x, y: sim.y, truth: waves(daily(sim.x[0], sim.x.at(-1)).map(sim.truth), sim.x[0], fold) });
    }
  });
  return out;
}
export const noiseOnly = (D, i, stream) => observe(D.sites[i].x, () => 1, siteNoise(D.sites[i]), rng(SEED + 9e7 + 7e6 * stream + i));

if (import.meta.filename === process.argv[1]) {
  const D = load(), P = split(D.sites), r4 = (v) => Number(v.toPrecision(5));
  mkdirSync(join(HERE, 'parts'), { recursive: true });
  P.forEach(({ virus, idx }, p) => {
    const series = idx.map((i) => { const s = D.sites[i], n = siteNoise(s); return { id: s.id, site: s.site, city: s.city, province: s.province, unit: s.unit, x: s.x, y: s.y, noise: n, none: noiseOnly(D, i, 0).map(r4), sims: sims(D, i, TRAIN_REPS, 0).map((o) => ({ ...o, y: o.y.map(r4) })) }; });
    writeFileSync(join(HERE, 'parts', `p${String(p + 1).padStart(2, '0')}.json`), JSON.stringify({ virus, series }));
  });
  const n = P.map((p) => p.idx.length);
  console.log(`${P.length} parts, ${n.reduce((a, b) => a + b)} series (${Math.min(...n)}-${Math.max(...n)} per part)`, new Set(P.flatMap((p) => p.idx)).size);
}
