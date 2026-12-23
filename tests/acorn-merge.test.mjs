import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, mergePlan, readBundle } from '../src/lib/bundle.js';
import { drawTickets, readGame, SINCE } from '../src/lib/gacha.js';
import { day, set } from './fixtures.mjs';

// 같은 번호의 결과가 서로 다른 두 백업. 한쪽은 교환하기 전이고 다른 쪽은 이미 교환했다.
const draws = last => Object.fromEntries(Array.from({ length: 11 }, (_, i) => [
  'acorn_t_' + String(i + 1).padStart(9, '0') + '_' + SINCE,
  [{ at: SINCE, ...(i === 0 ? { id: 'chef' } : { nuts: i === 10 ? last : 3 }) }],
]));
const short = draws(1), full = draws(3);
const exchanged = { ...full, ...drawTickets(readGame(full), 'exchange', 'test', SINCE).patch };
const state = settings => ({ days: { [SINCE]: day(SINCE, [['row', [set(1, 1)]]]) }, catalog: {}, routines: {}, settings });
const file = settings => readBundle(makeBackup(state(settings)));

test('따로는 정상인 기록을 합쳐 도토리가 모자라면 운동과 뽑기 모두 저장 전에 멈춘다', () => {
  for (const [mine, incoming, overwrite] of [[short, exchanged, false], [exchanged, short, true]]) {
    const current = state(mine), before = structuredClone(current);
    const plan = mergePlan(current, file(incoming), { overwrite });
    assert.match(plan.error, /도토리/);
    assert.equal(plan.settings, undefined);
    assert.equal(plan.days, undefined);
    assert.deepEqual(current, before);
  }
});

test('설정을 확인한 뒤에만 교환을 합치고 중복 가져오기와 확인 중 변경을 구분한다', () => {
  const backup = file(exchanged), current = state(full);
  assert.match(mergePlan(current, backup, { settingsReady: false }).error, /기록/);
  const plan = mergePlan(current, backup);
  assert.equal(Object.keys(plan.settings).length, 1);
  assert.deepEqual(readGame({ ...full, ...plan.settings }), readGame(exchanged));
  assert.deepEqual(mergePlan(state(exchanged), backup).settings, {});
  current.settings = short;
  assert.match(mergePlan(current, backup).error, /도토리/);
  assert.deepEqual(mergePlan(current, backup, { overwrite: true }).settings, exchanged);
  assert.deepEqual(mergePlan(current, file({ rest: 90 }), { settingsReady: false }).settings, { rest: 90 });
});
