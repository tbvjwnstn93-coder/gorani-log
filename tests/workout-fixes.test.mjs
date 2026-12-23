import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStore, restore, days } from '../src/data/store.js';
import { fieldProgress } from '../src/lib/field.js';
import { setText, shareText, timeText } from '../src/lib/share-text.js';
import { dayStats, isTimeSet, planSet } from '../src/lib/workout.js';
import { addSet, complete, logCardio, patchSet } from '../src/ui/actions.js';
import { LogTab } from '../src/ui/log.js';
import { active, goDay } from '../src/ui/state.js';
import { catalog, day, set } from './fixtures.mjs';

const key = '2099-01-01';
function load(items) {
  goDay(key);
  restore({ catalog, days: { [key]: day(key, items) } });
}
const blank = () => ({ sec: null, km: null, ok: 0 });
const sets = () => days.value[key].items[0].sets;
test.afterEach(() => { resetStore(); });

test('유산소 빠른 기록은 이미 작성한 시간, 거리, 완료한 줄을 보존한다', () => {
  const rows = [{ ...blank(), km: 2.5 }, { ...blank(), sec: 180 }, { sec: 600, km: 1, ok: 1 }];
  load([['run', rows]]);
  logCardio(key, catalog.run, 1200);
  assert.deepEqual(sets(), [...rows, { sec: 1200, km: null, ok: 1 }]);
});

test('유산소 빠른 기록은 비어 있는 줄만 재사용한다', () => {
  const first = { ...blank(), km: 2.5 };
  load([['run', [first, blank()]]]);
  logCardio(key, catalog.run, 1200);
  assert.deepEqual(sets(), [first, { sec: 1200, km: null, ok: 1 }]);
});

test('첫 줄을 비운 채 추가한 거리 기록은 유산소이며 누적 세트로 세지 않는다', () => {
  assert.ok(isTimeSet({ km: null }));
  assert.ok(isTimeSet({ sec: null }));
  assert.deepEqual(planSet(blank()), blank());
  assert.deepEqual(planSet({ r: null, ok: 0 }, catalog.run), blank());
  load([['run', [blank()]]]);
  const k = days.value[key].items[0].k;
  addSet(k);
  assert.deepEqual(sets()[1], blank());
  patchSet(k, 1, { km: 2.5 });
  assert.equal(complete(k, 1, null), null);
  assert.deepEqual(sets()[1], { sec: null, km: 2.5, ok: 1 });
  const stats = dayStats(days.value[key]), field = fieldProgress(days.value, {});
  assert.deepEqual([stats.sets, stats.km, field.sets, field.workouts], [0, 2.5, 0, 1]);
});

test('시간과 거리만 있는 기존 기록도 완료한 근력 세트와 구분한다', () => {
  const d = day(key, [
    ['run', [{ km: 2.5, ok: 1 }, { sec: 1200, ok: 1 }, { sec: 1800, ok: 0 }]],
    ['bench', [set(25, 8), set(10, 12, null, { t: 'warmup' })]],
  ]);
  const stats = dayStats(d), field = fieldProgress({ [key]: d }, {});
  assert.deepEqual([stats.sets, stats.minutes, stats.km, field.sets], [1, 20, 2.5, 1]);
});

test('유산소 이력과 공유 글은 입력한 시간과 거리만 표시한다', () => {
  const rows = [{ sec: 1200, km: null, ok: 1 }, { km: 2.5, ok: 1 }, { sec: 90, km: 0.3, ok: 1 }];
  const formatted = ['20분', '2.5km', '1분 30초 0.3km'];
  assert.deepEqual(rows.map(setText), formatted);
  assert.equal(timeText(dayStats(day(key, [['run', rows]]))), '21분 30초 2.8km');
  assert.ok(shareText(day(key, [['run', rows]]), catalog).includes(formatted.join(' / ')));
});

test('운동을 연달아 끝내면 바로 다음 종목으로 넘어가는 버튼은 한 곳에만 붙는다', () => {
  load([['run', [{ sec: 600, ok: 1 }]], ['bench', [set(40, 10)]], ['row', [{ ok: 0 }]], ['fly', [{ ok: 0 }]]]);
  const links = () => LogTab().props.children.find(v => v?.props?.class === 'exercises').props.children
    .filter(card => card.props.next).map(card => [card.props.it.ex, card.props.next.ex]);
  assert.deepEqual(links(), [['bench', 'row']]);
  active.value = { k: days.value[key].items[2].k, i: 0 };
  assert.deepEqual(links(), []);
});

test('하루 메모와 가져온 운동 장소는 선택한 경우에만 공유하고 원문은 보존한다', () => {
  const memo = '하루 메모 / 2번째 운동은 예시 장소';
  const d = day(key, [['bench', [set(20, 10)], '종목 메모']], { memo });
  const text = shareText(d, catalog);
  assert.doesNotMatch(text, /하루 메모|예시 장소/);
  assert.match(text, /종목 메모/);
  assert.ok(shareText(d, catalog, {}, { includeDayMemo: true }).endsWith(memo));
  assert.equal(d.memo, memo);
});
