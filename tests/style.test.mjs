import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 그래프 범례의 작은 네모(i.key)가 숫자판 단추(.key)의 크기를 덮어 단추가 찌그러진 적이 있다.
test('숫자판 단추의 모양은 한 곳에서만 정한다', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const rules = [...css.matchAll(/(?:^|[{},\s])\.key\s*\{([^}]*)\}/g)].map(m => m[1]);
  assert.equal(rules.length, 1); assert.match(rules[0], /height: 5\dpx/); assert.doesNotMatch(rules[0], /(^|\s)width:/);
});

// 닿는 순간 닫으면 손을 뗄 때의 click이 밑에 있던 아래 탭을 눌러 화면이 넘어간다.
test('숫자판을 닫는 단추는 손을 뗀 뒤에 반응한다', () => {
  const keys = readFileSync(new URL('../src/ui/pad.js', import.meta.url), 'utf8').split('<${Key} ').slice(1).map(k => k.split('<//>')[0]).filter(k => k.includes('close()'));
  assert.equal(keys.length, 4); for (const k of keys) assert.match(k, /^ends /);
});
