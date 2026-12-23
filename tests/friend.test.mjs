import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed, fakeServer } from './rules-sim.mjs';
import { openBoard } from '../src/data/board.js';
import { doneNews, newCode, newsDiff, readBoard, readCode, showCode, wantedNews } from '../src/lib/friend.js';

const tick = () => new Promise(r => setTimeout(r, 5)), DAY = '2026-12-24';
const catalog = { sq: { m: '하체' }, row: { m: '등' }, curl: { m: '이두' }, bench: { m: '가슴' }, run: { m: '유산소' } };
const item = (ex, n = 1, more) => ({ k: ex, ex, memo: '시트 4칸', sets: Array.from({ length: n }, () => ({ w: 100, r: 5, rir: 1, ok: 1, ...more })) });

async function linked() {
  const s = fakeServer(), a = s.as('A'), b = s.as('B'), A = openBoard(a), B = openBoard(b);
  const { code } = await A.invite('떡'), host = await B.peek(code);
  await B.accept(code, host, '고라니', DAY);
  return { s, a, b, A, B, code };
}
const refused = p => assert.rejects(p, e => e.code === 'permission-denied');

test('초대 번호는 붙여넣은 글에서도 찾고, 헷갈리는 글자는 쓰지 않는다', () => {
  const c = newCode(); assert.equal(c.length, 8); assert.doesNotMatch(c, /[ILO01]/);
  assert.equal(readCode(showCode(c)), c); assert.equal(readCode(`번호는 ${showCode(c).toLowerCase()} 이에요. 하루 안에`), c); assert.equal(readCode(`  ${c} `), c);
  for (const bad of ['', null, 'ABC', 'ABCD-EFG0', 'ABCDEFGHJ']) assert.equal(readCode(bad), null);
});

test('소식에는 날짜와 부위만 들어간다', () => {
  const n = doneNews('A', DAY, [item('sq', 4), item('row', 2), item('run'), item('curl'), item('bench')], catalog);
  assert.deepEqual(n, { uid: 'A', kind: 'done', date: DAY, parts: ['하체', '등', '이두'], run: true });
  assert.equal(doneNews('A', DAY, [item('sq', 2, { ok: 0 })], catalog), null);
});

test('초대하고 수락하면 두 사람만 보는 게시판이 생긴다', async () => {
  const { s, A, B, code } = await linked(), seen = {};
  const stops = [A.watch(code, x => { seen.a = x; }), B.watch(code, x => { seen.b = x; })]; await tick();
  assert.equal(readBoard({ ...seen.a }, 'A', DAY).name, '고라니'); assert.equal(readBoard(seen.b, 'B', DAY).name, '떡');
  await A.put(code, doneNews('A', DAY, [item('sq')], catalog)); await B.put(code, { uid: 'B', kind: 'cheer', date: DAY }); await tick();
  assert.deepEqual(readBoard(seen.b, 'B', DAY).theirs.parts, ['하체']); assert.equal(readBoard(seen.a, 'A', DAY).cheered, true);
  // 세 번째 사람은 읽지도 쓰지도 못한다
  const c = s.as('C'), C = openBoard(c); let got; C.watch(code, x => { got = x; }); await tick(); assert.equal(got.error, 'permission-denied');
  await refused(C.put(code, { uid: 'C', kind: 'cheer', date: DAY })); await refused(C.leave(code, []));
  assert.equal(allowed({ store: s.store, auth: null, op: 'get', path: `boards/${code}` }), false);
  assert.equal(allowed({ store: s.store, auth: 'C', op: 'list', path: 'invites/x' }), false);
  stops.forEach(f => f());
});

