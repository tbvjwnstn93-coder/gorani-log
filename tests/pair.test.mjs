import test from 'node:test';
import assert from 'node:assert/strict';
import { GOAL, PAIR_MAX, doneDays, goalOf, newClaims, pairCount, pairWeek } from '../src/lib/pair.js';
import { GIFT, readGame, ticketsOf } from '../src/lib/gacha.js';

// 2026-12-20은 일요일
const board = (mine, theirs, goal) => ({ members: ['A', 'B'], goal, news: Object.fromEntries([...mine.map(d => [`${d}_done_A`, { uid: 'A', kind: 'done', date: d }]), ...theirs.map(d => [`${d}_done_B`, { uid: 'B', kind: 'done', date: d }]), ['x', { uid: 'B', kind: 'cheer', date: '2026-12-21' }]]) });
const d = n => `2026-12-${n}`, all = () => true;
const claim = (b, settings = {}, today = d(31)) => newClaims({ done: doneDays(b, 'A'), goal: goalOf(b), today, settings });

test('같은 날 둘 다 운동하면 한 장, 한 주에 두 번까지', () => {
  assert.deepEqual(claim(board([d(21)], [d(22)])), {});
  assert.deepEqual(claim(board([d(21)], [d(21)])), { 'pair_d_2026-12-21': 1 });
  assert.equal(Object.keys(claim(board([d(21), d(22), d(23)], [d(21), d(22), d(23)]))).length, PAIR_MAX);
  assert.deepEqual(claim(board([d(27)], [d(27)])), { 'pair_d_2026-12-27': 1 }, '일요일부터 새 주');
  assert.deepEqual(claim(board([d(24)], [d(24)]), {}, d(23)), {}, '내일 것은 아직 주지 않는다');
});

test('둘이 합쳐 목표를 채우면 한 장이고, 다시 봐도 또 주지 않는다', () => {
  const mine = [20, 21, 22, 23, 24].map(d), theirs = [20, 22, 25].map(d);
  assert.equal(claim(board(mine, theirs))['pair_w_2026-12-20'], undefined, '8번');
  const b = board(mine, [...theirs, d(26)]), got = claim(b);
  assert.equal(pairWeek(doneDays(b, 'A'), GOAL, d(23)).full, true); assert.equal(got['pair_w_2026-12-20'], 1); assert.equal(Object.keys(got).length, 3);
  assert.deepEqual(claim(b, got), {});
  assert.equal(claim(board(mine, theirs, 8))['pair_w_2026-12-20'], 1, '목표를 줄이면 8번에도 채운다');
  assert.equal(goalOf({ goal: 99 }), 12); assert.equal(goalOf({ goal: 'x' }), GOAL);
  assert.deepEqual(['me', 'them', 'me'], pairWeek(doneDays(b, 'A'), GOAL, d(20)).slots.slice(0, 3));
});

test('늦게 도착한 소식이 있어도 한 주 두 장을 넘지 않고, 내 기록을 지우면 빠진다', () => {
  const had = claim(board([22, 23].map(d), [22, 23].map(d)));
  assert.deepEqual(claim(board([21, 22, 23].map(d), [21, 22, 23].map(d)), had), {});
  const extra = { ...had, 'pair_d_2026-12-21': 1, 'pair_w_2026-12-20': 1, 'pair_d_2026-12-30': 1, pair_x: 1, 'pair_d_2026-12-29': 5 };
  assert.equal(pairCount(extra, all, d(28)), 3, '두 기기가 따로 받아 셋이 돼도 두 장으로 센다'); assert.equal(pairCount(had, x => x !== d(22), d(28)), 1); assert.equal(pairCount(undefined, all, d(28)), 0);
});

test('함께 받은 뽑기권이 남은 장수에 더해지고 뽑기 기록은 멀쩡하다', () => {
  const day = date => ({ date, items: [{ k: 'a', ex: 'x', sets: [{ w: 1, r: 1, ok: 1 }] }] }), settings = { acornOpeningWeek: 1, 'pair_d_2026-12-24': 1, 'pair_w_2026-12-20': 1 };
  const game = readGame(settings); assert.equal(game.damaged, undefined);
  assert.equal(ticketsOf({ [d(24)]: day(d(24)) }, game, undefined, d(25)), GIFT + 2); assert.equal(ticketsOf({}, game, undefined, d(25)), GIFT + 1);
  assert.equal(readGame({}).pair, undefined);
});
