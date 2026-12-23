import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, day, set } from './fixtures.mjs';
import { days, progress, resetStore, restore } from '../src/data/store.js';
import { todayKey, addDays } from '../src/lib/dates.js';
import { weeklySets } from '../src/lib/weekly.js';
import { fieldDays, growth } from '../src/ui/field-tab.js';
import { today } from '../src/ui/state.js';

const date = '2026-12-23', next = addDays(date, 1);
test.afterEach(() => { resetStore(); today.value = todayKey(); });

test('먼저 적은 내일 유산소는 새벽 4시에 운동 일수와 주간 밭에 한 번만 반영한다', () => {
  const all = {};
  for (let i = 0; i < 4; i++) {
    const d = addDays(date, -i);
    all[d] = day(d, [['bench', [set(5, 8)]]]);
  }
  all[next] = day(next, [['run', [{ ok: 1, sec: 900 }]]]);
  const original = structuredClone(all);
  today.value = todayKey(new Date(2026, 11, 24, 3, 59));
  restore({ days: all, catalog });
  const week = () => weeklySets(fieldDays.value, catalog, today.value);
  assert.equal(progress.value.workouts, 5); // 전체 백업
  assert.equal(growth.value.workouts, 4);
  assert.equal(growth.value.next.at, 5);
  assert.equal(week().workouts, 4);
  today.value = todayKey(new Date(2026, 11, 24, 4));
  assert.equal(growth.value.workouts, 5);
  assert.equal(growth.value.hurdle.at, 5);
  assert.equal(week().workouts, 5);
  assert.equal(week().total, 4);
  assert.deepEqual(days.value, original);
});

test('다음 날짜의 근력 세트와 신기록을 앞당겨 세지 않는다', () => {
  today.value = date;
  restore({ catalog, days: {
    [date]: day(date, [['bench', [set(5, 5)]]]),
    [next]: day(next, [['bench', [set(10, 5)]]]),
  } });
  const totals = () => [growth.value.sets, growth.value.volume, growth.value.risen, weeklySets(fieldDays.value, catalog, date).total];
  assert.deepEqual(totals(), [1, 25, 0, 1]);
  today.value = next;
  assert.deepEqual(totals(), [2, 75, 1, 2]);
});
