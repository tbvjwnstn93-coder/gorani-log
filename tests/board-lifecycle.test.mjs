import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer } from './rules-sim.mjs';
import { openBoard } from '../src/data/board.js';
import { doneNews, newsDiff, partWords, readBoard, wantedNews } from '../src/lib/friend.js';

const date = '2026-12-23';
const next = () => new Promise(resolve => setImmediate(resolve));

test('다시 열자마자 끊어도 양쪽의 모든 소식을 지우고 개인 운동 기록은 보존한다', async () => {
  const s = fakeServer(), a = openBoard(s.as('A')), b = openBoard(s.as('B'));
  const { code } = await a.invite('하나');
  assert.equal(await a.hasInvite(code), true);
  assert.equal(await a.isLinked(code), false);
  await b.accept(code, await b.peek(code), '둘', date);
  await a.cancel(code);
  assert.equal(await a.hasInvite(code), false);
  assert.equal(await b.isLinked(code), true);
  const day = { items: [{ ex: 'sq', sets: [{ ok: 1 }] }] };
  s.store.set('users/A/days/' + date, day);
  for (let i = 1; i <= 12; i++) {
    const d = '2026-12-' + String(i).padStart(2, '0');
    await a.put(code, { uid: 'A', kind: 'done', date: d, parts: ['하체'] });
    await b.put(code, { uid: 'B', kind: 'cheer', date: d });
  }
  await openBoard(s.as('B')).leave(code, []); // 아직 화면에 도착한 소식이 없다
  assert.deepEqual([...s.store], [['users/A/days/' + date, day]]);
  assert.equal(await a.isLinked(code), false);
  await a.leave(code);
});

function listener() {
  const active = new Map();
  const fb = {
    doc: (_, ...path) => path.join('/'), collection: (_, ...path) => path.join('/'),
    onSnapshot(key, options, emit, fail) {
      assert.equal(options.includeMetadataChanges, true);
      active.set(key, { emit, fail });
      return () => active.delete(key);
    },
  };
  return { active, api: openBoard({ fb, db: {}, uid: 'A' }) };
}
const snap = (doc, metadata = {}) => ({ metadata, exists: () => !!doc, data: () => doc });

test('초대 응답은 서버 확정까지 기다리고 실패, 시간 초과 때도 구독을 정리한다', async t => {
  const { api, active } = listener(), key = 'invites/TESTABCD';
  const p = api.hasInvite('TESTABCD');
  active.get(key).emit(snap(null, { fromCache: true }));
  active.get(key).emit(snap(null, { hasPendingWrites: true }));
  await next();
  assert.ok(active.has(key));
  active.get(key).emit(snap({ by: 'A' }));
  assert.equal(await p, true);
  assert.equal(active.size, 0);
  const rejected = api.hasInvite('TESTABCD');
  active.get(key).fail(new Error('denied'));
  await assert.rejects(rejected, /denied/);
  assert.equal(active.size, 0);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timed = api.peek('TESTABCD');
  t.mock.timers.tick(12001);
  await assert.rejects(timed, { code: 'offline' });
  assert.equal(active.size, 0);
});

test('게시판과 목록이 모두 서버에서 확정된 때만 맞추고 기기에서 지운 직후에는 연결을 유지한다', () => {
  const { api, active } = listener(), events = [], stop = api.watch('TESTABCD', b => events.push(b));
  const head = active.get('boards/TESTABCD').emit, data = { members: ['A', 'B'], since: date };
  head(snap({ members: ['B', 'C'] }, { fromCache: true }));
  assert.equal(active.size, 1);
  head(snap(data, { fromCache: true }));
  const list = active.get('boards/TESTABCD/news').emit;
  list({ docs: [], metadata: {} });
  assert.equal(events.at(-1).live, false);
  head(snap(data));
  assert.equal(events.at(-1).live, true);
  list({ docs: [], metadata: { hasPendingWrites: true } });
  assert.equal(events.at(-1).live, false);
  list({ docs: [], metadata: {} });
  head(snap(null, { hasPendingWrites: true }));
  assert.equal(events.at(-1).live, false);
  head(snap(data));
  assert.equal(events.at(-1).live, true);
  assert.ok(events.every(Boolean));
  head(snap(null));
  assert.equal(events.at(-1), null);
  stop();
  assert.equal(active.size, 0);
});

test('부위가 비어 있는 소식도 열리며 가져온 임의 문구는 올리지 않는다', () => {
  const sets = [{ ok: 1 }], items = [{ ex: 'x', sets }, { ex: 'y', sets }];
  const catalog = { x: { m: 'TEST_FIELD' }, y: { m: '등' } };
  assert.deepEqual(doneNews('A', date, items, catalog).parts, ['등']);
  assert.equal(doneNews('A', date, items.slice(0, 1), catalog), null);
  const id = date + '_done_A', note = { kind: 'done', date, uid: 'A', run: true };
  const args = { uid: 'A', have: { [id]: note }, want: { [id]: { ...note, parts: [] } }, today: date, since: date };
  assert.equal(partWords(note), '유산소');
  assert.equal(partWords({ kind: 'done' }), '운동');
  assert.deepEqual(newsDiff(args), { put: [], del: [] });
  const b = { members: ['A', 'B'], names: { B: {} }, news: {} };
  assert.equal(readBoard(b, 'A', date).name, '친구');
  assert.equal(readBoard(b, 'C', date), null);
  const invalid = { ...args, since: '2026-12-00', want: {} };
  assert.deepEqual(wantedNews(invalid), {});
  assert.deepEqual(newsDiff(invalid), { put: [], del: [] });
});
