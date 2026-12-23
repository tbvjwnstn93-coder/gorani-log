import { signal, computed, batch } from '../../vendor/preact.js';
import { fingerprint, sameDay } from './day-writer.js';
import { buildHistory } from '../lib/history.js';
import { allRecords } from '../lib/records.js';
import { NAMES, fieldProgress } from '../lib/field.js';
import { emptyDay, isVoid } from '../lib/workout.js';

// 화면이 보는 상태는 모두 여기 있다. 고치면 화면이 먼저 바뀌고, 저장은 뒤에서 따라간다.
export const DEFAULT_SETTINGS = {
  gyms: [], rest: 120, weekStart: 0, sound: true, awake: true, gorani: NAMES[0].name,
  goals: [], // 주간 목표는 정한 사람에게만 보인다
};

export const days = signal({});
export const catalog = signal({});
export const routines = signal({});
export const saved = signal({});                      // 사용자가 바꾼 설정만
export const settings = computed(() => ({ ...DEFAULT_SETTINGS, ...saved.value }));
// meta: 설정을 서버에서 한 번이라도 다 받았는지. 받기 전에는 뽑은 기록이 빠져 있을 수 있다.
export const status = signal({ ready: false, meta: false, online: true, queued: false, pending: 0, error: null });

export const history = computed(() => buildHistory(days.value));
export const records = computed(() => allRecords(days.value, catalog.value));
export const progress = computed(() => fieldProgress(days.value, records.value));

const SAVE_DELAY = 500;
let backend = null, cache = null, retryTimer, retryDelay = 2000, cacheSeq = 0;
const dirty = new Map(); // 날짜 → 최초 편집 전 값, 보냈지만 결과를 모르는 버전들, 전송 타이머, 진행 중인 요청
const passed = new Map(); // 날짜 → 서버가 받아 준 마지막 버전과, 그것으로 이미 바뀐 옛 버전들의 표식
const waiting = {}, sending = {};
export const conflicts = signal({}); // 날짜 → 비교한 서버 기록. null은 삭제된 날
export const dirtyDates = () => [...dirty.keys()];
const bases = keys => Object.fromEntries(keys.map(k => [k, dirty.get(k).base]));
const sents = keys => Object.fromEntries(keys.map(k => [k, dirty.get(k).sent]));
const print = day => { try { return fingerprint(day); } catch { return null; } };
const code = e => e?.code || String(e?.message ?? e ?? 'unknown');

function snapshot() {
  const keys = dirtyDates();
  return { days: days.value, catalog: catalog.value, routines: routines.value, settings: saved.value,
    dirty: keys, bases: bases(keys), sent: sents(keys), conflicts: conflicts.value, waiting: { ...waiting }, meta: !!status.value.meta };
}

// 화면 종료 이벤트가 오지 않을 수 있으므로 기기 저장은 입력 시점에 시작한다.
async function remember() {
  const unsynced = dirty.size + Object.keys(waiting).length;
  status.value = { ...status.value, unsynced, ...(!unsynced && { writeError: null }) };
  if (!cache) return;
  const seq = ++cacheSeq;
  let cacheError = null;
  try { await cache.save(snapshot()); } catch (e) { cacheError = code(e); }
  if (seq === cacheSeq && cacheError !== status.value.cacheError) status.value = { ...status.value, cacheError };
}

function scheduleRetry(error) {
  if (retryTimer || globalThis.navigator?.onLine === false || ['permission-denied', 'invalid-argument', 'unauthenticated', 'data-loss'].includes(error)) return;
  retryTimer = setTimeout(() => { retryTimer = null; retryPending(); }, retryDelay);
  retryTimer.unref?.();
  retryDelay = Math.min(60000, retryDelay * 2);
}

