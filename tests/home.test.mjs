import test from 'node:test';
import assert from 'node:assert/strict';
import { isTraining } from '../src/lib/workout.js';
import { tab } from '../src/ui/state.js';

const H = 3600e3, NOW = 1000 * H, one = (...sets) => ({ items: [{ k: 'a', ex: 'x', sets }] });

test('앱을 켜면 밭부터 나온다', () => assert.equal(tab.value, 'field'));

test('운동하던 중에만 기록 화면으로 바로 간다', () => {
  const did = ago => ({ w: 40, r: 10, ok: true, at: NOW - ago });
  assert.equal(isTraining(undefined, NOW), false);
  assert.equal(isTraining(one({ w: 40, r: 10, ok: false }), NOW), false, '계획만 세운 날');
  assert.equal(isTraining(one(did(10 * 60e3)), NOW), true);
  assert.equal(isTraining(one(did(4 * H)), NOW), false, '한참 전에 한 운동');
  assert.equal(isTraining(one(did(10 * 60e3)), NOW, NOW - 5 * 60e3), false, '끝내기를 누른 뒤');
  assert.equal(isTraining(one(did(10 * 60e3), did(60e3)), NOW, NOW - 5 * 60e3), true, '끝낸 뒤에 한 세트 더');
  assert.equal(isTraining(one({ sec: 1200, ok: true, at: NOW - 60e3 }), NOW), false, '유산소만 적은 날');
});
