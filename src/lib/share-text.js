import { dayMuscles, dayStats, isDone, isTimeSet, setType } from './workout.js';
import { dayOf, durationText, monthOf } from './dates.js';
import { num } from './units.js';

const TYPE_WORD = { warmup: '워밍업', drop: '드롭', assist: '보조', partial: '부분 반복' };
const oneLine = t => t.trim().replace(/\s*\n+\s*/g, ' / ');
const load = s => (s.w == null ? '맨몸' : `${num(s.w)}${s.u === 'lb' ? 'lb' : 'kg'}`);

// 카톡에 붙여 넣기 좋은 하루 기록. 같은 무게로 이어서 한 세트는 한 줄에 모은다.
export function shareText(day, catalog, records = {}, { includeDayMemo = false } = {}) {
  const parts = dayMuscles(day, catalog).map(p => p.m), s = dayStats(day), lines = [];
  lines.push(`${monthOf(day.date)}월 ${dayOf(day.date)}일 운동${parts.length ? ` (${parts.join(', ')})` : ''}`);
  for (const it of day.items) {
    const ex = catalog[it.ex], done = it.sets.filter(isDone);
    if (!ex || !done.length) continue;
    lines.push('', `${ex.name}${records[it.k] ? ' (신기록)' : ''}`);
    if (ex.mode === 'time') lines.push(done.map(timeText).filter(Boolean).join(' / '));
    else {
      const groups = [];
      for (const x of done) { const name = `${load(x)}|${setType(x)}`, last = groups.at(-1); if (last?.name === name) last.reps.push(x.r); else groups.push({ name, load: load(x), word: TYPE_WORD[setType(x)], reps: [x.r] }); }
      lines.push(...groups.map(g => `${g.load} ${g.reps.map(r => r ?? 0).join(', ')}회${g.word ? ` (${g.word})` : ''}`));
    }
    if (it.memo?.trim()) lines.push(`메모: ${oneLine(it.memo)}`);
  }
  const total = [s.sets && `${s.sets}세트`, s.volume && `${s.volume.toLocaleString('ko-KR')}kg`, s.span && durationText(s.span)].filter(Boolean);
  if (total.length) lines.push('', `모두 ${total.join(', ')}`);
  if (includeDayMemo && day.memo?.trim()) lines.push(oneLine(day.memo));
  return lines.join('\n');
}

export function timeText({ sec, km }) {
  const time = sec > 0 ? [sec >= 60 && durationText(Math.floor(sec / 60)), sec % 60 && `${sec % 60}초`].filter(Boolean).join(' ') : '';
  return [time, km > 0 && `${num(km)}km`].filter(Boolean).join(' ');
}

// 세트 하나를 짧은 글로
export function setText(s) {
  if (isTimeSet(s)) return timeText(s);
  const word = TYPE_WORD[setType(s)];
  return [`${load(s)} × ${s.r ?? 0}회`, s.rir != null ? `R${num(s.rir)}` : '', word ?? ''].filter(Boolean).join(', ');
}