// 같은 날짜는 순서대로 보낸다. 응답이 올 때까지 삭제도 미전송 기록으로 남긴다.
async function send(keys, names = [], many = false) {
  const b = backend;
  if (!b) return;
  const dates = keys.filter(k => dirty.has(k) && !dirty.get(k).flight && !Object.hasOwn(conflicts.value, k));
  const patches = names.filter(n => waiting[n] && waiting[n] !== sending[n]);
  if (!dates.length && !patches.length) return;
  const data = Object.fromEntries(dates.map(k => [k, days.value[k] ?? null]));
  const meta = Object.fromEntries(patches.map(n => [n, waiting[n]]));
  Object.assign(sending, meta);
  const ticket = { data };
  for (const k of dates) {
    const job = dirty.get(k);
    clearTimeout(job.timer); job.timer = null; job.flight = ticket;
    job.echo = false; delete job.following;
    job.sent = [...new Set([...job.sent, print(data[k])])]; // 응답을 못 받고 앱이 꺼져도 내가 보낸 것임을 알 수 있게 먼저 적어 둔다
  }
  if (dates.length) remember();
  status.value = { ...status.value, pending: status.value.pending + 1 };
  let error, result;
  try {
    const k = dates[0], name = patches[0];
    if (many) result = await b.saveMany({ days: data, catalog: {}, routines: {}, settings: {}, ...meta }, bases(dates), sents(dates));
    else if (k) result = await b.saveDay(k, data[k], dirty.get(k).base, dirty.get(k).sent);
    else await b.saveMeta(name, meta[name]);
  } catch (e) { error = code(e); }
  if (b !== backend) return;
  const dayError = error || result?.dayError, metaError = error || result?.metaError;
  if (dayError || metaError) error = code(dayError || metaError);
  const next = [];
  for (const k of dates) {
    const job = dirty.get(k);
    if (job?.flight !== ticket) continue;
    job.flight = null;
    // 실시간 알림도 서버가 이 버전을 받은 증거다. HTTP 응답만 끊겼다면 확인한 내용을 살린다.
    if (dayError && !job.echo) continue;
    if (Object.hasOwn(result?.conflicts ?? {}, k)) {
      conflicts.value = { ...conflicts.value, [k]: result.conflicts[k] };
      continue;
    }
    const now = print(data[k]), old = new Set([...(passed.get(k)?.old ?? []), print(job.base), ...job.sent]);
    old.delete(now);
    // 이미 내 알림까지 받았다면 뒤이어 오는 삭제는 새 변경이다.
    if (job.echo) passed.delete(k);
    else passed.set(k, { now, old });
    if ((days.value[k] ?? null) === data[k]) {
      clearTimeout(job.timer); dirty.delete(k);
      if ('following' in job) patchMap(days, { [k]: job.following });
    } else {
      job.base = data[k]; job.sent = []; // 전송 중 다시 편집했다. 방금 확인된 버전부터 이어 쓴다.
      if (!job.timer) next.push(k);
    }
  }
  for (const n of patches) if (sending[n] === meta[n]) {
    delete sending[n];
    if (!metaError && waiting[n] === meta[n]) delete waiting[n];
  }
  status.value = { ...status.value, pending: Math.max(0, status.value.pending - 1), ...(error && { writeError: error }) };
  if (error && (dirty.size || Object.keys(waiting).length)) scheduleRetry(error);
  if (!dirty.size && !Object.keys(waiting).length) { clearTimeout(retryTimer); retryTimer = null; retryDelay = 2000; }
  remember();
  for (const k of next) send([k]);
}

function mark(date) {
  if (!dirty.has(date)) dirty.set(date, { base: days.value[date] ?? null, sent: [] });
  const job = dirty.get(date);
  clearTimeout(job.timer); job.timer = null;
  return job;
}

// 하루 기록 고치기. fn은 복사본을 받아 마음대로 바꾼다.
export function updateDay(date, fn, { now = Date.now(), delay = SAVE_DELAY } = {}) {
  const draft = structuredClone(days.value[date] ?? emptyDay(date));
  fn(draft);
  const next = { ...days.value };
  if (isVoid(draft)) delete next[date];
  else next[date] = { ...draft, at: Math.max(now, (days.value[date]?.at ?? 0) + 1) };
  const job = mark(date);
  days.value = next;
  job.timer = setTimeout(() => { job.timer = null; send([date]); }, delay);
  remember();
}

