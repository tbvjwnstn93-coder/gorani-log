import { computed, signal, useEffect, useState } from '../../vendor/preact.js';
import { door } from '../data/friend-door.js';
import { openBoard, soon } from '../data/board.js';
import { catalog, days, saveSettings, settings, status } from '../data/store.js';
import { josa, newsDiff, newsId, readBoard, wantedNews } from '../lib/friend.js';
import { W } from './friend-words.js';
import { say, today, user } from './state.js';

// 친구와 이어진 상태. 두 앱에 같은 파일이 있다. 앱마다 다른 것은 friend-words.js와 data/friend-door.js에 있다.
// 이어진 번호는 내 설정에 둔다: friend = { code, until } 기다리는 중 / { code, on: 1 } 이어짐 / null
// 여기서 무엇이 잘못돼도 운동 기록과 저장에는 닿지 않는다.
export const link = computed(() => settings.value.friend ?? null);
export const board = signal(undefined);    // undefined 여는 중, null 아직 없음, { error }, 게시판
export const needLogin = signal(false);
const me = signal(null), again = signal(0);
let api = null;

const KEEP = `${W.prefix}:friend`;
const recall = () => { try { const k = JSON.parse(localStorage.getItem(KEEP)); return k?.owner === user.value?.uid && k.code === link.value?.code ? k : null; } catch { return null; } };
const remember = b => { try { if (b) localStorage.setItem(KEEP, JSON.stringify({ owner: user.value?.uid, code: link.value?.code, me: me.value, board: { ...b, live: false } })); else localStorage.removeItem(KEEP); } catch { /* 없어도 된다 */ } };

export const view = computed(() => (link.value?.on && board.value?.members && me.value ? readBoard(board.value, me.value, today.value) : null));

async function open() {
  const d = await door.open();
  needLogin.value = !d;
  if (!d) { api = null; board.value = undefined; return null; }   // 이 기기에서는 로그인부터 해야 한다
  me.value = d.uid;
  return (api = openBoard(d));
}
export async function login() { await door.signIn(); const a = await open(); if (a) again.value++; return !!a; }
export async function forget() { remember(null); board.value = undefined; me.value = null; api = null; needLogin.value = false; await door.out().catch(() => {}); }

function heard(code, b) {
  const l = link.value;
  if (l?.code !== code) return;
  if (b === null && l.on) { cut(); say('친구와 이어진 것이 끊겼어요'); return; }
  if (b?.error && board.value?.members) return;                 // 잠깐 못 읽어도 보던 소식은 둔다
  if (b?.members && !l.on) {
    saveSettings({ friend: { code, on: 1 } });
    api?.cancel(code).catch(() => {});                          // 번호는 한 번만 쓴다
    say(`${josa(readBoard(b, me.value, today.value).name, '과', '와')} 이어졌어요`);
  }
  board.value = b;
  if (b?.members) remember(b);
}
const cut = () => { saveSettings({ friend: null }); board.value = undefined; tried.clear(); remember(null); };

// 내 기록과 게시판을 견주어 모자란 소식을 올리고, 지운 기록의 소식은 내린다.
const tried = new Map();
export function sync(now = Date.now()) {
  const b = board.value, st = status.value, uid = me.value;
  if (!link.value?.on || !b?.live || !api || !st.ready || !st.online) return;
  const args = { have: b.news, uid, since: b.since, today: today.value };
  const want = wantedNews({ ...args, days: days.value, catalog: catalog.value, overItems: (day, date, posted) => W.overItems(day, date, posted, now) });
  const { put, del } = newsDiff({ ...args, want }), code = link.value.code;
  const once = (key, body, run) => { const t = tried.get(key); if (t && t.body === body && now - t.at < 60e3) return; tried.set(key, { body, at: now }); run().catch(() => {}); };
  for (const n of put) once(newsId(n), JSON.stringify(n), () => api.put(code, n));
  for (const id of del) once(id, 'del', () => api.del(code, id));
}

export async function cheer() {
  if (!api) { say('인터넷이 연결되면 보낼 수 있어요'); return; }
  try { await soon(api.put(link.value.code, { uid: me.value, kind: 'cheer', date: today.value })); say(`${W.cheerOut} 보냈어요`); }
  catch (e) { say(e?.code === 'offline' ? '인터넷이 연결되면 보낼게요' : '보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); }
}
export async function invite(name) {
  const a = api ?? await open();
  if (!a) throw Object.assign(new Error('login'), { code: 'login' });
  const { code, until } = await a.invite(name);
  board.value = undefined;
  saveSettings({ friend: { code, until } });
}
export function cancel() { const l = link.value; if (!l || l.on) return; api?.cancel(l.code).catch(() => {}); cut(); }
export async function peek(code) {
  const a = api ?? await open();
  if (!a) throw Object.assign(new Error('login'), { code: 'login' });
  return a.peek(code);
}
export async function accept(code, host, name) {
  await api.accept(code, host, name, today.value);
  board.value = undefined;
  saveSettings({ friend: { code, on: 1 } });
}
export async function leave() {
  const l = link.value;
  if (!l?.on) return;
  try { const a = api ?? await open(); if (a) await a.leave(l.code, Object.keys(board.value?.news ?? {})); }
  catch (e) { if (e?.code !== 'permission-denied') { say('인터넷이 연결된 다음에 끊을 수 있어요'); return; } }
  if (link.value?.code === l.code) cut();
  say('연결을 끊었어요');
}

// 화면에는 아무것도 그리지 않고, 이어져 있는 동안 게시판을 지켜본다.
export function FriendLink() {
  const uid = user.value?.uid, code = link.value?.code, on = door.works() && !!uid && !!code, [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!on) { if (uid) board.value = undefined; return; }
    const old = recall();
    if (old) { me.value = old.me; board.value ??= old.board; }
    let dead = false, stop = null;
    open().then(a => { if (!dead && a) stop = a.watch(code, b => { if (!dead) heard(code, b); }); }).catch(() => { if (!dead && !board.value) board.value = { error: 'offline' }; });
    return () => { dead = true; stop?.(); };
  }, [on, uid, code, again.value]);
  useEffect(() => { const t = setInterval(() => setBeat(n => n + 1), 60e3); return () => clearInterval(t); }, []);
  useEffect(() => { if (on) sync(); }, [on, days.value, catalog.value, board.value, today.value, status.value, beat, W.beat?.value]);
  return null;
}
