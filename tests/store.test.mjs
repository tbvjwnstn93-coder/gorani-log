import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/data/store.js';
import { set } from './fixtures.mjs';

const wait = ms => new Promise(r => setTimeout(r, ms));
function fakeBackend() {
  const log = [];
  return { log, saveDay: async (d, day) => { log.push(['day', d, day && structuredClone(day)]); }, saveMeta: async (n, p) => { log.push(['meta', n, structuredClone(p)]); }, saveMany: async x => { log.push(['many', Object.keys(x.days)]); } };
}
const addBench = w => d => { d.items.push({ k: 'a', ex: 'bench', sets: [set(w, 10)] }); };

test('고치면 바로 보이고, 저장은 잠시 뒤 한 번만 나간다', async () => {
  S.resetStore(); const b = fakeBackend(); S.attachBackend(b);
  S.updateDay('2026-12-23', addBench(60), { delay: 20 });
  S.updateDay('2026-12-23', d => { d.items[0].sets[0].r = 12; }, { delay: 20 });
  assert.equal(S.days.value['2026-12-23'].items[0].sets[0].r, 12);
  assert.equal(b.log.length, 0);
  await wait(40);
  assert.equal(b.log.length, 1); assert.equal(b.log[0][2].items[0].sets[0].r, 12);
  S.updateDay('2026-12-23', d => { d.items = []; }, { delay: 5 });
  assert.equal(S.days.value['2026-12-23'], undefined, '비운 날은 목록에서 사라진다');
  await wait(15);
  assert.deepEqual(b.log[1], ['day', '2026-12-23', null]);
});

test('헬스장만 고른 날은 남는다', () => {
  S.resetStore();
  S.updateDay('2026-12-23', d => { d.gym = 'g1'; }, { delay: 1e6 });
  assert.equal(S.days.value['2026-12-23'].gym, 'g1');
  S.updateDay('2026-12-23', d => { d.gym = null; }, { delay: 1e6 });
  assert.equal(S.days.value['2026-12-23'], undefined);
  S.resetStore();
});

test('연결되기 전에 적은 것도 붙는 순간 모두 올라간다', async () => {
  S.resetStore();
  S.updateDay('2026-12-23', addBench(60), { delay: 1 });
  S.saveExercises([{ id: 'bench', name: '벤치' }]);
  S.saveSettings({ rest: 90 });
  await wait(10);
  assert.deepEqual(S.dirtyDates(), ['2026-12-23']);
  const b = fakeBackend(); S.attachBackend(b); await wait(5);
  assert.deepEqual(b.log.map(x => x.slice(0, 2)), [['meta', 'catalog'], ['meta', 'settings'], ['day', '2026-12-23']]);
  assert.deepEqual(S.dirtyDates(), []);
});

test('다른 기기에서 고친 것 받기: 새것이 이기고, 고치는 중인 날은 지킨다', async () => {
  S.resetStore(); S.attachBackend(fakeBackend());
  S.receiveDays([{ date: '2026-12-01', day: { date: '2026-12-01', items: [], memo: 'a', at: 100 } }]);
  S.receiveDays([{ date: '2026-12-01', day: { date: '2026-12-01', items: [], memo: 'b', at: 200 } }]);
  assert.equal(S.days.value['2026-12-01'].memo, 'b');
  assert.deepEqual(S.receiveDays([{ date: '2026-12-01', day: { date: '2026-12-01', items: [], memo: 'old', at: 150 } }]), ['2026-12-01']);
  assert.equal(S.days.value['2026-12-01'].memo, 'b');
  S.updateDay('2026-12-01', d => { d.memo = '쓰는 중'; }, { delay: 1000 });
  S.receiveDays([{ date: '2026-12-01', day: { date: '2026-12-01', items: [], memo: 'c', at: Date.now() + 1e6 } }]);
  assert.equal(S.days.value['2026-12-01'].memo, '쓰는 중');
  S.receiveDays([{ date: '2026-12-01', day: null }]);
  assert.ok(S.days.value['2026-12-01'], '고치는 중인 날은 지우지 않는다');
  S.resetStore();
});

test('서버 전체 목록에 없는 날은 지운 날이다. 못 올린 날은 남긴다', () => {
  S.resetStore();
  S.restore({ days: { a: { date: 'a', items: [], memo: '1', at: 1 }, b: { date: 'b', items: [], memo: '2', at: 1 } }, catalog: { x: { id: 'x' } }, settings: { rest: 60 }, dirty: ['b'] });
  assert.equal(S.settings.value.rest, 60); assert.equal(S.settings.value.sound, true);
  S.receiveDays([{ date: 'c', day: { date: 'c', items: [], memo: '3', at: 5 } }], { full: true });
  assert.deepEqual(Object.keys(S.days.value).sort(), ['b', 'c']);
  S.resetStore();
});

test('루틴 지우기는 빈 값으로 보낸다', async () => {
  S.resetStore(); const b = fakeBackend(); S.attachBackend(b);
  S.saveRoutine({ id: 'r', name: '등' }); S.deleteRoutine('r');
  assert.deepEqual(S.routines.value, {});
  assert.deepEqual(b.log[1], ['meta', 'routines', { r: null }]);
  S.resetStore();
});

test('가져오기는 한 번에 올리고 고친 시각을 찍는다', async () => {
  S.resetStore(); const b = fakeBackend(); S.attachBackend(b);
  await S.applyMany({ days: { '2026-12-01': { date: '2026-12-01', items: [], memo: 'x' } }, catalog: { z: { id: 'z' } } }, 777);
  assert.equal(S.days.value['2026-12-01'].at, 777); assert.deepEqual(b.log, [['many', ['2026-12-01']]]);
  S.resetStore();
});