test('번호는 하루가 지나면 못 쓰고, 한 번 이으면 다른 사람이 못 쓰고, 내 번호는 내가 못 쓴다', async () => {
  const s = fakeServer(), A = openBoard(s.as('A')), later = () => Date.now() + 25 * 3600e3, { code } = await A.invite('떡');
  await assert.rejects(A.peek(code), e => e.code === 'mine'); await assert.rejects(openBoard(s.as('B')).peek('ZZZZZZZZ'), e => e.code === 'no-invite');
  await assert.rejects(openBoard(s.as('B'), later).peek(code), e => e.code === 'expired');
  s.time = later(); await refused(openBoard(s.as('B')).accept(code, { by: 'A', name: '떡' }, '고라니', DAY)); s.time = null; // 시계를 속여도 서버가 막는다
  await refused(openBoard(s.as('B')).accept(code, { by: 'C', name: '떡' }, '고라니', DAY));
  await openBoard(s.as('B')).accept(code, { by: 'A', name: '떡' }, '고라니', DAY);
  await refused(openBoard(s.as('C')).accept(code, { by: 'A', name: '떡' }, '남', DAY));
});

test('규칙이 다른 칸과 남의 이름을 막는다', async () => {
  const { s, a, A, B, code } = await linked(), n = doneNews('A', DAY, [item('sq')], catalog);
  await A.put(code, n);
  for (const bad of [{ ...n, w: 100 }, { ...n, memo: '메모' }, { ...n, uid: 'B' }, { ...n, kind: 'spy' }, { ...n, parts: ['a', 'b', 'c', 'd'] }, { ...n, parts: '하체' }]) await refused(A.put(code, bad));
  await refused(a.fb.setDoc(a.fb.doc({}, 'boards', code, 'news', `${DAY}_done_B`), n));
  await refused(a.fb.setDoc(a.fb.doc({}, 'users', 'B', 'days', DAY), {}));
  const d = s.store.get(`boards/${code}`), ref = a.fb.doc({}, 'boards', code);
  await a.fb.setDoc(ref, { ...d, goal: 9 }); await refused(a.fb.setDoc(ref, { ...d, goal: 30 })); await refused(a.fb.setDoc(ref, { ...d, members: ['A', 'C'] }));
});

test('기록이 바뀌면 소식도 맞춰지고, 연결하기 전 운동은 올리지 않는다', async () => {
  const over = day => day.items, days = { '2026-12-20': { items: [item('row')] }, [DAY]: { items: [item('sq')] } }, args = { days, catalog, uid: 'A', since: DAY, today: DAY, overItems: over };
  const want = wantedNews(args); assert.deepEqual(Object.keys(want), [`${DAY}_done_A`]);
  let have = {}; const go = w => { const { put, del } = newsDiff({ have, want: w, uid: 'A', since: DAY, today: DAY }); for (const n of put) have[`${n.date}_${n.kind}_A`] = n; for (const id of del) delete have[id]; return [put.length, del.length]; };
  assert.deepEqual(go(want), [1, 0]); assert.deepEqual(go(want), [0, 0]);
  days[DAY].items.push(item('row', 3)); assert.deepEqual(go(wantedNews(args)), [1, 0]); assert.deepEqual(have[`${DAY}_done_A`].parts, ['등', '하체']);
  have[`${DAY}_done_B`] = { uid: 'B', kind: 'done', date: DAY, parts: [], run: true }; have[`${DAY}_cheer_A`] = { uid: 'A', kind: 'cheer', date: DAY };
  delete days[DAY]; assert.deepEqual(go(wantedNews(args)), [0, 1]); assert.deepEqual(Object.keys(have), [`${DAY}_done_B`, `${DAY}_cheer_A`]); // 상대 소식과 응원은 그대로
});

test('인터넷이 끊겼다 이어지면 소식이 가고, 끊으면 둘 다에서 사라진다', async () => {
  const { s, a, A, B, code } = await linked(), n = doneNews('A', DAY, [item('sq')], catalog); let seen; B.watch(code, x => { seen = x; }); await tick();
  a.offline(); const sent = A.put(code, n); await tick(); assert.deepEqual(seen.news, {}); a.online(); await sent; await tick(); assert.equal(Object.keys(seen.news).length, 1);
  await B.leave(code, Object.keys(seen.news)); await tick();
  assert.equal(seen, null); assert.deepEqual([...s.store.keys()].filter(k => k.startsWith('boards')), []);
  await A.cancel(code); assert.equal(s.store.size, 0);
});
