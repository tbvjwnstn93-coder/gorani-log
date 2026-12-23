import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import * as S from '../src/data/store.js';
import { kv, userCache } from '../src/data/kv.js';
import { disconnect, listen, makeBackend, openCache } from '../src/data/cloud.js';
import { MoreTab } from '../src/ui/more.js';
import { SureButton } from '../src/ui/bits.js';

const date = '2099-09-01';
const day = { date, gym: null, memo: 'server', items: [], at: 10 };
const edit = memo => S.updateDay(date, d => { d.memo = memo; }, { delay: 50000 });
const failure = Object.assign(new Error('rejected'), { code: 'permission-denied' });
test.afterEach(() => { disconnect(); S.resetStore(); });

function local(t) {
  const notes = new Map(), disk = new Map();
  const storage = { getItem: k => notes.get(k) ?? null, setItem: (k, v) => notes.set(k, v), removeItem: k => notes.delete(k) };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage; });
  t.mock.method(kv, 'get', async k => structuredClone(disk.get(k)));
  t.mock.method(kv, 'set', async (k, v) => { disk.set(k, structuredClone(v)); });
  return { notes, disk, storage };
}

test('IndexedDB 완료 전 중단돼도 임시 기록, 삭제, 종목을 해당 계정에서만 복구한다', async t => {
  const { disk } = local(t);
  const prev = '2099-08-31';
  disk.set('state:a', { days: { [prev]: { ...day, date: prev } } });
  kv.set.mock.mockImplementation(() => new Promise(() => {}));
  await openCache('a');
  S.updateDay(prev, d => { d.memo = ''; });
  S.saveExercises([{ id: 'test', name: '가상' }]);
  edit('offline');
  S.resetStore(); await openCache('b');
  assert.deepEqual(S.days.value, {}); assert.deepEqual(S.dirtyDates(), []);
  S.resetStore(); await openCache('a');
  assert.equal(S.days.value[date].memo, 'offline');
  assert.equal(S.days.value[prev], undefined);
  assert.deepEqual(S.dirtyDates(), [prev, date]);
  assert.equal(S.catalog.value.test.name, '가상');
});

test('동기 저장 한도 초과 시 이전 임시본이 더 최신인 전체 저장을 덮지 않는다', async t => {
  const { notes, storage } = local(t);
  await openCache('a');
  edit('a');
  storage.setItem = () => { throw new Error('quota'); };
  edit('b'); await tick();
  assert.equal(notes.size, 0);
  S.resetStore(); await openCache('a');
  assert.equal(S.days.value[date].memo, 'b');
  assert.deepEqual(S.dirtyDates(), [date]);
});

test('기기 저장 실패를 표시하고 정상 저장 뒤 해제한다', async t => {
  local(t);
  kv.set.mock.mockImplementationOnce(async () => { throw new Error('quota'); });
  await openCache('a'); edit('offline'); await tick();
  assert.equal(S.status.value.cacheError, 'quota');
  await S.flush();
  assert.equal(S.status.value.cacheError, null);
  assert.equal(S.status.value.unsynced, 1);
  S.attachBackend({ saveDay: async () => {} }); await tick();
  assert.equal(S.status.value.unsynced, 0);
  assert.equal(S.status.value.pending, 0);
});

test('기존 캐시를 읽지 못했을 때 빈 목록으로 기존 캐시를 지우지 않는다', async t => {
  local(t);
  kv.get.mock.mockImplementation(async () => { throw new Error('read failed'); });
  await openCache('a');
  S.receiveDays([], { full: true, authoritative: true });
  await tick();
  assert.equal(kv.set.mock.callCount(), 0);
  assert.ok(S.status.value.cacheError);
});

test('서버 저장 실패를 다음 스냅샷이 지우지 않고 재시도 성공 뒤에만 해제한다', async () => {
  let count = 0, latest;
  S.attachBackend({ saveDay: async (_, value) => {
    if (++count === 1) throw failure;
    latest = value;
  } });
  edit('retry'); S.flush(); await tick();
  S.receiveDays([{ date, day }], { full: true, authoritative: true });
  assert.equal(S.status.value.writeError, 'permission-denied');
  assert.equal(S.days.value[date].memo, 'retry');
  S.retryPending(); await tick();
  assert.equal(count, 2);
  assert.equal(latest.memo, 'retry');
  assert.equal(S.status.value.writeError, null);
});

