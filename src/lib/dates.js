// 날짜는 모두 'YYYY-MM-DD' 문자열로 다룬다. 계산은 UTC 자정 기준이라 시차 영향을 받지 않는다.

// 밤 운동이 자정을 넘겨도 같은 날 기록이 되도록, 하루는 새벽 4시에 바뀐다.
export const DAY_ROLLOVER_HOUR = 4;

const pad = n => String(n).padStart(2, '0');
const utc = key => new Date(key + 'T00:00:00Z');

export function localKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(now = new Date()) {
  return localKey(new Date(now.getTime() - DAY_ROLLOVER_HOUR * 3600e3));
}

export function isDateKey(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''))) return false;
  const d = utc(v);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDays(key, n) {
  const d = utc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((utc(b) - utc(a)) / 864e5);
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export const dowIndex = key => utc(key).getUTCDay();
export const dow = key => DOW[dowIndex(key)];
export const monthOf = key => Number(key.slice(5, 7));
export const dayOf = key => Number(key.slice(8));

export const shortDate = key => `${monthOf(key)}/${dayOf(key)}`;
export const shortDateDow = key => `${shortDate(key)}(${dow(key)})`;
export const longDate = key => `${monthOf(key)}월 ${dayOf(key)}일 ${dow(key)}요일`;

// '오늘', '어제', '3일 전', '5주 전'
export function agoText(key, today) {
  const n = daysBetween(key, today);
  if (n === 0) return '오늘';
  if (n === 1) return '어제';
  if (n < 0) return `${-n}일 뒤`;
  if (n < 14) return `${n}일 전`;
  if (n < 70) return `${Math.round(n / 7)}주 전`;
  return `${Math.round(n / 30)}달 전`;
}

// 그 날짜가 들어 있는 주의 첫날. startDow 0은 일요일 시작.
export function weekStart(key, startDow = 0) {
  return addDays(key, -((dowIndex(key) - startDow + 7) % 7));
}

// 월 달력. 앞뒤로 다른 달 날짜를 채워 주 단위로 끊는다.
export function monthWeeks(year, month, startDow = 0) {
  const first = `${year}-${pad(month)}-01`;
  const weeks = [];
  let cur = weekStart(first, startDow);
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const key = addDays(cur, i);
      return { key, inMonth: monthOf(key) === month && Number(key.slice(0, 4)) === year };
    }));
    cur = addDays(cur, 7);
  } while (Number(cur.slice(0, 4)) === year && monthOf(cur) === month);
  return weeks;
}

export function shiftMonth(year, month, n) {
  const i = year * 12 + (month - 1) + n;
  return [Math.floor(i / 12), (i % 12) + 1];
}

export function clock(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export function durationText(min) {
  const m = Math.round(min);
  if (m < 60) return `${m}분`;
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`;
}
