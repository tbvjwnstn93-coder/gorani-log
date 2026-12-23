import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import * as S from '../src/data/store.js';
import { makeBackend } from '../src/data/cloud.js';
import { fingerprint, makeDayWriter } from '../src/data/day-writer.js';

// 헬스장의 약한 인터넷을 흉내 낸다. 서버는 버전이 맞을 때만 쓰고, 응답과 실시간 알림은 제멋대로 늦거나 끊긴다.
const date = '2099-09-03';
const plain = v => ('nullValue' in v ? null : v.stringValue ?? (v.integerValue ? Number(v.integerValue) : v.doubleValue ?? v.booleanValue)
  ?? (v.arrayValue ? (v.arrayValue.values ?? []).map(plain) : fields(v.mapValue.fields ?? {})));
const fields = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, plain(v)]));
const random = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

function fakeServer({ lose = () => false, fail = () => false, wait = () => 0 } = {}) {
  const docs = new Map(); let version = 0;
  const server = {
    get day() { const [doc] = docs.values(); return doc ? fields(doc.fields) : null; },
    onCommit() {},
    async request(url, { body }) {
      await sleep(wait());
      if (fail()) throw new TypeError('Failed to fetch');
      const { documents, writes } = JSON.parse(body); let out;
      if (url.endsWith(':batchGet')) out = documents.map(name => (docs.has(name) ? { found: { name, ...docs.get(name) } } : { missing: name }));
      else {
        for (const { update: { name }, currentDocument: c } of writes) if (c.exists === false ? docs.has(name) : docs.get(name)?.updateTime !== c.updateTime) return { ok: false, json: async () => ({ error: { status: 'FAILED_PRECONDITION' } }) };
        for (const { update } of writes) docs.set(update.name, { fields: update.fields, updateTime: `v${++version}` });
        server.onCommit();
        if (lose()) throw new TypeError('Load failed'); // 저장은 됐는데 응답을 못 받았다
        out = { writeResults: writes.map(() => ({})) };
      }
      return { ok: true, json: async () => structuredClone(out) };
    },
    backend: () => makeBackend({ doc() {}, writeBatch: () => ({ set() {}, async commit() {} }) }, {}, 'fake', makeDayWriter('fake', 'fake', async () => 'token', server.request)),
  };
  return server;
}
const add = word => S.updateDay(date, d => { d.memo = d.memo ? `${d.memo} ${word}` : word; }, { delay: 1 });
const settle = async () => { for (let i = 0; i < 80 && S.dirtyDates().length && !Object.keys(S.conflicts.value).length; i++) { S.retryPending(); await sleep(4); } };
test.afterEach(() => S.resetStore());

test('저장은 됐는데 응답을 못 받은 뒤 이어 적어도 다른 기기의 수정으로 착각하지 않는다', async () => {
  let once = true;
  const server = fakeServer({ lose: () => once && !(once = false) });
  S.attachBackend(server.backend());
  add('1세트'); await finishRequest();
  assert.equal(server.day.memo, '1세트'); assert.deepEqual(S.dirtyDates(), [date]);
  add('2세트'); await settle();
  assert.deepEqual(S.conflicts.value, {});
  assert.equal(server.day.memo, '1세트 2세트'); assert.equal(S.status.value.unsynced, 0);
});

test('응답을 기다리다 앱이 꺼져도, 다시 열어 이어 적으면 그대로 저장된다', async () => {
  const server = fakeServer({ lose: () => true }); let disk;
  S.attachCache({ save: async s => { disk = structuredClone(s); } });
  S.attachBackend(server.backend());
  add('1세트'); await finishRequest();
  S.resetStore(); S.restore(structuredClone(disk)); // 앱을 다시 열었다
  add('2세트');
  const calm = fakeServer(); calm.request = server.request;
  S.attachBackend(makeBackend({ doc() {} }, {}, 'fake', makeDayWriter('fake', 'fake', async () => 'token', async (u, o) => { try { return await server.request(u, o); } catch { return { ok: true, json: async () => ({ writeResults: [{}] }) }; } })));
  await settle();
  assert.deepEqual(S.conflicts.value, {});
  assert.equal(server.day.memo, '1세트 2세트');
});

