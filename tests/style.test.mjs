import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 그래프 범례의 작은 네모(i.key)가 숫자판 단추(.key)의 크기를 덮어 단추가 찌그러진 적이 있다.
test('숫자판 단추의 모양은 한 곳에서만 정한다', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const rules = [...css.matchAll(/(?:^|[{},\s])\.key\s*\{([^}]*)\}/g)].map(m => m[1]);
  assert.equal(rules.length, 1); assert.match(rules[0], /height: 5\dpx/); assert.doesNotMatch(rules[0], /(^|\s)width:/);
});