test('진행 중 전송의 알림 직후 다른 기기가 편집하면 늦은 성공 응답 뒤에도 최신 값이 남는다', async () => {
  let ack;
  S.attachBackend({ saveDay: () => new Promise(resolve => { ack = resolve; }) });
  edit('local'); S.flush();
  S.receiveDays([{ date, day: structuredClone(S.days.value[date]) }], { authoritative: true });
  S.receiveDays([{ date, day }], { authoritative: true });
  ack(); await tick();
  assert.equal(S.days.value[date].memo, 'server');
  assert.deepEqual(S.dirtyDates(), []);
});

test('부분 캐시를 삭제로 판단하지 않고, 종료된 계정의 리스너를 무시한다', () => {
  S.restore({ days: { [date]: day } });
  let emit;
  const sdk = {
    doc() {}, collection() { return 'days'; },
    onSnapshot(ref, opts, cb) { if (ref === 'days' && opts?.includeMetadataChanges) emit = cb; return () => {}; },
  };
  listen(sdk, {}, 'fake');
  const event = (fromCache, hasPendingWrites = false) => ({
    metadata: { fromCache, hasPendingWrites }, docs: [], docChanges: () => [{ type: 'removed', doc: { id: date } }],
  });
  emit(event(true)); assert.ok(S.days.value[date]);
  emit(event(false, true)); assert.ok(S.days.value[date]);
  emit(event(false)); assert.equal(S.days.value[date], undefined);
  disconnect(); S.resetStore(); S.restore({ days: { [date]: day } });
  emit(event(false)); assert.ok(S.days.value[date]);
});

test('기기에 있던 설정 조각은 나머지를 지우지 않고, 서버 답을 받은 뒤에야 다 안다고 본다', () => {
  const pull = n => ({ [`pull_00000000${n}aa`]: [{ id: 'chef' }] });
  S.resetStore(); S.restore({ days: {}, catalog: { a: { id: 'a' }, b: { id: 'b' } }, settings: { rest: 90, ...pull(1) } });
  const on = {}, sdk = {
    doc: (...path) => path.at(-1), collection() {},
    onSnapshot(ref, opts, cb) { on[ref] = cb; return () => {}; },
  };
  listen(sdk, {}, 'fake');
  const send = (name, data, fromCache) => on[name]({ exists: () => data != null, data: () => data, metadata: { fromCache } });
  send('settings', null, true); assert.equal(S.saved.value.rest, 90, '기기에 없다는 답은 무시한다');
  send('settings', pull(2), true); send('catalog', { items: { c: { id: 'c' } } }, true);
  assert.deepEqual(S.saved.value, { rest: 90, ...pull(1), ...pull(2) });
  assert.deepEqual(Object.keys(S.catalog.value), ['a', 'b', 'c']);
  assert.equal(S.status.value.meta, false);
  send('settings', { rest: 120, ...pull(1), ...pull(3) }, false); send('catalog', { items: { a: { id: 'a' } } }, false);
  assert.deepEqual(S.saved.value, { rest: 120, ...pull(1), ...pull(3) }, '서버의 답은 그대로 받는다');
  assert.deepEqual(Object.keys(S.catalog.value), ['a']);
  assert.equal(S.status.value.meta, true);
  disconnect(); S.resetStore(); assert.equal(S.status.value.meta, false);
  S.restore({ days: {}, settings: {}, meta: true }); assert.equal(S.status.value.meta, true, '다 받은 적이 있으면 인터넷 없이 켜도 안다');
  S.resetStore();
});

test('설정이 아직 하나도 없는 새 계정도 서버 답을 받으면 다 안다고 본다', () => {
  S.resetStore();
  let settings; const sdk = { doc: (...path) => path.at(-1), collection() {}, onSnapshot(ref, opts, cb) { if (ref === 'settings') settings = cb; return () => {}; } };
  listen(sdk, {}, 'fake');
  settings({ exists: () => false, data: () => undefined, metadata: { fromCache: false } });
  assert.equal(S.status.value.meta, true); assert.deepEqual(S.saved.value, {});
  disconnect(); S.resetStore();
});

