import test from 'node:test';
import assert from 'node:assert/strict';
import { todayKey, monthWeeks, weekStart, agoText, isDateKey, durationText, shiftMonth } from '../src/lib/dates.js';
import { classify } from '../src/lib/classify.js';
import { guessBrand } from '../src/lib/brands.js';
import { platesPerSide, platesText, kgHint, num } from '../src/lib/units.js';
import { dayStats, spanMinutes, newItem, planSet, dayMuscles, missing, changeWeight, finishSet } from '../src/lib/workout.js';
import { buildHistory, lastRecord, judge, target, bests, e1rm } from '../src/lib/history.js';
import { allRecords, recordCount, recordSummary } from '../src/lib/records.js';
import { weeklySets, lastTrained, goalProgress } from '../src/lib/weekly.js';
import { filterExercises, facets, rankExercises, initials, matches } from '../src/lib/search.js';
import { fieldProgress, unlockedAt, goranis, HURDLES, STAGES } from '../src/lib/field.js';
import { DEFAULTS } from '../src/lib/defaults.js';
import { MUSCLES } from '../src/lib/muscles.js';
import { catalog, set, day } from './fixtures.mjs';

test('하루는 새벽 4시에 바뀐다', () => {
  assert.equal(todayKey(new Date(2026, 11, 23, 3, 59)), '2026-12-22');
  assert.equal(todayKey(new Date(2026, 11, 23, 4, 0)), '2026-12-23');
  assert.equal(todayKey(new Date(2027, 0, 1, 1, 0)), '2026-12-31');
});

test('달력과 주 계산', () => {
  assert.equal(weekStart('2026-12-23'), '2026-12-20');
  assert.equal(weekStart('2026-12-20'), '2026-12-20');
  assert.equal(weekStart('2026-12-20', 1), '2026-12-14');
  const w = monthWeeks(2027, 1);
  assert.equal(w[0][0].key, '2026-12-27');
  assert.equal(w.at(-1).at(-1).key, '2027-02-06');
  assert.equal(monthWeeks(2026, 2).length, 4);
  assert.deepEqual(shiftMonth(2026, 12, 1), [2027, 1]);
  assert.deepEqual(shiftMonth(2027, 1, -1), [2026, 12]);
  assert.equal(agoText('2026-12-20', '2026-12-23'), '3일 전');
  assert.equal(isDateKey('2026-02-30'), false);
  assert.equal(durationText(67), '1시간 7분');
});

test('이름으로 부위, 브랜드, 종류를 짐작한다', () => {
  const c = n => { const x = classify(n); return [x.m, x.s, x.brand, x.type]; };
  assert.deepEqual(c('Hammer Strength 인클라인 체스트 프레스'), ['가슴', '윗가슴', 'hammer', 'plate']);
  assert.deepEqual(c('Hammer 플랫 벤치프레스'), ['가슴', '중간 가슴', 'hammer', 'plate']);
  assert.deepEqual(c('덤벨 해머컬'), ['이두', '이두', null, 'dumbbell']);
  assert.deepEqual(c('뉴텍 버티컬 풀다운'), ['등', '광배', 'newtech', 'pin']);
  assert.deepEqual(c('USP 바이셉스컬').slice(0, 2), ['이두', '이두']);
  assert.deepEqual(c('힙 어덕션').slice(0, 2), ['하체', '내전근']);
  assert.deepEqual(c('힙 어브덕션').slice(0, 2), ['둔근', '중둔근']);
  assert.deepEqual(c('원암 케이블 사레레'), ['어깨', '측면 어깨', null, 'cable']);
  assert.equal(classify('어시스트 풀업').basis, 'assist');
  assert.equal(classify('팀버핏 수업').mode, 'time');
  assert.equal(guessBrand('Iso-Lateral High Row'), 'hammer');
  assert.equal(guessBrand('바벨컬'), null);
});

test('기본 종목은 모두 부위와 종류가 정해져 있고 이름이 겹치지 않는다', () => {
  const muscles = new Set(MUSCLES.map(m => m.id));
  for (const e of DEFAULTS) { assert.ok(muscles.has(e.m), e.name); assert.ok(e.s, e.name); assert.ok(e.type, e.name); }
  assert.equal(new Set(DEFAULTS.map(e => e.id)).size, DEFAULTS.length);
});

