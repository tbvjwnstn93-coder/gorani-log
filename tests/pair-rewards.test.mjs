import test from 'node:test';
import assert from 'node:assert/strict';
import { doneDays, newClaims, pairCount } from '../src/lib/pair.js';
import { readBoard } from '../src/lib/friend.js';
import { todayKey } from '../src/lib/dates.js';
import { GIFT, readGame, ticketsOf } from '../src/lib/gacha.js';
import { makeBackup, readBundle, mergePlan } from '../src/lib/bundle.js';
import { cardWords } from '../src/ui/friend.js';
import { fakeServer } from './rules-sim.mjs';
import { door } from '../src/data/friend-door.js';
import { forget, watchLink } from '../src/ui/friend-link.js';
import { PairWeek, claimPairTickets } from '../src/ui/pair.js';
import { hush, today, toast, user } from '../src/ui/state.js';
import { W } from '../src/ui/friend-words.js';
import * as S from '../src/data/store.js';
import { day, set } from './fixtures.mjs';

const d = n => '2026-12-' + n;
const both = dates => Object.fromEntries(dates.flatMap(date => ['A', 'B'].map(uid => [
  date + '_done_' + uid, { uid, date, kind: 'done', parts: ['등'] },
])));
const board = news => ({ members: ['A', 'B'], names: { A: 'A', B: 'B' }, news, goal: 7, since: d(21) });
const claims = (b, settings = {}, didOn = () => true, today = d(25)) => newClaims({
  done: doneDays(b, 'A', today), goal: b.goal, today, settings, didOn,
});

test('주간 현황과 지급 모두 연결 전, 내일, 다른 사람, 잘못된 날짜를 제외한다', () => {
  const b = board({ ...both([20, 21, 22, 23, 24].map(d)), ...both(['2026-13-01']),
    extra: { kind: 'done', uid: 'C', date: d(23) } });
  delete b.news[d(23) + '_done_B'];
  const v = readBoard(b, 'A', d(23));
  assert.deepEqual(v.week.both, [d(21), d(22)]);
  assert.equal(v.week.slots.length, 5);
  assert.equal(v.week.full, false);
  assert.deepEqual(claims(b, {}, undefined, d(23)), { 'pair_d_2026-12-21': 1, 'pair_d_2026-12-22': 1 });
  assert.equal(readBoard(b, 'A', d(21)).before, null);
  assert.equal(readBoard(b, 'A', d(24)).week.full, true);
});

test('내 운동이 삭제되면 남은 다른 날로 채우고 복원해도 두 장 한도를 지킨다', () => {
  const had = Object.freeze({ 'pair_d_2026-12-23': 1, 'pair_d_2026-12-24': 1 });
  const b = board(both([23, 24, 25].map(d))), did = date => date !== d(23);
  const patch = claims(b, had, did);
  assert.deepEqual(patch, { 'pair_d_2026-12-25': 1 });
  const all = { ...had, ...patch };
  assert.equal(pairCount(all, did, d(25)), 2);
  assert.equal(pairCount(all, () => true, d(25)), 2);
  assert.deepEqual(claims(b, all, did), {});
});

test('게시판에만 남은 내 운동으로 일일 또는 주간 보상을 새로 주지 않는다', () => {
  const b = board(both([21, 22, 23, 24].map(d)));
  assert.deepEqual(claims(b, {}, () => false), {});
  assert.deepEqual(claims(b, {}, date => date === d(24)), { 'pair_d_2026-12-24': 1 });
  const date = d(24), game = readGame({ ['pair_d_' + date]: 1 });
  const balance = sets => ticketsOf({ [date]: day(date, [['bench', sets]]) }, game, undefined, date);
  assert.equal(balance([set(1, 1, 2, { t: 'warmup' })]), GIFT);
  assert.equal(balance([{ ok: 1, sec: 30 }]), GIFT + 1);
});

test('주간 뽑기권은 일요일 키만 세고 손상된 백업은 저장 전에 거절한다', () => {
  const base = { days: {}, catalog: {}, routines: {}, settings: {} };
  const ok = { 'pair_w_2026-12-20': 1, 'pair_d_2026-12-23': 1 };
  const file = settings => makeBackup({ ...base, settings });
  for (const bad of [{ 'pair_w_2026-12-21': 1 }, { 'pair_d_2026-00-00': 1 }, { 'pair_d_2026-12-22': 2 }]) {
    const settings = { ...ok, ...bad };
    assert.equal(pairCount(settings, () => true, d(25)), 2);
    assert.deepEqual(claims(board(both([d(24)])), settings), { 'pair_d_2026-12-24': 1 });
    assert.throws(() => readBundle(file(settings)), /뽑기/);
  }
  assert.deepEqual(mergePlan(base, readBundle(file(ok))).settings, ok);
});

test('운동 기록과 설정이 다 오고 미전송과 충돌이 없을 때만 보상을 정산한다', t => {
  t.after(() => S.resetStore());
  const ready = { ready: true, online: true, linkReady: true, newsReady: true };
  S.status.value = ready;
  assert.ok(W.settled());
  for (const bad of [{ newsReady: false }, { linkReady: false }, { pending: 1 }, { queued: true }, { unsynced: 1 }, { writeError: 'offline' }]) {
    S.status.value = { ...ready, ...bad };
    assert.equal(W.settled(), false);
  }
  S.status.value = ready;
  S.conflicts.value = { [d(23)]: null };
  assert.equal(W.settled(), false);
});

