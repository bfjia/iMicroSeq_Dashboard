// Review check: does agreement with clinical peaks exceed what the calendar alone gives? Each published pair (default span) is
// compared with the same series' wastewater peak of another season, moved by whole years. About 1 s; writes clinical.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rng, quantile, median, r2 } from './data.mjs';

const P = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'public', 'analysis', 'loess-span', 'peaks.json')));
const day = (d) => Date.parse(d) / 864e5, mad = (a) => { const m = median(a); return median(a.map((v) => Math.abs(v - m))); };
const year = (s) => Number(s.slice(0, 4)), out = {};
for (const virus of ['Influenza A', 'Influenza B', 'RSV']) {
  const g = Object.values(Object.groupBy(P.pairsAtDefault.filter((p) => p.kind === 'site' && p.virus === virus), (p) => [p.label, p.gene, p.unit].join('|'))).filter((v) => new Set(v.map((p) => p.season)).size > 1);
  const same = (G) => G.flat().map((p) => p.offset);
  const other = (G) => G.flatMap((v) => v.flatMap((p) => v.filter((q) => q.season !== p.season).map((q) => day(q.clinical) + q.offset + 365.25 * (year(p.season) - year(q.season)) - day(p.clinical))));
  const r = rng(5), b = Array.from({ length: 1000 }, () => { const G = g.map(() => g[Math.floor(r() * g.length)]); return mad(same(G)) - mad(other(G)); });
  out[virus] = { series: g.length, pairs: same(g).length, madSameSeason: r2(mad(same(g))), madOtherSeason: r2(mad(other(g))), difference: r2(mad(same(g)) - mad(other(g))), ci: [r2(quantile(b, 0.025)), r2(quantile(b, 0.975))] };
}
console.log(JSON.stringify(out, null, 1));
writeFileSync(join(import.meta.dirname, 'clinical.json'), `${JSON.stringify(out, null, 1)}\n`);