import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { labTable } from '../tools/labtable.ts';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the README shows the numbers the lab wrote', () => {
  assert.ok(read('README.md').includes(labTable(read('docs/lab.json'))), 'run: npm run lab');
});

test('looking pays in the published numbers, and doing without does not', () => {
  const { habits } = JSON.parse(read('docs/lab.json')) as { habits: Record<string, { score: number }> };
  const score = (name: string): number => habits[name]!.score;
  assert.ok(score('neverLooks') < score('every8s'));
  assert.ok(score('every8s') < score('every4s'));
  assert.ok(score('every4s') < score('every2s'));
  assert.ok(score('onlyChart') < score('every2s'));
  assert.ok(score('masher') < score('neverLooks') && score('bellSpammer') < score('neverLooks'));
  assert.ok(score('every4sWithCrew') > score('every4s'));
});