test('묶음의 종목 저장만 실패하면 완료된 날짜는 다시 보내지 않는다', async () => {
  let writes = 0;
  const sdk = { doc() {}, FieldPath: class {}, writeBatch: () => ({ set() {}, async commit() { throw failure; } }) };
  const b = makeBackend(sdk, {}, 'fake', async () => { writes++; return { conflicts: {} }; });
  S.attachBackend(b);
  await S.applyMany({ days: { [date]: day }, catalog: { ex: { id: 'ex' } } });
  assert.deepEqual(S.dirtyDates(), []);
  assert.equal(S.status.value.unsynced, 1);
  const meta = [];
  S.attachBackend({ saveMeta: async name => meta.push(name) });
  await tick();
  assert.deepEqual(meta, ['catalog']);
  assert.equal(writes, 1);
  assert.equal(S.status.value.unsynced, 0);
});

test('충돌 확인 중 상대가 수정하면 다시 확인하고 서버 선택 시 추가 쓰기가 없다', async () => {
  let calls = 0;
  S.attachBackend({ saveDay: async () => { calls++; return { conflicts: { [date]: day } }; } });
  edit('local'); S.flush(); await tick();
  // 실제 컴포넌트가 두 버전을 제공하고 확인 대상이 바뀌면 두 버튼을 모두 초기화하는지 검사한다.
  const controls = () => {
    const view = MoreTab({});
    const find = (node, type) => {
      if (Array.isArray(node)) return node.flatMap(n => find(n, type));
      if (!node?.props) return [];
      if (node.type === type || node.type?.name === type) return [node];
      return find(node.props.children, type);
    };
    const [component] = find(view, 'Conflict');
    const tree = component.type(component.props);
    assert.equal(find(tree, 'details').length, 2);
    return find(tree, SureButton);
  };
  const first = controls();
  const other = { ...day, memo: 'server 2' };
  S.receiveDays([{ date, day: other }], { authoritative: true });
  const second = controls();
  assert.equal(first.length, 2);
  for (const i of [0, 1]) assert.notEqual(first[i].key, second[i].key);
  second[1].props.onSure();
  assert.equal(S.days.value[date].memo, 'server 2');
  assert.equal(calls, 1);
  assert.deepEqual(S.dirtyDates(), []);
  assert.deepEqual(S.conflicts.value, {});
});

test('서버에서 지운 날과 오프라인 편집이 충돌할 때 서버 삭제를 선택할 수 있다', async () => {
  S.restore({ days: { [date]: day } });
  S.attachBackend({ saveDay: async () => ({ conflicts: { [date]: null } }) });
  edit('keep?'); await S.flush(); await tick();
  assert.equal(S.conflicts.value[date], null);
  S.resolveConflict(date, false);
  assert.deepEqual(S.days.value, {});
  assert.equal(S.status.value.unsynced, 0);
});

test('먼저 연 빈 탭에서 저장을 시도해도 다른 탭의 미전송 기록을 지우지 않는다', async t => {
  local(t);
  const other = userCache('fake');
  await other.load();
  await openCache('fake');
  edit('active'); await tick();
  await assert.rejects(other.save({ days: {}, dirty: [], waiting: {} }), /other-tab/);
  assert.equal((await userCache('fake').load()).days[date].memo, 'active');
});

test('일시적인 서버 오류는 입력 없이도 재시도한다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let count = 0;
  S.attachBackend({ saveDay: async () => {
    if (++count === 1) throw Object.assign(new Error('offline'), { code: 'unavailable' });
  } });
  edit('auto'); await S.flush(); await tick();
  assert.equal(count, 1);
  t.mock.timers.tick(1999); await tick(); assert.equal(count, 1);
  t.mock.timers.tick(1); await tick();
  assert.equal(count, 2);
  assert.deepEqual(S.dirtyDates(), []);
});

test('설정 값이 안 바뀌어도 전송이 끝나고 서버 확인을 받으면 뽑기가 열린다', () => {
  S.resetStore();
  S.restore({ days: {}, settings: { rest: 60 } });
  let sub;
  listen({ doc: (...path) => path.at(-1), collection: () => 'days',
    onSnapshot(ref, opts, cb) { if (ref === 'settings') sub = { opts, cb }; return () => {}; },
  }, {}, 'fake');
  try {
    const send = (fromCache, hasPendingWrites) => sub.cb({
      metadata: { fromCache, hasPendingWrites }, data: () => ({ rest: 60 }), exists: () => true,
    });
    send(true, false);
    assert.equal(S.status.value.meta, false);
    assert.equal(sub.opts.includeMetadataChanges, true);
    send(false, true);
    assert.equal(S.status.value.meta, false);
    send(false, false);
    assert.equal(S.status.value.meta, true);
  } finally { disconnect(); S.resetStore(); }
});
