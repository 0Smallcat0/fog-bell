import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Booth, IDLE_SECONDS, PRACTICE_SEED, parseSeed } from '../src/core/booth.ts';
import type { Screen } from '../src/core/booth.ts';
import type { Entry } from '../src/core/board.ts';

const DT = 1 / 60;
const open = (board: Entry[] = [], water?: number): { booth: Booth; saves: (readonly Entry[])[] } => {
  const saves: (readonly Entry[])[] = [];
  let seed = 100;
  return { booth: new Booth({ seed: () => seed++, water, now: () => 1, board, save: (b) => saves.push(b) }), saves };
};
/** Tick until the screen changes to `screen`; `each` is the player. Returns the seconds it took. */
const until = (booth: Booth, screen: Screen, each: () => void = () => {}, limit = 200): number => {
  let t = 0;
  for (; booth.screen !== screen; t += DT) {
    assert.ok(t < limit, `stuck on ${booth.screen}, waiting for ${screen}`);
    booth.tick(DT);
    each();
  }
  return t;
};
const wait = (booth: Booth, seconds: number): void => { for (let t = 0; t < seconds; t += DT) booth.tick(DT); };
/** Hauls on time and rings as soon as a raider is in the fog. */
const goodPlayer = (booth: Booth) => (): void => {
  const { run } = booth;
  if (booth.screen === 'practice' && booth.frozen) {
    if (booth.lesson === 'crate') booth.press('haul');
    if (booth.lesson === 'bow') { booth.press('haul'); booth.press(run.plan.threats[0]!.side); }
    return;
  }
  if (booth.screen !== 'play' && booth.screen !== 'practice') return;
  if (run.t >= (run.plan.crates[run.nextCrate] ?? Infinity) && !run.taken.has(run.nextCrate)) booth.press('haul');
  const threat = run.plan.threats[run.nextThreat];
  if (threat?.kind === 'raid' && run.t > threat.fog && !run.outcomes.has(threat)) booth.press(threat.side);
};

test('one player, start to end: practice, countdown, run, initials, board, next player', () => {
  const { booth, saves } = open();
  wait(booth, 5);
  assert.equal(booth.screen, 'attract');
  booth.press('haul');
  let total = until(booth, 'countdown', goodPlayer(booth));
  assert.equal(booth.run.t, 0, 'practice does not count');
  total += until(booth, 'play');
  total += until(booth, 'results', goodPlayer(booth));
  assert.equal(booth.summary!.read, booth.summary!.raids);
  assert.equal(booth.summary!.falseAlarms, 0);
  assert.equal(booth.rank, 1);
  booth.press('enter');
  assert.equal(booth.screen, 'results', 'a key still down from the run does not skip the result');
  wait(booth, 1);
  booth.press({ letter: 'F' }); booth.press({ letter: 'O' }); booth.press({ letter: 'G' });
  booth.press('enter');
  assert.equal(booth.screen, 'board');
  assert.equal(saves.length, 1);
  assert.equal(saves[0]![0]!.name, 'FOG');
  assert.equal(saves[0]![0]!.crew, false);
  total += until(booth, 'attract');
  assert.ok(total < 180, `a turn took ${total.toFixed(0)} s`);
});

test('the slowest possible run, caught by every raid, still ends within three minutes', () => {
  const { booth } = open();
  booth.press('haul');
  booth.press('enter');
  const total = until(booth, 'results') + until(booth, 'attract');
  assert.ok(total < 150, `${total}`);
  assert.equal(booth.rank, 0, 'zero points take no place on the board');
});

test('practice waits for the right key and ignores the wrong one', () => {
  const { booth } = open();
  booth.press('haul');
  wait(booth, 4);
  assert.deepEqual([booth.lesson, booth.frozen], ['crate', true]);
  booth.press('north');
  assert.equal(booth.frozen, true);
  booth.press('haul');
  assert.equal(booth.run.hauled, 1);
  for (let i = 0; i < 1200 && booth.lesson !== 'bow'; i++) booth.tick(DT);
  const right = booth.run.plan.threats[0]!.side;
  booth.press(right === 'north' ? 'south' : 'north');
  assert.deepEqual([booth.lesson, booth.frozen], ['bow', true]);
  booth.press(right);
  assert.equal(booth.frozen, false);
  assert.equal(booth.run.outcomes.size, 1);
});

test('practice skipped during a pause does not leave the pause to the next player', () => {
  for (const lesson of ['feint', 'back'] as const) {
    const { booth } = open();
    booth.press('haul');
    while (booth.lesson !== lesson) { booth.tick(DT); goodPlayer(booth)(); }
    booth.press('enter');
    until(booth, 'results');
    until(booth, 'attract');
    booth.press('haul');
    wait(booth, 1);
    assert.ok(booth.run.t > 0.9, `after ${lesson} the water stands still at ${booth.run.t}`);
    wait(booth, 2);
    assert.deepEqual([booth.lesson, booth.frozen], ['crate', true], lesson);
  }
});

test('a pull just before the first practice crate does not spoil the lesson', () => {
  for (const early of [0.3, 0.05]) {
    const { booth } = open();
    booth.press('haul');
    while (booth.run.t < booth.run.plan.crates[0]! - early) booth.tick(DT);
    booth.press('haul');
    wait(booth, 1);
    if (booth.frozen) booth.press('haul');
    assert.equal(booth.run.hauled, 1, `pulled ${early} s early: SPACE hauls the crate`);
    assert.equal(booth.run.closedUntil <= booth.run.t, true, `pulled ${early} s early: the crane is not jammed`);
    assert.deepEqual([booth.lesson, booth.frozen], ['rhythm', false]);
  }
});

