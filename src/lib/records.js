import { judge } from './history.js';
import { isDone } from './workout.js';

// 카드 키와 겹치지 않게 종목별 마지막 신기록을 별도로 둔다.
const byExercise = Symbol('byExercise');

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
          if (j) {
            const rec = out[date] ??= { [byExercise]: new Map() };
            (rec[it.k] ??= {})[i] = j;
            rec[byExercise].set(it.ex, s);
          }
        }
        if (isDone(s)) mine.push(s);
      });
    }
    for (const [ex, sets] of Object.entries(today)) if (sets.length) (past[ex] ??= []).push(...sets);
  }
  return out;
}

// 같은 종목이 여러 카드로 나뉘어 있어도 하루에 한 번만 센다.
export const recordCount = rec => rec?.[byExercise]?.size ?? 0;
export const recordSummary = rec => Array.from(rec?.[byExercise] ?? [], ([ex, set]) => ({ ex, set }));
