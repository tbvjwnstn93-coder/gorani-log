import { newCode, newsId, OPEN_HOURS } from '../lib/friend.js';

// 소식 게시판을 읽고 쓴다. 두 앱에 같은 파일이 있고, 자료는 운동하라니 쪽 Firebase에 있다.
// invites/{번호}: { by, name, until } / boards/{번호}: { members, names, since } / boards/{번호}/news/{날짜_종류_uid}
const WAIT = 12e3;
const fail = code => Object.assign(new Error(code), { code });
export const soon = (promise, ms = WAIT) => { let t; return Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(fail('offline')), ms); })]).finally(() => clearTimeout(t)); };

export function openBoard({ fb, db, uid }, now = () => Date.now()) {
  const invite = c => fb.doc(db, 'invites', c), board = c => fb.doc(db, 'boards', c), news = (c, id) => fb.doc(db, 'boards', c, 'news', id);
  const cards = code => fb.collection(db, 'boards', code, 'news');
  // 캐시와 서버가 아직 받지 않은 기기 변경은 확정된 응답이 아니다.
  const confirmed = s => !s.metadata.fromCache && !s.metadata.hasPendingWrites;
  const once = ref => {
    let stop;
    return soon(new Promise((ok, no) => {
      stop = fb.onSnapshot(ref, { includeMetadataChanges: true }, s => { if (confirmed(s)) ok(s); }, no);
    })).finally(() => stop?.());
  };
  const isLinked = async code => {
    const s = await once(board(code));
    if (!s.exists()) return false;
    if (!s.data().members.includes(uid)) throw fail('permission-denied');
    return true;
  };
  const time = u => (u?.toMillis ? u.toMillis() : Number(u));
  return {
    async invite(name) {
      const code = newCode(), until = now() + OPEN_HOURS * 3600e3;
      await soon(fb.setDoc(invite(code), { by: uid, name, until: new Date(until) }));
      return { code, until };
    },
    cancel: code => soon(fb.deleteDoc(invite(code))),
    hasInvite: async code => (await once(invite(code))).exists(),
    isLinked,
    // 번호를 넣었을 때: 누가 불렀는지 보여 주기만 한다.
    async peek(code) {
      const d = (await once(invite(code))).data();
      if (!d) throw fail('no-invite');
      if (time(d.until) <= now()) throw fail('expired');
      if (d.by === uid) throw fail('mine');
      return { by: d.by, name: d.name };
    },
    async accept(code, host, name, since) { await soon(fb.setDoc(board(code), { members: [host.by, uid], names: { [host.by]: host.name, [uid]: name }, since })); },
    // 게시판이 생기거나 바뀔 때마다 알린다. 없으면 null, 못 읽으면 { error }.
    watch(code, tell) {
      let stopNews = null, dead = false, head = null, list = null, headLive = false, listLive = false;
      const send = () => { if (!dead && head && list) tell({ ...head, news: list, live: headLive && listLive }); };
      const shut = () => { stopNews?.(); stopNews = null; list = null; head = null; listLive = false; };
      const error = e => { if (!dead) { shut(); tell({ error: e?.code ?? 'unknown' }); } };
      const stopHead = fb.onSnapshot(board(code), { includeMetadataChanges: true }, s => {
        if (dead) return;
        headLive = confirmed(s);
        if (!s.exists()) { if (!headLive) { send(); return; } shut(); tell(null); return; }
        if (!s.data().members?.includes(uid)) { if (headLive) error(fail('permission-denied')); return; }
        head = s.data();
        stopNews ??= fb.onSnapshot(cards(code), { includeMetadataChanges: true }, q => {
          if (dead || !head) return;
          listLive = confirmed(q); list = Object.fromEntries(q.docs.map(d => [d.id, d.data()])); send();
        }, e => { if (head) error(e); });
        send();
      }, error);
      return () => { dead = true; shut(); stopHead(); };
    },
    // 예전에 읽은 별명으로 친구가 바꾼 값을 덮지 않는다.
    setGoal: (code, _board, goal) => soon(fb.setDoc(board(code), { goal }, { mergeFields: ['goal'] })),
    put: (code, n) => fb.setDoc(news(code, newsId(n)), n),
    // 다른 기기가 먼저 내린 오래된 소식은 늦게 도착한 수정으로 되살리지 않는다.
    updateDone(code, n) {
      const batch = fb.writeBatch(db);
      batch.update(news(code, newsId(n)), n);
      return batch.commit();
    },
    del: (code, id) => fb.deleteDoc(news(code, id)),
    // 끊기: 소식과 게시판을 함께 지운다. 상대 앱에서도 바로 끊긴다.
    async leave(code) {
      if (!await isLinked(code)) return;
      // 다시 켠 직후에는 화면에 소식이 일부만 와 있을 수 있다. 서버 목록으로 지운다.
      const left = (await once(cards(code))).docs.map(d => d.id);
      do {
        const b = fb.writeBatch(db);
        for (const id of left.splice(0, 400)) b.delete(news(code, id));
        if (!left.length) b.delete(board(code));
        await soon(b.commit());
      } while (left.length);
    },
  };
}
