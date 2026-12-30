// Review, checks on observed series. Usage: node analysis/review-2026-12-22/observed.mjs   (under a minute) -> observed.json
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { seasonDays } from '../loess-span/peaks.mjs';
import { METHODS, covered, match, waves } from '../wave-characteristics/lib.mjs';
import * as D from './data.mjs';

const { r2, mean, median, sum, ci, rng, quantile, SARS } = D;
const out = {}, iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10), key = (s) => [s.kind, s.id, s.organism, s.gene, s.unit].join('|');
const nov = D.read(D.NOV), dec = D.read(D.DEC), all = D.read(D.DEC_ALL);

// 1. The 2,000 cap on SARS-CoV-2 values: how much is dropped, where, and does it move the waves?
{
  const cut = new Map(dec.map((s) => [key(s), s])), S = D.oneSars(all), rows = [];
  for (const s of S) {
    const c = cut.get(key(s)), v = s.reps.flat(), high = v.filter((q) => q > 2000).length / v.length;
    const kept = new Set(c?.x), lost = s.x.filter((d) => !kept.has(d)).length;
    const W = D.inside(s, D.current(s.x, s.y));
    // Share of values dropped within 21 d of a wave peak of the full series, against the rest of the record.
    const near = [0, 0], far = [0, 0];
    s.x.forEach((d, i) => { const g = W.some((w) => Math.abs(w.peak - d) <= 21) ? near : far; g[0] += s.reps[i].filter((q) => q > 2000).length; g[1] += s.reps[i].length; });
    const r = { id: s.id, province: s.province, unit: s.unit, n: v.length, high, lost: lost / s.x.length, usable: !!(c && D.long(c)), near, far };
    if (high > 0 && r.usable) {
      const C = D.inside(c, D.current(c.x, c.y)), P = match(W.map((w) => w.peak), C.map((w) => w.peak), 42);
      Object.assign(r, { full: W.length, capped: C.length, shifts: P.map(([i, j]) => C[j].peak - W[i].peak) });
    }
    rows.push(r);
  }
  const hit = rows.filter((r) => r.high > 0), many = rows.filter((r) => r.high >= 0.05), cmp = (R) => {
    const u = R.filter((r) => r.shifts), sh = u.flatMap((r) => r.shifts), full = sum(u.map((r) => r.full));
    return { series: u.length, wavesFull: full, wavesCapped: sum(u.map((r) => r.capped)), matched: sh.length, lostShare: r2(1 - sh.length / full), extra: sum(u.map((r) => r.capped)) - sh.length, medianShift: median(sh), medianAbs: median(sh.map(Math.abs)), over14: r2(sh.filter((d) => Math.abs(d) > 14).length / sh.length) };
  };
  const by = (f) => Object.fromEntries(Object.entries(Object.groupBy(rows, f)).map(([k, v]) => [k, { sites: v.length, any: v.filter((r) => r.high > 0).length, over5pc: v.filter((r) => r.high >= 0.05).length, valuesDropped: r2(sum(v.map((r) => r.high * r.n)) / sum(v.map((r) => r.n))) }]));
  const rate = (g) => r2(sum(rows.map((r) => r[g][0])) / sum(rows.map((r) => r[g][1])));
  out.cap = { sites: rows.length, any: hit.length, over5pc: many.length, over25pc: rows.filter((r) => r.high >= 0.25).length, unusableAfterCap: rows.filter((r) => !r.usable).length, valuesDropped: r2(sum(rows.map((r) => r.high * r.n)) / sum(rows.map((r) => r.n))), nearPeaks: rate('near'), elsewhere: rate('far'), unit: by((r) => r.unit), province: by((r) => r.province), wavesAnyDropped: cmp(hit), wavesOver5pc: cmp(many) };
}

