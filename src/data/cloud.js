import { firebaseConfig } from '../../firebase-config.js';
import { toMail } from '../lib/login-id.js';
import { makeDayWriter } from './day-writer.js';
import { kv, userCache } from './kv.js';
import { attachBackend, attachCache, days, flush, receiveDays, receiveMeta, resetStore, restore, status } from './store.js';

// Firebase 연결. 기록은 users/{내 uid}/days/{날짜} 한 장씩, 종목과 설정은 users/{내 uid}/meta/ 아래 세 장에 둔다.
let fb, auth, db, stops = [], session = 0;
export const HOME = firebaseConfig.authDomain; // 아이디로 가입한 계정에 붙이는 주소

async function boot() {
  if (fb) return fb;
  fb = await import('../../vendor/firebase.js');
  const app = fb.initializeApp(firebaseConfig);
  auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence], popupRedirectResolver: fb.browserPopupRedirectResolver });
  const options = { ignoreUndefinedProperties: true };
  try {
    db = fb.initializeFirestore(app, { ...options, localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
  } catch {
    db = fb.initializeFirestore(app, { ...options, localCache: fb.memoryLocalCache() }); // 기기 저장을 막아 둔 브라우저
  }
  return fb;
}

export async function watchUser(onUser) {
  await boot();
  return fb.onAuthStateChanged(auth, onUser);
}

export async function signIn() {
  await boot();
  await fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
}

// 이메일이나 아이디로 로그인. 아이폰 홈 화면 앱에서 Google 창이 막혀도 들어올 수 있는 길이다.
export async function signInId(id, password, { fresh = false } = {}) {
  await boot();
  await (fresh ? fb.createUserWithEmailAndPassword : fb.signInWithEmailAndPassword)(auth, toMail(id, HOME), password);
}
export async function resetPassword(email) {
  await boot();
  auth.languageCode = 'ko';
  await fb.sendPasswordResetEmail(auth, toMail(email, HOME));
}
// Google로 들어온 사람이 비밀번호도 만들어 두면, 메일로 로그인해도 같은 기록이 보인다.
export async function addPassword(password) {
  const me = auth?.currentUser;
  if (!me?.email) throw Object.assign(new Error('no-email'), { code: 'auth/no-email' });
  try { await fb.linkWithCredential(me, fb.EmailAuthProvider.credential(me.email, password)); } catch (e) {
    if (e?.code !== 'auth/email-already-in-use') throw e;
    await fb.updatePassword(me, password); // 내 Google 메일이라 이미 있다고 나오는 경우
  }
}
// 친구 소식 게시판이 쓰는 창구. 로그인을 확인할 때까지 기다린다.
export async function door() {
  await boot();
  await auth.authStateReady();
  return auth.currentUser ? { fb, db, uid: auth.currentUser.uid } : null;
}
export const signInWays = u => (u ?? auth?.currentUser)?.providerData?.map(p => p.providerId) ?? [];

export async function signOut() {
  await flush();
  // 기기 저장까지 실패하면 로그아웃으로 화면의 마지막 기록을 지우지 않는다.
  if (status.value.unsynced && status.value.cacheError) return false;
  const uid = auth?.currentUser?.uid;
  const keep = status.value.unsynced || status.value.queued || status.value.cacheError;
  disconnect();
  try { localStorage.removeItem('gorani-log:user'); } catch {}
  await fb.signOut(auth);
  resetStore();
  if (uid && !keep) await kv.del(`state:${uid}`);
  return true;
}

export function disconnect() {
  session++;
  if (status.value.newsReady || status.value.linkReady) status.value = { ...status.value, newsReady: false, linkReady: false };
  for (const stop of stops) stop();
  stops = [];
}

export const lastUser = () => { try { return JSON.parse(localStorage.getItem('gorani-log:user')); } catch { return null; } };

export async function openCache(uid) {
  const cache = userCache(uid), active = session;
  const state = await cache.load();
  if (active !== session) return false;
  attachCache(cache);
  restore(state);
  if (cache.readError) status.value = { ...status.value, cacheError: 'read-failed' };
  return true;
}

export function makeBackend(fb, db, uid, write) {
  const active = session;
  async function getToken() {
    const user = auth?.currentUser;
    if (user?.uid !== uid || active !== session) return null;
    const token = await user.getIdToken();
    return active === session && user === auth.currentUser ? token : null;
  }
  write ??= makeDayWriter(firebaseConfig.projectId, uid, getToken);
  const root = ['users', uid];
  const metaRef = name => fb.doc(db, ...root, 'meta', name);
  // 바뀐 항목만 통째로 갈아 끼운다. (merge만 쓰면 항목 안에서 지운 값이 서버에 남는다.) 비운 항목은 서버에서도 지운다.
  const wrap = (name, patch) => {
    const flat = name === 'settings', at = k => (flat ? new fb.FieldPath(k) : new fb.FieldPath('items', k));
    const body = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v == null && !flat ? fb.deleteField() : v]));
    return [flat ? body : { items: body }, { mergeFields: Object.keys(patch).map(at) }];
  };
  return {
    saveDay: (date, day, base, sent) => write({ [date]: day }, { [date]: base }, { [date]: sent }),
    saveMeta: (name, patch) => fb.setDoc(metaRef(name), ...wrap(name, patch)),
    async saveMany({ days, catalog, routines, settings }, bases, sent) {
      const batch = fb.writeBatch(db);
      let hasMeta = false;
      for (const [name, patch] of Object.entries({ catalog, routines, settings })) {
        if (Object.keys(patch).length) { batch.set(metaRef(name), ...wrap(name, patch)); hasMeta = true; }
      }
      const [day, meta] = await Promise.allSettled([write(days, bases, sent), hasMeta && batch.commit()]);
      const failure = result => result.status === 'rejected' ? result.reason || 'unavailable' : null;
      return { ...day.value, dayError: failure(day), metaError: failure(meta) };
    },
  };
}

