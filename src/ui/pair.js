import { html, useEffect } from '../../vendor/preact.js';
import { conflicts, days, saveSettings, settings, status } from '../data/store.js';
import { GOAL_MAX, GOAL_MIN, PAIR_MAX, didPairWorkout, doneDays, goalOf } from '../lib/pair.js';
import { board, canSync, link, setGoal, view } from './friend-link.js';
import { W } from './friend-words.js';
import { SINCE, isSeasonClaim, readGame, seasonClaims, ticketsOf } from '../lib/gacha.js';
import { DAY_ROLLOVER_HOUR, shortDate, weekStart } from '../lib/dates.js';
import { say, tab, today, user } from './state.js';
import { Icon } from './icons.js';
import { cx } from './bits.js';

// 둘이 합쳐 한 주 목표와, 함께 받는 뽑기권. 두 앱에 같은 파일이 있다.
export const goDraw = () => { tab.value = 'draw'; scrollTo(0, 0); };

// 내 운동이 모두 저장되고 서버에서 소식과 설정을 확인한 뒤에만 정산한다.
export function claimPairTickets() {
  const b = board.value, v = view.value, date = today.value;
  if (!v || !canSync()) return;
  const patch = seasonClaims({
    done: doneDays(b, user.value.uid, date), goal: goalOf(b), today: date,
    settings: settings.value, didOn: d => didPairWorkout(days.value[d]),
  });
  if (!Object.keys(patch).length) return;
  const balance = () => ticketsOf(days.value, readGame(settings.value), undefined, date);
  const before = balance();
  saveSettings(patch);
  const n = balance() - before;
  if (n > 0) say(`${v.name} 덕분에 뽑기권 ${n}장 더 받았어요`, { label: '뽑으러 가기', action: goDraw });
}
export function PairTickets() {
  useEffect(claimPairTickets, [board.value, view.value, status.value, today.value, days.value, conflicts.value, settings.value]);
  return null;
}

export function PairWeek({ v }) {
  const { slots, goal, full } = v.week, left = goal - slots.length;
  const key = 'pair_w_' + weekStart(today.value);
  let hint = full ? '목표를 채웠어요!' : `${left}번 더 하면 1장씩`;
  if (today.value < SINCE) hint = `보상은 ${shortDate(SINCE)} 새벽 ${DAY_ROLLOVER_HOUR}시부터예요`;
  else if (settings.value[key] === 1) hint = isSeasonClaim(key, settings.value) ? '이번 주 뽑기권 1장 받았어요' : '이번 주 보상은 이전 시즌에 받았어요';
  return html`<div class="friend-week">
    <p><b>이번 주 둘이 합쳐 ${slots.length} / ${goal}번</b><small>${hint}</small></p>
    <ol aria-hidden="true" style=${`--n:${Math.max(goal, slots.length)}`}>${Array.from({ length: Math.max(goal, slots.length) }, (_, i) => html`<li key=${i} class=${cx(slots[i] && 'on')}>${slots[i] && html`<img src=${`assets/friend/${slots[i] === 'me' ? W.picMe : W.pic}.webp`} alt="" />`}</li>`)}</ol>
  </div>`;
}

export function GoalRow() {
  const goal = goalOf(board.value), live = !!board.value?.live && status.value.linkReady;
  const step = n => html`<button class="icon-btn" aria-label=${n < 0 ? '한 번 줄이기' : '한 번 늘리기'} disabled=${!live || goal + n < GOAL_MIN || goal + n > GOAL_MAX} onClick=${() => setGoal(goal + n)}><${Icon} name=${n < 0 ? 'minus' : 'plus'} /></button>`;
  return html`<section class="friend-goal"><div><b>한 주 목표</b><small>둘이 합쳐 채우면 뽑기권 1장씩. 누가 바꿔도 같이 바뀌어요.</small></div><p>${step(-1)}<strong aria-live="polite">${goal}번</strong>${step(1)}</p></section>`;
}
// 뽑기권 받는 법에 덧붙는 두 줄
export const PairRules = () => link.value?.on && html`<div><dt>같은 날 둘 다 운동 (한 주 ${PAIR_MAX}번까지)</dt><dd>1장</dd></div><div><dt>둘이 합쳐 한 주 ${goalOf(board.value)}번</dt><dd>1장</dd></div>`;
