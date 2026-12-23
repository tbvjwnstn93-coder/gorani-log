import { html, useEffect } from '../../vendor/preact.js';
import { saveSettings, settings, status } from '../data/store.js';
import { GOAL_MAX, GOAL_MIN, PAIR_MAX, doneDays, goalOf, newClaims } from '../lib/pair.js';
import { board, link, setGoal, view } from './friend-link.js';
import { W } from './friend-words.js';
import { say, tab, today } from './state.js';
import { Icon } from './icons.js';
import { cx } from './bits.js';

// 둘이 합쳐 한 주 목표와, 함께 받는 뽑기권. 두 앱에 같은 파일이 있다.
export const goDraw = () => { tab.value = 'draw'; scrollTo(0, 0); };

// 화면에는 아무것도 그리지 않는다. 서버의 게시판과 내 설정을 다 받은 뒤에만 새로 받은 것을 적는다.
export function PairTickets() {
  useEffect(() => {
    const b = board.value, v = view.value;
    if (!link.value?.on || !b?.live || !v || !W.settled()) return;
    const patch = newClaims({ done: doneDays(b, b.members.find(m => m !== v.other)), goal: goalOf(b), today: today.value, settings: settings.value }), n = Object.keys(patch).length;
    if (!n) return;
    saveSettings(patch);
    say(`${v.name} 덕분에 뽑기권 ${n}장 더 받았어요`, { label: '뽑으러 가기', action: goDraw });
  }, [board.value, view.value, status.value, today.value]);
  return null;
}

export function PairWeek({ v }) {
  const { slots, goal, full } = v.week, left = goal - slots.length;
  return html`<div class="friend-week">
    <p><b>이번 주 둘이 합쳐 ${slots.length} / ${goal}번</b><small>${full ? '채웠어요! 1장씩 더' : `${left}번 더 하면 1장씩`}</small></p>
    <ol aria-hidden="true" style=${`--n:${Math.max(goal, slots.length)}`}>${Array.from({ length: Math.max(goal, slots.length) }, (_, i) => html`<li key=${i} class=${cx(slots[i] && 'on')}>${slots[i] && html`<img src=${`assets/friend/${slots[i] === 'me' ? W.picMe : W.pic}.webp`} alt="" />`}</li>`)}</ol>
  </div>`;
}

export function GoalRow() {
  const goal = goalOf(board.value), live = !!board.value?.live;
  const step = n => html`<button class="icon-btn" aria-label=${n < 0 ? '한 번 줄이기' : '한 번 늘리기'} disabled=${!live || goal + n < GOAL_MIN || goal + n > GOAL_MAX} onClick=${() => setGoal(goal + n)}><${Icon} name=${n < 0 ? 'minus' : 'plus'} /></button>`;
  return html`<section class="friend-goal"><div><b>한 주 목표</b><small>둘이 합쳐 채우면 뽑기권 1장씩. 누가 바꿔도 같이 바뀌어요.</small></div><p>${step(-1)}<strong aria-live="polite">${goal}번</strong>${step(1)}</p></section>`;
}
// 뽑기권 받는 법에 덧붙는 두 줄
export const PairRules = () => link.value?.on && html`<div><dt>같은 날 둘 다 운동 (한 주 ${PAIR_MAX}번까지)</dt><dd>1장</dd></div><div><dt>둘이 합쳐 한 주 ${goalOf(board.value)}번</dt><dd>1장</dd></div>`;
