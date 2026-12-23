import test from 'node:test';
import assert from 'node:assert/strict';
import { setText, shareText } from '../src/lib/share-text.js';
import { convertBuddy } from '../src/lib/buddy-import.js';
import { makeBackup, readBundle, mergePlan } from '../src/lib/bundle.js';
import { buildHistory, lastRecord } from '../src/lib/history.js';
import { toKg } from '../src/lib/units.js';
import { weeklySets } from '../src/lib/weekly.js';
import { catalog, set, day } from './fixtures.mjs';

test('카톡에 붙여 넣는 글', () => {
  const d = day('2026-12-23', [
    ['bench', [set(40, 12, null, { t: 'warmup' }), set(80, 10, 1.5), set(80, 9, 1), set(85, 6, 0), { w: 80, r: 10, ok: 0 }], '그립 넓게\n팔꿈치 45도'],
    ['fly', [set(80, 12, 2, { u: 'lb' })]],
    ['legraise', [set(null, 20, 0)]],
    ['run', [{ sec: 1800, km: 5.2, ok: 1 }]],
    ['abd', [{ w: 45, r: 15, ok: 0 }]],
  ], { memo: '어깨 살짝 뻐근' });
  assert.equal(shareText(d, catalog, { '2026-12-23-0': { 3: {} } }, { includeDayMemo: true }), [
    '12월 23일 운동 (가슴, 복근, 유산소)', '',
    '바벨 벤치프레스 (신기록)', '40kg 12회 (워밍업)', '80kg 10, 9회', '85kg 6회', '메모: 그립 넓게 / 팔꿈치 45도', '',
    '다이나믹 체스트플라이', '80lb 12회', '',
    '행잉 레그레이즈', '맨몸 20회', '',
    '트레드밀', '30분 5.2km', '',
    `모두 5세트, ${Math.round(40 * 12 + 80 * 19 + 85 * 6 + toKg(80, 'lb') * 12).toLocaleString('ko-KR')}kg`, '어깨 살짝 뻐근',
  ].join('\n'));
  assert.equal(setText(set(62.5, 8, 1.5)), '62.5kg × 8회, R1.5');
  assert.equal(setText(set(null, 15, null, { t: 'partial' })), '맨몸 × 15회, 부분 반복');
});

const ex = (name, sets, extra = {}) => ({ name, muscle: '가슴', weightUnit: 'kg', targets: [], equipment: 'plate', loadBasis: 'total', sets, ...extra });
const bs = (weight, reps, extra = {}) => ({ weight, reps, rir: null, rpe: null, type: 'work', note: '', ...extra });
const buddy = {
  format: 'junsu-training-v1', exportedAt: '2026-12-23T00:00:00Z', body: [{ weight: 1 }], nutrition: [{ kcal: 1 }],
  workouts: [
    { date: '2026-12-05', gym: '회사 헬스장', sessionOrder: 2, note: '', exercises: [ex('트레드밀 옆 케이블컬', [bs(15, 12)], { targets: [{ muscle: '이두', role: 'primary' }], equipment: 'cable', loadBasis: 'display' })] },
    { date: '2026-12-05', gym: '동네 헬스장', sessionOrder: 1, note: ' 잠 부족 ', exercises: [
      ex('바벨 벤치프레스', [bs(40, 12, { type: 'warmup' }), bs(70, 10, { rir: 2, note: '그립 넓게' }), bs(70, 8, { rpe: 9.5 })], { targets: [{ muscle: '가슴', role: 'primary' }, { muscle: '삼두', role: 'secondary' }], equipment: 'barbell' }),
      ex('어시스트 풀업', [bs(20, 8, { type: 'assisted' })], { targets: [{ muscle: '광배', role: 'primary' }], loadBasis: 'assistance' }),
      ex('다이나믹 플라이', [bs(100, 10, { weightUnit: 'lb', type: 'partial' })], { targets: [{ muscle: '가슴', role: 'primary' }], loadBasis: 'display' }),
    ] },
    { date: '2026-12-08', gym: '동네 헬스장', sessionOrder: 1, note: '', exercises: [ex('바벨 벤치프레스', [bs(75, 6, { rir: 0 })], { equipment: 'barbell' }), ex('행잉 레그레이즈', [bs(null, 15)], { targets: [{ muscle: '복부', role: 'primary' }], equipment: 'bodyweight', loadBasis: 'bodyweight' })] },
  ],
};