test('원판 계산과 파운드 표시', () => {
  assert.deepEqual(platesPerSide(90, 20).plates, [25, 10]);
  assert.deepEqual(platesPerSide(80, 0).plates, [25, 15]);
  assert.equal(platesText(platesPerSide(62.5, 20)), '20 + 1.25');
  assert.equal(platesText(platesPerSide(61, 20)), '20 (0.5 모자람)');
  assert.deepEqual(platesPerSide(20, 20).plates, []);
  assert.equal(kgHint(80, 'lb'), '약 36.3kg');
  assert.equal(kgHint(80, 'kg'), '');
  assert.equal(num(37.5), '37.5'); assert.equal(num(0), '0'); assert.equal(num(null), '');
});

test('새 종목은 지난번 세트로 채우고 RIR은 비운다', () => {
  const it = newItem(catalog.bench, [set(60, 10, 2), set(70, 8, 1, { t: 'drop' })]);
  assert.deepEqual(it.sets, [{ w: 60, r: 10, rir: null, ok: 0 }, { w: 70, r: 8, rir: null, ok: 0, t: 'drop' }]);
  assert.equal(newItem(catalog.bench).sets.length, 3);
  assert.equal(newItem(catalog.fly).sets[0].u, 'lb');
  assert.deepEqual(newItem(catalog.run).sets, [{ sec: null, km: null, ok: 0 }]);
  assert.equal(planSet({ w: 80, u: 'lb', r: 10, ok: 1, at: 5 }).at, undefined);
  assert.equal('w' in newItem(catalog.bench).sets[0], false, '처음 하는 종목은 무게가 비어 있다');
  assert.equal(newItem(catalog.legraise).sets[0].w, null, '맨몸 종목은 맨몸으로 시작한다');
});

test('세트를 마치면 빈 세트를 채우고 다음 세트로 간다', () => {
  const sets = newItem(catalog.bench).sets;
  assert.equal(missing(sets[0], catalog.bench), 'w');
  changeWeight(sets, 0, 60);
  assert.deepEqual(sets.map(s => s.w), [60, 60, 60], '비어 있던 뒤 세트도 같은 무게로');
  assert.equal(missing(sets[0], catalog.bench), 'r');
  sets[0].r = 10;
  assert.equal(finishSet(sets, 0, { rir: 2, at: 99 }), 1);
  assert.deepEqual(sets[0], { w: 60, r: 10, rir: 2, ok: 1, at: 99 });
  assert.deepEqual([sets[1].r, sets[1].ok], [10, 0]);
  changeWeight(sets, 1, 65); assert.deepEqual(sets.map(s => s.w), [60, 65, 65]);
  changeWeight(sets, 0, 62.5); assert.deepEqual(sets.map(s => s.w), [62.5, 65, 65], '마친 세트를 고쳐도 나머지는 그대로');
  assert.equal(finishSet(sets, 2, {}), 1); assert.equal(finishSet(sets, 1, {}), -1);
  const pyramid = [set(80, 12, null, { ok: 0 }), set(90, 10, null, { ok: 0 }), set(80, 10, null, { ok: 0 })];
  changeWeight(pyramid, 0, 85); assert.deepEqual(pyramid.map(s => s.w), [85, 90, 85]);
  const run = [{ sec: null, km: null, ok: 0 }];
  assert.equal(missing(run[0], catalog.run), 'sec'); run[0].sec = 600; assert.equal(missing(run[0], catalog.run), null);
  finishSet(run, 0, {}); assert.equal('rir' in run[0], false);
});

test('운동 시간은 나중에 고친 세트와 몰아 적은 날을 걸러 낸다', () => {
  const m = n => n * 60e3;
  assert.equal(spanMinutes([m(0), m(10), m(25), m(60)]), 60);
  assert.equal(spanMinutes([m(0), m(10), m(25), m(60), m(400)]), 60);
  assert.equal(spanMinutes([m(0), m(1), m(2)]), null);
  assert.equal(spanMinutes([m(0), m(30)]), null);
});

