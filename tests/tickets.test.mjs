import test from 'node:test';
import assert from 'node:assert/strict';
import { careOf, drawTickets, GIFT, payOf, pickupOf, pullKey, rani, readGame, SINCE, ticketsOf, validGameSettings } from '../src/lib/gacha.js';
import { addDays, todayKey } from '../src/lib/dates.js';
import { makeBackup, readBundle, mergePlan } from '../src/lib/bundle.js';
import * as S from '../src/data/store.js';
import { clearDraw, game, pull, stage, tickets } from '../src/ui/draw-tab.js';
import { hush, today, user } from '../src/ui/state.js';

const date = SINCE, next = addDays(date, 1);
const cardio = (km, sec = null) => ({ ok: 1, km, sec });
const walk = (...sets) => ({ date, items: [{ k: 'walk', ex: 'walk', sets }] });
const uid = 'fixture';
function enter(settings = {}, days = {}, who = uid) {
  S.resetStore();
  user.value = { uid: who }; today.value = date;
  S.restore({ days, settings, meta: true });
  S.status.value = { ...S.status.value, ready: true, online: false };
}
test.afterEach(() => { clearDraw(); hush(); S.resetStore(); user.value = undefined; today.value = todayKey(); });

test('거리만 적은 뒤 시간도 입력하면 보상 한 장을 유지한다', () => {
  for (const sec of [null, 300, 600]) {
    const care = careOf(walk(cardio(2.5, sec)));
    assert.equal(payOf(care), 1); assert.equal(care.km, 2.5); assert.equal(care.sets, 0);
  }
  assert.equal(careOf(walk(...Array(10).fill(cardio(0.1, 5)))).cardio, true);
  assert.equal(careOf(walk(cardio(0.5, 120), { ok: 1, km: 0.5 })).cardio, true);
  assert.equal(careOf(walk(cardio(0.9, 599), { ok: 0, km: 1, sec: 600 })).cardio, false);
  for (const t of ['drop', 'assist', 'partial', 'work', 'warmup']) {
    assert.equal(careOf(walk(...Array(5).fill({ ok: 1, t }))).workout, t !== 'warmup');
  }
});

test('이미 입력한 내일 운동은 새벽 4시가 지나야 지급한다', () => {
  enter({}, { [next]: { ...walk(cardio(2, 600)), date: next } });
  today.value = todayKey(new Date(2026, 11, 25, 3, 59));
  assert.equal(tickets(), GIFT);
  today.value = todayKey(new Date(2026, 11, 25, 4, 0));
  assert.equal(tickets(), GIFT + 1);
});

function offline(steps, at = date, previous = {}) {
  let settings = previous;
  for (const n of steps) settings = { ...settings, ...drawTickets(readGame(settings), n, uid, at).patch };
  return settings;
}
function offlineUI(steps) {
  enter();
  for (const n of steps) { pull(n); assert.equal(stage.value.got.length, n); clearDraw(); }
  return structuredClone(S.saved.value);
}
test('동일한 시작권을 두 기기에서 열어도 한 번만 집계하고 다음 보상이 바로 쌓인다', () => {
  const a = offlineUI([1]), b = offlineUI([1]), c = offline([1]);
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  assert.equal(JSON.stringify(a).includes(uid), false);
  enter({ ...a, ...b });
  assert.equal(game().pulls.length, GIFT); assert.equal(tickets(), 0);
  assert.equal(rani(game().pulls[0].id).star, 3);
  S.updateDay(date, d => { d.items = walk(cardio(null, 600)).items; });
  assert.equal(tickets(), 1);
  pull(1); assert.equal(game().numbered, 2); assert.equal(tickets(), 0);
});

