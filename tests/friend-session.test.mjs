import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer } from './rules-sim.mjs';
import { door } from '../src/data/friend-door.js';
import { openBoard } from '../src/data/board.js';
import { resetStore, restore, status } from '../src/data/store.js';
import { demo, hush, today, toast, user } from '../src/ui/state.js';
import { accept, board, cancel, cheer, forget, invite, leave, link, peek, sync, view, watchLink } from '../src/ui/friend-link.js';

const tick = () => new Promise(r => setImmediate(r));
const code = 'ABCDEFGH', active = { code, on: 1 };
const head = () => ({ members: ['A', 'B'], names: { A: '고라니', B: '떡' }, since: today.value });
const denied = () => Promise.reject(Object.assign(new Error(), { code: 'permission-denied' }));
const changed = { code: 'changed' };

function setup(t, friend = null) {
  const server = fakeServer(), a = server.as('A'), original = door.open;
  user.value = { uid: 'A' };
  restore({ settings: { friend } });
  status.value = { ...status.value, linkReady: true }; // 설정을 받은 상태에서 각 동작을 시작한다.
  door.open = async () => a;
  const watch = async () => { const stop = watchLink(); if (stop) t.after(stop); await tick(); };
  t.after(async () => {
    await forget(); resetStore(); hush();
    demo.value = false; user.value = undefined; door.open = original;
  });
  return { server, a, watch };
}

test('로그아웃 전에 시작한 초대 결과는 같은 계정으로 다시 들어와도 버린다', async t => {
  const { a } = setup(t);
  a.offline();
  const creating = invite('고라니'); await tick();
  await forget(); resetStore();
  a.online();
  await assert.rejects(creating, changed);
  assert.equal(link.value, null);
});

test('확인한 번호와 수락할 번호가 다르거나 응답 전에 계정이 바뀌면 연결을 저장하지 않는다', async t => {
  const { server, a } = setup(t), other = openBoard(server.as('B'));
  const { code } = await other.invite('떡'), host = await peek(code);
  await assert.rejects(accept(code + 'X', host, '고라니'), changed);
  a.offline();
  const accepting = accept(code, host, '고라니'); await tick();
  user.value = { uid: 'C' }; resetStore();
  a.online();
  await assert.rejects(accepting, changed);
  assert.equal(link.value, null);
  assert.equal(toast.value, null);
});

test('번호나 사용자가 바뀌면 이전 게시판을 즉시 가리고 늦게 온 소식도 쓰지 않는다', async t => {
  const { server, watch } = setup(t, active);
  server.store.set(`boards/${code}`, head());
  await watch();
  assert.equal(view.value.name, '떡');
  restore({ settings: { friend: { code: 'JKMNQRST', on: 1 } } });
  assert.equal(view.value, null);
  user.value = { uid: 'C' }; restore({ settings: { friend: active } });
  assert.equal(board.value, undefined);
  await openBoard(server.as('B')).put(code, { uid: 'B', kind: 'cheer', date: today.value });
  await tick();
  assert.equal(view.value, null);
  await cheer();
  assert.deepEqual(server.log.map(([uid]) => uid), ['B']);
});

test('데모에서는 실서버 로그인이나 조회를 시도하지 않는다', async t => {
  const { watch } = setup(t, active);
  demo.value = true;
  let count = 0;
  door.open = async () => { count++; };
  await watch(); await cheer();
  await assert.rejects(leave(), changed);
  restore({ settings: {} });
  await assert.rejects(invite('고라니'), changed);
  await assert.rejects(peek(code), changed);
  assert.equal(count, 0);
});

test('캐시에만 있는 게시판은 수락으로 보지 않고 서버 확인 뒤에만 초대를 닫는다', async t => {
  const { server, a, watch } = setup(t);
  await invite('고라니');
  const { code } = link.value;
  server.store.set(`boards/${code}`, head());
  let confirm;
  const listen = a.fb.onSnapshot;
  a.fb.onSnapshot = (ref, options, next, error) => listen(ref, options, s => {
    if (ref.path !== `boards/${code}`) return next(s);
    confirm = () => next(s);
    next({ ...s, metadata: { fromCache: true, hasPendingWrites: false } });
  }, error);
  await watch();
  assert.equal(link.value.on, undefined);
  assert.equal(server.store.has(`invites/${code}`), true);
  confirm(); await tick();
  assert.deepEqual(link.value, { code, on: 1 });
  assert.equal(view.value.name, '떡');
  assert.equal(server.store.has(`invites/${code}`), false);
});

