import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer } from './rules-sim.mjs';
import { catalog, day, set } from './fixtures.mjs';
import { disconnect, listen } from '../src/data/cloud.js';
import { door } from '../src/data/friend-door.js';
import * as S from '../src/data/store.js';
import { board, forget, sync, watchLink } from '../src/ui/friend-link.js';
import { today, user } from '../src/ui/state.js';
import { makeBackup, mergePlan, readBundle } from '../src/lib/bundle.js';
import { pullKey } from '../src/lib/gacha.js';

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
    days(metadata = server) {
      const doc = { id: date, data: () => record };
      on.days.cb({ docs: [doc], docChanges: () => [{ type: 'added', doc }], metadata });
    },
    meta(name, data, metadata = server) { on[name].cb({ exists: () => !!data, data: () => data, metadata }); },
    fail(name) { on[name].fail({ code: 'unavailable' }); },
  };
}

test.afterEach(() => { disconnect(); S.resetStore(); });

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