test('하루 요약은 준비세트와 유산소를 세트 수에서 뺀다', () => {
  const d = day('2026-12-01', [['bench', [set(40, 12, null, { t: 'warmup' }), set(60, 10), { w: 60, r: 10, ok: 0 }]], ['fly', [set(100, 10, 1, { u: 'lb' })]], ['run', [{ sec: 1800, km: 5, ok: 1 }]]]);
  const s = dayStats(d);
  assert.deepEqual([s.exercises, s.sets, s.minutes], [3, 2, 30]);
  assert.equal(s.volume, Math.round(40 * 12 + 600 + 45.359237 * 10));
  assert.deepEqual(dayMuscles(d, catalog)[0], { m: '가슴', sets: 2 });
});

test('지난 기록은 그 날짜 전에서 찾고, 같은 헬스장을 먼저 쓴다', () => {
  const days = {
    '2026-12-01': day('2026-12-01', [['bench', [set(60, 10)]]], { gym: 'g1' }),
    '2026-12-05': day('2026-12-05', [['bench', [set(50, 10)]]], { gym: 'g2' }),
    '2026-12-09': day('2026-12-09', [['bench', [{ w: 70, r: 8, ok: 0 }]]], { gym: 'g1' }),
  };
  const h = buildHistory(days);
  assert.equal(h.bench.length, 2);
  assert.equal(lastRecord(h, 'bench', '2026-12-10').date, '2026-12-05');
  assert.equal(lastRecord(h, 'bench', '2026-12-10', 'g1').date, '2026-12-01');
  assert.equal(lastRecord(h, 'bench', '2026-12-05').date, '2026-12-01');
  assert.equal(lastRecord(h, 'bench', '2026-12-01'), null);
});

test('신기록 판정: 무게, 횟수, 보조 무게, 준비세트', () => {
  const past = [set(80, 10), set(100, 5)];
  assert.equal(judge(set(105, 3), past).kind, 'weight');
  assert.deepEqual(judge(set(80, 11), past), { kind: 'reps', from: 10 });
  assert.equal(judge(set(80, 10), past), null);
  assert.equal(judge(set(90, 5), past), null, '더 무거운 100kg로 5회를 했으므로 갱신이 아니다');
  assert.equal(judge(set(90, 6), past).kind, 'reps');
  assert.equal(judge(set(40, 30), past), null, '가벼운 세트는 견주지 않는다');
  assert.equal(judge(set(120, 5, 1, { t: 'warmup' }), past), null);
  assert.equal(judge(set(120, 5, 0, { t: 'partial' }), past), null);
  assert.equal(judge(set(100, 5), []), null, '처음 한 종목은 신기록이 아니다');
  const assisted = [set(30, 10)];
  assert.equal(judge(set(20, 8), assisted, { assist: true }).kind, 'weight');
  assert.equal(judge(set(40, 15), assisted, { assist: true }).kind, 'reps');
  assert.equal(judge(set(40, 10), assisted, { assist: true }), null);
  const body = [set(null, 20)];
  assert.equal(judge(set(null, 21), body).kind, 'reps');
  assert.equal(judge(set(5, 10), body).kind, 'weight');
});

test('신기록은 하루에 종목당 한 번으로 세고, 같은 날 먼저 한 세트도 견준다', () => {
  const days = {
    '2026-12-01': day('2026-12-01', [['bench', [set(60, 10)]]]),
    '2026-12-05': day('2026-12-05', [['bench', [set(65, 8), set(65, 8), set(70, 6)]]]),
  };
  const rec = allRecords(days, catalog);
  assert.equal(rec['2026-12-01'], undefined);
  assert.deepEqual(Object.keys(rec['2026-12-05']['2026-12-05-0']), ['0', '2']);
  assert.equal(recordCount(rec['2026-12-05']), 1);
});

