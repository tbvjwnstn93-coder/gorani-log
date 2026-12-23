import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARDIO_MIN, DAY_MAX, FOODS, GIFT, HARD, PAY, RANI, SINCE, SOFT, canCheck, careOf, food, left5, owned, payOf, pickupOf, pullKey, pullMany, pullOne, rani, readGame, ticketsOf } from '../src/lib/gacha.js';
import { addDays } from '../src/lib/dates.js';
import { makeBackup, mergePlan, readBundle } from '../src/lib/bundle.js';
import { isVoid } from '../src/lib/workout.js';
import { MUSCLES } from '../src/lib/muscles.js';
import { catalog, day, set } from './fixtures.mjs';

const seeded = s => () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x80000000; };
const star = p => rani(p.id).star;

test('라니 이름은 모두 라니로 끝나고 번호와 부위가 맞다', () => {
  assert.equal(new Set(RANI.map(r => r.id)).size, RANI.length);
  assert.equal(RANI.filter(r => !r.season).length, 24);
  for (const r of RANI) { assert.match(r.name, /라니$/); assert.ok(r.says); assert.ok(MUSCLES.some(m => m.id === r.part), r.name); }
});

test('첫 10번 안에 별 다섯, 10번마다 별 넷 이상, 40번 안에 별 다섯이 꼭 나온다', () => {
  for (let t = 1; t <= 300; t++) {
    const got = pullMany([], 200, { rnd: seeded(t), pickup: rani('king') });
    assert.ok(got.slice(0, GIFT).some(p => star(p) === 5));
    let a = 0, b = 0;
    for (const p of got) { a = star(p) === 5 ? 0 : a + 1; b = star(p) >= 4 ? 0 : b + 1; assert.ok(a < HARD && b < SOFT); }
  }
  // 운이 가장 나쁠 때
  const worst = pullMany([], 60, { rnd: () => 0.999, pickup: null });
  assert.deepEqual(worst.map((p, i) => (star(p) === 5 ? i + 1 : 0)).filter(Boolean), [GIFT, GIFT + HARD]);
  assert.equal(left5([]), GIFT); assert.equal(left5(worst.slice(0, 9)), 1); assert.equal(left5(worst.slice(0, 10)), HARD); assert.equal(left5(worst.slice(0, 13)), HARD - 3);
});

test('이달의 라니가 아니었으면 다음 별 다섯은 꼭 이달의 라니이고, 나머지는 없는 라니부터 나온다', () => {
  for (let t = 1; t <= 200; t++) {
    const five = pullMany([], 400, { rnd: seeded(t), pickup: rani('sleigh') }).filter(p => star(p) === 5);
    five.forEach((p, i) => { if (five[i - 1]?.lost) assert.equal(p.id, 'sleigh'); });
    const other = five.filter(p => p.id !== 'sleigh').map(p => p.id);
    assert.equal(new Set(other.slice(0, 6)).size, Math.min(6, other.length), '여섯이 다 모이기 전에는 겹치지 않는다');
  }
  assert.equal(pickupOf(2026, 12).id, 'sleigh'); assert.equal(pickupOf(2027, 1).season, undefined);
  assert.equal(new Set([1, 2, 3, 4, 5, 6].map(m => pickupOf(2027, m).id)).size, 6, '계절 라니가 없는 달에는 여섯이 돌아간다');
});

test('뽑기권은 적은 것으로만 받고, 많이 했다고 더 주지 않는다', () => {
  const sets = n => Array.from({ length: n }, () => set(60, 10)), run = (sec, more = {}) => ({ sec, km: null, ok: 1, ...more });
  const care = (list, extra) => careOf(day('2026-12-24', list, extra));
  assert.equal(payOf(careOf(undefined)), 0);
  assert.equal(care([['bench', sets(4)]]).workout, false);
  assert.equal(care([['bench', [...sets(4), set(40, 12, null, { t: 'warmup' })]]]).workout, false, '준비세트는 세지 않는다');
  assert.equal(payOf(care([['bench', sets(5)]])), PAY.workout);
  assert.equal(payOf(care([['bench', sets(40)]])), PAY.workout);
  // 유산소는 시간과 거리를 각각 하루치로 더한다
  assert.equal(care([['run', [run(CARDIO_MIN * 60 - 1)]]]).cardio, false);
  assert.equal(care([['run', [run(300), run(300)]]]).cardio, true);
  assert.equal(care([['run', [run(3600, { ok: 0 })]]]).cardio, false, '아직 안 한 유산소는 세지 않는다');
  assert.equal(care([['run', [{ sec: null, km: 3, ok: 1 }]]]).cardio, true, '거리만 적어도 센다');
  // 단백질은 먹은 것을 세 번 적어야 한다
  assert.equal(care([], { protein: ['egg', 'egg'] }).protein, false);
  assert.equal(care([], { protein: ['egg', 'meat', 'shake'] }).protein, true);
  assert.equal(payOf(care([['bench', sets(9)], ['run', [run(5400)]]], { protein: ['egg', 'meat', 'shake'] })), DAY_MAX);
  // 누르기만 하던 시안의 표시로는 받을 수 없다
  assert.equal(payOf(care([], { care: { cardio: 1, protein: 1 } })), 0);
  assert.equal(new Set(FOODS.map(f => f.id)).size, FOODS.length); assert.equal(food('없는 것').id, 'etc');
});

