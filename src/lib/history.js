import { competes, isDone } from './workout.js';
import { toKg } from './units.js';

// 종목별 지난 기록. { [exId]: [{ date, gym, sets, memo }, ...] } 최신이 앞에 온다.
export function buildHistory(days) {
  const out = {};
  const dates = Object.keys(days).sort().reverse();
  for (const date of dates) {
    const day = days[date];
    for (const it of day?.items ?? []) {
      const sets = it.sets.filter(isDone);
      if (!sets.length) continue;
      const list = (out[it.ex] ??= []);
      const same = list[list.length - 1];
      if (same?.date === date) { same.sets = [...same.sets, ...sets]; if (it.memo) same.memo = [same.memo, it.memo].filter(Boolean).join(' / '); }
      else list.push({ date, gym: day.gym ?? null, sets, memo: it.memo ?? '' });
    }
  }
  return out;
}

const NEAR_DAYS = 100 * 864e5;

// 이 날짜 바로 전의 기록. 같은 헬스장 기록이 석 달 안에 있으면 그쪽을 먼저 쓴다.
export function lastRecord(history, exId, before, gym = null) {
  const list = (history[exId] ?? []).filter(h => h.date < before);
  if (!list.length) return null;
  if (gym && list[0].gym !== gym) {
    const same = list.find(h => h.gym === gym);
    if (same && Date.parse(before) - Date.parse(same.date) <= NEAR_DAYS) return same;
  }
  return list[0];
}

// 추정 1RM(Epley). RIR을 더해 실패 지점까지의 횟수로 계산하고, 횟수가 많으면 부정확해서 20회까지만 쓴다.
export function e1rm(s) {
  if (s.w == null || !s.r) return null;
  const reps = Math.min(20, s.r + (s.rir ?? 0));
  return toKg(s.w, s.u) * (1 + reps / 30);
}

const load = (s, assist) => (s.w == null ? 0 : toKg(s.w, s.u) * (assist ? -1 : 1));

// 신기록 판정
// - 이 종목을 처음 한 날은 견줄 기록이 없으므로 신기록이 아니다.
// - 무게: 지금까지 든 가장 무거운 무게를 넘었다.
// - 횟수: 이 무게(또는 더 무거운 무게)로 한 최고 횟수를 넘었다. 최고 무게의 70%보다 가벼운 세트는 빼서 준비 세트가 걸리지 않게 한다.
// 보조 무게를 쓰는 종목은 숫자가 작을수록 센 것으로 본다.
export function judge(set, earlier, { assist = false } = {}) {
  if (!competes(set) || !set.r) return null;
  const past = earlier.filter(s => competes(s) && s.r);
  if (!past.length) return null;
  const w = load(set, assist), best = Math.max(...past.map(s => load(s, assist)));
  if (w > best + 0.3) return { kind: 'weight', from: best };
  if (!assist && best > 0 && w < best * 0.7) return null;
  const reps = Math.max(0, ...past.filter(s => load(s, assist) >= w - 0.3).map(s => s.r));
  return set.r > reps ? { kind: 'reps', from: reps } : null;
}

// 입력 중에 보여 줄 힌트: 이 무게로 지금까지 몇 회를 했고, 몇 회면 신기록인지.
// 판정(judge)과 같은 기준을 쓴다. 견줄 기록이 없거나 너무 가벼우면 null.
export function target(earlier, w, unit, { assist = false } = {}) {
  const past = earlier.filter(s => competes(s) && s.r);
  if (!past.length) return null;
  const mine = load({ w, u: unit }, assist), best = Math.max(...past.map(s => load(s, assist)));
  if (mine > best + 0.3) return { heavier: true, reps: 1, best: null };
  if (!assist && best > 0 && mine < best * 0.7) return null;
  const same = past.filter(s => Math.abs(load(s, assist) - mine) <= 0.3).map(s => s.r);
  const beat = Math.max(0, ...past.filter(s => load(s, assist) >= mine - 0.3).map(s => s.r));
  return { heavier: false, reps: beat + 1, best: same.length ? Math.max(...same) : null };
}

// 기록 보기 화면의 요약: 최고 무게 세트와 추정 1RM이 가장 높은 세트.
export function bests(list, { assist = false } = {}) {
  let top = null, power = null;
  for (const h of list) for (const s of h.sets) {
    if (!competes(s) || !s.r) continue;
    const w = load(s, assist);
    if (!top || w > top.load + 0.01 || (Math.abs(w - top.load) < 0.01 && s.r > top.set.r)) top = { load: w, set: s, date: h.date };
    const e = assist ? null : e1rm(s);
    if (e != null && (!power || e > power.value)) power = { value: e, set: s, date: h.date };
  }
  return { top, power };
}