export function retryPending() {
  if (!backend) return;
  const dates = dirtyDates(), names = Object.keys(waiting);
  for (const date of dates) { const job = dirty.get(date); clearTimeout(job.timer); job.timer = null; }
  if (dates.length > 1 && backend.saveMany) return send(dates, names, true);
  for (const name of names) send([], [name]);
  for (const date of dates) send([date]);
}

export function flush() {
  retryPending();
  return remember();
}

const patchMap = (sig, patch) => {
  const next = { ...sig.value };
  for (const [k, v] of Object.entries(patch)) { if (v == null) delete next[k]; else next[k] = v; }
  sig.value = next;
};
function queueMeta(name, patch) {
  if (Object.keys(patch).length) waiting[name] = { ...waiting[name], ...patch };
}
function saveMeta(name, patch) {
  queueMeta(name, patch);
  remember();
  send([], [name]);
}

export function saveExercises(list) {
  const patch = Object.fromEntries(list.map(ex => [ex.id, ex]));
  patchMap(catalog, patch);
  saveMeta('catalog', patch);
}
export function saveRoutine(r) { patchMap(routines, { [r.id]: r }); saveMeta('routines', { [r.id]: r }); }
export function deleteRoutine(id) { patchMap(routines, { [id]: null }); saveMeta('routines', { [id]: null }); }
export function saveSettings(patch) { saved.value = { ...saved.value, ...patch }; saveMeta('settings', patch); }

// 가져오기도 일반 편집과 같은 대기열을 쓴다.
export function applyMany({ days: d = {}, catalog: c = {}, routines: r = {}, settings: s = {} }, now = Date.now()) {
  const stamped = Object.fromEntries(Object.entries(d).map(([date, day]) => [date, { ...day, at: day.at ?? now }]));
  const dates = Object.keys(stamped), meta = { catalog: c, routines: r, settings: s };
  dates.forEach(mark);
  for (const [name, patch] of Object.entries(meta)) queueMeta(name, patch);
  batch(() => {
    days.value = { ...days.value, ...stamped };
    catalog.value = { ...catalog.value, ...c };
    routines.value = { ...routines.value, ...r };
    saved.value = { ...saved.value, ...s };
  });
  remember();
  return send(dates, Object.keys(meta), true);
}

// 변경된 날짜는 서버와 직접 비교하기 전까지 화면에서 덮어쓰지 않는다.
// 기기 캐시는 서버보다 오래될 수 있다. 캐시의 차이를 이유로 서버에 쓰지 않는다.
export function receiveDays(changes, { full = false, authoritative = false } = {}) {
  const next = { ...days.value }, kept = [], seen = new Set();
  const accept = (date, day) => {
    // 실시간 알림은 저장 응답보다 늦게 올 수 있다. 내가 이미 새 기록으로 바꾼 옛 버전이면 화면을 되돌리지 않는다.
    const mine = authoritative && passed.get(date);
    const stamp = authoritative && (mine || dirty.has(date)) ? print(day) : null;
    if (mine && mine.old.has(stamp)) { kept.push(date); return; }
    if (mine) passed.delete(date); // 알림이 따라잡았거나, 그 뒤에 다른 기기가 고쳤다
    if (dirty.has(date)) {
      const job = dirty.get(date);
      const index = stamp == null ? -1 : job.sent.indexOf(stamp);
      if (authoritative && Object.hasOwn(conflicts.value, date)) {
        // 충돌을 확인한 뒤 늦게 도착한 내 알림은 비교 중인 서버 버전을 대신할 수 없다.
        if (day == null && !next[date]) {
          clearTimeout(job.timer); dirty.delete(date); patchMap(conflicts, { [date]: null });
        } else if (index < 0 && (day == null || stamp !== print(job.base))) {
          conflicts.value = { ...conflicts.value, [date]: day };
        }
        kept.push(date); return;
      }
      if (!job.flight && index >= 0) {
        // 응답은 못 받았지만 서버에 저장된 것이 알림으로 확인됐다. 그 뒤에 더 적은 것이 없으면 끝난 일이다.
        if (sameDay(next[date] ?? null, day)) { clearTimeout(job.timer); dirty.delete(date); return; }
        // 앞선 전송의 알림이 늦어져도 뒤에 보낸 버전은 재시도를 위해 보존한다.
        job.base = day; job.sent = job.sent.slice(index + 1);
      }
      if (authoritative && job.flight) {
        // 내 쓰기가 먼저 보인 뒤 다른 기기가 고치면, 늦게 온 성공 응답으로 새 값을 가리지 않는다.
        if (job.echo) job.following = day;
        else job.echo = sameDay(job.flight.data[date], day);
      }
      kept.push(date); return;
    }
    if (!day) delete next[date];
    else if (!authoritative && (next[date]?.at ?? 0) > (day.at ?? 0)) kept.push(date);
    else next[date] = day;
  };
  for (const { date, day } of changes) { seen.add(date); accept(date, day); }
  if (full) for (const date of new Set([...Object.keys(next), ...dirty.keys()])) if (!seen.has(date)) accept(date, null);
  days.value = next;
  remember();
  return kept;
}