// 2. Same samples under two site names?
{
  const S = [...D.oneSars(dec), ...D.siteSeries(dec).filter((s) => D.virusOf(s) !== SARS)], pairs = [];
  for (const [v, g] of Object.entries(Object.groupBy(S, D.virusOf))) for (let i = 0; i < g.length; i++) {
    const m = new Map(g[i].x.map((d, k) => [d, g[i].y[k]])), lo = median(g[i].y);
    for (let j = i + 1; j < g.length; j++) {
      let n = 0, same = 0;
      g[j].x.forEach((d, k) => { if (m.has(d) && g[j].y[k] > lo) { n++; if (m.get(d) === g[j].y[k]) same++; } });
      if (n >= 10 && same / n > 0.5) pairs.push([v, g[i].id, g[j].id, n, r2(same / n)]);
    }
  }
  const base = [...D.oneSars(dec), ...D.siteSeries(dec).filter((s) => D.virusOf(s) !== SARS)], P = D.parts(), count = (v) => { const g = base.filter((s) => D.virusOf(s) === v); return { series: g.length, averages: g.filter(D.averaged).length, blankWater: g.filter(D.blankWater).length, building: g.filter((s) => !D.averaged(s) && D.building(s)).length }; };
  // Averages identical to a site (over 95% of values), and those whose copy is in the other half of the tuning/evaluation split.
  const copy = pairs.filter((p) => p[4] > 0.95);
  out.notSites = { byVirus: Object.fromEntries([...D.SEASONAL, SARS].map((v) => [v, count(v)])), pairsSharingValues: pairs.length, copies: copy.length, copiesAcrossHalves: copy.filter((p) => P.get(p[1]) !== P.get(p[2])).length, copyList: copy.map((p) => p.slice(0, 3).join(' | ')) };
}

// 2b. The same treatment plant measured by two programmes: the truth is the same, so the dates should be too.
{
  const S = [...D.oneSars(all), ...D.siteSeries(all).filter((s) => D.virusOf(s) !== SARS)], at = (id, v) => S.find((s) => s.id === id && D.virusOf(s) === v);
  const PLANTS = [['toronto-ashbridges-bay', 'ashbridge-treatment-plant-ashbridge-treatment-plant'], ['toronto-humber', 'humber-wwtp-city-of-toronto-wwtp'], ['toronto-highland-creek', 'highland-creek-treatment-plant-highland-creek-treatment-plant'], ['toronto-north-toronto', 'north-toronto-treatment-plant-north-toronto-treatment-plant'],
    ['calgary-bonnybrook', 'bonnybrook-wwtp'], ['calgary-pine-creek', 'pine-creek-wwtp'], ['calgary-fish-creek', 'fish-creek-wwtp']];
  const real = D.named(D.oneSars(all)), res = {};
  for (const m of ['current', 'aligned']) for (const v of [...D.SEASONAL, SARS]) {
    if (m === 'aligned' && v !== SARS) continue;
    const list = [];
    let a = 0, b = 0;
    for (const [p, q] of PLANTS) {
      const s = at(p, v), t = at(q, v);
      if (!s || !t) continue;
      const okS = D.inside(s, m === 'current' ? D.current(s.x, s.y) : D.aligned(s.x, s.y, D.peers(real.filter((o) => o.id !== q), real.find((o) => o.id === p)))), okT = D.inside(t, m === 'current' ? D.current(t.x, t.y) : D.aligned(t.x, t.y, D.peers(real.filter((o) => o.id !== p), real.find((o) => o.id === q))));
      const cs = covered(s.x), ct = covered(t.x), A = okS.filter((w) => ct(w.peak)), B = okT.filter((w) => cs(w.peak)), P = match(A.map((w) => w.peak), B.map((w) => w.peak), 42);
      a += A.length; b += B.length;
      P.forEach(([i, j]) => list.push([p, iso(A[i].peak), iso(B[j].peak), B[j].peak - A[i].peak]));
    }
    res[`${m} ${v}`] = { waves: [a, b], matched: list.length, medianAbs: median(list.map((l) => Math.abs(l[3]))), sdOne: r2(Math.sqrt(mean(list.map((l) => l[3] ** 2)) / 2)), list };
  }
  // The aligned spline gives both programmes the same neighbours, which alone makes their dates agree. So: disjoint halves of up to 16
  // neighbours for the two, and, as the comparison, two different plants of the city with disjoint neighbours.
  {
    const T = PLANTS.slice(0, 4).map(([p, q]) => [real.find((s) => s.id === p), real.find((s) => s.id === q)]), twins = new Set(T.flat()), over = (a, b) => Math.min(a.x.at(-1), b.x.at(-1)) - Math.max(a.x[0], b.x[0]);
    const near = real.filter((o) => o.province === 'Ontario' && !twins.has(o)).sort((a, b) => over(b, T[0][1]) - over(a, T[0][1]) || (a.id < b.id ? -1 : 1)).slice(0, 16), sets = [near.filter((_, i) => i % 2 === 0), near.filter((_, i) => i % 2)];
    const W = T.map((pair) => pair.map((s, k) => D.inside(s, D.aligned(s.x, s.y, sets[k])).map((w) => w.peak))), same = [], other = [];
    let n = 0;
    T.forEach(([s], i) => T.forEach(([, t], j) => { const cs = covered(s.x), ct = covered(t.x), A = W[i][0].filter(ct), B = W[j][1].filter(cs), d = match(A, B, 42).map(([a, b]) => B[b] - A[a]); (i === j ? same : other).push(...d); if (i === j) n += Math.max(A.length, B.length); }));
    const sum1 = (d) => ({ matched: d.length, medianAbs: median(d.map(Math.abs)), sdOne: r2(Math.sqrt(mean(d.map((v) => v * v)) / 2)) });
    res.alignedDisjoint = { samePlant: { waves: n, ...sum1(same) }, differentPlants: sum1(other) };
  }
  out.twoLabs = res;
}

