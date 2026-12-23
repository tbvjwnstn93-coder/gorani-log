import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer } from './rules-sim.mjs';
import { openBoard } from '../src/data/board.js';
import { catalog, day, set } from './fixtures.mjs';
import { disconnect, listen } from '../src/data/cloud.js';
import { door } from '../src/data/friend-door.js';
import * as S from '../src/data/store.js';
import { board, forget, sync, watchLink } from '../src/ui/friend-link.js';
import { hush, today, user } from '../src/ui/state.js';
import { makeBackup, mergePlan, readBundle } from '../src/lib/bundle.js';
import { pullKey } from '../src/lib/gacha.js';
import { addDays } from '../src/lib/dates.js';

const uid = 'A', date = today.value, friend = { code: 'ABCDEFGH', on: 1 };
const record = day(date, [['bench', [set(10, 5, 2, { at: Date.now() })]]]);
const tick = () => new Promise(resolve => setImmediate(resolve));
const cached = { fromCache: true }, pending = { fromCache: false, hasPendingWrites: true };
const server = { fromCache: false, hasPendingWrites: false };

// 날짜, 종목, 설정이 서로 다른 순서로 도착하는 기기.
function device() {
  const on = {};
  listen({
    doc: (...p) => p.at(-1), collection: () => 'days',
    onSnapshot(ref, opts, cb, fail) { on[ref] = { opts, cb, fail }; return () => {}; },
  }, {}, uid);
  for (const k of ['days', 'catalog', 'settings']) assert.equal(on[k].opts.includeMetadataChanges, true);
  return {
    days(metadata = server, saved = record) {
      const doc = { id: saved.date, data: () => saved };
      on.days.cb({ docs: [doc], docChanges: () => [{ type: 'added', doc }], metadata });
    },
    meta(name, data, metadata = server) { on[name].cb({ exists: () => !!data, data: () => data, metadata }); },
    fail(name) { on[name].fail({ code: 'unavailable' }); },
  };
}

test.afterEach(() => { hush(); disconnect(); S.resetStore(); });

test('종목이 늦어도 다른 기기에서 올린 소식을 지우지 않고, 서버 확인 뒤 변경을 반영한다', async t => {
  const db = fakeServer(), path = 'boards/' + friend.code, card = path + '/news/' + date + '_done_' + uid;
  db.store.set(path, { members: [uid, 'B'], names: { A: 'A', B: 'B' }, since: date });
  db.store.set(card, { uid, date, kind: 'done', parts: ['가슴'], run: false });
  const client = db.as(uid), old = door.open;
  door.open = async () => client;
  user.value = { uid };
  const d = device();
  d.meta('settings', { friend }); d.days();
  const stop = watchLink();
  t.after(async () => { stop(); await forget(); user.value = null; door.open = old; });
  await tick();
  assert.equal(board.value.live, true);
  const blocked = async () => { sync(); await tick(); assert.deepEqual(db.log, []); };
  await blocked();
  d.meta('catalog', { items: {} }, cached); await blocked();
  d.meta('catalog', { items: {} }, pending); await blocked();
  // 다른 기기에서 기록이 종목보다 먼저 서버에 도착했다.
  d.meta('catalog', { items: {} }); await blocked();
  assert.equal(S.status.value.newsReady, true);
  d.meta('catalog', { items: catalog }); await blocked();
  assert.equal(S.status.value.newsReady, true);

  d.meta('catalog', { items: { bench: { m: '등' } } }, pending); await blocked();
  d.meta('catalog', { items: { bench: { m: '등' } } });
  const ready = S.status.value;
  for (const k of ['unsynced', 'pending', 'queued', 'error', 'writeError']) {
    S.status.value = { ...ready, [k]: 1 }; await blocked();
  }
  S.status.value = ready;
  S.conflicts.value = { [date]: null }; await blocked();
  S.conflicts.value = {};
  sync(); await tick();
  assert.deepEqual(db.store.get(card).parts, ['등']);
  assert.equal(db.log.length, 1);
  d.meta('catalog', null, cached); await tick();
  assert.equal(S.status.value.newsReady, false);
  d.days(cached); d.days(); d.meta('catalog', { items: catalog });
  S.receiveDays([{ date, day: null }], { authoritative: true });
  sync(); await tick();
  assert.equal(db.store.has(card), false);
});

