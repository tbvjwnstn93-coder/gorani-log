import test from 'node:test';
import assert from 'node:assert/strict';
import { days, resetStore, restore, updateDay } from '../src/data/store.js';
import { complete, loadPlan, removeItem, removeSet } from '../src/ui/actions.js';
import { date, goDay, hush, toast, today, user } from '../src/ui/state.js';
import { rest, stopRest } from '../src/ui/timer.js';

const key = '2099-01-01', next = '2099-01-02';
const setDayMemo = memo => updateDay(date.value, d => { d.memo = memo; });
const item = () => ({ k: 'a', ex: 'x', sets: [1, 2].map(r => ({ w: null, r, ok: 0 })) });
const day = date => ({ date, items: [item()], memo: '', gym: null });
test.beforeEach(() => {
  user.value = { uid: 'test' };
  goDay(key);
  restore({ days: { [key]: day(key), [next]: day(next) }, catalog: { x: { id: 'x' } } });
});
test.afterEach(() => { hush(); resetStore(); });

test('마지막 종목을 삭제한 직후에는 원래대로 되돌린다', () => {
  removeItem('a');
  assert.equal(days.value[key], undefined);
  toast.value.action();
  assert.deepEqual(days.value[key].items, [item()]);
});

test('삭제 후 완료한 세트는 이전 되돌리기로 덮지 않는다', () => {
  removeSet('a', 0);
  assert.equal(complete('a', 0, 1), null);
  const edited = structuredClone(days.value[key]);
  toast.value.action();
  assert.deepEqual(days.value[key], edited);
  assert.equal(edited.items[0].sets[0].ok, 1);
});

test('서버가 보낸 새 내용은 유지하고 같은 내용의 확인 응답이면 되돌릴 수 있다', () => {
  removeSet('a', 0);
  const after = structuredClone(days.value);
  days.value = { ...after, [key]: { ...after[key], memo: 'changed' } };
  const undo = toast.value.action;
  assert.equal(undo(), false);
  assert.equal(days.value[key].memo, 'changed');
  days.value = after;
  assert.equal(undo(), true);
  assert.deepEqual(days.value[key].items, [item()]);
});

test('계정이 다르면 같은 날짜가 비어 있어도 복구하지 않는다', () => {
  removeItem('a');
  const undo = toast.value.action;
  resetStore();
  user.value = { uid: 'other' };
  assert.equal(undo(), false);
  assert.deepEqual(days.value, {});
});

test('불러오기 후 날짜를 바꾸거나 추가 입력하면 다른 날로 동작을 취소한다', () => {
  goDay('2099-01-03');
  const undo = loadPlan([item()], { gym: 'g' });
  goDay(next);
  assert.equal(undo(), false);
  assert.deepEqual(days.value[next], day(next));
  goDay('2099-01-03');
  setDayMemo('updated');
  assert.equal(undo(), false);
  assert.equal(days.value[date.value].items.length, 1);
});

test('다른 날로 동작은 불러오기 전 빈 상태와 기존 메모를 구분해 복원한다', () => {
  goDay('2099-01-03');
  assert.equal(loadPlan([item()], { gym: 'g' })(), true);
  assert.equal(days.value[date.value], undefined);
  setDayMemo('keep');
  assert.equal(loadPlan([item()], { gym: 'g' })(), true);
  assert.equal(days.value[date.value].gym, null);
  assert.equal(days.value[date.value].memo, 'keep');
});

test('쉬는 시간을 끄거나 바로 이어서 적어도, 다음 세트를 마치면 다시 나온다', () => {
  const now = today.value;
  resetStore(); goDay(now); restore({ days: { [now]: day(now) }, catalog: { x: { id: 'x' } } });
  complete('a', 0, 1); assert.ok(rest.value);
  stopRest(); assert.equal(rest.value, null);
  complete('a', 1, 1); assert.ok(rest.value);
  stopRest();
});
