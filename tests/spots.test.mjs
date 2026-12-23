import test from 'node:test';
import assert from 'node:assert/strict';
import { STAND, isOff, spotsFor, standAt } from '../src/lib/spots.js';

test('옮긴 라니는 밭 안에, 넘을 것과 다른 라니를 비켜 선다', () => {
  assert.deepEqual(standAt(1, -2), [1, -2]);
  assert.deepEqual(standAt(4.5, -4.5), [STAND, -STAND]);
  const h = { x: 0.12, z: 2.62, w: 0.6 };
  for (const [x, z] of [[0, 2.5], [0.3, 3], [0.1, 2]]) { const [, b] = standAt(x, z, h); assert.ok(Math.abs(b - h.z) >= 1.2); }
  const [x, z] = standAt(1, 1, null, [[1, 1]]); assert.ok(Math.hypot(x - 1, z - 1) > 0.74);
  assert.equal(isOff(4.4, 0), false); assert.equal(isOff(0, 5), true);
});

test('안 옮긴 라니는 처음 자리에, 망가진 자리는 무시한다', () => {
  const s = spotsFor(['a', 'b', 'c'], { a: [2, 2], b: ['x', 1], c: [99, 0] });
  assert.deepEqual(s.a, [2, 2]); assert.ok(s.b.every(Number.isFinite)); assert.deepEqual(s.c, [STAND, 0]);
  const t = spotsFor(['a', 'b'], { b: [1.35, 3.8] });
  assert.notDeepEqual(t.a, t.b);
  assert.deepEqual(Object.keys(spotsFor([], undefined)), []);
});

test('손님이 오면 가까이 있던 라니만 비켜 선다', async () => {
  const { STAND, VISIT, giveWay } = await import('../src/lib/spots.js');
  for (let x = -4; x <= 4; x += 0.25) for (let z = -4; z <= 4; z += 0.25) {
    const [a, b] = giveWay([x, z], VISIT); assert.ok(Math.hypot(a - VISIT[0], b - VISIT[1]) >= 1.3, `${x},${z}`); assert.ok(Math.abs(a) <= STAND && Math.abs(b) <= STAND);
    if (Math.hypot(x - VISIT[0], z - VISIT[1]) >= 1.35) assert.deepEqual([a, b], [x, z]);
  }
});
