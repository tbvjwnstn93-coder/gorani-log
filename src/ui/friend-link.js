import { computed, signal, useEffect, useState } from '../../vendor/preact.js';
import { door } from '../data/friend-door.js';
import { openBoard, soon } from '../data/board.js';
import { catalog, conflicts, days, saveSettings, settings, status } from '../data/store.js';
import { josa, newsDiff, newsId, readBoard, recentFrom, wantedNews } from '../lib/friend.js';
import { W } from './friend-words.js';
import { say, today, user } from './state.js';

// 친구와 이어진 상태. 두 앱에 같은 파일이 있다. 앱마다 다른 것은 friend-words.js와 data/friend-door.js에 있다.
// 이어진 번호는 내 설정에 둔다: friend = { code, until } 기다리는 중 / { code, on: 1 } 이어짐 / null
// 여기서 무엇이 잘못돼도 운동 기록과 저장에는 닿지 않는다.
export const link = computed(() => settings.value.friend ?? null);
export const needLogin = signal(false);
const received = signal(null), again = signal(0);
let session = 0, api = null, leaving = null, pendingBrag = null;

// 다른 탭에서 계정이나 번호가 바뀌면 이전 요청의 결과를 쓰지 않는다.
const scope = () => ({ session, uid: user.value?.uid, code: link.value?.code });
const current = s => !!s?.uid && s.session === session && s.uid === user.value?.uid && s.code === link.value?.code && door.works();
const fail = code => Object.assign(new Error(code), { code });
const check = s => { if (!current(s)) throw fail('changed'); };
export const board = computed(() => current(received.value?.scope) ? received.value.data : undefined);
export const view = computed(() => link.value?.on && board.value?.members ? readBoard(board.value, user.value.uid, today.value) : null);

const KEEP = `${W.prefix}:friend`;
function recall(s) {
  try {
    const k = JSON.parse(localStorage.getItem(KEEP));
    if (k?.owner === s.uid && k.code === s.code && k.me === s.uid && k.board?.members?.includes(s.uid)) return { ...k.board, live: false };
  } catch { /* 없어도 된다 */ }
}
function remember(s, b) {
  try {
    if (b) localStorage.setItem(KEEP, JSON.stringify({ owner: s.uid, code: s.code, me: s.uid, board: { ...b, live: false } }));
    else localStorage.removeItem(KEEP);
  } catch { /* 없어도 된다 */ }
}

async function open(s) {
  check(s);
  const d = await door.open();
  check(s);
  if (d && d.uid !== s.uid) throw fail('changed');
  needLogin.value = !d;
  if (!d) { received.value = null; throw fail('login'); }
  return openBoard(d);
}
export async function login() {
  const s = scope();
  check(s); await door.signIn();
  await open(s);
  again.value++;
}
export async function forget() {
  session++;
  received.value = null; api = null; leaving = null; pendingBrag = null; tried.clear(); needLogin.value = false;
  if (door.works()) { remember(null); await door.out().catch(() => {}); }
}

function heard(s, b) {
  if (!current(s) || !status.value.linkReady) return;
  const l = link.value;
  if (b === null && l.on) {
    if (!current(leaving)) { cut(); say('친구와 이어진 것이 끊겼어요'); }
    return;
  }
  if (b?.members && !b.members.includes(s.uid)) return;
  if (b?.error && board.value?.members) b = { ...board.value, live: false };
  if (b?.members && !l.on) {
    if (!b.live) return;
    saveSettings({ friend: { code: s.code, on: 1 } });
    api.cancel(s.code).catch(() => {});                          // 번호는 한 번만 쓴다
    say(`${josa(readBoard(b, s.uid, today.value).name, '과', '와')} 이어졌어요`);
  }
  received.value = { scope: s, data: b };
  if (b?.members) remember(s, b);
  if (b?.live) sendBrag();
}
const cut = () => { pendingBrag = null; saveSettings({ friend: null }); received.value = null; tried.clear(); remember(null); };

// 내 기록과 게시판을 견주어 모자란 소식을 올리고, 지운 기록의 소식은 내린다.
const tried = new Map();
export function canSync() {
  return !current(leaving) && !!link.value?.on && !!board.value?.live && !!api && W.settled();
}
export function sync(now = Date.now()) {
  if (!canSync()) return;
  const b = board.value, uid = user.value.uid;
  const args = { have: b.news, uid, since: b.since, today: today.value };
  const want = wantedNews({ ...args, days: days.value, catalog: catalog.value, overItems: (day, date, posted) => W.overItems(day, date, posted, now) });
  const { put, del } = newsDiff({ ...args, want }), code = link.value.code;
  const once = (key, body, run) => { const t = tried.get(key); if (t && t.body === body && now - t.at < 60e3) return; tried.set(key, { body, at: now }); run().catch(() => {}); };
  for (const n of put) once(newsId(n), JSON.stringify(n), () =>
    n.date < recentFrom(args.today) ? api.updateDone(code, n) : api.put(code, n));
  for (const id of del) once(id, 'del', () => api.del(code, id));
}

