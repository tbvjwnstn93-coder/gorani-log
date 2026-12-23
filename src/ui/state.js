import { signal, batch } from '../../vendor/preact.js';
import { todayKey } from '../lib/dates.js';

export const today = signal(todayKey());
export const tab = signal('field');          // 첫 화면은 고라니 밭. 운동하던 중이면 app.js가 기록으로 바꾼다
export const date = signal(todayKey());
export const active = signal(null);        // 지금 적는 세트 { k: 종목 줄, i: 세트 번호 }
export const pad = signal(null);           // 숫자판 { kind: 'w'|'r', k, i }
export const user = signal(undefined);     // undefined 확인 중, null 로그인 안 함
export const demo = signal(false);

// 손가락으로 쓰는 기기에서는 숫자판을, 마우스가 있으면 입력칸을 쓴다.
export const touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

// ── 열린 창 ─────────────────────────────────────
export const sheets = signal([]);
let seq = 0, silent = 0;

export function openSheet(view, props = {}) {
  sheets.value = [...sheets.value, { id: ++seq, view, props }];
  history.pushState({ depth: sheets.value.length }, '');
}
export function closeSheet(n = 1) {
  const count = Math.min(n, sheets.value.length);
  if (!count) return;
  sheets.value = sheets.value.slice(0, -count);
  silent++;
  history.go(-count);
}
export const closeAll = () => closeSheet(sheets.value.length);
// 창을 닫으며 다른 화면으로 갈 때 브라우저가 앞 화면의 스크롤 자리로 되돌리지 않게 한다.
if (globalThis.history) history.scrollRestoration = 'manual';
// 창이 열린 채 앱을 다시 켜면 열린 창이 없는 상태에서 다시 센다. 그대로 두면 다음 뒤로 가기가 한 번 먹히지 않는다.
if (globalThis.history?.state?.depth) history.replaceState({ ...history.state, depth: 0 }, '');
// 뒤로 가기(휴대폰 제스처, 브라우저 버튼)로도 창이 닫힌다.
globalThis.addEventListener?.('popstate', e => {
  if (silent) { silent--; return; }
  const depth = e.state?.depth ?? 0;
  if (depth < sheets.value.length) sheets.value = sheets.value.slice(0, depth);
});

// ── 짧은 알림 ────────────────────────────────────
export const toast = signal(null);
let toastTimer;
export function say(text, { action, label, ms = 3200, tone } = {}) {
  clearTimeout(toastTimer);
  toast.value = { id: ++seq, text, action, label, tone };
  toastTimer = setTimeout(() => { toast.value = null; }, action ? Math.max(ms, 5200) : ms);
}
export const hush = () => { clearTimeout(toastTimer); toast.value = null; };

export function goDay(key) {
  batch(() => { date.value = key; active.value = null; pad.value = null; tab.value = 'log'; });
}

// 자정이 아니라 새벽 4시에 날이 바뀐다. 앱을 켜 둔 채 날이 바뀌면 화면도 새날로 옮긴다.
export function tickDay() {
  const now = todayKey();
  if (now === today.value) return;
  const wasToday = date.value === today.value;
  today.value = now;
  if (wasToday && !sheets.value.length) { date.value = now; active.value = null; }
}

// '끝내기'를 누른 시각. 그 뒤에 앱을 켜면 기록이 아니라 밭부터 보여 준다.
const DONE = 'gorani-log:done', doneKey = who => `${DONE}:${who}`, finishedHere = new Map();
export function finishedAt() {
  const who = user.value?.uid;
  if (!who) return 0;
  let at = finishedHere.get(who) ?? 0;
  // 예전 공용 칸은 내 기록일 때만 읽는다. 쓰기만 실패해도 이번에 누른 시각은 살린다.
  for (const key of [doneKey(who), DONE]) {
    try {
      const d = JSON.parse(localStorage.getItem(key));
      if (d?.who === who && Number.isFinite(d.at)) at = Math.max(at, d.at);
    } catch { /* 읽을 수 없는 칸은 건너뛴다 */ }
  }
  return at;
}
export function markFinished() {
  const who = user.value?.uid, at = Date.now();
  if (!who) return;
  finishedHere.set(who, at);
  try { localStorage.setItem(doneKey(who), JSON.stringify({ who, at })); } catch { /* 앱을 켜 둔 동안만 기억한다 */ }
}

// ── 손맛 ────────────────────────────────────────
let hapticSwitch;
export function buzz(ms = 12) {
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  // 아이폰은 진동 기능이 없어서, 스위치를 켤 때 나는 톡 하는 느낌을 빌린다(지원하는 버전에서만).
  try {
    if (!hapticSwitch) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-99px;top:0;opacity:0;pointer-events:none';
      label.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      document.body.append(label);
      hapticSwitch = label;
    }
    hapticSwitch.click();
  } catch { /* 없어도 되는 기능 */ }
}
