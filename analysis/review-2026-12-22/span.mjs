// Review of the LOESS span analysis, from its cached per-series results (no refitting).
// Usage: node analysis/review-2026-12-22/span.mjs [raw file] [snapshot file]   (seconds) -> span.json (November, published run)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { oneSe } from '../loess-span/lib.mjs';
import * as D from './data.mjs';

const SPANS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9, 1], WINDOWS = [14, 21, 28, 42, 56, 70, 84, 112, 140, 168, 224, 280, 365];
const [raw = join(import.meta.dirname, '..', 'loess-span', 'raw', '2026-11-15.json.gz'), snap = D.NOV] = process.argv.slice(2);
const S = D.read(snap), R = JSON.parse(gunzipSync(readFileSync(raw)), (k, v) => (v === null && ['mse', 'se', 'msle'].includes(k) ? NaN : v));
const { r2, median, mean } = D, argmin = (a) => a.reduce((b, v, i) => (v < a[b] ? i : b), 0);
const all = S.map((s, i) => ({ s, r: R[i] })).filter(({ s }) => s.kind === 'site');

function look(v) {
  const zones = v.map(({ r }) => oneSe(SPANS.map((sp, j) => ({ value: sp, ...r.cv.loess2[j] })))), share = SPANS.map((sp) => mean(zones.map((z) => (z.inZone.has(sp) ? 1 : 0))));
  // Median error of each setting relative to the series' best setting of the same kind, on the original (mse) and log (msle) scale.
  const rel = (m, G, f) => G.map((_, j) => r2(median(v.map(({ r }) => r.cv[m][j][f] / Math.min(...r.cv[m].map((c) => c[f]).filter((q) => q > 0))))));
  // Share within 1 SE, best span minus the runner-up spans, resampling sites rather than series.
  const best = argmin(share.map((q) => -q)), sites = Object.values(Object.groupBy(v.map(({ s }, i) => ({ id: s.id, i })), (o) => o.id)), r = D.rng(5), picks = SPANS.map(() => 0);
  for (let b = 0; b < 1000; b++) { const k = sites.flatMap(() => sites[Math.floor(r() * sites.length)].map((o) => o.i)), q = SPANS.map((sp) => mean(k.map((i) => (zones[i].inZone.has(sp) ? 1 : 0)))); picks[argmin(q.map((x) => -x))]++; }
  const mse = rel('loess2', SPANS, 'mse'), msle = rel('loess2', SPANS, 'msle'), wm = rel('window2', WINDOWS, 'mse'), wl = rel('window2', WINDOWS, 'msle');
  return { series: v.length, sites: sites.length, recommended: SPANS[best], within1se: Object.fromEntries(SPANS.map((sp, j) => [sp, r2(share[j])])), chosenInResamples: Object.fromEntries(SPANS.map((sp, j) => [sp, picks[j] / 1000]).filter((p) => p[1])),
    lowestError: { span: SPANS[argmin(mse)], spanLog: SPANS[argmin(msle)], window: WINDOWS[argmin(wm)], windowLog: WINDOWS[argmin(wl)] }, errorBySpan: mse, errorBySpanLog: msle };
}
const out = { all: look(all), named: look(all.filter(({ s }) => !D.averaged(s) && !D.blankWater(s))) };
if (process.argv.length < 3) writeFileSync(join(import.meta.dirname, 'span.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify(out));
