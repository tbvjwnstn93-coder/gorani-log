import test from 'node:test';
import assert from 'node:assert/strict';
import { SINCE, drawTickets, displayProgress, friendsOf, rani, readArchive, readGame, seasonClaims, ticketsOf, validGameSettings } from '../src/lib/gacha.js';
import { addDays } from '../src/lib/dates.js';
import { makeBackup, mergePlan, readBundle } from '../src/lib/bundle.js';

const uid = 'acorn-test', date = n => addDays(SINCE, n);
const workout = (n, extra = {}) => ({ date: date(n), items: [{ k: 'a', ex: 'row', sets: Array(5).fill({ ok: 1, w: 1, r: 1, ...extra }) }] });
const old = { lead: 'space', friends: ['space'], ranis: ['space'], spots: { space: [1, 2] },
  pull_demo: [{ id: 'space' }], 'pull_v2_000000001_2026-12-23': [{ id: 'fox', at: '2026-12-23' }],
  'pair_d_2026-12-23': 1, 'pair_w_2026-12-20': 1 };
const blank = { days: {}, catalog: {}, routines: {}, settings: {} };
const backup = settings => readBundle(JSON.parse(JSON.stringify(makeBackup({ ...blank, settings }))));

test('옛 라니와 선물, 개인/친구 보상은 새 도감과 분리하고 백업에서 원본을 복원한다', () => {
  const settings = structuredClone(old), before = readGame({ ...settings, gift: 50 });
  assert.equal(before.lead, null);
  assert.deepEqual(before.pulls, []);
  assert.equal(ticketsOf({ [date(-1)]: workout(-1) }, before, undefined, SINCE), 1);
  assert.equal(before.nuts, 0);
  const { patch, got } = drawTickets(before, 1, uid, date(-1));
  assert.equal(rani(got[0].id).star, 3);
  const restored = mergePlan(blank, backup({ ...settings, ...patch })).settings;
  assert.deepEqual(readArchive(restored), readArchive(old));
  assert.deepEqual(readGame(restored).pulls, got);
  assert.equal(ticketsOf({}, readGame(restored)), 0);
  assert.deepEqual(settings, old);
});

test('도토리 30개, 같은 교환 두 번, 잔액 부족, 다음 뽑기권과 동시 사용', () => {
  const settings = {};
  for (let i = 1; i <= 11; i++) {
    const key = 'acorn_t_' + String(i).padStart(9, '0') + '_' + SINCE;
    settings[key] = [i === 1 ? { id: 'chef', at: SINCE } : { nuts: 3, at: SINCE }];
  }
  const g = readGame(settings), swap = (game, d = SINCE) => drawTickets(game, 'exchange', uid, d);
  assert.equal(g.nuts, 30);
  const a = swap(g), b = swap(g, date(1)), more = drawTickets(g, 1, uid, SINCE);
  assert.ok(rani(a.got[0].id));
  const merged = { ...settings, ...b.patch, ...a.patch }, game = readGame(merged);
  assert.deepEqual(game, readGame({ ...settings, ...a.patch }));
  assert.deepEqual([game.nuts, game.exchanged, game.numbered, game.pulls.length], [0, 1, 11, 2]);
  assert.deepEqual(swap(game).patch, {});
  const after = readGame({ ...merged, ...more.patch });
  assert.equal(after.numbered, 12);
  assert.equal(after.nuts, more.got[0].nuts ?? 0);
  assert.equal(after.pulls[1].id, a.got[0].id);
  assert.deepEqual(readGame(mergePlan(blank, backup(merged)).settings), game);
  assert.deepEqual(mergePlan({ ...blank, settings: merged }, backup({ ...settings, ...b.patch })).settings, {});
  const short = { ...settings, ['acorn_t_000000011_' + SINCE]: [{ nuts: 1, at: SINCE }] };
  assert.deepEqual(swap(readGame(short)).got, []);
  assert.throws(() => backup({ ...short, ...a.patch }));
});

test('열 번 한꺼번에 뽑거나 나눠 뽑거나 같고 번호 누락과 잘못된 결과를 거절한다', () => {
  const many = drawTickets(readGame({}), 10, uid, SINCE), settings = {};
  for (let i = 0; i < 10; i++) Object.assign(settings, drawTickets(readGame(settings), 1, uid, SINCE).patch);
  assert.deepEqual(settings, many.patch);
  const g = readGame(settings);
  assert.equal(g.numbered, 10);
  assert.equal(g.pulls.length, many.got.filter(p => p.id).length);
  assert.equal(g.nuts, many.got.reduce((sum, p) => sum + (p.nuts ?? 0), 0));
  const first = Object.keys(settings)[0];
  for (const item of [{ id: 'space' }, { nuts: 1 }, { nuts: 2 }, { id: 'chef', nuts: 1 }]) {
    assert.equal(validGameSettings({ ...settings, [first]: [{ ...item, at: SINCE }] }), false);
  }
  delete settings[first];
  assert.equal(validGameSettings(settings), false);
});

test('한 날짜에 한 번만 전시 자리를 계산하고 이전 운동, 미래, 준비세트, 미완료, 식사 기록은 제외한다', () => {
  const days = { [date(-1)]: workout(-1), [date(32)]: workout(32, { t: 'warmup' }),
    [date(33)]: workout(33, { ok: 0 }), [date(34)]: { items: [], protein: ['egg', 'egg', 'egg'] } };
  days[date(40)] = workout(40);
  for (let i = 0; i <= 30; i++) {
    if (i) days[date(i - 1)] = workout(i - 1);
    const { count, slots } = displayProgress(days, date(35));
    assert.equal(count, i);
    assert.equal(slots, [0, 3, 7, 14, 30].filter(n => n <= i).length);
  }
  assert.deepEqual(friendsOf([{ id: 'chef' }, { id: 'fox' }], ['chef', 'fox'], 1), ['chef']);
});

test('첫 주 이전 보상은 빼고 새 운동일의 동시 운동과 그때 처음 달성한 주간 보상만 지급한다', () => {
  const done = Object.fromEntries([-3, -2, -1, 0].map(n => [date(n), { me: 1, them: 1 }]));
  const settings = { ['pair_d_' + date(-1)]: 1 }, options = { done, settings, goal: 7, today: SINCE };
  const paid = seasonClaims(options);
  assert.equal(paid['pair_d_' + SINCE], 1);
  assert.equal(paid.acornOpeningWeek, 1);
  assert.deepEqual(seasonClaims({ ...options, settings: { ...settings, ...paid } }), {});
  assert.equal(ticketsOf({ [SINCE]: workout(0) }, readGame(paid), undefined, SINCE), 5);
  assert.equal(seasonClaims({ ...options, settings: old }).acornOpeningWeek, undefined);
  assert.deepEqual(seasonClaims({ ...options, today: date(-1) }), {});
});