const beforeStart = todayKey(new Date(2026, 11, 24, 3, 59)), start = todayKey(new Date(2026, 11, 24, 4));
const opening = { 'pair_w_2026-12-20': 1 }, paidOpening = { ...opening, acornOpeningWeek: 1 };

test('다른 기기에서 첫 주 보상이 먼저 와도 24일 새벽 4시부터 잔액에 넣는다', () => {
  const game = readGame(paidOpening);
  assert.equal(ticketsOf({}, game, undefined, beforeStart), GIFT);
  assert.equal(ticketsOf({}, game, undefined, start), GIFT + 1);
  assert.equal(ticketsOf({}, readGame(opening), undefined, start), GIFT);
});

test('친구가 운동해도 보상 시작 전에는 오늘 하면 받는다고 안내하지 않는다', t => {
  const original = today.value;
  t.after(() => { today.value = original; });
  const visit = date => {
    today.value = date;
    const b = board({ [date + '_done_B']: { uid: 'B', date, kind: 'done', parts: ['등'] } });
    return cardWords(readBoard(b, 'A', date)).sub;
  };
  assert.doesNotMatch(visit(beforeStart), /뽑기권/);
  assert.match(visit(start), /뽑기권 1장/);
});

test('주간 소식은 이전 시즌에 받은 보상과 이번 시즌에 받은 보상을 구분한다', t => {
  const original = today.value;
  t.after(() => { S.resetStore(); today.value = original; });
  const b = board(both([21, 22, 23, 24].map(d)));
  const hint = (date, settings) => {
    today.value = date;
    S.restore({ settings, meta: true });
    const { children } = PairWeek({ v: readBoard(b, 'A', date) }).props;
    return children[0].props.children.find(child => child.type === 'small').props.children;
  };
  assert.match(hint(beforeStart, paidOpening), /새벽 4시/);
  assert.match(hint(start, opening), /이전 시즌/);
  assert.match(hint(start, paidOpening), /이번 주 뽑기권 1장 받았어요/);
  assert.match(hint(d(27), { 'pair_w_2026-12-27': 1 }), /이번 주 뽑기권 1장 받았어요/);
});

test('같이 운동한 날에도 뽑기와 응원 소식을 함께 보여 준다', () => {
  const b = board(both([d(23)]));
  b.news[d(23) + '_pull_B'] = { kind: 'pull', uid: 'B', date: d(23), rani: 'space' };
  b.news[d(23) + '_cheer_B'] = { kind: 'cheer', uid: 'B', date: d(23) };
  const words = cardWords(readBoard(b, 'A', d(23)));
  assert.match(words.title, /둘 다/);
  assert.match(words.sub, /우주가라니/);
  assert.match(words.sub, /떡/);
});

test('동기화가 끝나면 한 번만 저장하고, 다시 시작하거나 연결을 끊어도 이미 받은 장수를 보존한다', async t => {
  const server = fakeServer(), code = 'ABCDEFGH', path = 'boards/' + code;
  const { news, ...head } = board(both([27, 28, 29, 30].map(d)));
  server.store.set(path, head);
  for (const [key, note] of Object.entries(news)) server.store.set(path + '/news/' + key, note);
  t.mock.method(door, 'open', async () => server.as('A'));
  const original = today.value, writes = [];
  today.value = d(30); user.value = { uid: 'A' };
  const days = Object.fromEntries([27, 28, 29, 30].map(n => [d(n), day(d(n), [['row', [set(1, 1)]]])]));
  const start = { days, settings: { friend: { code, on: 1 } }, meta: true };
  S.restore(start);
  S.attachBackend({ saveMeta: async (name, patch) => writes.push([name, patch]) });
  S.status.value = { ...S.status.value, ready: true, linkReady: true, newsReady: false };
  const stop = watchLink();
  t.after(async () => { stop(); await forget(); S.resetStore(); hush(); user.value = undefined; today.value = original; });
  await new Promise(resolve => setImmediate(resolve));
  claimPairTickets();
  assert.equal(writes.length, 0);
  S.status.value = { ...S.status.value, newsReady: true };
  claimPairTickets();
  await new Promise(resolve => setImmediate(resolve));
  const paid = { 'pair_d_2026-12-27': 1, 'pair_d_2026-12-28': 1, 'pair_w_2026-12-27': 1 };
  assert.deepEqual(writes, [['settings', paid]]);
  assert.match(toast.value.text, /3장/);
  const balance = () => ticketsOf(S.days.value, readGame(S.settings.value), undefined, today.value);
  assert.equal(balance(), GIFT + 3);
  S.restore({ ...start, settings: { ...start.settings, ...paid } });
  claimPairTickets();
  assert.equal(writes.length, 1);
  S.receiveMeta('settings', { ...paid, friend: null });
  assert.equal(balance(), GIFT + 3);
  assert.deepEqual(S.days.value, days);
});