test('취소 실패 시 번호를 보존하고 서버에서 지웠을 때만 화면에서도 지운다', async t => {
  const { a, server } = setup(t);
  await invite('고라니');
  const pending = link.value, remove = a.fb.deleteDoc;
  a.fb.deleteDoc = denied;
  await assert.rejects(cancel(), { code: 'permission-denied' });
  assert.deepEqual(link.value, pending);
  a.fb.deleteDoc = remove;
  await cancel();
  assert.equal(server.store.has(`invites/${pending.code}`), false);
  assert.equal(link.value, null);
});

test('취소보다 수락이 먼저면 다른 기기에서 이미 번호를 지웠더라도 연결을 보존한다', async t => {
  const { server, a, watch } = setup(t);
  await invite('고라니');
  const { code } = link.value, other = openBoard(server.as('B'));
  await other.accept(code, await other.peek(code), '떡', today.value);
  await openBoard(a).cancel(code);
  await cancel();
  assert.equal(link.value.code, code);
  await watch();
  assert.equal(link.value.on, 1);
  await cancel();
  assert.equal(link.value.on, 1);
  assert.equal(view.value.name, '떡');
});

test('연결을 끊던 중에는 소식을 다시 보내지 않고 서버가 거절하면 연결을 유지한다', async t => {
  const { server, a, watch } = setup(t, active);
  server.store.set(`boards/${code}`, head());
  server.store.set(`boards/${code}/news/${today.value}_done_A`, { uid: 'A', kind: 'done', date: today.value, parts: ['등'], run: false });
  await watch();
  const batch = a.fb.writeBatch;
  a.fb.writeBatch = () => ({ ...batch(), commit: denied });
  status.value = { ...status.value, ready: true, newsReady: true };
  const leaving = leave();
  sync();
  await assert.rejects(leaving, { code: 'permission-denied' });
  assert.equal(server.log.length, 0);
  assert.deepEqual(link.value, active);
  assert.equal(toast.value, null);
  a.fb.writeBatch = batch;
  await leave();
  assert.equal(link.value, null);
  assert.equal(server.store.size, 0);
  assert.equal(toast.value.text, '연결을 끊었어요');
});

test('취소 중에 새 연결을 받으면 이전 번호의 취소 응답과 확인 버튼이 새 연결에 닿지 않는다', async t => {
  const { a, server } = setup(t);
  await invite('고라니');
  const pending = link.value;
  a.offline();
  const cancelling = cancel(pending.code); await tick();
  server.store.set(`boards/${code}`, head());
  restore({ settings: { friend: active } });
  a.online(); await cancelling;
  await leave(pending.code);
  assert.deepEqual(link.value, active);
  assert.deepEqual(server.store.get(`boards/${code}`), head());
});

test('초대 기한 전에 수락된 게시판은 재시작 후 새 초대로 덮지 않는다', async t => {
  const { server, watch } = setup(t, { code, until: Date.now() - 1000 });
  server.store.set(`boards/${code}`, head());
  await assert.rejects(invite('고라니'), changed);
  assert.equal(server.log.length, 0);
  await watch();
  assert.deepEqual(link.value, active);
  assert.equal(view.value.name, '떡');
});

test('기기의 예전 설정만으로 초대를 만들거나 연결을 끊지 않는다', async t => {
  const { server } = setup(t);
  status.value = { ...status.value, linkReady: false };
  await assert.rejects(invite('A'), { code: 'offline' });
  restore({ settings: { friend: active } });
  server.store.set('boards/' + code, head());
  await assert.rejects(leave(), { code: 'offline' });
  assert.deepEqual(link.value, active);
  assert.deepEqual(server.log, []);
});
