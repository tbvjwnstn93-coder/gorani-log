import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import * as S from '../src/data/store.js';

const date = '2099-07-01', second = '2099-07-02';
const item = { k: 'test', ex: 'row', sets: [{ w: 30, r: 8, rir: 2, ok: 1 }] };
const day = { date, gym: null, items: [item], memo: '', at: 5 };
const edit = (text, key = date) => S.updateDay(key, d => { d.memo = text; }, { delay: 60000 });
const fail = async () => { throw Object.assign(new Error('synthetic'), { code: 'permission-denied' }); };
const backend = overrides => ({ saveDay: async () => {}, saveMany: async () => {}, saveMeta: async () => {}, ...overrides });
let disk;
const cache = { save(state) { disk = structuredClone(state); } };
test.beforeEach(() => { disk = undefined; S.resetStore(); S.attachCache(cache); });
test.afterEach(() => S.resetStore());

test('오프라인 입력 직후 기기 저장을 시작한다', () => {
  edit('offline');
  assert.deepEqual(disk?.dirty, [date]);
  assert.equal(disk.days[date].memo, 'offline');
});

test('저장 거절 후 재시작, 빈 서버 목록, 재연결을 거쳐 한 번 복구한다', async () => {
  S.attachBackend(backend({ saveDay: fail }));
  edit('sample');
  S.flush(); await tick();
  S.resetStore(); S.restore(disk);
  S.receiveDays([], { full: true });
  assert.equal(S.days.value[date]?.memo, 'sample');
  const sent = [];
  S.attachBackend(backend({ saveDay: async (key, d) => sent.push([key, d.memo]) }));
  await tick();
  assert.deepEqual(sent, [[date, 'sample']]);
  assert.deepEqual(S.dirtyDates(), []);
});

test('삭제 요청이 실패해도 삭제 대기를 복구한다', async () => {
  S.restore({ days: { [date]: day } });
  S.attachBackend(backend({ saveDay: fail }));
  S.updateDay(date, d => { d.items = []; });
  S.flush(); await tick();
  S.resetStore(); S.restore(disk);
  S.receiveDays([{ date, day }], { full: true });
  assert.equal(S.days.value[date], undefined);
  const sent = [];
  S.attachBackend(backend({ saveDay: async (key, d) => sent.push([key, d]) }));
  await tick();
  assert.deepEqual(sent, [[date, null]]);
});

test('이전 전송의 성공은 그 뒤에 고친 기록을 지우지 않는다', async () => {
  const calls = [], resolves = [];
  S.attachBackend(backend({ saveDay: (key, d, base) => new Promise(resolve => {
    calls.push([d?.memo, base?.memo]); resolves.push(resolve);
  }) }));
  edit('a'); S.flush(); S.flush();
  edit('b'); S.flush();
  assert.equal(calls.length, 1);
  resolves[0](); await tick();
  assert.deepEqual(S.dirtyDates(), [date]);
  assert.deepEqual(calls, [['a', undefined], ['b', 'a']]);
  resolves[1](); await tick();
  assert.deepEqual(disk.dirty, []);
  assert.equal(disk.days[date].memo, 'b');
});

test('다른 사용자의 이전 저장 응답은 현재 대기열과 오류를 바꾸지 않는다', async () => {
  let reject;
  S.attachBackend(backend({ saveDay: () => new Promise((_, no) => { reject = no; }) }));
  edit('A'); S.flush(); S.resetStore(); edit('B');
  reject(new Error('A')); await tick();
  assert.equal(S.status.value.error, null);
  assert.equal(S.status.value.writeError ?? null, null);
  assert.deepEqual(S.dirtyDates(), [date]);
});

test('종목, 루틴 삭제, 설정 저장 실패 후 서버 값이 와도 대기 내용을 유지한다', async () => {
  S.attachBackend(backend({ saveMeta: fail }));
  S.saveExercises([{ id: 'row', name: '테스트' }]);
  S.deleteRoutine('old'); S.saveSettings({ rest: 45 });
  S.flush(); await tick();
  S.resetStore(); S.restore(disk);
  S.receiveMeta('catalog', {}); S.receiveMeta('routines', { old: { id: 'old' } });
  S.receiveMeta('settings', { rest: 90 });
  assert.equal(S.catalog.value.row?.name, '테스트');
  assert.equal('old' in S.routines.value, false);
  assert.equal(S.settings.value.rest, 45);
  const sent = {};
  S.attachBackend(backend({ saveMeta: async (name, patch) => { sent[name] = patch; } }));
  await tick();
  assert.deepEqual(sent, { catalog: { row: { id: 'row', name: '테스트' } }, routines: { old: null }, settings: { rest: 45 } });
});

test('가져오기 실패 후 두 날짜와 종목이 다음 전송까지 남는다', async () => {
  S.attachBackend(backend({ saveMany: fail }));
  await S.applyMany({ days: { [date]: day, [second]: { ...day, date: second } }, catalog: { row: { id: 'row' } } });
  await S.flush(); await tick();
  S.resetStore(); S.restore(disk); S.receiveDays([], { full: true });
  assert.deepEqual(S.dirtyDates().sort(), [date, second]);
  assert.equal(disk.waiting.catalog.row.id, 'row');
  const sent = [];
  S.attachBackend(backend({ saveMany: async data => { sent.push(...Object.keys(data.days)); } }));
  await tick();
  assert.deepEqual(sent.sort(), [date, second]);
  assert.deepEqual(S.dirtyDates(), []);
});