test('트레이닝 버디 기록 가져오기', () => {
  const { days, catalog: cat, settings, report } = convertBuddy(buddy);
  assert.deepEqual(report, { days: 2, sets: 8, from: '2026-12-05', to: '2026-12-08' });
  const d = days['2026-12-05'];
  assert.deepEqual(d.items.map(it => cat[it.ex].name), ['바벨 벤치프레스', '어시스트 풀업', '다이나믹 플라이', '트레드밀 옆 케이블컬'], '하루에 두 번 한 날은 순서대로 이어 붙인다');
  assert.equal(d.memo, '잠 부족 / 2번째 운동은 회사 헬스장');
  assert.equal(settings.gyms.find(g => g.id === d.gym).name, '동네 헬스장');
  assert.deepEqual(d.items[0].sets, [{ w: 40, r: 12, rir: null, ok: 1, t: 'warmup' }, { w: 70, r: 10, rir: 2, ok: 1 }, { w: 70, r: 8, rir: 0.5, ok: 1 }]);
  assert.equal(d.items[0].memo, '2세트 그립 넓게');
  assert.deepEqual(d.items[2].sets[0], { w: 100, r: 10, rir: null, ok: 1, u: 'lb', t: 'partial' });
  const by = Object.fromEntries(Object.values(cat).map(x => [x.name, x]));
  assert.deepEqual([by['바벨 벤치프레스'].basis, by['바벨 벤치프레스'].type, by['바벨 벤치프레스'].m], ['bar', 'barbell', '가슴']);
  assert.deepEqual([by['어시스트 풀업'].m, by['어시스트 풀업'].s, by['어시스트 풀업'].basis], ['등', '광배', 'assist']);
  assert.deepEqual([by['행잉 레그레이즈'].m, by['행잉 레그레이즈'].basis, days['2026-12-08'].items[1].sets[0].w], ['복근', 'body', null]);
  assert.equal(lastRecord(buildHistory(days), d.items[0].ex, '2026-12-09').sets[0].w, 75, '다음에 할 때 지난 무게로 채워진다');
  assert.equal(by['트레드밀 옆 케이블컬'].mode, undefined, '이름에 유산소 기구가 있어도 케이블 종목은 무게와 횟수로 적는다');
  assert.equal(weeklySets(days, cat, d.date).main['이두'], 1);
  assert.match(shareText(d, cat), /트레드밀 옆 케이블컬\n15kg 12회/);
  assert.equal(readBundle(buddy).from, 'buddy');
  assert.throws(() => convertBuddy({ format: 'x' }));
});

test('백업의 날짜나 세트 구조가 잘못되면 가져오기 전에 파일 전체를 거절한다', () => {
  const date = '2026-12-01', valid = day(date, [['bench', [set(60, 10)]]]);
  const read = (key, d) => readBundle(makeBackup({ days: { [date]: valid, [key]: d }, catalog }));
  assert.throws(() => read('2026-02-30', day('2026-02-30', [])), /날짜/);
  assert.throws(() => read('2026-12-02', valid), /날짜/);
  for (const items of [null, {}, [{ ...valid.items[0], sets: {} }], [{ ...valid.items[0], sets: [null] }]]) {
    assert.throws(() => read(date, { ...valid, items }), /기록/);
  }
  const plan = day(date, [['bench', [{ r: null, ok: 0 }]], ['run', [{ sec: null, km: null, ok: 0 }]]]);
  assert.deepEqual(read(date, plan).days[date], plan, '아직 입력 중인 날짜도 보존한다');
});

test('트레이닝 버디의 날짜와 종목 목록을 변환 전에 확인한다', () => {
  const read = w => readBundle({ ...buddy, workouts: [...buddy.workouts, w] });
  assert.throws(() => read({ date: '2026-02-30', exercises: [] }), /날짜/);
  assert.throws(() => read({ exercises: [] }), /날짜/);
  assert.throws(() => read({ date: '2026-12-01', exercises: {} }), /기록/);
  assert.throws(() => read({ date: '2026-12-01', exercises: [ex('테스트', {})] }), /기록/);
});

test('백업을 다시 읽으면 그대로다', () => {
  const state = { days: { '2026-12-01': day('2026-12-01', [['bench', [set(60, 10)]]]) }, catalog, settings: { rest: 120, gyms: [{ id: 'g1', name: '가' }] }, routines: { r1: { id: 'r1', name: '가슴', items: [{ ex: 'bench', sets: [] }] } } };
  const back = readBundle(JSON.parse(JSON.stringify(makeBackup(state))));
  assert.deepEqual(back.days, state.days); assert.deepEqual(back.catalog, catalog);
  assert.equal(back.report.sets, 1);
  const plan = mergePlan({ days: {}, catalog: {}, routines: {}, settings: {} }, back, { overwrite: true });
  assert.deepEqual([plan.days, plan.catalog, plan.routines, plan.settings], [state.days, catalog, state.routines, state.settings]);
  assert.throws(() => readBundle({ schema: '?' }));
});