test('서버 확인과 동기화가 끝날 때까지 15일 전 삭제와 61일 전 정리를 모두 보류한다', async t => {
  const db = fakeServer(), path = 'boards/' + friend.code, client = db.as(uid);
  db.store.set(path, { members: [uid, 'B'], names: { A: 'A', B: 'B' }, since: addDays(date, -90) });
  const cards = [15, 61].map(age => {
    const d = addDays(date, -age), card = path + '/news/' + d + '_done_' + uid;
    db.store.set(card, { uid, date: d, kind: 'done', parts: ['등'], run: false });
    return card;
  });
  t.mock.method(door, 'open', async () => client);
  user.value = { uid };
  const d = device();
  d.meta('settings', { friend });
  const stop = watchLink();
  t.after(async () => { stop(); await forget(); user.value = null; });
  await tick();
  assert.equal(board.value.live, true);
  const blocked = async () => { sync(); await tick(); assert.deepEqual(db.log, []); };
  await blocked();
  d.meta('catalog', { items: catalog }); d.days(cached); await blocked();
  d.days(pending); await blocked();
  d.days(); d.meta('catalog', { items: catalog }, cached); await blocked();
  d.meta('catalog', { items: catalog });
  const ready = S.status.value;
  for (const patch of [{ online: false }, { linkReady: false }, { pending: 1 }, { unsynced: 1 },
    { queued: true }, { error: 'unavailable' }, { writeError: 'unavailable' }]) {
    S.status.value = { ...ready, ...patch }; await blocked();
  }
  S.status.value = ready;
  S.conflicts.value = { [addDays(date, -15)]: null }; await blocked();
  S.conflicts.value = {};
  sync(); await tick();
  assert.deepEqual(db.log.filter(([, op]) => op === 'del').map(([, , key]) => key).sort(), cards.sort());
  assert.deepEqual(S.days.value[date], record);
});

test('15일 전 수정 요청이 늦어져도 다른 기기에서 먼저 내린 소식을 다시 만들지 않는다', async t => {
  const db = fakeServer(), path = 'boards/' + friend.code, client = db.as(uid);
  const when = addDays(date, -15), id = when + '_done_' + uid, card = path + '/news/' + id;
  db.store.set(path, { members: [uid, 'B'], names: { A: 'A', B: 'B' }, since: when });
  db.store.set(card, { uid, date: when, kind: 'done', parts: ['등'], run: false });
  t.mock.method(door, 'open', async () => client);
  user.value = { uid };
  const d = device();
  d.meta('settings', { friend }); d.meta('catalog', { items: catalog });
  d.days(server, day(when, [['bench', [set(10, 5)]]]));
  const stop = watchLink();
  t.after(async () => { stop(); await forget(); user.value = null; });
  await tick();
  assert.equal(board.value.live, true);
  sync(); await tick();
  assert.deepEqual(db.store.get(card).parts, ['가슴']);
  d.days(server, day(when, [['row', [set(10, 5)]]]));
  client.offline();
  sync();
  await openBoard(db.as(uid)).del(friend.code, id);
  client.online(); await tick();
  assert.equal(db.store.has(card), false);
  assert.equal(board.value.news[id], undefined);
});

test('재시작과 재연결 때 지난 서버 확인, 임시 쓰기, 실패한 구독은 소식에 쓰지 않는다', () => {
  const first = device();
  first.days(); first.meta('settings', { friend }); first.meta('catalog', { items: catalog });
  assert.equal(S.status.value.newsReady, true);
  disconnect(); assert.equal(S.status.value.newsReady, false);
  S.resetStore(); S.restore({ meta: true, settings: { friend }, catalog, days: { [date]: record } });
  const next = device();
  next.days(); next.meta('settings', { friend }, pending);
  first.meta('catalog', { items: catalog }); first.meta('settings', { friend });
  assert.equal(S.status.value.newsReady, false);
  next.meta('catalog', { items: catalog });
  assert.equal(S.status.value.newsReady, false);
  next.meta('settings', { friend });
  assert.equal(S.status.value.newsReady, true);
  next.days(pending); assert.equal(S.status.value.newsReady, false);
  next.days(); assert.equal(S.status.value.newsReady, true);
  next.fail('catalog'); next.days();
  assert.equal(S.status.value.newsReady, false);
});

