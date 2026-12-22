// The sites divided into tuning and evaluation halves (run.mjs, swarm/confirm.mjs, ../sars-cov-2-waves/world.mjs): those of the
// first snapshot (2026-11-15), in a fixed list. The screened methods were tuned on these halves, so later data keep the division.
// Sites added since then were never used for tuning and count as evaluation sites.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rng } from '../loess-span/lib.mjs';

export function splitSites() { // -> ids in random order: the first half is for tuning
  const r = rng(20261222), ids = JSON.parse(readFileSync(join(import.meta.dirname, 'split.json'), 'utf8'));
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids;
}
