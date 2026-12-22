import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRATE, RAID, RUN_SECONDS } from '../src/core/config.ts';
import { advance, haul, ring, startRun, summarize } from '../src/core/run.ts';
import type { GameEvent, Run } from '../src/core/run.ts';

const other = { north: 'south', south: 'north' } as const;
/** Advance through landings, the way the screen does after each replay. */
const go = (run: Run, to: number): GameEvent[] => {
  const all: GameEvent[] = [];
  while (!run.over && run.t < to) all.push(...advance(run, to));
  return all;
};

test('a pull on the crate pays, a clean one pays more, and the chain adds up', () => {
  const run = startRun(1);
  go(run, run.plan.crates[0]!);
  assert.deepEqual(haul(run), [{ type: 'haul', clean: true, points: CRATE.cleanPoints }]);
  go(run, run.plan.crates[1]! + 0.1);
  assert.deepEqual(haul(run), [{ type: 'haul', clean: false, points: CRATE.points + 1 }]);
  assert.equal(run.score, CRATE.cleanPoints + CRATE.points + 1);
});

test('a pull at empty water breaks the chain and jams the crane', () => {
  const run = startRun(1);
  go(run, run.plan.crates[0]!);
  haul(run);
  go(run, run.plan.crates[0]! + 0.3);
  assert.equal(haul(run)[0]!.type, 'slip');
  assert.equal(run.chain, 0);
  assert.deepEqual(haul(run), []);
});

test('the right bell reads the raid; earlier pays more; ringing it twice costs nothing', () => {
  const [early, late] = [0.05, 3].map((wait) => {
    const run = startRun(3);
    const raid = run.plan.threats[0]!;
    go(run, raid.depart + wait);
    const events = ring(run, raid.side);
    assert.equal(events[0]!.type, 'read');
    const score = run.score;
    go(run, run.t + RAID.bellCooldown + 0.01);
    assert.deepEqual(ring(run, raid.side), []);
    assert.equal(run.score, score);
    assert.ok(!go(run, raid.end + 0.1).some((e) => e.type === 'caught'));
    return score;
  });
  assert.ok(early! > late!);
  assert.ok(early! <= RAID.pointsMin + RAID.pointsEarly && late! >= RAID.pointsMin);
});

test('the wrong side, a feint and an empty chart are all false alarms', () => {
  const cases = [
    { at: (r: Run) => r.plan.threats[0]!.depart + 1, side: (r: Run) => other[r.plan.threats[0]!.side], why: 'wrongSide' },
    { at: () => 3, side: () => 'north' as const, why: 'nothing' },
    { at: (r: Run) => r.plan.threats.find((x) => x.kind === 'feint')!.depart + 1, side: (r: Run) => r.plan.threats.find((x) => x.kind === 'feint')!.side, why: 'feint' },
  ];
  for (const { at, side, why } of cases) {
    const run = startRun(3);
    go(run, at(run));
    assert.deepEqual(ring(run, side(run)), [{ type: 'falseAlarm', why }]);
    assert.deepEqual(haul(run), [], 'the crane stands still');
  }
});

test('a false alarm on the wrong side still leaves time for the right bell', () => {
  const run = startRun(3);
  const raid = run.plan.threats[0]!;
  go(run, raid.depart + 1);
  ring(run, other[raid.side]);
  go(run, run.t + RAID.bellCooldown + 0.01);
  assert.equal(ring(run, raid.side)[0]!.type, 'read');
});

test('nobody is thrown out: a player who never touches a key still gets the full run', () => {
  const run = startRun(5);
  const events = go(run, RUN_SECONDS + 1);
  assert.equal(events.filter((e) => e.type === 'caught').length, RAID.raids);
  assert.equal(events.at(-1)!.type, 'over');
  assert.equal(run.t, RUN_SECONDS);
  assert.equal(run.score, 0);
  assert.deepEqual([haul(run), ring(run, 'north'), advance(run, 99)], [[], [], []]);
  const s = summarize(run);
  assert.equal(s.read, 0);
  assert.equal(s.spare, 0);
  assert.match(s.advice, /pier/);
});

test('the clock may tick in any step size', () => {
  const play = (step: number): string => {
    const run = startRun(9);
    const log: string[] = [];
    for (let t = step; !run.over; t += step) while (!run.over && run.t < Math.min(t, RUN_SECONDS)) log.push(...advance(run, t).map((e) => e.type));
    return log.join();
  };
  assert.equal(play(1 / 144), play(0.7));
});
