import { html, signal, useEffect, useMemo, useState } from '../../vendor/preact.js';
import { catalog, days, history, updateDay } from '../data/store.js';
import { CARDIO_MIN, DAY_MAX, FOODS, MEALS, PAY, WORK_SETS, canCheck, careOf, food, payOf } from '../lib/gacha.js';
import { DEFAULTS } from '../lib/defaults.js';
import { sameName } from '../lib/search.js';
import { clock } from '../lib/dates.js';
import * as A from './actions.js';
import { buzz, closeAll, closeSheet, date, openSheet, say, tab, today, user } from './state.js';
import { rest } from './timer.js';
import { Icon } from './icons.js';
import { Chip, Sheet, Sticker, SureButton, cx } from './bits.js';

// ── 오늘 챙기기 ──────────────────────────────────
// 세 칸 모두 한 것을 적어야 켜진다. 운동은 세트 기록, 유산소는 시간, 단백질은 먹은 것.
const CARE = [['workout', '운동', 'dumbbell'], ['cardio', '유산소', 'shoe'], ['protein', '단백질', 'egg']];
const partly = { workout: c => c.sets && `${c.sets}/${WORK_SETS}세트`, cardio: c => c.min && `${c.min}/${CARDIO_MIN}분`, protein: c => c.meals && `${c.meals}/${MEALS}번` };
const careAt = key => careOf(days.value[key], catalog.value);
const goDraw = () => { closeAll(); tab.value = 'draw'; scrollTo(0, 0); };

function open(id, key) {
  if (id === 'workout') say(careAt(key).workout ? `운동으로 뽑기권 ${PAY.workout}장을 받았어요` : `본세트 ${WORK_SETS}개를 마치면 저절로 받아요`);
  else openSheet(id, { date: key });
}
// 방금 적은 것으로 뽑기권이 새로 나왔으면 알려 준다.
function tell(id, key, before, text) {
  if (careAt(key)[id] && !before[id]) say(`${text}, 뽑기권 ${PAY[id]}장 받았어요`, { label: '뽑으러 가기', action: goDraw });
  else say(`${text} 적었어요`);
}

export function CareStrip() {
  const key = date.value;
  if (!canCheck(key, today.value)) return null;
  return html`<section aria-label=${key === today.value ? '오늘 챙기기' : '어제 챙기기'}><${Checks} date=${key} /></section>`;
}

function Checks({ date: key }) {
  const care = careAt(key), running = run.value?.date === key;
  return html`<div class="care">${CARE.map(([id, label, icon]) => {
    const on = care[id], live = id === 'cardio' && running, part = live ? clock(elapsed.value) : partly[id](care);
    return html`<button key=${id} class=${cx(on && 'on', live && 'live')} aria-label=${`${label}, ${on ? '뽑기권 받음' : part || '아직'}, 뽑기권 ${PAY[id]}장`} onClick=${() => open(id, key)}><i class="stamp"><${Icon} name=${on ? 'hoof' : icon} size=${23} /></i><span><b>${label}</b><small>${live ? part : on ? '받았어요' : part || html`<${Icon} name="ticket" size=${15} /> ${PAY[id]}장`}</small></span></button>`;
  })}</div>`;
}

// 운동을 마친 화면에서 받은 뽑기권을 보여 주고, 그 자리에서 유산소와 단백질까지 적게 한다.
export function Earned({ day }) {
  if (!canCheck(day.date, today.value)) return null;
  return html`<section class="earned"><header><b>${day.date === today.value ? '오늘' : '어제'} 받은 뽑기권</b><strong><${Icon} name="ticket" size=${22} /> ${payOf(careAt(day.date))}<small> / ${DAY_MAX}</small></strong></header>
    <${Checks} date=${day.date} />
    <button class="btn wide" onClick=${goDraw}>뽑으러 가기</button></section>`;
}

