import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_SIZE, addEntry, parseBoard, rankOf } from '../src/core/board.ts';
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

test('on equal scores the earlier run stays ahead', () => {
  const board = addEntry([entry(100, false, 1)], entry(100, false, 2));
  assert.deepEqual(board.map((e) => e.at), [1, 2]);
  assert.equal(rankOf([entry(100)], 100, false), 2);
});

test('broken storage is an empty board, not a dead booth', () => {
  assert.deepEqual(parseBoard(null), []);
  assert.deepEqual(parseBoard('{oops'), []);
  assert.deepEqual(parseBoard('{"a":1}'), []);
  const good = entry(5);
  assert.deepEqual(parseBoard(JSON.stringify([good, null, { name: '<b>' }, { ...good, score: 'x' }])), [good]);
});
