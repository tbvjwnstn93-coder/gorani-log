import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import * as A from '../src/data/store.js?device-a';
import * as B from '../src/data/store.js?device-b';
import { makeBackend } from '../src/data/cloud.js';

const date = '2099-02-21';
const day = { date, gym: null, memo: '', items: [], at: 1 };
const exercise = k => ({ k, ex: k, sets: [{ w: 50, r: 8, rir: 1, ok: 1 }] });

// 한 서버의 같은 날짜를 본 두 기기가 서로 다른 종목을 완료한다.
// 기존 SDK의 무조건 쓰기와 새 어댑터의 조건부 쓰기를 같은 가상 문서로 비교한다.
// 실제 REST 요청 본문과 버전 조건은 day-writer.test.mjs에서 따로 검사한다.
test('두 기기에서 같은 날을 수정하면 한쪽 세트를 조용히 덮어쓰지 않는다', async t => {
  t.after(() => { A.resetStore(); B.resetStore(); });
  let server = day, disk, writes = 0;
  const put = d => { server = structuredClone(d); writes++; };
  const sdk = { doc: () => date, setDoc: async (_, d) => put(d) };
  const conditional = async (targets, bases) => {
    if (JSON.stringify(bases[date]) !== JSON.stringify(server)) return { conflicts: { [date]: server } };
    put(targets[date]);
  };
  for (const device of [A, B]) {
    device.receiveDays([{ date, day }]);
    device.attachBackend(makeBackend(sdk, {}, 'fake', conditional));
  }
  B.attachCache({ save: s => { disk = structuredClone(s); } });
  A.updateDay(date, d => d.items.push(exercise('row')), { now: 10 });
  B.updateDay(date, d => d.items.push(exercise('press')), { now: 10 });
  A.flush(); await tick();
  B.receiveDays([{ date, day: server }], { authoritative: true });
  B.flush(); await tick();
  t.diagnostic('서버 ' + server.items[0].ex + ' / 두 번째 기기 ' + B.days.value[date].items[0].ex + ' / 쓰기 ' + writes + '회');
  assert.equal(server.items[0].ex, 'row');
  assert.equal(B.days.value[date].items[0].ex, 'press');
  assert.equal(B.conflicts.value[date].items[0].ex, 'row');
  B.resetStore(); B.restore(disk);
  B.attachBackend(makeBackend(sdk, {}, 'fake', conditional)); await tick();
  assert.equal(writes, 1);
  assert.equal(B.conflicts.value[date].items[0].ex, 'row');
  await B.resolveConflict(date, true);
  assert.equal(writes, 2);
  assert.equal(server.items[0].ex, 'press');
  assert.deepEqual(B.dirtyDates(), []);
});