test('남은 뽑기권은 뽑기가 생긴 날 뒤의 기록과 뽑은 횟수로 센다', () => {
  const full = d => day(d, [['bench', Array.from({ length: 5 }, () => set(60, 10))]]), g = n => ({ gift: 0, pulls: Array(n).fill({ id: 'chef' }) });
  const before = addDays(SINCE, -1), next = addDays(SINCE, 1);
  const days = { [before]: full(before), [SINCE]: full(SINCE), [next]: { date: next, gym: null, memo: '', items: [], protein: ['egg', 'egg', 'egg'] } };
  assert.equal(ticketsOf(days, g(0), SINCE, SINCE), GIFT + 2, '내일 기록은 오늘 뽑기권에 포함되지 않는다');
  assert.equal(ticketsOf(days, g(0), SINCE, next), GIFT + 3, '가져온 옛 기록은 뽑기권이 되지 않는다');
  assert.equal(ticketsOf(days, g(5), SINCE, next), GIFT - 2);
  assert.equal(ticketsOf(days, g(50), SINCE, next), 0);
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map(d => canCheck(d, '2026-12-23')), [false, true, true, false]);
  assert.deepEqual(owned([{ id: 'chef' }, { id: 'chef' }, { id: 'king' }]), { chef: 2, king: 1 });
  assert.ok(pullOne([], { rnd: () => 0.5, pickup: null }).id);
});

test('라니와 음식 그림이 모두 있다', () => {
  for (const name of [...RANI.map(r => `rani-${r.id}`), ...FOODS.map(f => `food-${f.id}`), 'food-plate', 'run', 'bush-front', 'bush-back']) assert.ok(existsSync(new URL(`../assets/stickers/${name}.webp`, import.meta.url)), name);
});

test('두 기기에서 따로 뽑아도 합쳐지고, 뽑은 순서가 남는다', () => {
  const t = Date.parse('2026-12-24T10:00:00Z'), a = { [pullKey(t, 'aa')]: [{ id: 'chef', at: '2026-12-24' }] }, b = { [pullKey(t + 5, '00')]: [{ id: 'king', at: '2026-12-24' }, { id: 'run', at: '2026-12-24' }] };
  assert.deepEqual(readGame({ rest: 120, ...b, ...a, lead: 'king' }), { pulls: [{ id: 'chef', at: '2026-12-24' }, { id: 'king', at: '2026-12-24' }, { id: 'run', at: '2026-12-24' }], lead: 'king', gift: 0 });
  assert.deepEqual(readGame({}), { pulls: [], lead: null, gift: 0 });
  assert.deepEqual(readGame({ [pullKey(t, 'zz')]: [{ id: '없어진 라니' }, { id: 'fox' }] }).pulls, [{ id: 'fox' }]);
  assert.ok(pullKey(t, 'zz') < pullKey(t + 1, '00') && pullKey(t, '00') < pullKey(Date.parse('2060-01-01'), '00'));
});

test('단백질만 적은 날도 남고, 백업과 가져오기에 뽑은 라니와 단백질이 들어간다', () => {
  assert.equal(isVoid({ date: SINCE, gym: null, memo: '', items: [], protein: ['egg'] }), false);
  assert.equal(isVoid({ date: SINCE, gym: null, memo: '', items: [], protein: [] }), true);
  const k1 = pullKey(1, '00'), k2 = pullKey(2, '00'), eaten = { date: SINCE, gym: null, memo: '', items: [], protein: ['egg'] };
  const file = readBundle(JSON.parse(JSON.stringify(makeBackup({ days: { [SINCE]: day(SINCE, [['bench', [set(60, 10)]]]) }, catalog, routines: {}, settings: { [k1]: [{ id: 'chef' }], [k2]: [{ id: 'fox' }] } }))));
  const plan = mergePlan({ days: { [SINCE]: eaten }, catalog, routines: {}, settings: { [k1]: [{ id: 'chef' }] } }, file);
  assert.equal(plan.days[SINCE].items.length, 1); assert.deepEqual(plan.days[SINCE].protein, ['egg'], '운동을 가져와도 그날 적은 단백질은 남는다');
  assert.deepEqual(plan.settings, { [k2]: [{ id: 'fox' }] }, '이미 있는 뽑기는 두 번 들어가지 않는다');
});

test('밭에는 가진 라니만 다섯 마리까지 나온다', async () => {
  const { FRIENDS, friendsOf } = await import('../src/lib/gacha.js'), p = ids => ids.map(id => ({ id }));
  const pulls = p(['chef', 'king', 'run', 'chef', 'ninja', 'wash', 'drink', 'fox']);
  assert.deepEqual(friendsOf([], undefined), []);
  assert.deepEqual(friendsOf(pulls, undefined), ['fox', 'king', 'ninja', 'drink', 'wash'], '고르기 전에는 별이 많은 라니부터');
  assert.deepEqual(friendsOf(pulls, ['run', 'dragon', 'run', 'chef']), ['run', 'chef']);
  assert.deepEqual(friendsOf(pulls, []), [], '모두 들여보낼 수 있다');
  assert.equal(friendsOf(pulls, ['chef', 'king', 'run', 'ninja', 'wash', 'drink']).length, FRIENDS);
});
