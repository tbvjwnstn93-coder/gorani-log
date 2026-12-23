import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { fakeServer } from './rules-sim.mjs';
import { openBoard } from '../src/data/board.js';
import { door } from '../src/data/friend-door.js';
import { resetStore, restore, status } from '../src/data/store.js';
import { addDays } from '../src/lib/dates.js';
import { SINCE, drawTickets, readGame, rani } from '../src/lib/gacha.js';
import { board, brag, forget, leave, setGoal, watchLink } from '../src/ui/friend-link.js';
import { clearDraw, game, pull, stage } from '../src/ui/draw-tab.js';
import { hush, today, user } from '../src/ui/state.js';

const code = 'ABCDEFGH', path = 'boards/' + code, date = today.value;
const card = path + '/news/' + date + '_pull_A';
const announce = id => brag(id, old => rani(old).star < rani(id).star);
const head = { members: ['A', 'B'], names: { A: 'A', B: 'B' }, since: date };

async function setup(t) {
  const server = fakeServer(), a = server.as('A');
  server.store.set(path, head);
  user.value = { uid: 'A' };
  restore({ settings: { friend: { code, on: 1 } }, meta: true });
  status.value = { ...status.value, ready: true, linkReady: true };
  t.mock.method(door, 'open', async () => a);
  // 목록의 내용이 같아도 서버 확인이 늦게 올 수 있다.
  const listen = a.fb.onSnapshot;
  let emit;
  a.fb.onSnapshot = (ref, options, next, error) => listen(ref, options, snap => {
    if (ref.many) emit = pending => next({ ...snap, metadata: { fromCache: false, hasPendingWrites: pending } });
    next(snap);
  }, error);
  const stop = watchLink();
  t.after(async () => {
    stop(); await forget(); resetStore(); clearDraw(); hush();
    today.value = date; user.value = undefined;
  });
  await tick();
  assert.equal(board.value.live, true);
  return { server, a, pending: flag => emit(flag) };
}

test('느린 기기의 한 주 목표 변경은 상대가 먼저 고친 별명을 보존한다', async () => {
  const server = fakeServer(), a = server.as('A'), b = server.as('B');
  server.store.set(path, head);
  a.offline();
  const changing = openBoard(a).setGoal(code, head, 10);
  const newer = { ...head, names: { A: 'A', B: 'BB' } };
  await b.fb.setDoc(b.fb.doc({}, 'boards', code), newer);
  a.online(); await changing;
  assert.deepEqual(server.store.get(path), { ...newer, goal: 10 });
  await assert.rejects(openBoard(a).setGoal(code, head, 13), { code: 'permission-denied' });
  assert.equal(server.store.get(path).goal, 10);
});

test('계정 설정이 확인되기 전에는 목표와 뽑기 소식을 올리지 않는다', async t => {
  const { server } = await setup(t);
  status.value = { ...status.value, linkReady: false };
  await setGoal(11); announce('space'); await tick();
  assert.deepEqual(server.log, []);
});

test('별 다섯의 확인이 오기 전 별 넷을 뽑아도 별 다섯 소식만 남는다', async t => {
  const { server } = await setup(t);
  announce('space'); announce('kick'); await tick();
  assert.equal(server.store.get(card).rani, 'space');
  assert.equal(server.log.length, 1);
});

test('별 넷을 보내는 중 뽑은 별 다섯은 목록이 확정되면 올린다', async t => {
  const { server, pending } = await setup(t);
  announce('kick'); await tick();
  pending(true);
  announce('space'); announce('swim'); await tick();
  assert.equal(server.store.get(card).rani, 'kick');
  pending(false); await tick();
  assert.equal(server.store.get(card).rani, 'space');
  assert.equal(server.log.length, 2);
});

for (const mode of ['계정 변경', '번호 변경', '날짜 변경', '연결 해제']) test(mode + ' 뒤에는 대기하던 뽑기 소식을 보내지 않는다', async t => {
  const { server, pending } = await setup(t);
  pending(true); announce('space');
  if (mode === '계정 변경') user.value = { uid: 'C' };
  if (mode === '번호 변경') restore({ settings: { friend: { code: 'JKMNQRST', on: 1 } } });
  if (mode === '날짜 변경') today.value = addDays(date, 1);
  if (mode === '연결 해제') await leave();
  pending(false); await tick();
  assert.equal(server.log.some(([, action]) => action === 'set'), false);
});

test('소식 전송이 바로 실패해도 뽑은 라니와 결과 화면은 유지된다', async t => {
  const { a } = await setup(t);
  a.fb.setDoc = () => { throw new Error('offline'); };
  today.value = addDays(SINCE, 30);
  const count = drawTickets(readGame({}), 60, 'A', today.value).got.findIndex(p => rani(p.id)?.star >= 4);
  assert.ok(count > 0);
  const days = Object.fromEntries(Array.from({ length: 30 }, (_, i) => {
    const date = addDays(SINCE, i);
    return [date, { date, items: [{ k: 'k', ex: 'row', sets: Array(5).fill({ ok: 1, w: 1, r: 1 }) }] }];
  }));
  restore({ days, settings: { friend: { code, on: 1 }, ...drawTickets(readGame({}), count, 'A', today.value).patch }, meta: true });
  pull(1);
  assert.equal(game().numbered, count + 1);
  assert.ok(stage.value.best >= 4);
});

test('앞선 소식의 쓰기가 끝난 뒤에만 더 좋은 소식을 보낸다', async t => {
  const { a, server } = await setup(t);
  a.offline();
  const send = t.mock.method(a.fb, 'setDoc');
  announce('kick'); announce('space'); await tick();
  assert.equal(send.mock.callCount(), 1);
  a.online(); await tick();
  assert.deepEqual(server.log.map(o => o[3].rani), ['kick', 'space']);
});

test('소식이 거절되어 목록이 돌아와도 같은 요청을 반복하지 않는다', async t => {
  const { a, pending } = await setup(t);
  const send = t.mock.method(a.fb, 'setDoc', async () => { throw new Error('permission-denied'); });
  announce('space'); await tick();
  pending(false); await tick();
  assert.equal(send.mock.callCount(), 1);
});
