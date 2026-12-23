import { addDays, dowIndex, isDateKey } from './dates.js';

// 원정에서 남기는 것. 하루의 싸움은 trip_d_날짜, 보스는 trip_b_그 주의 일요일. 이름이 날짜라서 두 기기에서 써도 두 번 세지 않는다.
export const PRIZE = 5;   // 보스를 이기면 받는 도토리
const isFight = v => !!v && typeof v === 'object' && Number.isInteger(v.n) && v.n >= 1 && v.n <= 7 && Number.isFinite(v.hp) && v.hp >= 1 && [0, 1].includes(v.win) && Array.isArray(v.team) && v.team.length <= 3 && v.team.every(x => typeof x === 'string') && (v.card === undefined || typeof v.card === 'string');
const isBoss = v => !!v && typeof v === 'object' && [0, 1].includes(v.win) && isDateKey(v.at);
export function validTrip(key, v) {
  const date = key.slice(7);
  if (key.startsWith('trip_d_')) return isDateKey(date) && isFight(v);
  if (key.startsWith('trip_b_')) return isDateKey(date) && dowIndex(date) === 0 && isBoss(v) && v.at >= addDays(date, 6) && v.at <= addDays(date, 7);
  return false;
}
export const fightOn = (settings, date) => { const v = settings[`trip_d_${date}`]; return isFight(v) ? v : null; };
export const bossOf = (settings, week) => { const k = `trip_b_${week}`; return validTrip(k, settings[k]) ? settings[k] : null; };
export const bossWeeks = settings => Object.keys(settings).filter(k => k.startsWith('trip_b_') && validTrip(k, settings[k])).map(k => k.slice(7)).sort();
export const winDates = settings => bossWeeks(settings).filter(w => settings[`trip_b_${w}`].win).map(w => settings[`trip_b_${w}`].at);
