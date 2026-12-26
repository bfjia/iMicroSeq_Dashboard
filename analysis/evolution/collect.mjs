// Evolution tournament: gathers what every agent handed in, its code, and a check of its commands against the rules.
// Usage: node analysis/evolution/collect.mjs <folder with the agents' .output or .jsonl transcripts>      (writes answers.json)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS } from './brief.mjs';
import { read } from './arena.mjs';

const dir = process.argv[2], found = new Map(), models = (m) => m.replace(/^claude-([a-z]+)-(\d+)-(\d+).*/, (_, a, b, c) => `Claude ${a[0].toUpperCase()}${a.slice(1)} ${b}.${c}`);
// A command is within the rules if, outside its here-strings, it reads no file or folder and calls no other program or agent's tool.
// Helper functions in PowerShell, filters on the tool's output, and the output of the agent's own background commands are allowed.
const within = (c, id) => { const t = c.replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, ' ').replace(/Get-Content\s+\S*[\\/]tasks[\\/]\w+\.output/g, ' '); return [...t.matchAll(/([\w-]+)\.mjs\s+(\S+)/g)].every((m) => /^(tool|brief)$/.test(m[1]) && (m[2] === id || m[2].startsWith('$'))) && !/entries[\\/]|evolution[\\/](arena|rounds)|README|PLAN\.md|\bgit\b|Get-Content|Get-ChildItem|(^|[;|\n]\s*)(cat|ls|gc|gci|dir)\s|node\s+-|Select-String[^|\n]*-Path|ReadAllText|Invoke-WebRequest|\bcurl\b/.test(t); };
for (const f of readdirSync(dir).filter((n) => /\.(output|jsonl)$/.test(n))) {
  const raw = readFileSync(join(dir, f), 'utf8'), id = /You are (T\d{3}) in a tournament of wave-finding programs/.exec(raw.slice(0, 20000))?.[1];
  if (!id) continue;
  const o = found.get(id) ?? { models: new Set(), commands: 0, odd: [], from: null, to: null };
  for (const line of raw.split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.timestamp) { if (!o.from || e.timestamp < o.from) o.from = e.timestamp; if (!o.to || e.timestamp > o.to) o.to = e.timestamp; }
    const m = e.message;
    if (m?.role !== 'assistant' || !Array.isArray(m.content)) continue;
    if (m.model && !/synthetic/.test(m.model)) o.models.add(models(m.model));
    for (const c of m.content) if (c.type === 'tool_use') { const t = c.input?.command; o.commands++; if (t != null ? !within(t, id) : !/Handback|ToolSearch/i.test(c.name)) o.odd.push(t != null ? t.slice(0, 400) : `${c.name} ${JSON.stringify(c.input).slice(0, 200)}`); }
  }
  found.set(id, o);
}
const ev = [...found.values()].flatMap((o) => [[o.from, 1], [o.to, -1]]).filter((v) => v[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
let now = 0, most = 0;
for (const [, d] of ev) most = Math.max(most, now += d);
const out = AGENTS.map((a) => { const o = found.get(a.id), e = read(`entries/${a.id}/final.json`); return { ...a, status: e ? 'submitted' : o ? 'nothing submitted' : 'not started', models: [...(o?.models ?? [])], commands: o?.commands ?? 0, from: o?.from, to: o?.to, most, odd: o?.odd ?? [], attempt: e?.attempt, attempts: e?.attempts, practice: e?.practice, answer: e?.answer, code: e?.code }; });
writeFileSync(join(import.meta.dirname, 'answers.json'), `${JSON.stringify(out, null, 1)}\n`);
const count = (f) => Object.entries(Object.groupBy(out, f)).map(([k, v]) => `${k}: ${v.length}`).join(', ');
console.log(count((o) => o.status), '|', count((o) => String(o.models)), '| most at once', most, '|', ev[0]?.[0], ev.at(-1)?.[0]);
for (const o of out) if (o.odd.length || o.status === 'nothing submitted') console.log(o.id, o.status, o.odd.map((c) => c.slice(0, 200)));
