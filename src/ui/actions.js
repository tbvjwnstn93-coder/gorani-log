import { batch } from '../../vendor/preact.js';
import { days, catalog, history, routines, settings, updateDay, saveExercises, saveRoutine } from '../data/store.js';
import { lastRecord } from '../lib/history.js';
import { changeWeight, finishSet, isDone, missing, newItem, newKey, planSet } from '../lib/workout.js';
import { active, buzz, date, pad, say, today } from './state.js';
import { startRest, stopRest } from './timer.js';

const edit = fn => updateDay(date.value, fn);
const find = (d, k) => d.items.find(it => it.k === k);
export const dayNow = () => days.value[date.value];

// 지우기나 순서 바꾸기처럼 되돌릴 일이 있는 일은, 하기 전 모습을 남겨 둔다.
function undoable(text, fn) {
  const key = date.value, before = structuredClone(days.value[key] ?? null);
  edit(fn);
  say(text, { label: '되돌리기', action: () => updateDay(key, d => { Object.assign(d, before ?? { items: [], memo: '' }); }) });
}

// 기본 종목은 처음 고를 때 내 종목으로 복사된다.
function own(ex) {
  if (catalog.value[ex.id]) return catalog.value[ex.id];
  const mine = { gyms: [], ...ex };
  delete mine.base;
  saveExercises([mine]);
  return mine;
}

// 지금 헬스장에서 쓴 기구로 기억한다. 다음에 이 헬스장을 고르면 먼저 보인다.
function learnGym(exIds) {
  const gym = dayNow()?.gym;
  if (!gym) return;
  const fresh = exIds.map(id => catalog.value[id]).filter(ex => ex && !(ex.gyms ?? []).includes(gym)).map(ex => ({ ...ex, gyms: [...(ex.gyms ?? []), gym] }));
  if (fresh.length) saveExercises(fresh);
}

export function addExercises(list, { stay = false } = {}) {
  const keys = [];
  const owned = list.map(own);
  edit(d => {
    for (const ex of owned) {
      const last = lastRecord(history.value, ex.id, d.date, d.gym);
      const item = newItem(ex, last?.sets);
      keys.push(item.k);
      d.items.push(item);
    }
  });
  if (!stay && keys.length) active.value = { k: keys[0], i: 0 };
  return keys;
}

// 지난 운동이나 루틴 불러오기. 무게와 횟수는 그 종목을 가장 최근에 한 기록으로 채운다.
export function loadPlan(list, { gym = null } = {}) {
  let first = null, added = 0;
  edit(d => {
    if (!d.gym && gym) d.gym = gym;
    const have = new Set(d.items.map(it => it.ex));
    for (const { ex: id, sets } of list) {
      const ex = catalog.value[id];
      if (!ex || ex.off || have.has(id)) continue;
      const last = lastRecord(history.value, id, d.date, d.gym);
      const item = newItem(ex, last?.sets ?? sets);
      if (sets?.length > item.sets.length) while (item.sets.length < sets.length) item.sets.push(planSet(item.sets.at(-1), ex));
      d.items.push(item);
      have.add(id); first ??= item.k; added++;
    }
  });
  if (first) active.value = { k: first, i: 0 };
  if (!added) say('이미 다 들어 있는 종목이에요');
}

// 방금 불러온 운동을 물린다. 마친 세트가 있으면 건드리지 않는다.
export function emptyDay() {
  if (dayNow()?.items.some(it => it.sets.some(isDone))) return;
  active.value = null;
  edit(d => { d.items = []; });
}