test('늦게 온 옛 알림이 화면을 되돌리지 않고, 다른 기기의 새 기록은 받는다', async () => {
  const server = fakeServer();
  S.attachBackend(server.backend());
  add('1세트'); await settle(); const first = server.day;
  add('2세트'); await settle(); const second = server.day;
  S.receiveDays([], { full: true, authoritative: true });                    // 1세트보다도 옛날 목록
  S.receiveDays([{ date, day: first }], { authoritative: true });
  assert.equal(S.days.value[date].memo, '1세트 2세트');
  S.receiveDays([{ date, day: second }], { authoritative: true });
  S.receiveDays([{ date, day: { ...second, memo: 'PC에서 고침', at: second.at + 1 } }], { authoritative: true });
  assert.equal(S.days.value[date].memo, 'PC에서 고침');
});

test('응답을 못 받았어도 알림으로 저장이 확인되면, 이어서 다른 기기가 고친 것을 묻지 않고 받는다', async () => {
  const server = fakeServer({ lose: () => true });
  S.attachBackend(server.backend());
  add('휴대폰'); await finishRequest();
  const saved = server.day;
  assert.deepEqual(S.dirtyDates(), [date]);
  S.receiveDays([{ date, day: saved }], { authoritative: true });
  assert.deepEqual(S.dirtyDates(), []);
  S.receiveDays([{ date, day: { ...saved, memo: '휴대폰 PC', at: saved.at + 1 } }], { authoritative: true });
  assert.equal(S.days.value[date].memo, '휴대폰 PC'); assert.deepEqual(S.conflicts.value, {});
});

test('응답을 못 받은 사이 다른 기기가 고쳤으면 덮어쓰지 않고 물어본다', async () => {
  let once = true;
  const server = fakeServer({ lose: () => once && !(once = false) });
  S.attachBackend(server.backend());
  add('휴대폰'); await finishRequest();
  const base = server.day;
  await makeDayWriter('fake', 'fake', async () => 'token', server.request)({ [date]: { ...base, memo: 'PC', at: base.at + 1 } }, { [date]: base });
  add('또 휴대폰'); await settle();
  assert.equal(S.conflicts.value[date].memo, 'PC'); assert.equal(server.day.memo, 'PC');
  assert.equal(S.days.value[date].memo, '휴대폰 또 휴대폰');
});

test('끊기고 늦고 꺼지는 상황을 섞어도 적은 것이 모두, 한 번씩 저장된다', async () => {
  for (let seed = 1; seed <= 14; seed++) {
    const r = random(seed * 7919), server = fakeServer({ lose: () => r() < 0.2, fail: () => r() < 0.2, wait: () => r() * 4 });
    let disk, life = 0, feed = Promise.resolve();
    server.onCommit = () => { const day = server.day, now = life, late = r() * 25; feed = feed.then(() => sleep(late)).then(() => { if (now === life) S.receiveDays([{ date, day }], { authoritative: true }); }); };
    const open = () => { life++; S.resetStore(); S.attachCache({ save: async s => { disk = structuredClone(s); } }); S.restore(structuredClone(disk)); S.attachBackend(server.backend()); };
    open(); const words = [];
    for (let i = 0; i < 10; i++) {
      assert.equal(S.days.value[date]?.memo ?? '', words.join(' '), `화면 / 씨앗 ${seed}`);
      words.push(`세트${i}`); add(words.at(-1)); await sleep(r() * 14);
      if (r() < 0.15) open();
    }
    await settle(); await feed;
    assert.deepEqual(S.conflicts.value, {}, `혼자 쓰는데 비교를 물어봄 / 씨앗 ${seed}`);
    assert.equal(server.day.memo, words.join(' '), `서버 / 씨앗 ${seed}`);
  }
});

test('표식은 내용이 같으면 같고, 세트 하나만 달라도 다르다', () => {
  const day = { date, items: [{ k: 'a', sets: [{ w: 60, r: 10 }] }], at: 1 };
  assert.equal(fingerprint(day), fingerprint({ at: 1, items: [{ sets: [{ r: 10, w: 60 }], k: 'a' }], date }));
  assert.notEqual(fingerprint(day), fingerprint({ ...day, items: [{ k: 'a', sets: [{ w: 60, r: 11 }] }] }));
  assert.notEqual(fingerprint(null), fingerprint(day));
});

