import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDayWriter } from '../src/data/day-writer.js';
import { addDays } from '../src/lib/dates.js';
import { day, set } from './fixtures.mjs';

const a = '2050-02-01', b = '2050-02-02', c = '2050-02-03';
const sample = (date, w = 12.5) => day(date, [['bench', [set(w, 7), { w: undefined, ok: 0 }]]], { at: 123, flag: false });
const path = d => 'projects/test/databases/(default)/documents/users/fake/days/' + d;
const reply = data => ({ ok: true, json: async () => data });
const error = status => ({ ok: false, json: async () => ({ error: { status } }) });

// 서버 없이 문서 버전 조건을 검사한다. 읽기 응답은 요청의 역순으로 돌려준다.
function fake(failAt = 0) {
  const docs = new Map(), commits = [];
  const request = async (url, opts) => {
    assert.equal(opts.headers.Authorization, 'Bearer example');
    const { documents, writes } = JSON.parse(opts.body);
    if (url.endsWith(':batchGet')) {
      return reply(documents.reverse().map(name => docs.has(name) ? { found: docs.get(name) } : { missing: name }));
    }
    assert.ok(url.endsWith(':commit'));
    commits.push(writes);
    if (commits.length === failAt) return error('UNAVAILABLE');
    const name = w => w.update?.name ?? w.delete;
    for (const w of writes) {
      const doc = docs.get(name(w)), cond = w.currentDocument;
      if (cond.exists === false ? doc : !doc || cond.updateTime !== doc.updateTime) return error('FAILED_PRECONDITION');
    }
    for (const w of writes) {
      if (w.delete) docs.delete(w.delete);
      else docs.set(name(w), { ...w.update, updateTime: new Date(commits.length).toISOString() });
    }
    return reply({ writeResults: writes.map(() => ({})) });
  };
  return { docs, commits, write: makeDayWriter('test', 'fake', () => 'example', request) };
}

test('새 날짜만 생성하고 다른 기기가 같은 시각에 바꾼 세트와 삭제를 구분한다', async () => {
  const { write, commits, docs } = fake();
  const orig = sample(a), mine = sample(a, 40);
  await write({ [a]: orig }, { [a]: null });
  assert.deepEqual(commits[0][0].currentDocument, { exists: false });
  const sets = docs.get(path(a)).fields.items.arrayValue.values[0].mapValue.fields.sets.arrayValue.values;
  assert.deepEqual(sets[0].mapValue.fields.w, { doubleValue: 12.5 });
  assert.deepEqual(sets[1].mapValue.fields, { ok: { integerValue: '0' } });

  const { conflicts } = await write({ [a]: mine, [b]: sample(b), [c]: sample(c) },
    { [a]: sample(a, 20), [b]: null, [c]: sample(c, 5) });
  assert.deepEqual(conflicts, { [a]: JSON.parse(JSON.stringify(orig)), [c]: null });
  assert.deepEqual(commits[1].map(w => w.update.name), [path(b)]);
  await write({ [a]: mine }, { [a]: Object.fromEntries(Object.entries(orig).reverse()) });
  assert.deepEqual(commits[2][0].currentDocument, { updateTime: new Date(1).toISOString() });
  await write({ [a]: mine }, { [a]: orig }); // 성공 응답이 사라져도 같은 내용을 다시 쓰지 않는다
  assert.equal(commits.length, 3);
  await write({ [a]: null }, { [a]: mine });
  assert.deepEqual(commits[3][0], { delete: path(a), currentDocument: { updateTime: new Date(3).toISOString() } });
});

test('두 기기가 동시에 보낸 경우 첫 기록만 저장되고 재시도에서 충돌을 확인한다', async () => {
  const { write, docs } = fake();
  const before = sample(a), left = sample(a, 10), right = sample(a, 20);
  await write({ [a]: before });
  const results = await Promise.allSettled([left, right].map(x => write({ [a]: x }, { [a]: before })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const loser = results.findIndex(r => r.reason?.code === 'failed-precondition');
  assert.notEqual(loser, -1);
  const retry = await write({ [a]: [left, right][loser] }, { [a]: before });
  assert.deepEqual(retry.conflicts[a], JSON.parse(JSON.stringify([right, left][loser])));
  assert.equal(docs.size, 1);
});

test('이전 버전의 대기 목록은 기준이 없으므로 기존 문서를 삭제하거나 덮어쓰지 않는다', async () => {
  const { write, commits } = fake();
  await write({ [a]: sample(a), [b]: sample(b) });
  const result = await write({ [a]: null, [b]: sample(b, 50), [c]: sample(c) });
  assert.deepEqual(Object.keys(result.conflicts), [a, b]);
  assert.deepEqual(commits[1].map(w => w.update.name), [path(c)]);
});

test('경로 오류, 인증 실패, 문서 응답 누락, 불완전한 성공 응답은 모두 저장 실패로 처리한다', async () => {
  const run = (...res) => makeDayWriter('test', 'fake', () => 'example', async () => res.shift());
  await assert.rejects(run()({ '2050-02-30': sample(a) }), { code: 'invalid-argument' });
  await assert.rejects(run(reply([{ missing: path(a) }]))({ [a]: sample(b) }), { code: 'invalid-argument' });
  await assert.rejects(run(error('PERMISSION_DENIED'))({ [a]: sample(a) }), { code: 'permission-denied' });
  await assert.rejects(run(reply([]))({ [a]: sample(a) }), { code: 'unavailable' });
  await assert.rejects(run(reply([{ missing: path(a) }]), reply({}))({ [a]: sample(a) }), { code: 'unavailable' });
  await assert.rejects(run(reply([{ found: { name: path(a), fields: {} } }]))({ [a]: null }), { code: 'unavailable' });
});

test('두 번째 묶음 실패 후 다시 보낼 때 이미 반영된 첫 묶음은 건너뛴다', async () => {
  const { write, commits, docs } = fake(2);
  const days = Object.fromEntries(Array.from({ length: 101 }, (_, i) => addDays(a, i)).map(d => [d, sample(d)]));
  await assert.rejects(write(days), { code: 'unavailable' });
  assert.equal(docs.size, 100);
  await write(days);
  assert.equal(docs.size, 101);
  assert.deepEqual(commits.map(w => w.length), [100, 1, 1]);
});