export function removeItem(k) {
  const name = catalog.value[find(dayNow(), k)?.ex]?.name ?? '종목';
  if (active.value?.k === k) active.value = null;
  undoable(`${name}, 뺐어요`, d => { d.items = d.items.filter(it => it.k !== k); });
}
export function moveItem(k, step) {
  edit(d => {
    const i = d.items.findIndex(it => it.k === k), j = i + step;
    if (i < 0 || j < 0 || j >= d.items.length) return;
    [d.items[i], d.items[j]] = [d.items[j], d.items[i]];
  });
}
export function swapExercise(k, ex) {
  const mine = own(ex);
  edit(d => {
    const it = find(d, k), done = it.sets.filter(isDone);
    const last = lastRecord(history.value, mine.id, d.date, d.gym);
    it.ex = mine.id;
    if (!done.length) it.sets = newItem(mine, last?.sets).sets;
  });
}
export const setItemMemo = (k, memo) => edit(d => { const it = find(d, k); if (memo.trim()) it.memo = memo; else delete it.memo; });
export const setDayMemo = memo => edit(d => { d.memo = memo; });
export function setGym(gym) {
  edit(d => { d.gym = gym; });
  learnGym((dayNow()?.items ?? []).filter(it => it.sets.some(isDone)).map(it => it.ex));
}

export function addSet(k) {
  let i = 0;
  edit(d => {
    const it = find(d, k), last = it.sets.at(-1);
    it.sets.push(planSet(last, catalog.value[it.ex]));
    i = it.sets.length - 1;
  });
  active.value = { k, i };
}
export function removeSet(k, i) {
  undoable(`${i + 1}세트를 지웠어요`, d => { find(d, k)?.sets.splice(i, 1); });
  active.value = null;
}

export const patchSet = (k, i, patch) => edit(d => { Object.assign(find(d, k).sets[i], patch); });
export const setWeight = (k, i, w) => edit(d => changeWeight(find(d, k).sets, i, w));
export function setUnit(k, i, unit) {
  edit(d => {
    const { sets } = find(d, k);
    const targets = isDone(sets[i]) ? [sets[i]] : sets.slice(i).filter(s => !isDone(s));
    for (const s of targets) { if (unit === 'lb') s.u = 'lb'; else delete s.u; }
  });
  const ex = catalog.value[find(dayNow(), k).ex];
  if (ex && ex.unit !== unit) saveExercises([{ ...ex, unit }]);
}
export function setKind(k, i, t) {
  edit(d => { const s = find(d, k).sets[i]; if (t === 'work') delete s.t; else s.t = t; });
}

let lastFinish = 0;
// 세트 마치기. 못 채운 칸이 있으면 그 칸 이름을 돌려주고 아무것도 하지 않는다.
export function complete(k, i, rir) {
  const it = find(dayNow(), k), ex = catalog.value[it.ex];
  const lack = missing(it.sets[i], ex);
  if (lack) return lack;
  const again = isDone(it.sets[i]), live = date.value === today.value, now = Date.now();
  let next = -1;
  edit(d => { next = finishSet(find(d, k).sets, i, { rir, at: !again && live ? now : undefined }); });
  pad.value = null;
  buzz();
  if (again) { active.value = next >= 0 ? { k, i: next } : null; return null; }
  active.value = next >= 0 ? { k, i: next } : null;
  learnGym([it.ex]);
  // 잇달아 여러 세트를 적는 건 끝나고 몰아 적는 것이므로 타이머를 켜지 않는다.
  if (live) {
    if (now - lastFinish > 20e3) startRest(ex.rest ?? settings.value.rest, ex);
    else stopRest();
    lastFinish = now;
  }
  return null;
}
export function reopen(k, i) {
  edit(d => { const s = find(d, k).sets[i]; s.ok = 0; delete s.at; });
}

export function saveAsRoutine(name) {
  const d = dayNow();
  const id = `r_${newKey()}`;
  saveRoutine({ id, name: name.trim(), items: d.items.map(it => ({ ex: it.ex, sets: it.sets.map(({ w, r, t, u, sec, km }) => JSON.parse(JSON.stringify({ w, r, t, u, sec, km }))) })) });
  return id;
}
export { routines, batch };
