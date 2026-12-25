// Wave panel: reads the agents' transcripts and writes answers.json (answers, own functions, commands, rule checks).
// Usage: node analysis/wave-panel/collect.mjs <folder with the agents' .output or .jsonl transcripts>
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS } from './brief.mjs';

const dir = process.argv[2], found = new Map();
export function answerOf(t) { // the last JSON object with an id in a text
  const a = t.lastIndexOf('{"id"'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try { return JSON.parse(t.slice(a, b + 1).replace(/[\r\n]+/g, ' ')); } catch { return null; }
}
for (const f of readdirSync(dir).filter((n) => /\.(output|jsonl)$/.test(n))) {
  const raw = readFileSync(join(dir, f), 'utf8'), id = /You are analyst (A\d{3}) on a statistics panel/.exec(raw.slice(0, 20000))?.[1];
  if (!id) continue;
  const o = { file: f, models: new Set(), commands: [], other: [], answer: null, last: '', error: '', printed: 0, from: null, to: null };
  for (const line of raw.split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.isApiErrorMessage || e.error) o.error = String(e.error || 'api error');
    if (e.timestamp) { o.from ??= e.timestamp; o.to = e.timestamp; }
    const m = e.message;
    // Tool runs are counted from what the tool printed, because agents put several runs into one command.
    if (m?.role === 'user' && Array.isArray(m.content)) for (const c of m.content) if (c.type === 'tool_result') o.printed += (JSON.stringify(c.content).match(/┌|; ratio [\d.-]+, 95% interval|Disagreement between two halves|Setups are written method/g) || []).length;
    if (m?.role !== 'assistant') continue;
    if (m.model) o.models.add(m.model);
    if (m.stop_reason === 'refusal') o.error = 'refusal';
    for (const c of Array.isArray(m.content) ? m.content : [{ type: 'text', text: String(m.content) }]) {
      if (c.type === 'text') { o.last = c.text; o.answer = answerOf(c.text) || o.answer; }
      if (c.type === 'tool_use') {
        const t = c.input?.command;
        if (t != null) o.commands.push(t);
        else { const s = JSON.stringify(c.input); if (s.includes('{\\"id\\"')) { const v = Object.values(c.input).filter((q) => typeof q === 'string').map(answerOf).find(Boolean); o.answer = v || o.answer; } else o.other.push(`${c.name} ${s.slice(0, 200)}`); }
      }
    }
  }
  if (!found.has(id) || (!found.get(id).answer && o.answer)) found.set(id, o);
}
// A command is within the rules if every line that calls something calls only the two scripts.
const within = (c, a) => /wave-panel[\\/](tool|brief)\.mjs/.test(c) && !/parts[\\/]|Get-Content|\bcat\b|\btype\b|README|PLAN\.md|\bgit\b|Get-ChildItem|\bls\b/.test(c) && [...c.matchAll(/tool\.mjs\s+(p\d\d)/g)].every((m) => m[1] === a.part);
const out = AGENTS.map((a) => {
  const o = found.get(a.id);
  if (!o) return { ...a, status: 'not started' };
  const odd = [...o.commands.filter((c) => !within(c, a)), ...o.other], own = o.commands.filter((c) => /custom:/.test(c) && /@'/.test(c)).map((c) => /@'\r?\n([\s\S]*?)\r?\n'@/.exec(c)?.[1]).filter(Boolean);
  return { ...a, status: o.answer ? 'finished' : 'no answer', models: [...o.models].filter((m) => !/synthetic/.test(m)).map((m) => m.replace(/^claude-([a-z]+)-(\d+)-(\d+).*/, (_, a, b, c) => `Claude ${a[0].toUpperCase()}${a.slice(1)} ${b}.${c}`)), runs: o.printed, from: o.from, to: o.to, own: own.at(-1) ?? null, ownAll: own, odd, note: o.answer ? '' : (o.error || o.last.slice(0, 300)), answer: o.answer };
});
writeFileSync(join(import.meta.dirname, 'answers.json'), `${JSON.stringify(out, null, 1)}\n`);
const count = (f) => Object.entries(Object.groupBy(out, f)).map(([k, v]) => `${k}: ${v.length}`).join(', ');
console.log(count((o) => o.status), '|', count((o) => String(o.models)));
for (const o of out) if (o.status === 'no answer' || o.odd?.length) console.log(o.id, o.part, o.group, o.status, o.note, (o.odd || []).map((c) => c.slice(0, 160)));
console.log('runs', out.filter((o) => o.runs).map((o) => o.runs).sort((a, b) => a - b).filter((_, i, a) => i === 0 || i === a.length >> 1 || i === a.length - 1));
const T = out.filter((o) => o.from).flatMap((o) => [[o.from, 1], [o.to, -1]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
let now = 0, most = 0;
for (const [, d] of T) most = Math.max(most, now += d);
console.log('most at once', most, '| over 20 runs', out.filter((o) => o.runs > 20).length, '|', T[0]?.[0], T.at(-1)?.[0]);