test('가져올 때 이미 있는 날과 내가 고친 종목은 지킨다', () => {
  const mine = day('2026-12-08', [['bench', [set(100, 1)]]]), bundle = readBundle(buddy), id = '어시스트 풀업';
  const edited = Object.values(bundle.catalog).find(x => x.name === id);
  const current = { days: { '2026-12-08': mine, '2026-12-05': { date: '2026-12-05', gym: null, memo: '', items: [] } }, catalog: { [edited.id]: { ...edited, name: '내가 바꾼 이름' } }, routines: {}, settings: { gyms: [], rest: 90 } };
  const plan = mergePlan(current, { ...bundle, settings: { ...bundle.settings, rest: 120, sound: true } });
  assert.deepEqual(plan.skipped, ['2026-12-08']);
  assert.deepEqual(Object.keys(plan.days), ['2026-12-05']);
  assert.equal(plan.catalog[edited.id], undefined);
  assert.equal(plan.settings.rest, undefined); assert.equal(plan.settings.sound, true);
  assert.equal(Object.keys(mergePlan(current, bundle, { overwrite: true }).days).length, 2);
  const again = mergePlan({ days: { ...current.days, ...plan.days }, catalog: { ...current.catalog, ...plan.catalog }, routines: {}, settings: { ...current.settings, ...plan.settings } }, bundle);
  assert.deepEqual([Object.keys(again.days), Object.keys(again.catalog), again.settings], [[], [], {}], '두 번 가져와도 겹치지 않는다');
});

test('먼저 쓰던 종목과 헬스장이 있으면 같은 이름끼리 이어진다', () => {
  const current = { days: { '2026-12-20': day('2026-12-20', [['d_바벨벤치프레스', [set(80, 5)]]], { gym: 'g_1' }) }, catalog: { d_바벨벤치프레스: { id: 'd_바벨벤치프레스', name: '바벨 벤치프레스', m: '가슴', gyms: ['g_1'] } }, routines: {}, settings: { gyms: [{ id: 'g_1', name: '동네헬스장' }] } };
  const plan = mergePlan(current, readBundle(buddy));
  assert.equal(plan.days['2026-12-05'].items[0].ex, 'd_바벨벤치프레스');
  assert.equal(plan.days['2026-12-05'].gym, 'g_1');
  assert.equal(Object.values(plan.catalog).filter(x => x.name === '바벨 벤치프레스').length, 0);
  assert.deepEqual(plan.settings.gyms.map(g => g.name), ['동네헬스장', '회사 헬스장']);
  assert.ok(Object.values(plan.catalog).every(x => x.gyms.every(g => plan.settings.gyms.some(y => y.id === g))), '종목이 가리키는 헬스장이 모두 있다');
  assert.equal(buildHistory({ ...current.days, ...plan.days }).d_바벨벤치프레스.length, 3 - 0);
});

test('아이디를 메일 모양으로 바꾸고 되돌린다', async () => {
  const { fromMail, idProblem, toMail } = await import('../src/lib/login-id.js');
  const home = 'x.firebaseapp.com', mail = /^[a-z0-9._-]{1,64}@[a-z.]+$/;
  for (const id of ['gorani', 'go.ra-ni_7', '고라니', '운동하는고라니입니다', 'gorani고', '..점']) {
    const m = toMail(id, home);
    assert.match(m, mail, id); assert.equal(fromMail(m, home), id); assert.equal(idProblem(id), '', id);
  }
  assert.equal(toMail(' Friend@Example.com ', home), 'friend@example.com');
  assert.equal(fromMail('friend@example.com', home), 'friend@example.com');
  assert.equal(toMail('고라니', home), toMail('고라니'.normalize('NFD'), home), '아이폰과 맥에서 자모가 나뉘어 와도 같은 아이디다');
  assert.equal(toMail('GORANI', home), toMail('gorani', home));
  assert.notEqual(toMail('eab3a0', home), toMail('고', home), '글자 값과 같은 영문 아이디와 섞이지 않는다');
  for (const bad of ['', '고', '고 라니', 'a@b', '아'.repeat(11)]) assert.ok(idProblem(bad), bad);
});