test('신기록은 카드마다 표시하고 요약에는 종목별 마지막 갱신만 남긴다', () => {
  const first = day('2026-12-01', [['bench', [set(40, 8)]], ['row', [set(30, 8)]]]);
  const next = day('2026-12-02', [['bench', [set(50, 8)]], ['row', [set(35, 8)]], ['bench', [set(60, 8), set(60, 9), set(60, 7)]]]);
  const days = { [first.date]: first, [next.date]: next }, rec = allRecords(days, catalog);
  assert.equal(recordCount(rec[first.date]), 0);
  assert.deepEqual(recordSummary(rec[first.date]), []);
  assert.equal(rec[next.date][next.items[0].k][0].kind, 'weight');
  assert.equal(rec[next.date][next.items[2].k][1].kind, 'reps');
  assert.equal(recordCount(rec[next.date]), 2);
  assert.equal(fieldProgress(days, rec).risen, 2);
  assert.deepEqual(recordSummary(rec[next.date]), [{ ex: 'bench', set: set(60, 9) }, { ex: 'row', set: set(35, 8) }]);
});

test('입력 힌트와 최고 기록', () => {
  const h = buildHistory({ '2026-12-01': day('2026-12-01', [['bench', [set(80, 10), set(80, 12), set(100, 3)]]]) });
  const past = h.bench[0].sets;
  assert.deepEqual(target(past, 80, 'kg'), { heavier: false, reps: 13, best: 12 });
  assert.deepEqual(target(past, 90, 'kg'), { heavier: false, reps: 4, best: null });
  assert.equal(target(past, 105, 'kg').heavier, true);
  assert.equal(target(past, 50, 'kg'), null);
  for (const w of [80, 90, 100, 105]) { const t = target(past, w, 'kg'); assert.ok(judge(set(w, t.reps), past), `${w}kg ${t.reps}회는 신기록`); if (t.reps > 1) assert.equal(judge(set(w, t.reps - 1), past), null); }
  assert.equal(bests(h.bench).top.set.w, 100);
  assert.equal(bests(h.bench).power.set.r, 12);
  assert.ok(Math.abs(e1rm(set(100, 10, 0)) - 133.33) < 0.1);
});

test('주간 세트와 부위별 마지막 날', () => {
  const days = {
    '2026-12-19': day('2026-12-19', [['row', [set(80, 10)]]]),
    '2026-12-20': day('2026-12-20', [['bench', [set(40, 12, null, { t: 'warmup' }), set(60, 10), set(60, 10)]], ['hammer', [set(80, 10)]]]),
    '2026-12-26': day('2026-12-26', [['abd', [set(40, 15)]], ['run', [{ sec: 600, ok: 1 }]]]),
  };
  const w = weeklySets(days, catalog, '2026-12-23');
  assert.deepEqual(w.main, { 가슴: 3, 둔근: 1 });
  assert.deepEqual(w.sub, { '중간 가슴': 2, 윗가슴: 1, 중둔근: 1 });
  assert.equal(w.workouts, 2);
  const last = lastTrained(days, catalog, '2026-12-23');
  assert.equal(last['가슴'].ago, 3); assert.equal(last['등'].ago, 4); assert.equal(last['둔근'], undefined);
  const g = goalProgress([{ id: 'a', label: '윗가슴', subs: ['윗가슴'], min: 1, max: 4 }, { id: 'b', label: '팔', subs: ['이두', '삼두'], min: 3, max: 5 }], w.sub);
  assert.deepEqual(g.map(x => [x.n, x.state]), [[1, 'in'], [0, 'under']]);
});

test('가슴에서 해머만 찾기, 한글과 영어, 초성', () => {
  const list = Object.values(catalog);
  const names = f => filterExercises(list, f).map(e => e.id);
  assert.deepEqual(names({ m: '가슴', brand: 'hammer' }), ['hammer']);
  assert.deepEqual(names({ query: '가슴 해머' }), ['hammer']);
  assert.deepEqual(names({ query: '해머 로우' }), ['row']);
  assert.deepEqual(names({ query: 'incline' }), ['hammer']);
  assert.equal(initials('해머 로우'), 'ㅎㅁㄹㅇ');
  assert.ok(matches(catalog.bench, 'ㅂㅂ ㅂㅊ'));
  const f = facets(list, { m: '가슴', brand: 'hammer' });
  assert.deepEqual(f.brand.map(b => b.id).sort(), ['dynamic', 'hammer'], '브랜드를 고른 뒤에도 다른 브랜드로 바꿀 수 있다');
  const h = buildHistory({ '2026-12-01': day('2026-12-01', [['bench', [set(60, 10)]]]) });
  assert.equal(rankExercises(list, h, 'g2')[0].id, 'hammer', '지금 있는 헬스장 기구가 먼저');
  assert.equal(rankExercises(list, h, null)[0].id, 'bench', '최근에 한 종목이 먼저');
});

