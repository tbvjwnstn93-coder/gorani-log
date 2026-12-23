// 아주 작은 IndexedDB 저장소. 앱을 열자마자 지난 화면을 그리려고 마지막 상태를 통째로 넣어 둔다.
let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('gorani-log', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening.catch(error => { opening = null; throw error; });
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', mode);
    const req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const kv = {
  get: key => run('readonly', s => s.get(key)),
  set: (key, value) => run('readwrite', s => s.put(value, key)),
  del: key => run('readwrite', s => s.delete(key)).catch(() => undefined),
};

// IndexedDB가 끝나기 전 프로세스가 종료돼도 복원할 수 있게 미전송분만 동기로 적는다.
// 브라우저가 localStorage를 막거나 한도를 넘으면 IndexedDB 쓰기는 그대로 시도한다.
export function userCache(uid) {
  const key = 'state:' + uid, note = 'gorani-log:pending:' + uid;
  let seq = 0, marker, readError;
  return {
    async load() {
      let state = {}, pending;
      try { state = await kv.get(key) ?? {}; } catch (e) { readError = e; }
      try { marker = localStorage.getItem(note); pending = JSON.parse(marker); } catch { return state; }
      if (!pending) return state;
      for (const name of ['days', 'catalog', 'routines', 'settings']) {
        const patch = name === 'days' ? pending.days : pending.waiting[name];
        for (const [k, v] of Object.entries(patch ?? {})) {
          const target = state[name] ??= {};
          if (v == null && name !== 'settings') delete target[k];
          else target[k] = v;
        }
      }
      const { dirty, waiting, bases, sent, conflicts } = pending;
      return { ...state, dirty, waiting, bases, sent, conflicts };
    },
    get readError() { return readError; },
    async save(state) {
      const rev = ++seq;
      const { dirty, waiting, bases, sent, conflicts } = state;
      // 다른 탭에만 있는 미전송분을 빈 탭의 종료 이벤트가 지우지 않게 한다.
      let current;
      try { current = localStorage.getItem(note); } catch {}
      if (current && current !== marker) throw new Error('other-tab');
      let kept = false;
      if (dirty.length || Object.keys(waiting).length) {
        const days = Object.fromEntries(dirty.map(k => [k, state.days[k] ?? null]));
        try {
          const next = JSON.stringify({ days, dirty, waiting, bases, sent, conflicts });
          localStorage.setItem(note, next);
          marker = next; kept = true;
        } catch { /* 한도 초과 시 이전 임시본은 아래의 전체 저장 성공 후 정리한다. */ }
      }
      if (readError) throw readError; // 읽지 못한 기존 데이터에 빈 화면을 덮어쓰지 않는다.
      await kv.set(key, state);
      try {
        if (!kept && rev === seq && marker && localStorage.getItem(note) === marker) {
          localStorage.removeItem(note); marker = null;
        }
      } catch { /* 다음 복구 때 서버 기록과 다시 대조한다. */ }
    },
  };
}
