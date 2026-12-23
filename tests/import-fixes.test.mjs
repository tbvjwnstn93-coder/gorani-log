import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBundle, mergePlan } from '../src/lib/bundle.js';
import { pullKey } from '../src/lib/gacha.js';
import { catalog, day, set } from './fixtures.mjs';

const date = '2026-12-23', key = pullKey(1, 'aa');
const empty = { days: {}, catalog: {}, settings: {}, routines: {} };
const state = (items = [], protein = ['egg']) => ({ ...empty, days: { [date]: day(date, items, { protein }) } });
const backup = s => JSON.parse(JSON.stringify(makeBackup(s)));

test('정상 기록 사이에 잘못된 뽑기나 단백질이 있으면 가져오기 전에 멈춘다', () => {
  for (const broken of [[null], [{ id: 'fox' }, null], {}, 'chef', [{ id: 1 }]]) {
    const file = backup({ ...state(), settings: { [pullKey(1, '00')]: [{ id: 'chef' }], [key]: broken } });
    assert.throws(() => readBundle(file), /뽑기/);
  }
  assert.throws(() => readBundle(backup(state([], 'egg'))), /단백질/);
});

test('둘러보기 백업은 일반 계정에 넣지 않고 둘러보기에서만 다시 읽는다', () => {
  const pull = { [key]: [{ id: 'fox', at: date }] };
  for (const settings of [{ sample: 3 }, { sample: 3, gift: 43, ...pull }, { sample: 3, gift: -40, ...pull }, { gift: 43, ...pull }]) {
    const file = backup({ ...state(), settings });
    assert.throws(() => readBundle(file), /둘러보기/);
    const back = readBundle(file, { demo: true });
    assert.equal(back.demo, true);
    assert.deepEqual(back.settings, settings);
  }
  const real = { ...state(), settings: { rest: 90, lead: 'fox', ...pull } };
  const restored = mergePlan(empty, readBundle(backup(real)));
  assert.deepEqual(restored.days, real.days);
  assert.deepEqual(restored.settings, real.settings);
});

test('백업은 유산소를 운동일로 남기되 세트 합계는 하루 요약과 일치시킨다', () => {
  const run = ['run', [{ sec: 1200, km: null, ok: 1 }, { km: 2, ok: 1 }]];
  const file = items => readBundle(backup({ ...state(items), catalog }));
  assert.deepEqual(file([run]).report, { days: 1, sets: 0, from: date, to: date });
  const mixed = file([run, ['bench', [set(10, 5), set(10, 3, null, { t: 'warmup' }), { ok: 0 }]]]);
  assert.equal(mixed.report.sets, 1);
  assert.deepEqual(mixed.days[date].items[0].sets, run[1]);
});

test('단백질만 충돌한 날은 건너뛰고, 운동까지 있는 날은 단백질만 보존했다고 표시한다', () => {
  const mine = state(), protein = ['egg', 'shake', 'tofu'];
  const file = items => readBundle(backup(state(items, protein)));
  const skipped = mergePlan(mine, file([]));
  assert.deepEqual(skipped.skipped, [date]);
  assert.deepEqual(skipped.days, {});
  const mixed = mergePlan(mine, file([['bench', [set(10, 5)]]]));
  assert.deepEqual(mixed.keptProtein, [date]);
  assert.deepEqual(mixed.days[date].protein, ['egg']);
  assert.equal(mixed.days[date].items.length, 1);
  const restored = mergePlan(mine, file([]), { overwrite: true });
  assert.deepEqual(restored.days[date].protein, protein);
  assert.deepEqual(restored.skipped, []);
  assert.deepEqual(restored.keptProtein, []);
  assert.deepEqual(mine.days[date].protein, ['egg']);
});