// 시간을 고정해 기다리는 대신 요청이 끝난 것을 확인한 뒤 늦은 알림을 직접 보낸다.
async function finishRequest() {
  S.flush();
  for (let i = 0; i < 100 && S.status.value.pending; i++) await sleep(3);
  assert.equal(S.status.value.pending, 0);
}
const notifyDay = day => S.receiveDays([{ date, day }], { authoritative: true });

test('저장 응답이 두 번 끊겨도 첫 번째 알림이 두 번째 전송 표식을 지우지 않는다', async () => {
  let n = 0;
  const server = fakeServer({ lose: () => ++n <= 2 });
  S.attachBackend(server.backend());
  add('하나'); await finishRequest(); const one = server.day;
  add('둘'); await finishRequest();
  assert.equal(server.day.memo, '하나 둘');
  notifyDay(one);
  add('셋'); await finishRequest();
  assert.deepEqual(S.conflicts.value, {});
  assert.equal(server.day.memo, '하나 둘 셋');
});

test('내 알림이 성공 응답보다 먼저 오면 뒤이은 다른 기기의 삭제를 받는다', async () => {
  const server = fakeServer();
  server.onCommit = () => notifyDay(server.day);
  S.attachBackend(server.backend());
  add('하나'); await finishRequest();
  notifyDay(null);
  assert.equal(S.days.value[date], undefined);
});

for (const extra of [true, false]) test('충돌 중 내 옛 알림이 와도 양쪽을 비교하고 고를 수 있다 / ' + (extra ? '추가 편집' : '재시도'), async () => {
  let n = 0;
  const server = fakeServer({ lose: () => ++n === 1 });
  S.attachBackend(server.backend());
  add('하나'); await finishRequest(); const one = server.day;
  const other = { ...one, memo: '다른 기기', at: one.at + 1 };
  await makeDayWriter('fake', 'fake', async () => 'token', server.request)({ [date]: other }, { [date]: one });
  if (extra) add('둘');
  await finishRequest();
  assert.deepEqual(S.conflicts.value[date], other);
  notifyDay(one);
  assert.deepEqual(S.conflicts.value[date], other);
  assert.deepEqual(S.dirtyDates(), [date]);
  await S.resolveConflict(date, true);
  assert.deepEqual(S.dirtyDates(), []);
  assert.equal(server.day.memo, extra ? '하나 둘' : '하나');
});

test('양쪽에서 삭제가 확인되면 비교 화면과 전송 대기를 함께 해제한다', async () => {
  const base = { date, items: [], gym: null, memo: '이전', at: 1 };
  S.restore({ days: { [date]: base } });
  const other = { ...base, memo: '수정', at: 2 };
  S.attachBackend({ saveDay: async () => ({ conflicts: { [date]: other } }) });
  S.updateDay(date, d => { d.memo = ''; });
  await finishRequest();
  assert.deepEqual(S.conflicts.value[date], other);
  notifyDay(null);
  assert.deepEqual(S.dirtyDates(), []);
  assert.deepEqual(S.conflicts.value, {});
  assert.equal(S.status.value.unsynced, 0);
  S.resolveConflict(date, false);
  assert.equal(S.days.value[date], undefined);
});

test('응답이 끊겨도 전송 중에 받은 내 세트와 그 뒤의 서버 변경을 반영한다', async () => {
  const server = fakeServer({ lose: () => true });
  server.onCommit = () => {
    notifyDay(server.day);
    notifyDay({ ...server.day, memo: '다른 기기', at: server.day.at + 1 });
  };
  S.attachBackend(server.backend());
  S.updateDay(date, d => { d.items.push({ k: 't', ex: 'sample', sets: [{ w: 12.5, r: 8, rir: 2, ok: 1 }] }); });
  await finishRequest();
  assert.deepEqual(S.dirtyDates(), []);
  assert.equal(S.days.value[date].memo, '다른 기기');
  assert.equal(S.days.value[date].items[0].sets[0].rir, 2);
});
