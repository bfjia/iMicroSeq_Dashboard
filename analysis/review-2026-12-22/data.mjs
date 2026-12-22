// Review of the three analyses: input shared by the checks. Snapshots are named, never "the newest", and nothing under
// public/analysis/ is written.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { rng, gauss, quantile, median } from '../loess-span/lib.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { METHODS, waves, covered } from '../wave-characteristics/lib.mjs';
import { fit as alignedFit } from '../sars-cov-2-waves/survivors/m59.mjs';

const HERE = import.meta.dirname;
export const NOV = join(HERE, '..', 'loess-span', 'snapshot', '2026-11-15.json.gz');
export const DEC = join(HERE, 'snapshot', '2026-12-22.json.gz'); // as the dashboard builds it
export const DEC_ALL = join(HERE, 'snapshot', '2026-12-22-no-cap.json.gz'); // same records, SARS-CoV-2 values above 2,000 kept
export const SARS = 'SARS-CoV-2', PM = 'Pepper mild mottle virus', SEASONAL = ['Influenza A', 'Influenza B', 'RSV'];

export const read = (f) => JSON.parse(gunzipSync(readFileSync(f))).series;
export const long = (s) => s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365;
export const virusOf = (s) => VIRUS[s.organism];
export const siteSeries = (S) => S.filter((s) => s.kind === 'site' && virusOf(s) && long(s));
// Series named after a sampling site. Left out: series without a site name, which are city or province averages, and a laboratory blank.
export const averaged = (s) => s.site === '(blank)', blankWater = (s) => /ultrapure/i.test(s.site);
export const named = (S) => S.filter((s) => !averaged(s) && !blankWater(s));
// One building or group of buildings rather than a community.
export const building = (s) => /university|college|residence|retirement|housing|LTC|shelter|correctional|hospital|vulnerable|carleton/i.test(s.site);
export const oneSars = (S) => { // one SARS-CoV-2 series per site: the longest (as world.mjs)
  const m = new Map();
  for (const s of siteSeries(S)) if (virusOf(s) === SARS && !(m.get(s.id)?.x.length >= s.x.length)) m.set(s.id, s);
  return [...m.values()];
};
// Site halves of the published analyses, from the November series.
export function parts() {
  const r = rng(20261222), ids = [...new Set(siteSeries(read(NOV)).map((s) => s.id))].sort();
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return new Map(ids.map((id, i) => [id, i >= ids.length >> 1 ? 'test' : 'tune']));
}
const over = (a, b) => Math.min(a.x.at(-1), b.x.at(-1)) - Math.max(a.x[0], b.x[0]);
export const peers = (S, s) => S.filter((o) => o !== s && o.province === s.province && over(o, s) >= 180).sort((a, b) => over(b, s) - over(a, s)).slice(0, 8);

// The two recommended methods.
export const current = (x, y) => waves(METHODS.logwin.fit(x, y, 196, 0.003), x[0], 2);
export const aligned = (x, y, p) => waves(alignedFit(x, y, p), x[0], 1.75);
export const inside = (s, W) => { const ok = covered(s.x); return W.filter((w) => ok(w.peak)); };

export const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => sum(a) / a.length;
export const sd = (a) => { const m = mean(a); return Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / (a.length - 1)); };
export const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
export const ci = (b) => [r2(quantile(b, 0.025)), r2(quantile(b, 0.975))];
export { rng, gauss, quantile, median };
// Sites needed to detect a correlation r (80% power, two-sided 5%) when the timing measure has reliability lam (as wave-characteristics/run.mjs).
export const sitesNeeded = (lam, r = 0.3) => Math.ceil(3 + ((1.96 + 0.8416) / Math.atanh(r * Math.sqrt(lam))) ** 2);
