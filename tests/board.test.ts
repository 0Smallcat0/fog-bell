import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_SIZE, addEntry, listOf, parseBoard, rankOf } from '../src/core/board.ts';
import type { Entry } from '../src/core/board.ts';

const entry = (score: number, crew = false, at = score): Entry => ({ name: 'AAA', score, read: 5, crew, at });

test('solo and crew runs are ranked apart and each list is cut to size', () => {
  let board: Entry[] = [];
  for (let i = 1; i <= 20; i++) board = addEntry(addEntry(board, entry(i * 10)), entry(i * 100, true));
  assert.equal(board.filter((e) => !e.crew).length, BOARD_SIZE);
  assert.equal(board.filter((e) => e.crew).length, BOARD_SIZE);
  assert.equal(rankOf(board, 195, false), 2);
  assert.equal(rankOf(board, 195, true), BOARD_SIZE + 1);
});

test('every seed has its own lists, apart from the normal ones', () => {
  let board: Entry[] = [];
  for (let i = 1; i <= 20; i++) {
    board = addEntry(board, entry(i));
    board = addEntry(board, { ...entry(i * 10), seed: 123 });
    board = addEntry(board, { ...entry(i * 100, true), seed: 123 });
    board = addEntry(board, { ...entry(i * 1000), seed: 456 });
  }
  for (const [crew, seed, best] of [[false, undefined, 20], [false, 123, 200], [true, 123, 2000], [false, 456, 20000], [true, undefined, undefined]] as const) {
    const list = listOf(board, crew, seed);
    assert.equal(list.length, best === undefined ? 0 : BOARD_SIZE, `${crew} ${seed}`);
    assert.equal(list[0]?.score, best);
  }
  assert.equal(rankOf(board, 195, false), 1);
  assert.equal(rankOf(board, 195, false, 123), 2);
  assert.equal(rankOf(board, 195, false, 789), 1);
});

test('boards saved before seeds still load, and a seed survives storage', () => {
  const old = '[{"name":"FOG","score":900,"read":5,"crew":false,"at":1}]';
  assert.deepEqual(listOf(parseBoard(old), false), JSON.parse(old));
  const seeded = { ...entry(5), seed: 123 };
  const bad = [0, -1, 1.5, 2147483648, '123', null].map((seed) => ({ ...entry(5), seed }));
  assert.deepEqual(parseBoard(JSON.stringify([seeded, ...bad])), [seeded]);
});

test('on equal scores the earlier run stays ahead', () => {
  const board = addEntry([entry(100, false, 1)], entry(100, false, 2));
  assert.deepEqual(board.map((e) => e.at), [1, 2]);
  assert.equal(rankOf([entry(100)], 100, false), 2);
});

test('a tie goes where the rank said, even when the machine clock was set back', () => {
  const old = entry(100, false, 2000);
  const late = entry(100, false, 1000);
  assert.equal(addEntry([old], late).indexOf(late) + 1, rankOf([old], 100, false));
});

test('broken storage is an empty board, not a dead booth', () => {
  assert.deepEqual(parseBoard(null), []);
  assert.deepEqual(parseBoard('{oops'), []);
  assert.deepEqual(parseBoard('{"a":1}'), []);
  const good = entry(5);
  assert.deepEqual(parseBoard(JSON.stringify([good, null, { name: '<b>' }, { ...good, score: 'x' }])), [good]);
});
