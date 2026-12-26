// Influenza and RSV: does the 196-day LOESS date winter waves better than the dashboard trend and the alternatives, when the epidemics come from a transmission model and the
// noise from the observed series? Usage: node analysis/review-2026-12-26/seasonal.mjs
//
// One epidemic per winter: people move from susceptible to exposed (2 d) to infectious (4 d) to immune. The start is drawn per province and winter (mean 5 November, SD 25 d; influenza B
// 60 d later) and per site (SD 6 d), the initial reproduction number is 1.3-1.8, and one winter in five has a second, separate epidemic 60 to 110 d after the first. Between
// winters the load is 0.5-3% of a typical peak. Noise as in independent.mjs ("residual").
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from '../bayes-panel/make.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { waves, covered } from '../wave-characteristics/lib.mjs';
import { find } from '../bayes-panel/setups.mjs';
import { residuals, sample, judge, SETUPS } from './independent.mjs';
import { random, normal, quant } from './own.mjs';

const REPS = 5, u = (r, a, b) => a + (b - a) * r(), text = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7), sum = (a) => a.reduce((p, q) => p + q, 0), g3 = (v) => Number(v.toPrecision(3));
const IDS = ['loess', 'span', 'span3', 'reml', 'loess112', 'fixed'], NAMES = { ...SETUPS, span3: 'span:0.2::3' }, day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
const SHED = (() => { const k = (8 / 5) ** 2, th = 25 / 8, v = Array.from({ length: 40 }, (_, d) => (d + 0.5) ** (k - 1) * Math.exp(-(d + 0.5) / th)), s = sum(v); return v.map((q) => q / s); })();
function outbreak(re, size) { // daily new infections of one epidemic, largest value = size
  let S = 1, E = 1e-4, I = 1e-4; const v = [];
  for (let d = 0; d < 330; d++) { let n = 0; for (let h = 0; h < 4; h++) { const x = ((re / 4) * S * I) / 4, y = E / 8, z = I / 16; S -= x; E += x - y; I += y - z; n += x; } v.push(n); }
  const m = Math.max(...v); return v.map((q) => (q / m) * size);
}
export const winters = (r, B) => Array.from({ length: 8 }, (_, k) => { const t = day(2019 + k, 11, 5) + (B ? 60 : 0) + 25 * normal(r), w = [{ t, re: u(r, 1.3, 1.8), h: Math.exp(0.6 * normal(r)) }]; if (r() < 0.2) w.push({ t: t + u(r, 60, 110), re: u(r, 1.3, 1.8), h: Math.exp(0.6 * normal(r)) }); return w; }).flat();
export function site(W, a, b, r) {
  const lag = 6 * normal(r), base = u(r, 0.005, 0.03), n = b - a + 1, inc = new Float64Array(n + 40).fill(base);
  for (const w of W) outbreak(w.re * Math.exp(0.04 * normal(r)), w.h * Math.exp(0.3 * normal(r))).forEach((v, d) => { const i = Math.round(w.t + lag) + d - a + 40; if (i >= 0 && i < inc.length) inc[i] += v; });
  return Float64Array.from({ length: n }, (_, i) => { let s = 0; for (let k = 0; k < 40; k++) s += SHED[k] * inc[i + 40 - k]; return s; });
}
if (import.meta.filename === process.argv[1]) {
const L = load(), S = L.D.sites.filter((s) => VIRUS[s.organism] && VIRUS[s.organism] !== 'SARS-CoV-2'), rows = [], real = {};
S.forEach((s, i) => {
  const virus = VIRUS[s.organism], z = residuals(s), ok = covered(s.x), years = (s.x.at(-1) - s.x[0]) / 365.25;
  const o = (real[virus] ??= { years: 0, sim: 0, ...Object.fromEntries(IDS.flatMap((m) => [[m, 0], [`${m}S`, 0]])) }); o.years += years;
  for (const m of IDS) o[m] += find(NAMES[m], s).filter((w) => ok(w.peak)).length;
  for (let rep = 0; rep < REPS; rep++) {
    const f = site(winters(random(text(s.province + virus) + 7919 * rep), virus === 'Influenza B'), s.x[0], s.x.at(-1), random(text(s.id + virus) + 104729 * rep)), y = sample(s, f, z, random(31 * i + rep + 5)), two = waves(f, s.x[0], 2).map((w) => w.peak);
    const t = { x: s.x, truth: two, grey: waves(f, s.x[0], 1.2).map((w) => w.peak).filter((p) => !two.includes(p)) };
    const r = Object.fromEntries(IDS.map((m) => { const w = find(NAMES[m], { x: s.x, y }).map((v) => v.peak).sort((a, b) => a - b); o[`${m}S`] += w.filter(ok).length / REPS; return [m, judge(t, w)]; }));
    rows.push({ virus, site: s.id, r });
  }
});
const err = (R, m) => sum(R.map((o) => o.r[m].cost)) / sum(R.map((o) => o.r[m].n));
const boot = (R, m) => { const G = Object.values(Object.groupBy(R, (o) => o.site)), r = random(5), v = Array.from({ length: 1000 }, () => { const T = G.map(() => G[Math.floor(r() * G.length)]).flat(); return err(T, m) / err(T, 'loess'); }); return `${g3(err(R, m) / err(R, 'loess'))} (${g3(quant(v, 0.025))} to ${g3(quant(v, 0.975))})`; };
const out = {};
for (const virus of ['Influenza A', 'Influenza B', 'RSV', 'all']) {
  const R = rows.filter((o) => virus === 'all' || o.virus === virus);
  out[virus] = Object.fromEntries(IDS.map((m) => { const n = sum(R.map((o) => o.r[m].n)), hit = sum(R.map((o) => o.r[m].hit)), extra = sum(R.map((o) => o.r[m].extra)), q = real[virus]; return [m, { error: g3(err(R, m)), 'ratio to LOESS 196 d (95% CI)': boot(R, m), found: g3(hit / n), 'reported waves that are true': g3(hit / (hit + extra)), 'waves per year, simulated': q ? g3(q[`${m}S`] / q.years) : '', observed: q ? g3(q[m] / q.years) : '' }]; }));
  console.log(virus, R.length, 'series', sum(R.map((o) => o.r.loess.n)), 'waves'); console.table(out[virus]);
}
writeFileSync(join(import.meta.dirname, 'seasonal.json'), `${JSON.stringify(out, null, 1)}\n`);
}
