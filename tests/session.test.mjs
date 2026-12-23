// Firebase 모듈, 로그인, 기기 저장소, HTTP를 모두 대체한다. 실제 네트워크를 사용하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { kv } from '../src/data/kv.js';
import * as S from '../src/data/store.js';

test('저장 거절, 로그아웃, 같은 계정 로그인 후 조건부 재전송까지 확인한다', async t => {
  const sdk = `
    export const initializeApp = () => ({}), initializeAuth = () => globalThis.testAuth;
    export const persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
    export const initializeFirestore = () => ({}), doc = () => ({}), collection = () => ({});
    export const onSnapshot = () => () => {}, signOut = async auth => { auth.currentUser = null; };
  `;
  const hooks = registerHooks({ resolve(name, ctx, next) {
    const source = name.endsWith('/vendor/firebase.js') ? sdk : name.endsWith('/firebase-config.js') ? "export const firebaseConfig = {projectId:'fake'}" : null;
    return source ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) } : next(name, ctx);
  } });
  const disk = new Map(), notes = new Map(), date = '2099-01-15';
  const user = { uid: 'offline-test', getIdToken: async () => 'synthetic' };
  globalThis.testAuth = { currentUser: user };
  const prop = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => notes.get(k) ?? null, setItem: (k, v) => notes.set(k, v), removeItem: k => notes.delete(k),
  } });
  t.after(() => {
    hooks.deregister(); S.resetStore(); delete globalThis.testAuth;
    if (prop) Object.defineProperty(globalThis, 'localStorage', prop); else delete globalThis.localStorage;
  });
  t.mock.method(kv, 'get', async k => structuredClone(disk.get(k)));
  t.mock.method(kv, 'set', async (k, v) => disk.set(k, structuredClone(v)));
  t.mock.method(kv, 'del', async k => disk.delete(k));
  let offline = true;
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.ok(url.startsWith('https://firestore.googleapis.com/v1/projects/fake/'));
    assert.equal(opts.headers.Authorization, 'Bearer synthetic');
    if (offline) return { ok: false, json: async () => ({ error: { status: 'PERMISSION_DENIED' } }) };
    const body = JSON.parse(opts.body);
    if (url.endsWith(':batchGet')) return { ok: true, json: async () => [{ missing: body.documents[0] }] };
    sent.push(...body.writes);
    return { ok: true, json: async () => ({ writeResults: [{}] }) };
  });
  const cloud = await import('../src/data/cloud.js');
  await cloud.openCache(user.uid);
  await cloud.connect(user);
  S.updateDay(date, d => { d.memo = 'test'; });
  await S.flush(); await tick();
  assert.equal(S.status.value.writeError, 'permission-denied');
  assert.equal(await cloud.signOut(), true);
  assert.equal(cloud.lastUser(), null);
  assert.deepEqual(S.days.value, {});
  assert.deepEqual(disk.get('state:offline-test').dirty, [date]);
  globalThis.testAuth.currentUser = user;
  offline = false;
  await cloud.openCache(user.uid); await cloud.connect(user); await tick();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].currentDocument, { exists: false });
  assert.equal(sent[0].update.fields.memo.stringValue, 'test');
  assert.equal(sent[0].update.name, 'projects/fake/databases/(default)/documents/users/offline-test/days/' + date);
  assert.deepEqual(S.dirtyDates(), []);
  assert.equal(notes.has('gorani-log:pending:offline-test'), false);
  await cloud.signOut();
  assert.equal(disk.size, 0);
});
