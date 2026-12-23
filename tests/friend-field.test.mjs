import test from 'node:test';
import assert from 'node:assert/strict';
import { kv } from '../src/data/kv.js';
import { convertBuddy } from '../src/lib/buddy-import.js';
import { todayKey } from '../src/lib/dates.js';
import { wantedNews } from '../src/lib/friend.js';
import { STAND, VISIT, spotsFor, visitingSpots, visitSpot } from '../src/lib/spots.js';
import { isTraining } from '../src/lib/workout.js';
import { closeStage } from '../src/ui/field-tab.js';
import { W } from '../src/ui/friend-words.js';
import { finishedAt, markFinished, today, user } from '../src/ui/state.js';

const now = new Date(2026, 11, 23, 10).getTime(), date = todayKey(new Date(now));
const day = { items: [{ ex: 'a', sets: [{ ok: 1, r: 5, at: now - 120000 }] }] };
const storage = new Map(), original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
test.before(() => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v),
} }));
test.beforeEach(t => {
  storage.clear();
  t.mock.method(Date, 'now', () => now);
  today.value = date;
});
test.after(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete globalThis.localStorage;
});

test('둘러보기 뒤에도 내 완료 시각으로 재시작하고 예전 공용 칸은 주인만 읽는다', async () => {
  storage.set('gorani-log:done', JSON.stringify({ who: 'old', at: now - 100 }));
  user.value = { uid: 'one' };
  assert.equal(finishedAt(), 0);
  markFinished();
  user.value = { uid: 'demo' };
  assert.equal(finishedAt(), 0);
  markFinished();
  const reboot = await import('../src/ui/state.js?restart');
  reboot.user.value = { uid: 'old' };
  assert.equal(reboot.finishedAt(), now - 100);
  reboot.user.value = { uid: 'one' };
  assert.equal(reboot.finishedAt(), now);
  assert.equal(isTraining(day, now, reboot.finishedAt()), false);
});

test('완료 시각을 저장하지 못해도 내 소식만 보내고 다른 계정은 계속 운동한다', t => {
  user.value = { uid: 'full' };
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota'); });
  markFinished();
  assert.equal(W.overItems(day, date, false, now).length, 1);
  t.mock.method(localStorage, 'getItem', () => { throw new Error('blocked'); });
  user.value = { uid: 'other' };
  assert.equal(isTraining(day, now, finishedAt()), true);
  assert.deepEqual(W.overItems(day, date, false, now), []);
});

test('시각 없이 가져온 운동은 오늘 직접 끝내야 오늘 소식이 된다', () => {
  user.value = { uid: 'import' };
  storage.set('gorani-log:done', JSON.stringify({ who: 'import', at: now - 86400e3 }));
  const { days, catalog } = convertBuddy({ format: 'junsu-training-v1', workouts: [
    { date, exercises: [{ name: '바벨 스쿼트', sets: [{ weight: 5, reps: 8 }] }] },
  ] });
  const news = () => wantedNews({ days, catalog, uid: 'import', since: date, today: date, overItems: (...args) => W.overItems(...args, now) });
  assert.deepEqual(news(), {});
  markFinished();
  assert.deepEqual(news()[`${date}_done_import`].parts, ['하체']);
  assert.equal(days[date].items[0].sets[0].at, undefined);
});

test('마지막 세트로부터 정확히 세 시간이 지나면 재시작과 소식이 같은 시각에 바뀐다', () => {
  user.value = { uid: 'later' };
  const end = day.items[0].sets[0].at + 3 * 3600e3;
  assert.deepEqual(W.overItems(day, date, false, end - 1), []);
  assert.equal(isTraining(day, end), false);
  assert.deepEqual(W.overItems(day, date, false, end), day.items);
});

test('방문객을 피할 때와 드래그할 때 먼저 서 있던 라니와 겹치지 않고 원래 자리를 지킨다', () => {
  const home = spotsFor(['x', 'y', 'z', 'a', 'b'], { y: [2.35, 3.8], a: [0.45, 3.85] });
  const before = structuredClone(home), obstacle = { x: 0.12, z: 2.62, w: 1.15 };
  const spots = visitingSpots(home, obstacle);
  assert.deepEqual(home, before);
  assert.deepEqual(spots.y, home.y);
  assert.deepEqual(spots.z, home.z);
  const far = ([x, z], [a, b]) => Math.hypot(x - a, z - b);
  for (const [id, p] of Object.entries(spots)) {
    const others = Object.keys(spots).filter(k => k !== id).map(k => spots[k]);
    for (const point of [p, visitSpot(VISIT, obstacle, others)]) {
      assert.ok(far(point, VISIT) >= 1.35);
      assert.ok(others.every(o => far(point, o) >= 0.75));
      assert.ok(point.every(v => Math.abs(v) <= STAND));
      assert.ok(Math.abs(point[0] - obstacle.x) >= obstacle.w + 0.35 || Math.abs(point[1] - obstacle.z) >= 1.2);
    }
  }
});

test('밭 사진은 둘러보기와 계정별로 나누어 정리한다', t => {
  const removed = [];
  t.mock.method(kv, 'del', key => removed.push(key));
  for (const uid of ['one', 'demo', 'two']) { user.value = { uid }; closeStage(); }
  user.value = null;
  closeStage();
  assert.deepEqual(removed, ['field-photo-acorn:one', 'field-photo-acorn:demo', 'field-photo-acorn:two']);
});