export async function connect(user) {
  disconnect();
  const active = session;
  await boot();
  if (active !== session || auth.currentUser?.uid !== user.uid) return;
  try { localStorage.setItem('gorani-log:user', JSON.stringify({ uid: user.uid, name: user.displayName ?? '', email: user.email ?? '' })); } catch {}
  listen(fb, db, user.uid);
}

export function listen(fb, db, uid) {
  const backend = makeBackend(fb, db, uid), active = session;
  // 종목이 늦게 오면 이미 올린 운동까지 없는 것으로 보인다. 이번 연결에서 확인한 세 자료로만 소식을 맞춘다.
  const live = { days: false, catalog: false, settings: false };
  const newsReady = () => live.days && live.catalog && live.settings;
  status.value = { ...status.value, newsReady: false, linkReady: false };
  const fail = name => e => {
    if (active !== session) return;
    live[name] = false;
    status.value = { ...status.value, ready: true, error: e?.code ?? String(e), newsReady: newsReady(), linkReady: live.settings };
  };
  let first = true;
  stops.push(fb.onSnapshot(fb.collection(db, 'users', uid, 'days'), { includeMetadataChanges: true }, snap => {
    if (active !== session) return;
    const { fromCache, hasPendingWrites } = snap.metadata;
    // 구버전 SDK의 로컬 쓰기나 부분 캐시를 서버의 삭제로 해석하지 않는다.
    const authoritative = !fromCache && !hasPendingWrites;
    const full = first && authoritative;
    const changes = full
      ? snap.docs.map(d => ({ date: d.id, day: d.data() }))
      : snap.docChanges().filter(c => authoritative || (first && c.type === 'added' && !days.value[c.doc.id]))
        .map(c => ({ date: c.doc.id, day: c.type === 'removed' ? null : c.doc.data() }));
    if (changes.length || full) receiveDays(changes, { full, authoritative });
    first = !authoritative;
    live.days = authoritative;
    status.value = { ...status.value, ready: true, online: !fromCache, queued: hasPendingWrites, error: null, newsReady: newsReady(), linkReady: live.settings };
  }, fail('days')));
  for (const name of ['catalog', 'routines', 'settings']) {
    // 캐시와 값이 같아도 뽑기와 친구 소식에 필요한 서버 확인 알림을 받는다.
    const options = { includeMetadataChanges: name === 'settings' || name === 'catalog' };
    stops.push(fb.onSnapshot(fb.doc(db, 'users', uid, 'meta', name), options, snap => {
      if (active !== session) return;
      const { fromCache, hasPendingWrites } = snap.metadata;
      live[name] = !fromCache && !hasPendingWrites;
      if (snap.exists() || !fromCache) {
        const data = snap.data() ?? {};
        receiveMeta(name, name === 'settings' ? data : data.items, { partial: fromCache || (name === 'settings' && !!hasPendingWrites) });
      }
      // 게시판이 먼저 응답해도 기기에 남은 옛 번호로 최신 설정을 덮지 않는다.
      if (status.value.newsReady !== newsReady() || status.value.linkReady !== live.settings) {
        status.value = { ...status.value, newsReady: newsReady(), linkReady: live.settings };
      }
    }, fail(name)));
  }
  attachBackend(backend);
  stops.push(() => attachBackend(null));
}
