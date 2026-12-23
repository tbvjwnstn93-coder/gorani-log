// 중단 직전의 메모리는 버리고 임시 파일에 도착한 값만 복구한다.
// 실제 IndexedDB의 커밋 시간이나 스마트폰 OS의 종료 동작은 이 검사 범위 밖이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import * as S from '../src/data/store.js';

const date = '2098-04-02';
const item = { k: 'sample', ex: 'sample', sets: [{ w: 17, r: 8, rir: 2, ok: 1 }] };
const cases = {
  offline: '오프라인 입력 후 100ms',
  pending: '서버 응답 대기 중',
  reject: '서버 저장 거절 후',
};

if (process.argv[2] === '--writer' && process.send) {
  const [, , , mode, file] = process.argv;
  let attempts = 0;
  S.attachCache({ save: async state => writeFileSync(file, JSON.stringify(state)) });
  if (mode !== 'offline') S.attachBackend({ saveDay: async () => {
    attempts++;
    if (mode === 'reject') throw new Error('synthetic failure');
    await new Promise(() => {});
  } });
  const start = performance.now();
  S.updateDay(date, d => d.items.push(structuredClone(item)), { delay: 5 });
  await wait(mode === 'offline' ? 100 : 520);
  process.send({ attempts, ms: Math.round(performance.now() - start) });
  setTimeout(() => process.exit(1), 5000);
} else {
  for (const [mode, label] of Object.entries(cases)) {
    test('프로세스 강제 종료와 재전송 / ' + label, async t => {
      const dir = mkdtempSync(join(tmpdir(), 'gorani-log-test-'));
      const file = join(dir, 'snapshot.json');
      t.after(() => { S.resetStore(); rmSync(dir, { recursive: true, force: true }); });
      const writer = fork(new URL(import.meta.url), ['--writer', mode, file], { execArgv: [] });
      const exit = once(writer, 'exit');
      let info;
      writer.once('message', msg => { info = msg; writer.kill('SIGKILL'); });
      const [, signal] = await exit;
      assert.equal(signal, 'SIGKILL');
      assert.ok(info);
      t.diagnostic('종료 요청 ' + info.ms + 'ms / 서버 저장 시도 ' + info.attempts + '회');
      if (mode === 'offline') assert.ok(info.ms < 300);
      else assert.ok(info.attempts > 0);

      S.resetStore();
      assert.ok(existsSync(file), '종료 전 기기 저장 요청이 없었음');
      S.restore(JSON.parse(readFileSync(file, 'utf8')));
      assert.deepEqual(S.days.value[date]?.items, [item]);
      const queue = S.dirtyDates();
      S.receiveDays([], { full: true });
      t.diagnostic('복원 직후 미전송 ' + queue.length + '건 / 빈 서버 목록 수신 후 ' + (S.days.value[date] ? '보존' : '사라짐'));
      assert.deepEqual(queue, [date], '재시작 시 미전송 표시가 남아야 함');
      assert.deepEqual(S.days.value[date]?.items, [item], '서버에 없는 미전송 기록 보존');
      const sent = [];
      S.attachBackend({ saveDay: async (d, day) => { sent.push([d, day?.items]); } });
      await wait(20);
      assert.deepEqual(sent, [[date, [item]]]);
      assert.deepEqual(S.dirtyDates(), []);
    });
  }
}