test('같은 번호를 다른 날 열어도 순서와 무관하게 먼저 연 기록으로 합치고 나머지를 보존한다', () => {
  const a = offline([1, 1, 1, 1, 1]), b = offline([10], '2027-01-03');
  const first = readGame({ ...a, ...b }), reverse = readGame({ ...b, ...a });
  assert.deepEqual(first, reverse);
  assert.equal(first.numbered, 10);
  assert.deepEqual(first, readGame(offline([5], '2027-01-03', a)));
  const s = { settings: { ...b, ...a }, days: {}, catalog: {}, routines: {} };
  const file = readBundle(JSON.parse(JSON.stringify(makeBackup(s))));
  const plan = mergePlan({ ...s, settings: {} }, file);
  assert.deepEqual(readGame(plan.settings), first);
  assert.equal(ticketsOf({}, first), 0);
});

test('옛 기록은 남아 있고 새 뽑기권은 두 기기에서 겹쳐도 한 번만 쓴다', () => {
  const legacy = { [pullKey(1, 'aa')]: Array(3).fill({ id: 'chef' }) };
  const a = offline([1], date, legacy), b = offline([1], next, legacy);
  enter({ ...b, ...a });
  assert.equal(tickets(), 0);
  assert.equal(game().pulls.length, 1);
  assert.deepEqual(S.saved.value[Object.keys(legacy)[0]], Object.values(legacy)[0]);
});

test('계정마다 추첨 순서가 다르고 첫 별 셋과 이달의 라니 규칙은 유지된다', () => {
  const outcomes = new Set();
  for (let i = 0; i < 40; i++) {
    const { got } = drawTickets(readGame({}), 120, 'fixture' + i, date);
    outcomes.add(got.slice(0, 20).map(p => p.id ?? p.nuts).join());
    let lost = false;
    assert.equal(rani(got[0].id).star, 3);
    for (const p of got) {
      const star = rani(p.id)?.star;
      if (star === 5) {
        if (lost) assert.equal(p.id, pickupOf(2026, 12).id);
        lost = !!p.lost;
      }
    }
  }
  assert.equal(outcomes.size, 40);
});

test('손상된 기록으로 첫 화면이 멈추거나 잘못된 잔액으로 뽑히지 않는다', () => {
  for (const broken of [[null], null, 1, {}, [], [{ id: 'chef', at: 'wrong' }], [{ id: 'unknown' }]]) {
    const settings = { [pullKey(123, 'ab')]: broken };
    enter(settings);
    assert.equal(validGameSettings(settings), false); assert.ok(game().damaged);
    assert.equal(tickets(), 0); pull(1); assert.equal(stage.value, null);
    assert.deepEqual(S.saved.value, settings);
  }
  const lost = offline([1, 1]);
  delete lost[Object.keys(lost)[0]];
  assert.equal(validGameSettings(lost), false);
});

test('계정 전환 때 뽑기 결과와 화면 잠금을 함께 푼다', t => {
  const classes = new Set(['pulling']);
  const old = globalThis.document;
  globalThis.document = { documentElement: { classList: { remove: v => classes.delete(v) } } };
  t.after(() => { globalThis.document = old; });
  enter(); pull(1); assert.equal(stage.value.got.length, 1);
  clearDraw(); enter({}, {}, 'another');
  assert.equal(stage.value, null); assert.equal(classes.size, 0);
  assert.deepEqual(game().pulls, []); assert.equal(tickets(), 1);
});

test('월이 달라도 같은 번호의 백업은 한 번만 합치고 도감에 없는 대표 라니를 내세우지 않는다', () => {
  const a = offline([10], '2026-12-31'), b = offline([10], '2027-01-01');
  const before = { settings: b, days: {}, catalog: {}, routines: {} };
  const file = readBundle(makeBackup({ ...before, settings: a }));
  assert.deepEqual(mergePlan(before, file).settings, {});
  const merged = { ...a, ...b };
  const missing = ['fox', 'king', 'dragon', 'sleigh', 'space', 'fight', 'guard'].find(id => !readGame(merged).pulls.some(p => p.id === id));
  assert.ok(missing);
  assert.equal(readGame({ ...merged, acornLead: missing }).lead, null);
  const kept = readGame(merged).pulls[0].id;
  assert.equal(readGame({ ...merged, acornLead: kept }).lead, kept);
});
