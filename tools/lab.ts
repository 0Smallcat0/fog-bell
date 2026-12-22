/** Plays simulated people with different eyes and writes docs/lab.json: does the score reward looking? */
import { readFileSync, writeFileSync } from 'node:fs';
import { HABITS, playBot } from '../src/core/bots.ts';
import { labTable } from './labtable.ts';

const runs = Number(process.argv[2] ?? 1000);
const pct = (sorted: number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

const habits = Object.fromEntries(Object.entries(HABITS).map(([name, habit]) => {
  const played = Array.from({ length: runs }, (_, seed) => playBot(seed + 1, habit));
  const scores = played.map((s) => s.score).sort((a, b) => a - b);
  return [name, {
    score: Math.round(avg(scores)), p10: pct(scores, 0.1), p90: pct(scores, 0.9),
    raidsRead: Number((avg(played.map((s) => s.read / s.raids)) * 100).toFixed(1)),
    cratesHauled: Number((avg(played.map((s) => s.hauled / s.crates)) * 100).toFixed(1)),
    falseAlarms: Number(avg(played.map((s) => s.falseAlarms)).toFixed(2)),
  }];
}));
console.table(habits);
if (!process.argv.includes('--dry')) {
  const json = JSON.stringify({ runsPerHabit: runs, habits }, null, 2) + '\n';
  writeFileSync(new URL('../docs/lab.json', import.meta.url), json);
  const readme = new URL('../README.md', import.meta.url);
  const text = readFileSync(readme, 'utf8');
  const head = '| ---: | ---: | ---: |\n';
  const from = text.indexOf(head, text.indexOf('<!-- lab:start -->')) + head.length;
  writeFileSync(readme, text.slice(0, from) + labTable(json) + '\n' + text.slice(text.indexOf('<!-- lab:end -->')));
}
