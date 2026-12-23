import test from 'node:test';
import assert from 'node:assert/strict';
import { days, resetStore, saved, status, updateDay } from '../src/data/store.js';
import { addDays } from '../src/lib/dates.js';
import { DEFAULTS } from '../src/lib/defaults.js';
import { GIFT, SINCE, pullKey } from '../src/lib/gacha.js';
import { CardioSheet, ProteinSheet, finishRun, parkRun, resumeRun, run, startRun } from '../src/ui/care.js';
import { tickets } from '../src/ui/draw-tab.js';
import { hush, toast, today, user } from '../src/ui/state.js';

const storage = new Map(), key = 'gorani-log:run', walk = DEFAULTS.find(x => x.name === '걷기');
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
test.before(() => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k),
} }));
test.after(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete globalThis.localStorage;
});
test.beforeEach(() => {
  today.value = SINCE;
  user.value = { uid: 'one' };
  status.value = { ...status.value, ready: true, meta: true };
});
test.afterEach(() => { parkRun(); storage.clear(); hush(); resetStore(); });

test('예전 유산소 타이머는 원래 계정에서만 옮기고 다른 계정의 측정과 분리한다', () => {
  const old = { date: SINCE, ex: walk.id, name: walk.name, who: 'two', from: Date.now() - 300000 };
  storage.set(key, JSON.stringify(old));
  startRun(SINCE, walk);
  const first = run.value;
  assert.equal(first.who, 'one');
  assert.ok(storage.has(key));
  parkRun();
  user.value = { uid: 'two' };
  resumeRun();
  assert.deepEqual(run.value, old);
  assert.equal(storage.has(key), false);
  parkRun(); resumeRun();
  assert.deepEqual(run.value, old);
  finishRun(first, 20);
  assert.equal(days.value[SINCE], undefined);
  finishRun(run.value, 5);
  assert.equal(days.value[SINCE].items[0].sets[0].sec, 300);
  resumeRun();
  assert.equal(run.value, null);
  user.value = { uid: 'one' };
  resumeRun();
  assert.deepEqual(run.value, first);
});

test('새벽 4시 이후에도 진행 중인 측정을 우선 열고 시작한 날짜에 저장한다', () => {
  startRun(SINCE, walk);
  const first = run.value;
  today.value = addDays(SINCE, 1);
  startRun(today.value, walk);
  assert.equal(run.value, first);
  parkRun(); resumeRun();
  assert.deepEqual(CardioSheet({ date: today.value }).props.r, first);
  finishRun(run.value, 12);
  assert.equal(days.value[SINCE].items[0].sets[0].sec, 720);
  assert.equal(days.value[today.value], undefined);
  assert.match(toast.value.text, /뽑기권 1장/);
  startRun(today.value, walk);
  assert.equal(run.value.date, today.value);
});

test('예전 타이머를 옮길 자리가 없으면 원본을 유지하고 다시 열 수 있다', t => {
  const old = { date: SINCE, ex: walk.id, name: walk.name, who: 'one', from: Date.now() - 300000 };
  storage.set(key, JSON.stringify(old));
  t.mock.method(localStorage, 'setItem', () => { throw new Error('저장 공간 없음'); });
  resumeRun();
  assert.ok(storage.has(key));
  parkRun(); resumeRun();
  assert.deepEqual(run.value, old);
  finishRun(run.value, 5);
  assert.equal(storage.has(key), false);
});

function thirdMeal(date) {
  updateDay(date, d => { d.protein = ['egg', 'egg']; });
  const sheet = ProteinSheet({ date });
  const foods = sheet.props.children.find(child => child.props.class === 'foods');
  foods.props.children[0].props.onClick();
  assert.equal(days.value[date].protein.length, 3);
  return sheet.props.foot;
}

test('지급 시작일 전의 단백질은 기록하되 지급 예정이나 수령 알림은 띄우지 않는다', () => {
  const foot = thirdMeal(addDays(SINCE, -1));
  assert.match(foot, /기록만/);
  assert.equal(tickets(), GIFT);
  assert.doesNotMatch(toast.value.text, /받았어요/);
});

test('이미 쓴 뽑기권 때문에 잔액이 늘지 않으면 다시 받았다고 알리지 않는다', () => {
  saved.value = { [pullKey(1, 'aa')]: Array.from({ length: GIFT + 1 }, () => ({ id: 'chef', at: SINCE })) };
  assert.equal(tickets(), 0);
  thirdMeal(SINCE);
  assert.equal(tickets(), 0);
  assert.doesNotMatch(toast.value.text, /받았어요/);
});
