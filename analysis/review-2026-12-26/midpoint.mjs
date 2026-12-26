// Is the midpoint of a wave (halfway between half of its rise and half of its fall) a more accurate date than its peak? Epidemics of seasonal.mjs (influenza, RSV) and
// independent.mjs (SARS-CoV-2), noise from the observed series. SD of the date error among detected waves. Usage: node analysis/review-2026-12-26/midpoint.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from '../bayes-panel/make.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { waves, covered, match } from '../wave-characteristics/lib.mjs';
import { find } from '../bayes-panel/setups.mjs';
import { residuals, sample, epidemic, variants, EPIDEMICS } from './independent.mjs';
import { winters, site } from './seasonal.mjs';
import { random, quant } from './own.mjs';

const REPS = 3, NAMES = { 'LOESS 196 d': 'logwin:196:0.003:2', 'REML spline': 'reml:3:0.02:2' }, text = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7), g3 = (v) => Number(v.toPrecision(3)), rows = [];
for (const [i, s] of load().D.sites.entries()) {
  const virus = VIRUS[s.organism]; if (!virus) continue;
  const z = residuals(s), ok = covered(s.x), a = s.x[0], b = s.x.at(-1);
  for (let rep = 0; rep < REPS; rep++) for (const kind of virus === 'SARS-CoV-2' ? Object.keys(EPIDEMICS) : ['']) {
    const p = random(text(s.province + virus + kind) + 7919 * rep), o = random(text(s.id + virus + kind) + 104729 * rep);
    const f = kind ? epidemic(variants(p, 18000, 20900, EPIDEMICS[kind].gap), a, b, o, 0.1, EPIDEMICS[kind].wane).f : site(winters(p, virus === 'Influenza B'), a, b, o);
    const T = waves(f, a, 2).filter((w) => ok(w.peak)), y = sample(s, f, z, random(31 * i + rep + 5)), d = {};
    for (const [m, n] of Object.entries(NAMES)) { const W = find(n, { x: s.x, y }); d[m] = match(T.map((w) => w.peak), W.map((w) => w.peak), 42).map(([j, k]) => [W[k].peak - T[j].peak, W[k].mid - T[j].mid]).filter((v) => v.every(Number.isFinite)); }
    rows.push({ group: kind ? `${virus}, ${kind}` : virus, site: s.id, d });
  }
}
const sd = (v) => { const m = v.reduce((p, q) => p + q, 0) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / v.length); }, out = {};
for (const g of [...new Set(rows.map((r) => r.group)), 'Influenza and RSV']) {
  const R = rows.filter((r) => (g === 'Influenza and RSV' ? !r.group.startsWith('SARS') : r.group === g)), G = Object.values(Object.groupBy(R, (r) => r.site));
  for (const m of Object.keys(NAMES)) {
    const ratio = (T) => { const d = T.flatMap((r) => r.d[m]); return sd(d.map((v) => v[1])) / sd(d.map((v) => v[0])); }, r = random(5), v = Array.from({ length: 1000 }, () => ratio(G.map(() => G[Math.floor(r() * G.length)]).flat())), d = R.flatMap((q) => q.d[m]);
    out[`${g}: ${m}`] = { waves: d.length, 'peak, SD (d)': g3(sd(d.map((q) => q[0]))), 'midpoint, SD (d)': g3(sd(d.map((q) => q[1]))), 'ratio (95% CI)': `${g3(ratio(R))} (${g3(quant(v, 0.025))} to ${g3(quant(v, 0.975))})` };
  }
}
console.table(out);
writeFileSync(join(import.meta.dirname, 'midpoint.json'), `${JSON.stringify(out, null, 1)}\n`);
