import { judge } from './history.js';
import { isDone } from './workout.js';

// 모든 날의 신기록을 날짜 순서로 한 번에 찾는다. { [date]: { [itemKey]: { [세트 번호]: 판정 } } }
export function allRecords(days, catalog) {
  const past = {}, out = {};
  for (const date of Object.keys(days).sort()) {
    const today = {};
    for (const it of days[date].items ?? []) {
      const assist = catalog[it.ex]?.basis === 'assist';
      const before = past[it.ex], mine = (today[it.ex] ??= []);
      it.sets.forEach((s, i) => {
        if (before) {
          const j = judge(s, [...before, ...mine], { assist });
          if (j) ((out[date] ??= {})[it.k] ??= {})[i] = j;
        }
        if (isDone(s)) mine.push(s);
      });
    }
    for (const [ex, sets] of Object.entries(today)) if (sets.length) (past[ex] ??= []).push(...sets);
  }
  return out;
}

// 하루 신기록 수. 한 종목에서 여러 세트가 갱신돼도 한 번으로 센다.
export const recordCount = rec => Object.keys(rec ?? {}).length;
