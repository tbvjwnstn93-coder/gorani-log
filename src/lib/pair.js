import { isDateKey, weekStart } from './dates.js';
import { counts } from './workout.js';

// 친구와 함께 받는 뽑기권. 두 앱(준수 로그, 운동하라니)에 같은 파일이 있다. 한쪽을 고치면 다른 쪽도 같이 고친다.
// 1) 같은 날 둘 다 운동하면 한 장씩. 한 주에 두 번까지.
// 2) 둘이 합쳐 한 주 목표를 채우면 한 장씩. 하루에 여러 번 해도 한 사람은 하루 한 번으로 센다.
// 받은 것은 내 설정에 pair_d_날짜, pair_w_그 주의 일요일로 남긴다. 이름이 같아서 두 기기에서 받아도 한 장이고, 연결을 끊어도 남는다.
export const GOAL = 9, GOAL_MIN = 7, GOAL_MAX = 12, PAIR_MAX = 2;
const KEY = /^pair_([dw])_(\d{4}-\d{2}-\d{2})$/;
export const goalOf = board => (Number.isInteger(board?.goal) ? Math.min(GOAL_MAX, Math.max(GOAL_MIN, board.goal)) : GOAL);
const weekOf = date => weekStart(date, 0);      // 두 앱의 '한 주의 시작' 설정이 달라도 같은 주를 보게 늘 일요일부터 센다

// 소식에 포함하는 운동과 같은 기준이다. 준비세트만 남은 날은 제외한다.
export const didPairWorkout = day => !!day?.items?.some(it => it.sets.some(counts));
export function validClaim(key, value) {
  const m = KEY.exec(key);
  return !!m && value === 1 && isDateKey(m[2]) && (m[1] === 'd' || weekOf(m[2]) === m[2]);
}

// done: { 날짜: { me, them } }. 두 기기의 날짜가 달라도 내 앱 날짜까지만 센다.
export function doneDays(board, uid, today) {
  const out = {};
  if (!board?.members?.includes(uid) || (board.since != null && !isDateKey(board.since))) return out;
  for (const n of Object.values(board.news ?? {})) {
    if (n?.kind !== 'done' || !board.members.includes(n.uid) || !isDateKey(n.date)) continue;
    if ((board.since && n.date < board.since) || (today && n.date > today)) continue;
    (out[n.date] ??= {})[n.uid === uid ? 'me' : 'them'] = 1;
  }
  return out;
}
export function pairWeek(done, goal, date) {
  const week = weekOf(date), slots = [], both = [];
  for (const d of Object.keys(done).filter(d => isDateKey(d) && weekOf(d) === week).sort()) {
    if (done[d].me) slots.push('me');
    if (done[d].them) slots.push('them');
    if (done[d].me && done[d].them) both.push(d);
  }
  return { slots, both, goal, full: slots.length >= goal };
}
// 원본은 지우지 않고 오늘까지 받은 주간 보상과 내 운동이 남은 날만 센다.
function earned(settings, didOn, today) {
  let weekly = 0;
  const daily = {};
  for (const [key, value] of Object.entries(settings ?? {})) {
    if (!validClaim(key, value)) continue;
    const date = key.slice(7);
    if (date > today) continue;
    if (key.startsWith('pair_w_')) weekly++;
    else if (didOn(date)) {
      const week = weekOf(date);
      daily[week] = (daily[week] ?? 0) + 1;
    }
  }
  return { weekly, daily };
}

// 게시판에 삭제 전 소식이 남아 있을 수 있다. 내 기록으로 한 번 더 확인한다.
export function newClaims({ done, goal, today, settings, didOn = () => true }) {
  const patch = {}, weeks = new Map(), { daily } = earned(settings, didOn, today);
  for (const [date, entry] of Object.entries(done)) {
    if (!isDateKey(date) || date > today) continue;
    const week = weekOf(date);
    if (!weeks.has(week)) weeks.set(week, {});
    weeks.get(week)[date] = { me: entry.me && didOn(date), them: entry.them };
  }
  for (const [week, entries] of weeks) {
    const w = pairWeek(entries, goal, week);
    let room = PAIR_MAX - (daily[week] ?? 0);
    for (const d of w.both) {
      if (room <= 0) break;
      const key = `pair_d_${d}`;
      if (settings[key] === 1) continue;
      patch[key] = 1;
      room--;
    }
    if (w.full && settings[`pair_w_${week}`] !== 1) patch[`pair_w_${week}`] = 1;
  }
  return patch;
}
export function pairCount(settings, didOn, today) {
  const { weekly, daily } = earned(settings, didOn, today);
  return weekly + Object.values(daily).reduce((a, x) => a + Math.min(PAIR_MAX, x), 0);
}