test('백업은 친구 번호만 제외하고 운동, 설정과 뽑기 기록을 유지한다', () => {
  const keep = { rest: 90, [pullKey(1, 'aa')]: [{ id: 'chef' }] };
  for (const link of [friend, { code: friend.code, until: Date.now() + 60000 }]) {
    const settings = Object.freeze({ ...keep, friend: link });
    const data = { settings, catalog, days: { [date]: record }, routines: { r: { items: [] } } };
    const file = JSON.stringify(makeBackup(data));
    assert.ok(!file.includes(friend.code));
    assert.equal(settings.friend, link);
    const back = readBundle(JSON.parse(file));
    for (const k of ['days', 'catalog', 'routines']) assert.deepEqual(back[k], data[k]);
    assert.deepEqual(back.settings, keep);
    // 구버전 백업을 덮어써도 현재 계정의 연결은 바꾸지 않는다.
    back.settings.friend = link;
    const plan = mergePlan({ days: {}, catalog: {}, settings: {}, routines: {} }, back, { overwrite: true });
    assert.deepEqual(plan.settings, keep);
  }
});

test('재시작 때 예전 게시판이 먼저 사라져도 다른 기기에서 맺은 새 연결을 지우지 않는다', async t => {
  const db = fakeServer(), client = db.as(uid), newer = { code: 'JKMNQRST', on: 1 };
  t.mock.method(door, 'open', async () => client);
  user.value = { uid };
  t.after(async () => { await forget(); user.value = null; });
  S.restore({ meta: true, settings: { friend }, days: { [date]: record } });
  const d = device();
  d.meta('settings', { friend }, cached);
  const stop = watchLink();
  if (stop) t.after(stop);
  await tick();
  d.meta('settings', { friend: newer, rest: 90 });
  assert.deepEqual(S.settings.value.friend, newer);
  assert.equal(S.status.value.unsynced, 0);
  assert.equal(S.settings.value.rest, 90);
  assert.deepEqual(S.days.value[date], record);
});

test('현재 설정을 받기 전에는 예전 초대를 수락 처리하지 않고 확인 뒤에만 반영한다', async t => {
  const db = fakeServer(), client = db.as(uid), waiting = { code: friend.code, until: Date.now() + 60000 };
  db.store.set('boards/' + friend.code, { members: [uid, 'B'], names: { A: 'A', B: 'B' }, since: date });
  db.store.set('invites/' + friend.code, { by: uid, name: 'A' });
  t.mock.method(door, 'open', async () => client);
  user.value = { uid };
  t.after(async () => { await forget(); user.value = null; });
  const d = device();
  d.meta('settings', { friend: waiting }, pending);
  const stop = watchLink();
  await tick(); stop?.();
  assert.deepEqual(S.settings.value.friend, waiting);
  assert.deepEqual(db.log, []);
  d.meta('settings', { friend: waiting });
  const confirmed = watchLink();
  if (confirmed) t.after(confirmed);
  await tick();
  assert.deepEqual(S.settings.value.friend, friend);
  assert.equal(db.store.has('invites/' + friend.code), false);
});

test('재연결 중에는 이전 구독에서 온 해제 알림을 무시하고 설정을 받은 뒤 다시 확인한다', async t => {
  const db = fakeServer(), client = db.as(uid), path = 'boards/' + friend.code;
  db.store.set(path, { members: [uid, 'B'], names: { A: 'A', B: 'B' }, since: date });
  t.mock.method(door, 'open', async () => client);
  user.value = { uid };
  t.after(async () => { await forget(); user.value = null; });
  const d = device();
  d.meta('settings', { friend });
  const stop = watchLink();
  await tick();
  assert.ok(board.value.live);
  d.meta('settings', null, cached);
  await client.fb.deleteDoc(client.fb.doc({}, 'boards', friend.code));
  await tick(); stop();
  assert.deepEqual(S.settings.value.friend, friend);
  d.meta('settings', { friend });
  const resume = watchLink();
  if (resume) t.after(resume);
  await tick();
  assert.equal(S.settings.value.friend, null);
});