// 3. Is timing a lasting property of a site? A lasting site property can only explain the part that repeats.
// Deviation of a site's date from the others (same virus, season and, for "province", province), then the correlation of
// one site's deviations between seasons and between viruses. p: site names shuffled within each group.
{
  const seasons = ['2022-23', '2023-24', '2024-25', '2025-26'], pts = [];
  for (const s of D.named(D.siteSeries(dec)).filter((q) => D.virusOf(q) !== SARS)) {
    const W = D.inside(s, D.current(s.x, s.y));
    for (const q of seasons) {
      const [a, b] = seasonDays(q), v = W.filter((w) => w.peak >= a && w.peak <= b);
      if (v.length) pts.push({ site: s.id, province: s.province, virus: D.virusOf(s), q, d: v.reduce((m, w) => (w.height > m.height ? w : m)).peak });
    }
  }
  const sars = [], S = D.named(D.oneSars(all)), W = new Map(S.map((s) => [s, D.inside(s, D.current(s.x, s.y)).map((w) => w.peak)]));
  for (const s of S) for (const p of W.get(s)) {
    const n = D.peers(S, s).map((o) => W.get(o).filter((d) => Math.abs(d - p) <= 42).sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0]).filter((d) => d != null);
    if (n.length >= 2) sars.push({ site: s.id, virus: SARS, q: iso(p), e: p - median(n) });
  }
  // Correlation over all pairs of one site's deviations that `use` admits.
  const icc = (rows, use) => {
    let xy = 0, xx = 0, n = 0;
    for (const v of Object.values(Object.groupBy(rows, (r) => r.site))) for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (use(v[i], v[j])) { xy += v[i].e * v[j].e; xx += (v[i].e ** 2 + v[j].e ** 2) / 2; n++; }
    return { r: xy / xx, n };
  };
  const centre = (g) => { const rows = []; for (const v of Object.values(Object.groupBy(pts, g))) if (v.length >= 5) { const m = median(v.map((p) => p.d)); for (const p of v) rows.push({ ...p, g: g(p), e: Math.max(-42, Math.min(42, p.d - m)) }); } return rows; };
  const test = (rows, use, shuffle) => {
    const e = icc(rows, use), r = rng(7), sites = Object.values(Object.groupBy(rows, (p) => p.site));
    const boots = Array.from({ length: 1000 }, () => icc(sites.flatMap((_, k) => sites[Math.floor(r() * sites.length)].map((p) => ({ ...p, site: k }))), use).r);
    let more = 0;
    if (shuffle) for (let k = 0; k < 1000; k++) {
      const q = Object.values(Object.groupBy(rows, (p) => p.g)).flatMap((v) => { const es = v.map((p) => p.e); for (let i = es.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [es[i], es[j]] = [es[j], es[i]]; } return v.map((p, i) => ({ ...p, e: es[i] })); });
      if (icc(q, use).r >= e.r) more++;
    }
    return { r: r2(e.r), ci: ci(boots.filter(Number.isFinite)), pairs: e.n, sites: sites.length, values: rows.length, ...(shuffle && { p: (more + 1) / 1001 }) };
  };
  const season = (a, b) => a.virus === b.virus && a.q !== b.q, virus = (a, b) => a.virus !== b.virus && a.q === b.q, both = (a, b) => a.virus !== b.virus && a.q !== b.q;
  out.trait = {};
  for (const [name, g] of [['country', (p) => `${p.virus}|${p.q}`], ['province', (p) => `${p.virus}|${p.q}|${p.province}`]]) {
    const rows = centre(g);
    out.trait[name] = { sameVirusOtherSeason: test(rows, season, true), otherVirusSameSeason: test(rows, virus, true), otherVirusOtherSeason: test(rows, both, true) };
  }
  out.trait.sars = { otherWave: test(sars, () => true, false) };
  // Sites needed to detect a correlation of 0.3 with a factor of the site (80% power), with one season and with three averaged.
  const over3 = (r) => 3 * r / (1 + 2 * r);
  for (const c of ['country', 'province']) { const e = out.trait[c].sameVirusOtherSeason; e.sitesOneSeason = [e.r, ...e.ci].map((r) => D.sitesNeeded(r)); e.sitesThreeSeasons = [e.r, ...e.ci].map((r) => D.sitesNeeded(over3(r))); }
}