export async function cheer() {
  const s = scope();
  if (!link.value?.on || current(leaving)) return;
  try {
    const a = await open(s);
    check(s);
    if (current(leaving)) return;
    await soon(a.put(s.code, { uid: s.uid, kind: 'cheer', date: today.value }));
    if (current(s)) say(`${W.cheerOut} 보냈어요`);
  } catch (e) {
    if (current(s)) say(e?.code === 'offline' ? '인터넷이 연결되면 보낼게요' : '보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
  }
}

// 서버 확인을 기다리는 동안에도 오늘 가장 좋은 한 마리만 기억한다.
export function brag(id, better) {
  const s = scope(), date = today.value;
  if (!current(s) || !link.value?.on || current(leaving)) return;
  if (current(pendingBrag) && pendingBrag.date === date) {
    if (!better(pendingBrag.id)) return;
    Object.assign(pendingBrag, { id, better });
  } else pendingBrag = { ...s, date, id, better };
  sendBrag();
}
async function sendBrag() {
  const job = pendingBrag;
  if (!job) return;
  if (!current(job) || !link.value?.on || current(leaving) || job.date !== today.value) { pendingBrag = null; return; }
  const b = board.value;
  if (!status.value.linkReady || !b?.live || !api || job.sending) return;
  const { code, uid, date, id } = job, old = b.news[`${date}_pull_${uid}`]?.rani;
  if (old && !job.better(old)) { pendingBrag = null; return; }
  if (job.sent === id) return;
  job.sending = true;
  try {
    await api.put(code, { uid, kind: 'pull', date, rani: id });
    job.sent = id;
  } catch {
    // 거절 뒤에 돌아오는 옛 목록을 보고 같은 쓰기를 반복하지 않는다.
    if (job === pendingBrag && job.id === id) pendingBrag = null;
  }
  job.sending = false;
  if (job === pendingBrag && job.id !== id) sendBrag();
}
export async function setGoal(n) {
  const s = scope(), b = board.value;
  if (!current(s) || !link.value?.on || !status.value.linkReady || !b?.live || !api || current(leaving)) { say('인터넷이 연결되면 바꿀 수 있어요'); return; }
  try { await api.setGoal(s.code, b, n); } catch { if (current(s)) say('바꾸지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); }
}
// 기한이 지난 번호도 그 전에 친구가 수락했을 수 있다.
function available(s) {
  check(s);
  if (link.value?.on || link.value?.until > Date.now()) throw fail('changed');
}
async function forNewLink(s) {
  available(s);
  const a = await open(s);
  available(s);
  if (s.code && await a.isLinked(s.code)) { if (current(s)) again.value++; throw fail('changed'); }
  available(s);
  return a;
}
export async function invite(name) {
  const s = scope(), a = await forNewLink(s);
  available(s);
  if (!status.value.linkReady) throw fail('offline');
  const { code, until } = await a.invite(name);
  available(s);
  saveSettings({ friend: { code, until } });
}
export async function cancel(code = link.value?.code) {
  const s = scope();
  if (!s.code || s.code !== code || link.value.on) return;
  const a = await open(s);
  check(s);
  if (link.value.on) return;
  if (!status.value.linkReady) throw fail('offline');
  try { await a.cancel(s.code); }
  catch (e) {
    if (!current(s) || link.value.on) return;
    if (e?.code !== 'permission-denied' || await a.hasInvite(s.code)) throw e;
  }
  if (!current(s) || link.value.on) return;
  const linked = await a.isLinked(s.code);
  if (!current(s) || link.value.on) return;
  if (linked) again.value++;       // 수락이 취소보다 빨랐다. 서버 게시판을 다시 받는다.
  else cut();
}
export async function peek(code) {
  const s = scope(), a = await open(s);
  available(s);
  const host = await a.peek(code);
  available(s);
  return { ...host, code, scope: s };
}
export async function accept(code, host, name) {
  if (host.code !== code) throw fail('changed');
  const s = host.scope, a = await forNewLink(s);
  available(s);
  if (!status.value.linkReady) throw fail('offline');
  await a.accept(code, host, name, today.value);
  available(s);
  saveSettings({ friend: { code, on: 1 } });
}
export async function leave(code = link.value?.code) {
  if (!link.value?.on || link.value.code !== code || current(leaving)) return;
  const s = leaving = scope();
  pendingBrag = null;
  try {
    const a = await open(s);
    if (!current(s) || !link.value.on) return;
    if (!status.value.linkReady) throw fail('offline');
    try { await a.leave(s.code); }
    catch (e) {
      if (!current(s)) return;
      if (e?.code !== 'permission-denied' || await a.isLinked(s.code)) throw e;
    }
    if (current(s) && link.value.on) { cut(); say('연결을 끊었어요'); }
  } finally { if (leaving === s) leaving = null; }
}

export function watchLink() {
  const s = scope();
  api = null; received.value = null; tried.clear();
  if (!current(pendingBrag) || !link.value?.on) pendingBrag = null;
  if (!s.code || !current(s)) return;
  const old = link.value.on && recall(s);
  if (old) received.value = { scope: s, data: old };
  // 새 연결의 설정을 확인하기 전에는 저장해 둔 카드만 보여 준다.
  if (!status.value.linkReady) return;
  let dead = false, stop = null;
  open(s).then(a => {
    if (dead || !current(s) || !status.value.linkReady) return;
    api = a;
    stop = a.watch(s.code, b => { if (!dead) heard(s, b); });
  }).catch(e => {
    if (!dead && current(s) && !board.value && e?.code !== 'login') received.value = { scope: s, data: { error: 'offline' } };
  });
  return () => { dead = true; stop?.(); };
}

// 화면에는 아무것도 그리지 않고, 이어져 있는 동안 게시판을 지켜본다.
export function FriendLink() {
  const uid = user.value?.uid, code = link.value?.code, on = door.works() && !!uid && !!code, [beat, setBeat] = useState(0);
  useEffect(watchLink, [on, uid, code, status.value.linkReady, again.value]);
  useEffect(() => { const t = setInterval(() => setBeat(n => n + 1), 60e3); return () => clearInterval(t); }, []);
  useEffect(() => { if (on) sync(); }, [on, days.value, catalog.value, board.value, today.value, status.value, conflicts.value, beat, W.beat?.value]);
  return null;
}
