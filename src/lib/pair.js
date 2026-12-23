import { weekStart } from './dates.js';

// 친구와 함께 받는 뽑기권. 두 앱(준수 로그, 운동하라니)에 같은 파일이 있다. 한쪽을 고치면 다른 쪽도 같이 고친다.
// 1) 같은 날 둘 다 운동하면 한 장씩. 한 주에 두 번까지.
// 2) 둘이 합쳐 한 주 목표를 채우면 한 장씩. 하루에 여러 번 해도 한 사람은 하루 한 번으로 센다.
// 받은 것은 내 설정에 pair_d_날짜, pair_w_그 주의 일요일로 남긴다. 이름이 같아서 두 기기에서 받아도 한 장이고, 연결을 끊어도 남는다.
export const GOAL = 9, GOAL_MIN = 7, GOAL_MAX = 12, PAIR_MAX = 2;
const KEY = /^pair_([dw])_(\d{4}-\d{2}-\d{2})$/;
export const goalOf = board => (Number.isInteger(board?.goal) ? Math.min(GOAL_MAX, Math.max(GOAL_MIN, board.goal)) : GOAL);
const weekOf = date => weekStart(date, 0);      // 두 앱의 '한 주의 시작' 설정이 달라도 같은 주를 보게 늘 일요일부터 센다

// done: { 날짜: { me, them } }
export function doneDays(board, uid) {
  const out = {};
  for (const n of Object.values(board?.news ?? {})) if (n.kind === 'done') (out[n.date] ??= {})[n.uid === uid ? 'me' : 'them'] = 1;
  return out;
}
export function pairWeek(done, goal, date) {
  const week = weekOf(date), slots = [], both = [];
  for (const d of Object.keys(done).filter(d => weekOf(d) === week).sort()) {
    if (done[d].me) slots.push('me');
    if (done[d].them) slots.push('them');
    if (done[d].me && done[d].them) both.push(d);
  }
  return { slots, both, goal, full: slots.length >= goal };
}
// 게시판을 보고 이번에 새로 받을 것. 설정에 그대로 저장하면 된다.
export function newClaims({ done, goal, today, settings }) {
  const patch = {}, dates = Object.keys(done).filter(d => d <= today);
  for (const week of new Set(dates.map(weekOf))) {
    const w = pairWeek(Object.fromEntries(dates.map(d => [d, done[d]])), goal, week);
    let room = PAIR_MAX - Object.keys(settings).filter(k => KEY.exec(k)?.[1] === 'd' && weekOf(k.slice(7)) === week).length;
    for (const d of w.both) if (!settings[`pair_d_${d}`] && room-- > 0) patch[`pair_d_${d}`] = 1;
    if (w.full && !settings[`pair_w_${week}`]) patch[`pair_w_${week}`] = 1;
  }
  return patch;
}
// 받아 둔 장수. 내 기록을 지운 날은 빠진다.
export function pairCount(settings, didOn, today) {
  let n = 0; const days = {};
  for (const [k, v] of Object.entries(settings ?? {})) {
    const m = KEY.exec(k); if (!m || v !== 1 || m[2] > today) continue;
    if (m[1] === 'w') n++; else if (didOn(m[2])) days[weekOf(m[2])] = (days[weekOf(m[2])] ?? 0) + 1;
  }
  return n + Object.values(days).reduce((a, x) => a + Math.min(PAIR_MAX, x), 0);
}