// 4. Five more weeks of data: do the waves dated in November keep their dates?
{
  const D2 = new Map(dec.map((s) => [key(s), s])), res = {};
  for (const [v, g] of Object.entries(Object.groupBy(D.named(D.siteSeries(nov)), D.virusOf))) {
    const a = { waves: 0, gone: 0, shifts: [], recent: 0, recentGone: 0, recentShifts: [], fresh: 0 };
    for (const s of g) {
      const t = D2.get(key(s));
      if (!t || t.x.at(-1) - s.x.at(-1) < 21) continue;
      const A = D.inside(s, D.current(s.x, s.y)), B = D.inside(t, D.current(t.x, t.y)), P = match(A.map((w) => w.peak), B.map((w) => w.peak), 42), m = new Map(P);
      A.forEach((w, i) => { const late = s.x.at(-1) - w.peak < 98; a.waves++; if (late) a.recent++; if (!m.has(i)) { a.gone++; if (late) a.recentGone++; } else { const d = B[m.get(i)].peak - w.peak; a.shifts.push(Math.abs(d)); if (late) a.recentShifts.push(Math.abs(d)); } });
      a.fresh += B.filter((w) => w.peak > s.x.at(-1) - 28).length;
    }
    res[v] = { waves: a.waves, gone: a.gone, moved7: a.shifts.filter((d) => d > 7).length, recent: a.recent, recentGone: a.recentGone, recentMedianShift: median(a.recentShifts), recentP90: r2(quantile(a.recentShifts, 0.9)), newWaves: a.fresh };
  }
  out.update = res;
}

// 4b. The rule "at least 10% of the curve's maximum" depends on the whole record. Waves lost to that rule alone, and curves whose
// maximum lies at an end of the record, where the fit is least certain.
{
  const res = {};
  for (const [v, g] of Object.entries(Object.groupBy(D.named(D.siteSeries(all)), D.virusOf))) {
    let edge = 0, lost = 0, kept = 0;
    for (const s of g) {
      const f = METHODS.logwin.fit(s.x, s.y, 196, 0.003), top = f.indexOf(Math.max(...f));
      if (top < 7 || top > f.length - 8) edge++;
      const n = D.inside(s, waves(f, s.x[0], 2, 0.1)).length;
      kept += n; lost += D.inside(s, waves(f, s.x[0], 2, 0)).length - n;
    }
    res[v] = { series: g.length, maximumAtEnd: edge, waves: kept, belowTenPercent: lost };
  }
  out.heightRule = res;
}

// 5. Is noise shared between neighbours? Correlation of changes in log concentration over <= 8 d on the same dates.
{
  const steps = (s) => { const m = new Map(); for (let i = 1; i < s.x.length; i++) if (s.x[i] - s.x[i - 1] <= 8 && s.y[i] > 0 && s.y[i - 1] > 0) m.set(`${s.x[i - 1]}|${s.x[i]}`, Math.max(-2, Math.min(2, Math.log(s.y[i] / s.y[i - 1])))); return m; };
  const run = (S) => {
    const M = new Map(S.map((s) => [s, steps(s)])), v = [];
    S.forEach((s) => D.peers(S, s).forEach((o) => { const p = [...M.get(s)].filter(([k]) => M.get(o).has(k)).map(([k, a]) => [a, M.get(o).get(k)]); if (p.length >= 30) { const a = mean(p.map((q) => q[0])), b = mean(p.map((q) => q[1])); v.push(sum(p.map((q) => (q[0] - a) * (q[1] - b))) / Math.sqrt(sum(p.map((q) => (q[0] - a) ** 2)) * sum(p.map((q) => (q[1] - b) ** 2)))); } }));
    return { pairs: v.length, median: r2(median(v)), p75: r2(quantile(v, 0.75)), p90: r2(quantile(v, 0.9)) };
  };
  const pm = new Map();
  for (const s of dec.filter((q) => q.kind === 'site' && q.organism === D.PM && D.long(q) && !D.averaged(q))) if (!(pm.get(s.id)?.x.length >= s.x.length)) pm.set(s.id, s);
  out.sharedNoise = { sars: run(D.named(D.oneSars(dec))), pmmov: run([...pm.values()]) };
}
writeFileSync(join(import.meta.dirname, 'observed.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify(out, null, 1).replace(/\n\s{4,}/g, ' '));