// ── 단백질: 먹은 걸 접시에 담는다 ─────────────────
export function ProteinSheet({ date: key }) {
  const list = days.value[key]?.protein ?? [], full = list.length >= MEALS;
  const put = next => updateDay(key, d => { if (next.length) d.protein = next; else delete d.protein; });
  const eat = f => { if (full) return; const before = careAt(key); buzz(); put([...list, f.id]); if (list.length + 1 >= MEALS) tell('protein', key, before, `단백질 ${MEALS}번`); };
  return html`<${Sheet} title=${`${key === today.value ? '오늘' : '어제'} 먹은 단백질`} sub="먹고 나서 눌러요. 하나에 20g쯤이에요." foot=${html`<button class="btn primary wide" disabled=${!full} onClick=${goDraw}>${full ? '뽑으러 가기' : `${MEALS - list.length}번 더 먹으면 뽑기권 ${PAY.protein}장`}</button>`}>
    <ul class="plates">${Array.from({ length: Math.max(MEALS, list.length) }, (_, i) => { const f = list[i] && food(list[i]); return html`<li key=${i}>${f
      ? html`<button aria-label=${`${f.name} 빼기`} onClick=${() => put(list.filter((_, j) => j !== i))}><${Sticker} name="food-plate" size=${104} /><img class="served" key=${f.id} src=${`assets/stickers/food-${f.id}.webp`} alt="" /><b>${f.name}</b></button>`
      : html`<span><${Sticker} name="food-plate" size=${104} /><b>${i + 1}번째</b></span>`}</li>`; })}</ul>
    <p class="plates-note" aria-live="polite">${full ? html`<b>다 챙겼어요!</b> 내일도 이만큼 먹으라니.` : list.length ? '잘못 담았으면 접시를 눌러서 빼요.' : '먹은 걸 누르면 접시에 담겨요.'}</p>
    <div class="foods" role="group" aria-label="먹은 것">${FOODS.map(f => html`<button key=${f.id} disabled=${full} onClick=${() => eat(f)}><${Sticker} name=${`food-${f.id}`} size=${76} /><b>${f.name}</b><small>${f.much}</small></button>`)}</div>
  <//>`;
}

// ── 유산소: 재거나, 하고 온 시간을 적는다 ───────────
// 시작한 시각만 기억하므로 앱을 꺼도 시간이 이어진다. 다른 계정으로 들어오면 보이지 않는다.
const KEY = 'gorani-log:run', FORGOT = 180;   // 세 시간이 넘으면 끝내기를 깜빡한 것으로 본다
export const run = signal(null);              // { ex, name, from, date, who }
const elapsed = signal(0);
let beat = null;
const tick = () => { if (run.value) elapsed.value = Math.max(0, Math.floor((Date.now() - run.value.from) / 1000)); };
function follow(r) {
  run.value = r; elapsed.value = 0; clearInterval(beat); beat = null;
  if (r) { tick(); beat = setInterval(tick, 1000); }
}
function keep(r) {
  follow(r);
  try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* 앱을 켜 둔 동안에는 그대로 잰다 */ }
}
export function resumeRun() {
  const who = user.value?.uid;
  if (run.value && run.value.who === who) return;
  let r = null;
  try { r = JSON.parse(localStorage.getItem(KEY)); } catch { /* 못 읽으면 없는 것으로 */ }
  follow(who && r?.who === who && r.from > 0 && r.ex ? r : null);
}
export const parkRun = () => follow(null);
globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

const minutes = () => Math.floor(elapsed.value / 60);
const kindOf = id => catalog.value[id] ?? DEFAULTS.find(x => x.id === id) ?? DEFAULTS.find(x => x.name === '걷기');
function log(key, ex, min) {
  const before = careAt(key);
  A.logCardio(key, ex, min * 60);
  buzz();
  tell('cardio', key, before, `${ex.name} ${min}분`);
}
function finishRun(min = minutes()) {
  const r = run.value;
  if (!r || min < 1) return;
  keep(null);
  log(r.date, kindOf(r.ex), min);
}

// 최근에 한 유산소부터, 아직 안 해 본 것은 뒤에
function kinds() {
  const last = id => history.value[id]?.[0]?.date ?? '';
  const mine = Object.values(catalog.value).filter(x => x.mode === 'time' && !x.off).sort((a, b) => last(b.id).localeCompare(last(a.id)));
  return [...mine, ...DEFAULTS.filter(x => x.mode === 'time' && x.s !== '수업' && !mine.some(m => m.id === x.id || sameName(m.name, x.name)))];
}
// 고라니를 끌어 몇 분 했는지 정한다. 0분에서 시작하므로 고르지 않고는 적을 수 없다.
const LONG = 120;
const Minutes = ({ value, onChange }) => html`<div class="minutes" style=${`--p:${value / LONG};--f:${(value / 5) % 6}`}>
  <p aria-hidden="true">${value ? html`<b>${value}</b>분` : '고라니를 끌어 주세요'}</p>
  <div class="lane"><i class="stub"></i><i class="tall"></i><input type="range" min="0" max=${LONG} step="5" value=${value} aria-label="몇 분 했는지" aria-valuetext=${`${value}분`} onInput=${e => onChange(Number(e.currentTarget.value))} /></div>
  <ul aria-hidden="true">${[0, 30, 60, 90, 120].map(m => html`<li>${m}</li>`)}</ul></div>`;
const Runner = () => html`<div class="track" aria-hidden="true"><i></i><span></span></div>`;

