import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HP, REST, bossPatch, cardPatch, fight, fightPatch, foeOf, levelAt, newTrip, offerOn, ready, teamOf, tripOf } from '../src/lib/trip.js';
import { COST, RANI, drawTickets, readGame, validGameSettings } from '../src/lib/gacha.js';
import { makeBackup, readBundle } from '../src/lib/bundle.js';
import { SKILLS } from '../src/ui/skill-fx.js';
import { day, set } from './fixtures.mjs';

const WEEK = '2027-01-03', D = n => `2027-01-${String(3 + n).padStart(2, '0')}`; // 일요일
const work = n => ({ [D(n)]: day(D(n), [['row', Array.from({ length: 5 }, () => set(40, 10))]]) });
const at = (settings, days, today, more) => tripOf({ settings, days, today, partsOf: () => ['등'], ...more });
const go = (settings, days, today) => { const v = at(settings, days, today), t = teamOf([{ id: 'swim' }]); return { ...settings, ...fightPatch(v, fight(v.trip, t, foeOf(v.trip), ['등']), t) }; };

test('본세트 다섯 개를 한 날만 싸움이 되고, 한 날에 한 번이다', () => {
  const days = { ...work(1), [D(2)]: day(D(2), [['row', [set(40, 10)]]]) };
  assert.equal(at({}, days, D(2)).pending, D(1));
  const s = go({}, days, D(2)), v = at(s, days, D(2));
  assert.equal(v.pending, null); assert.equal(v.fights.length, 1); assert.equal(v.choose.date, D(1));
});

test('능력 후보는 다시 켜도 같고, 고르면 쌓인다', () => {
  const days = work(1), s = go({}, days, D(1)), v = at(s, days, D(1)), list = offerOn(v, v.choose, 'u');
  assert.deepEqual(offerOn(at(structuredClone(s), days, D(1)), v.choose, 'u'), list); assert.equal(new Set(list).size, 3);
  const after = at({ ...s, ...cardPatch(v.choose, list[0]) }, days, D(1));
  assert.deepEqual(after.trip.cards, [list[0]]); assert.equal(after.choose, null);
});

test('쉬는 날마다 체력이 차고 넘치지 않는다. 오늘은 아직 쉰 날이 아니다', () => {
  const days = work(1), s = { trip_d_2027_x: 1, [`trip_d_${D(1)}`]: { n: 1, hp: 12, win: 1, team: [], card: 'paw' } };
  assert.equal(at(s, days, D(2)).trip.hp, 12); assert.equal(at(s, days, D(3)).trip.hp, 12 + REST); assert.equal(at(s, days, D(6)).trip.hp, HP);
});

test('보스는 토요일에 나오고 일요일까지 남는다. 운동을 안 한 주에는 없다', () => {
  const days = work(1), s = { [`trip_d_${D(1)}`]: { n: 1, hp: 30, win: 1, team: [], card: 'paw' } };
  assert.equal(at(s, days, D(5)).boss, false); assert.equal(at(s, days, D(6)).boss, true);
  const sun = at(s, days, D(7)); assert.equal(sun.late, true); assert.equal(sun.boss, true); assert.equal(sun.week, WEEK);
  assert.equal(at(s, days, D(7), { skipLate: true }).week, D(7)); assert.equal(at(s, days, D(8)).week, D(7));
  assert.equal(at({}, {}, D(6)).boss, false); assert.equal(at({}, {}, D(7)).late, undefined);
});

test('이기면 도토리와 단계가 오르고, 지면 단계만 내려간다', () => {
  const win = { trip_b_2027_bad: 1, ['trip_b_2027-01-03']: { win: 1, at: D(6) } };
  assert.equal(readGame(win).nuts, 5); assert.equal(levelAt(win, WEEK), 1); assert.equal(levelAt(win, D(7)), 2);
  assert.equal(levelAt({ ...win, ['trip_b_2027-01-10']: { win: 0, at: D(13) } }, D(14)), 1);
  const v = { week: WEEK }; assert.deepEqual(bossPatch(v, { win: true }, D(6)), { ['trip_b_2027-01-03']: { win: 1, at: D(6) } });
});

test('보스에게 받은 도토리로 교환한 기록도 백업에서 그대로 읽힌다', () => {
  const t = (n, v) => [`acorn_t_${String(n).padStart(9, '0')}_${D(0)}`, [{ ...v, at: D(0) }]];
  const base = Object.fromEntries([t(1, { id: 'chef' }), ...Array.from({ length: 9 }, (_, i) => t(i + 2, { nuts: 3 }))]); // 27개
  assert.ok(readGame(base).nuts < COST);
  const rich = { ...base, ['trip_b_2027-01-03']: { win: 1, at: D(6) } }, swap = drawTickets(readGame(rich), 'exchange', 'u', D(6));
  const all = { ...rich, ...swap.patch }, g = readGame(all);
  assert.equal(swap.got.length, 1); assert.equal(g.damaged, undefined); assert.equal(g.nuts, 2);
  assert.ok(readBundle(makeBackup({ days: {}, catalog: {}, routines: {}, settings: all })));
  assert.equal(readGame({ ...base, ...swap.patch }).damaged, true, '이긴 기록 없이 교환만 있으면 맞지 않는다');
  assert.equal(validGameSettings({ ['trip_b_2027-01-04']: { win: 1, at: D(6) } }), false); assert.equal(validGameSettings({ tripTeam: ['chef'] }), true);
});

test('라니마다 기술이 있고, 같은 팀은 같은 결과가 나온다', () => {
  assert.deepEqual([...SKILLS].sort(), RANI.map(r => r.id).sort());
  const t = { ...newTrip(2), cards: CARDS.map(c => c.id) }, team = [{ id: 'fox', copy: 2 }], boss = foeOf(t, true);
  assert.deepEqual(fight(ready(t), team, boss, ['둔근']), fight(ready(t), team, boss, ['둔근']));
});
