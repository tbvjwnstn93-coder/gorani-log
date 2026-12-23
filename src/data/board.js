import { newCode, newsId, OPEN_HOURS } from '../lib/friend.js';

// 소식 게시판을 읽고 쓴다. 두 앱에 같은 파일이 있고, 자료는 운동하라니 쪽 Firebase에 있다.
// invites/{번호}: { by, name, until } / boards/{번호}: { members, names, since } / boards/{번호}/news/{날짜_종류_uid}
const WAIT = 12e3;
const fail = code => Object.assign(new Error(code), { code });
export const soon = (promise, ms = WAIT) => { let t; return Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(fail('offline')), ms); })]).finally(() => clearTimeout(t)); };

export function openBoard({ fb, db, uid }, now = () => Date.now()) {
  const invite = c => fb.doc(db, 'invites', c), board = c => fb.doc(db, 'boards', c), news = (c, id) => fb.doc(db, 'boards', c, 'news', id);
  // 서버가 답한 값만 믿는다.
  const once = ref => soon(new Promise((ok, no) => {
    let stop, over = false;
    stop = fb.onSnapshot(ref, { includeMetadataChanges: true }, s => { if (over || s.metadata.fromCache) return; over = true; stop?.(); ok(s.exists() ? s.data() : null); }, no);
    if (over) stop();
  }));
  const time = u => (u?.toMillis ? u.toMillis() : Number(u));
  return {
    async invite(name) {
      const code = newCode(), until = now() + OPEN_HOURS * 3600e3;
      await soon(fb.setDoc(invite(code), { by: uid, name, until: new Date(until) }));
      return { code, until };
    },
    cancel: code => soon(fb.deleteDoc(invite(code))),
    // 번호를 넣었을 때: 누가 불렀는지 보여 주기만 한다.
    async peek(code) {
      const d = await once(invite(code));
      if (!d) throw fail('no-invite');
      if (time(d.until) <= now()) throw fail('expired');
      if (d.by === uid) throw fail('mine');
      return { by: d.by, name: d.name };
    },
    async accept(code, host, name, since) { await soon(fb.setDoc(board(code), { members: [host.by, uid], names: { [host.by]: host.name, [uid]: name }, since })); },
    // 게시판이 생기거나 바뀔 때마다 알린다. 없으면 null, 못 읽으면 { error }.
    watch(code, tell) {
      let stopNews = null, dead = false, head = null, list = null, live = false;
      const send = () => { if (!dead && head && list) tell({ ...head, news: list, live }); };
      const shut = () => { stopNews?.(); stopNews = null; list = null; };
      const stopHead = fb.onSnapshot(board(code), { includeMetadataChanges: true }, s => {
        if (dead) return;
        if (!s.exists()) { if (s.metadata.fromCache) return; shut(); head = null; tell(null); return; }
        head = s.data();
        stopNews ??= fb.onSnapshot(fb.collection(db, 'boards', code, 'news'), { includeMetadataChanges: true }, q => {
          live = !q.metadata.fromCache; list = Object.fromEntries(q.docs.map(d => [d.id, d.data()])); send();
        }, e => { if (!dead && head) tell({ error: e?.code ?? 'unknown' }); });
        send();
      }, e => { if (!dead) tell({ error: e?.code ?? 'unknown' }); });
      return () => { dead = true; shut(); stopHead(); };
    },
    put: (code, n) => fb.setDoc(news(code, newsId(n)), n),
    del: (code, id) => fb.deleteDoc(news(code, id)),
    // 끊기: 소식과 게시판을 함께 지운다. 상대 앱에서도 바로 끊긴다.
    async leave(code, ids) {
      const left = [...ids];
      do {
        const b = fb.writeBatch(db);
        for (const id of left.splice(0, 20)) b.delete(news(code, id));
        if (!left.length) b.delete(board(code));
        await soon(b.commit());
      } while (left.length);
    },
  };
}