// 재고 있는 날이면 재는 화면, 아니면(어제 것을 적을 때) 고르는 화면
export const CardioSheet = p => (run.value?.date === p.date ? html`<${Running} r=${run.value} />` : html`<${Choose} ...${p} />`);

function Choose({ date: key }) {
  const live = key === today.value, care = careAt(key), list = useMemo(kinds, []), [id, pick] = useState(list[0].id), [min, setMin] = useState(0), [all, setAll] = useState(false);
  const ex = list.find(x => x.id === id);
  const start = () => { keep({ ex: id, name: ex.name, from: Date.now(), date: key, who: user.value?.uid }); buzz(); closeSheet(); };
  const done = () => { closeSheet(); log(key, ex, min); };
  return html`<${Sheet} title=${live ? '유산소' : '어제 한 유산소'} sub=${care.cardio ? `${care.min}분 했고 뽑기권도 받았어요. 더 한 것도 적어 둘 수 있어요.` : care.min ? `지금까지 ${care.min}분. ${CARDIO_MIN - care.min}분 더 하면 뽑기권 ${PAY.cardio}장` : `하루에 모두 ${CARDIO_MIN}분부터 뽑기권 ${PAY.cardio}장`}>
    <div class="wrap" role="group" aria-label="유산소 종류">${(all ? list : list.slice(0, 6)).map(x => html`<${Chip} key=${x.id} on=${x.id === id} onClick=${() => pick(x.id)}>${x.name}<//>`)}${!all && list.length > 6 && html`<button type="button" class="link" onClick=${() => setAll(true)}>더 보기</button>`}</div>
    ${live && html`<button class="start-run" onClick=${start}><${Runner} /><b>지금 시작하기</b></button>`}
    <section class="came"><h3 class="list-title">${live ? '벌써 하고 왔으면' : '몇 분 했어요?'}</h3><${Minutes} value=${min} onChange=${setMin} /><button class=${cx('btn wide', !live && 'primary')} disabled=${!min} onClick=${done}>${min ? `${ex.name} ${min}분 적기` : '몇 분 했는지 정하면 적을 수 있어요'}</button></section>
  <//>`;
}

function Running({ r }) {
  const min = minutes(), forgot = min >= FORGOT, before = careAt(r.date), left = Math.max(0, (CARDIO_MIN - before.min) * 60 - elapsed.value), [fix, setFix] = useState(0);
  const end = () => { closeSheet(); finishRun(forgot ? fix : min); };
  return html`<${Sheet} title=${r.name} foot=${html`<button class="btn primary wide" disabled=${!(forgot ? fix : min)} onClick=${end}>${forgot && !fix ? '몇 분 했는지 정해 주세요' : min < 1 ? '1분부터 적을 수 있어요' : `${forgot ? fix : min}분 적고 끝내기`}</button>`}>
    <div class="run-scene"><strong role="timer">${clock(elapsed.value)}</strong><${Runner} /></div>
    ${forgot ? html`<p class="note-box">끝내기를 깜빡했나 봐요. 진짜로 한 시간만큼 고라니를 끌어 주세요.</p><${Minutes} value=${fix} onChange=${setFix} />`
      : html`<p class="plates-note">${before.cardio ? '오늘 뽑기권은 이미 받았어요.' : left > 0 ? html`<b>${clock(left)}</b> 더 하면 뽑기권 ${PAY.cardio}장이에요. 앱을 꺼도 계속 재요.` : html`<b>${CARDIO_MIN}분을 채웠어요!</b> 끝내면 뽑기권 ${PAY.cardio}장이에요.`}</p>`}
    <${SureButton} cls="btn ghost" ask="한 번 더 누르면 안 적고 꺼요" onSure=${() => { keep(null); closeSheet(); }}>안 적고 그만두기<//>
  <//>`;
}

// 유산소를 재는 동안 화면 아래에서 고라니가 같이 달린다. 쉬는 시간 타이머가 켜져 있으면 그쪽을 먼저 보여 준다.
export function RunBar() {
  const r = run.value, show = !!r && !rest.value;
  useEffect(() => { document.documentElement.classList.toggle('moving', show); }, [show]);
  if (!show) return null;
  const more = () => openSheet('cardio', { date: r.date });
  return html`<aside class="timer run" aria-label="유산소 재는 중"><${Runner} />
    <button class="timer-text" onClick=${more} aria-label=${`${r.name} ${clock(elapsed.value)}, 자세히`}><strong>${clock(elapsed.value)}</strong><span>${r.name} 하는 중</span></button>
    <button class="btn small primary" onClick=${() => (careAt(r.date).min + minutes() >= CARDIO_MIN && minutes() > 0 && minutes() < FORGOT ? finishRun() : more())}>끝내기</button>
  </aside>`;
}