test('고라니는 운동한 날 수로만 자란다', () => {
  const days = Object.fromEntries(Array.from({ length: 16 }, (_, i) => { const d = `2026-11-${String(i + 1).padStart(2, '0')}`; return [d, day(d, [['bench', [set(60 + i, 10)]]])]; }));
  days['2026-11-20'] = day('2026-11-20', [['bench', [{ w: 60, r: 10, ok: 0 }]]]);
  const p = fieldProgress(days, allRecords(days, catalog));
  assert.equal(p.workouts, 16, '세트를 마치지 않은 날은 세지 않는다');
  assert.deepEqual(p.cleared.map(h => h.id), ['ditch', 'cabbage', 'jars']);
  assert.equal(p.hurdle.id, 'jars'); assert.equal(p.stage.name, '풀 뜯는 고라니');
  assert.deepEqual([p.next.at, p.since], [20, 12]);
  assert.equal(p.risen, 15);
  assert.deepEqual(unlockedAt(1).map(x => x.kind).sort(), ['hurdle', 'stage']);
  assert.equal(goranis(p.volume), Math.floor(p.volume / 12));
  assert.deepEqual([fieldProgress({}, {}).workouts, fieldProgress({}, {}).hurdle, fieldProgress({}, {}).stage.name], [0, null, '아기 고라니']);
  for (const list of [HURDLES, STAGES]) assert.deepEqual(list.map(x => x.at), [...list.map(x => x.at)].sort((a, b) => a - b));
});

test('± 버튼: 파운드 눈금을 kg으로 적은 무게는 파운드 눈금을 따라간다', async () => {
  const { stepWeight } = await import('../src/lib/units.js');
  assert.equal(stepWeight(60, 1, 5), 65);
  assert.equal(stepWeight(37.5, -1, 2.5), 35);
  assert.equal(stepWeight(0, -1, 2.5), 0);
  assert.equal(stepWeight(36.3, 1, 2.5), 38.6);   // 80 → 85lb
  assert.equal(stepWeight(27.2, -1, 2.5), 24.9);  // 60 → 55lb
  assert.equal(stepWeight(80, 1, 5, 'lb'), 85);
  assert.equal(stepWeight(18.75, 1, 1.25), 20);
});

test('한 주에 어느 요일에 했는지, 한 달에 며칠마다 했는지', async () => {
  const { partDays, weekDows } = await import('../src/lib/weekly.js');
  const catalog = { a: { id: 'a', m: '가슴' }, b: { id: 'b', m: '삼두' } }, set = { w: 10, r: 10, ok: 1 };
  const day = (date, ...ex) => ({ date, items: ex.map(e => ({ k: e, ex: e, sets: [set] })) });
  const days = { '2026-12-01': day('2026-12-01', 'a', 'b'), '2026-12-08': day('2026-12-08', 'a'), '2026-12-12': day('2026-12-12', 'a'), '2026-12-13': { date: '2026-12-13', items: [{ k: 'b', ex: 'b', sets: [{ ...set, t: 'warmup' }, { ...set, ok: 0 }] }] } };
  assert.deepEqual(partDays(days, catalog, '가슴', '2026-12-01', '2026-12-31'), { dates: ['2026-12-01', '2026-12-08', '2026-12-12'], every: 5.5 });
  assert.deepEqual(partDays(days, catalog, '삼두', '2026-12-01', '2026-12-31'), { dates: ['2026-12-01'], every: null }); // 준비세트와 안 한 세트는 세지 않는다
  assert.deepEqual(weekDows(days, catalog, '2026-12-06'), { 가슴: ['화', '토'] });
  assert.deepEqual(weekDows(days, catalog, '2026-12-13'), {});
});

test('루돌프는 12월 24일과 25일 이틀만', async () => {
  const { isXmas } = await import('../src/lib/field.js');
  assert.deepEqual([[11, 23], [11, 24], [11, 25], [11, 26], [0, 25]].map(([m, d]) => isXmas(new Date(2026, m, d))), [false, true, true, false, false]);
});