export function resolveConflict(date, keepMine) {
  if (!Object.hasOwn(conflicts.value, date)) return;
  const { [date]: remote, ...others } = conflicts.value;
  conflicts.value = others;
  if (keepMine) Object.assign(mark(date), { base: remote, sent: [] });
  else { clearTimeout(dirty.get(date)?.timer); dirty.delete(date); patchMap(days, { [date]: remote }); }
  remember();
  if (keepMine) return send([date]); // 선택 이후 서버가 바뀌었으면 다시 비교한다.
}

// partial: 서버가 아니라 기기에 있던 조각이다. 방금 바꾼 칸만 들어 있을 수 있으므로 나머지를 지우지 않는다.
export function receiveMeta(name, data, { partial = false } = {}) {
  const value = data ?? {};
  if (name === 'catalog' || name === 'routines') {
    const sig = name === 'catalog' ? catalog : routines;
    sig.value = partial ? { ...sig.value, ...value } : value;
    if (waiting[name]) patchMap(sig, waiting[name]);
  }
  if (name === 'settings') {
    saved.value = { ...(partial && saved.value), ...value, ...waiting.settings };
    if (!partial && !status.value.meta) status.value = { ...status.value, meta: true };
  }
  remember();
}

export function attachBackend(b) {
  if (backend === b) return;
  backend = b;
  clearTimeout(retryTimer); retryTimer = null; retryDelay = 2000;
  for (const job of dirty.values()) job.flight = null;
  for (const k of Object.keys(sending)) delete sending[k];
  status.value = { ...status.value, pending: 0 };
  retryPending();
}
export function attachCache(c) { cache = c; cacheSeq++; }

export function restore(state) {
  if (!state) return;
  for (const date of state.dirty ?? []) dirty.set(date, { base: state.bases?.[date], sent: state.sent?.[date] ?? [] });
  for (const [name, patch] of Object.entries(state.waiting ?? {})) queueMeta(name, patch);
  batch(() => {
    days.value = state.days ?? {};
    catalog.value = state.catalog ?? {};
    routines.value = state.routines ?? {};
    saved.value = state.settings ?? {};
    conflicts.value = state.conflicts ?? {};
    status.value = { ...status.value, meta: !!state.meta, unsynced: dirty.size + Object.keys(waiting).length };
  });
}

export function resetStore() {
  attachBackend(null); attachCache(null);
  for (const job of dirty.values()) clearTimeout(job.timer);
  dirty.clear(); passed.clear();
  for (const k of Object.keys(waiting)) delete waiting[k];
  batch(() => { days.value = {}; catalog.value = {}; routines.value = {}; saved.value = {}; conflicts.value = {}; status.value = { ready: false, meta: false, online: true, queued: false, pending: 0, error: null }; });
}