test('whoever walks away leaves a clean booth behind', () => {
  const { booth, saves } = open();
  booth.press('haul');
  const inPractice = until(booth, 'attract');
  assert.ok(inPractice < IDLE_SECONDS + 5);
  booth.press('haul'); booth.press('enter');
  until(booth, 'results', goodPlayer(booth));
  until(booth, 'attract');
  assert.equal(saves.length, 0, 'no name, no entry');
});

test('a run with the crowd window open is a crew run, and the next one starts fresh', () => {
  const { booth } = open();
  booth.press('haul'); booth.press('enter');
  until(booth, 'play');
  booth.crowdOpen = true; wait(booth, 1); booth.crowdOpen = false;
  until(booth, 'results', goodPlayer(booth));
  assert.equal(booth.crew, true);
  wait(booth, 1); booth.press('enter'); wait(booth, 1);
  booth.press('again');
  until(booth, 'results', goodPlayer(booth));
  assert.equal(booth.crew, false);
});

test('a caught raid stops the clock for the replay and nothing can be pressed meanwhile', () => {
  const { booth } = open();
  booth.press('haul'); booth.press('enter');
  until(booth, 'play');
  while (!booth.replay) booth.tick(DT);
  const t = booth.run.t;
  assert.deepEqual(booth.press('haul'), []);
  assert.deepEqual(booth.press('north'), []);
  wait(booth, 1);
  assert.equal(booth.run.t, t);
  wait(booth, 3);
  assert.equal(booth.replay, null);
  assert.ok(booth.run.t > t);
});

test('only a whole number from 1 to 2147483647 behind #seed= is a seed', () => {
  assert.equal(parseSeed('#seed=1'), 1);
  assert.equal(parseSeed('#seed=123'), 123);
  assert.equal(parseSeed('#seed=2147483647'), 2147483647);
  for (const hash of ['', '#', '#crowd', '#seed=', '#seed=0', '#seed=2147483648', '#seed=-5', '#seed=1.5', '#seed=1e3', '#seed=0x10', '#seed= 7', '#seed=12a', '#seed=1&x=2', '#SEED=1', 'seed=1']) {
    assert.equal(parseSeed(hash), undefined, hash);
  }
});

test('in a tournament every counted run is the same water; demo and practice are not touched', () => {
  const { booth } = open([], 123);
  assert.equal(booth.run.plan.seed, 100, 'the demo');
  until(booth, 'attract', undefined, 1);
  booth.press('haul');
  assert.equal(booth.run.plan.seed, PRACTICE_SEED);
  booth.press('enter');
  assert.equal(booth.run.plan.seed, 123);
  until(booth, 'results', goodPlayer(booth));
  assert.equal(booth.run.plan.seed, 123);
  wait(booth, 1); booth.press('enter'); wait(booth, 1);
  assert.equal(booth.screen, 'board');
  booth.press('again');
  assert.equal(booth.run.plan.seed, 123, 'again');
  until(booth, 'results');
  until(booth, 'attract');
  assert.notEqual(booth.run.plan.seed, 123, 'the demo after a tournament run');
});

test('a tournament run is ranked and saved apart from normal runs', () => {
  const normal: Entry[] = Array.from({ length: 8 }, (_, i) => ({ name: 'OLD', score: 100000 + i, read: 8, crew: false, at: i }));
  const { booth, saves } = open(normal, 123);
  booth.press('haul'); booth.press('enter');
  until(booth, 'results', goodPlayer(booth));
  assert.equal(booth.rank, 1);
  wait(booth, 1); booth.press('enter'); booth.press('enter'); booth.press('enter');
  assert.equal(booth.screen, 'board');
  assert.equal(booth.saved!.seed, 123);
  assert.equal(saves[0]!.length, 9, 'the normal board is kept');
});

test('a normal run is saved without a seed', () => {
  const { booth } = open();
  booth.press('haul'); booth.press('enter');
  until(booth, 'results', goodPlayer(booth));
  wait(booth, 1); booth.press('enter'); booth.press('enter'); booth.press('enter');
  assert.equal('seed' in booth.saved!, false);
});

test('a hundred players in a row', () => {
  const { booth, saves } = open();
  for (let i = 0; i < 100; i++) {
    booth.press('haul'); booth.press('enter');
    until(booth, 'results', i % 3 === 0 ? goodPlayer(booth) : undefined);
    wait(booth, 1);
    booth.press('enter');
    until(booth, 'attract');
  }
  assert.equal(booth.board.length, 8);
  assert.ok(saves.length >= 8 && saves.length <= 34, 'only runs that make the board are saved');
});

test('keeping the SPACE rhythm after the run neither saves AAA nor starts the next practice', () => {
  for (const player of [goodPlayer, () => () => {}]) {
    const { booth, saves } = open();
    booth.press('haul'); booth.press('enter');
    until(booth, 'results', player(booth));
    const ranked = booth.ranked;
    for (let i = 0; i < 3; i++) { wait(booth, 0.8); booth.press('haul'); }
    assert.equal(booth.screen, 'results');
    if (ranked) { for (let i = 0; i < 9; i++) { wait(booth, 0.8); booth.press('haul'); } }
    assert.equal(booth.screen, 'results');
    assert.equal(saves.length, 0);
  }
});

test('ringing at the feint in the practice answers like a false alarm, and the practice goes on', () => {
  const { booth } = open();
  booth.press('haul');
  while (booth.lesson !== 'look') { booth.tick(DT); goodPlayer(booth)(); }
  const events = booth.press(booth.run.plan.threats[1]!.side);
  assert.deepEqual(events, [{ type: 'falseAlarm', why: 'feint' }]);
  until(booth, 'countdown', goodPlayer(booth));
  until(booth, 'play');
  assert.equal(booth.run.falseAlarms, 0, 'nothing of the practice counts');
});
