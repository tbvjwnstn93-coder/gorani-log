import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import { days, catalog, history, records, routines, settings } from '../data/store.js';
import { addDays, agoText, daysBetween, dow, longDate, monthOf, dayOf, durationText, shortDate, shortDateDow } from '../lib/dates.js';
import { judge, lastRecord, target } from '../lib/history.js';
import { dayMuscles, dayStats, hasWorkout, isDone, SET_TYPES, setType, setTypeShort } from '../lib/workout.js';
import { basisShort, toneOf } from '../lib/muscles.js';
import { kgHint, num, platesPerSide, platesText, stepWeight } from '../lib/units.js';
import * as A from './actions.js';
import { active, date, goDay, openSheet, pad, say, today, touch } from './state.js';
import { Icon } from './icons.js';
import { HoldButton, Sticker, cx } from './bits.js';
import { CareStrip } from './care.js';
import { game } from './draw-tab.js';

const gymOf = id => settings.value.gyms.find(g => g.id === id);
export const gymShort = id => gymOf(id)?.short || gymOf(id)?.name || '';

export function LogTab() {
  const key = date.value, day = days.value[key];
  const items = day?.items ?? [], lifting = items.some(it => catalog.value[it.ex]?.mode !== 'time');
  return html`<div class="log">
    <${DayHead} day=${day} />
    <${CareStrip} />
    ${items.length > 0 && html`<div class="exercises">${items.map((it, n) => html`<${ExerciseCard} key=${it.k} it=${it} n=${n} day=${day} />`)}</div>`}
    ${lifting ? html`
      <div class="log-actions">
        <button class="btn primary" onClick=${() => openSheet('picker')}><${Icon} name="plus" /> 종목 추가</button>
        <button class="btn" onClick=${() => openSheet('load')}><${Icon} name="history" size=${20} /> 불러오기</button>
      </div>`
    : html`<${EmptyDay} after=${items.length > 0} />`}
    ${items.length > 0 && html`<${DayMemo} day=${day} />`}
    ${hasWorkout(day) && html`<button class="btn wide finish" onClick=${() => openSheet('summary')}>${key === today.value ? '오늘 운동 끝내기' : '이날 운동 정리하기'}</button>`}
  </div>`;
}

function DayHead({ day }) {
  const key = date.value, isToday = key === today.value, s = dayStats(day);
  return html`<header class="day-head">
    <div class="day-row">
      <button class="day-title" onClick=${() => openSheet('jump')} aria-label=${`${longDate(key)}, 날짜 고르기`}><strong>${monthOf(key)}월 ${dayOf(key)}일</strong><span>${isToday ? '오늘' : agoText(key, today.value)}, ${dow(key)}요일</span></button>
      <div class="day-nav">
        ${!isToday && html`<button class="btn small" onClick=${() => goDay(today.value)}>오늘</button>`}
        <button class="icon-btn" aria-label="하루 전" onClick=${() => goDay(addDays(key, -1))}><${Icon} name="left" /></button>
        <button class="icon-btn" aria-label="다음 날" disabled=${key >= addDays(today.value, 7)} onClick=${() => goDay(addDays(key, 1))}><${Icon} name="right" /></button>
      </div>
    </div>
    <div class="day-meta">
      <button class=${cx('gym', !day?.gym && 'unset')} onClick=${() => openSheet('gym')}><${Icon} name="pin" size=${18} /> ${gymOf(day?.gym)?.name ?? '헬스장 고르기'}</button>
      ${s.exercises > 0 && html`<p>${[s.sets && `${s.sets}세트${s.span ? ` (${durationText(s.span)})` : ''}`, s.minutes && `유산소 ${durationText(s.minutes)}`].filter(Boolean).join(', ')}</p>`}
    </div>
  </header>`;
}

// 최근 두 달 운동을 주로 한 부위로 묶어서, 오래 쉰 것부터 보여 준다.
function recentPlans(key) {
  const seen = new Set(), out = [];
  for (const d of Object.values(days.value).filter(x => x.date < key && hasWorkout(x)).sort((a, b) => b.date.localeCompare(a.date))) {
    if (daysBetween(d.date, key) > 60) break;
    const parts = dayMuscles(d, catalog.value).map(p => p.m), main = parts[0];
    if (!main || main === '유산소' || seen.has(main)) continue;
    seen.add(main); out.push({ day: d, parts: parts.slice(0, 2) });
  }
  return out.reverse();
}

// 빈 날: 무엇을 할지 고르는 일을 가장 짧게. 지난 운동은 한 번 누르면 바로 시작한다. 유산소만 적은 날에도 그 아래에 보여 준다.
function EmptyDay({ after }) {
  const key = date.value, plans = recentPlans(key), saved = Object.values(routines.value);
  const when = Math.sign(key.localeCompare(today.value));
  const again = ({ day, parts }) => {
    const undo = A.loadPlan(day.items, { gym: day.gym }); scrollTo(0, 0);
    if (undo) say(`${shortDate(day.date)} 운동을 그대로 가져왔어요`, { label: '다른 날로', action: () => { if (undo()) openSheet('load', { m: parts[0] }); } });
  };
  return html`<section class=${cx('empty', after && 'after')}>
    ${!after && html`<${Sticker} name=${when < 0 ? 'rest' : when > 0 ? 'think' : game().lead ? `rani-${game().lead}` : 'hello'} size=${164} />`}
    <h1>${after ? '이제 어디 하라니?' : when < 0 ? '이날은 푹 쉬었어요' : when > 0 ? '미리 짜 두라니?' : '오늘은 어디 하라니?'}</h1>
    <button class="btn primary big" onClick=${() => openSheet('picker')}><${Icon} name="plus" /> 종목 고르기</button>
    ${saved.length > 0 && html`<div class="starts"><h2>저장한 루틴</h2><div class="start-list">${saved.map(r => html`<button class="start" key=${r.id} onClick=${() => { A.loadPlan(r.items); scrollTo(0, 0); }}><b>${r.name}</b><span>${r.items.length}종목</span></button>`)}</div></div>`}
    ${plans.length > 0 && html`<div class="starts"><h2>지난번 그대로 시작하기</h2><div class="start-list">${plans.map(x => html`<button class="start" key=${x.day.date} data-tone=${toneOf(x.parts[0])} onClick=${() => again(x)}><i class="dot"></i><b>${x.parts.join(', ')}</b><span>${agoText(x.day.date, key)}</span></button>`)}</div><button class="link" onClick=${() => openSheet('load')}>다른 날 고르기</button></div>`}
  </section>`;
}

function DayMemo({ day }) {
  const ref = useRef(null);
  const fit = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } };
  useEffect(fit, [day?.memo, date.value]);
  return html`<label class="day-memo"><span>메모</span><textarea ref=${ref} rows="1" maxlength="2000" placeholder="몸 상태, 통증, 오늘 느낌" value=${day?.memo ?? ''} onInput=${e => { A.setDayMemo(e.currentTarget.value); fit(); }}></textarea></label>`;
}

// ── 종목 한 칸 ──────────────────────────────────

function ExerciseCard({ it, n, day }) {
  const ex = catalog.value[it.ex] ?? { id: it.ex, name: '지워진 종목', m: '유산소' };
  const last = useMemo(() => lastRecord(history.value, it.ex, day.date, day.gym), [history.value, it.ex, day.date, day.gym]);
  const on = active.value?.k === it.k ? active.value.i : null;
  const rec = records.value[day.date]?.[it.k];
  const left = it.sets.filter(s => !isDone(s)).length;
  const card = useRef(null);
  return html`<section class=${cx('ex', on != null && 'on', !left && it.sets.length > 0 && 'done')} data-tone=${toneOf(ex.m)} ref=${card} id=${`ex-${it.k}`}>
    <header class="ex-head">
      <button class="ex-name" onClick=${() => openSheet('history', { exId: it.ex })}><h2>${ex.name}</h2><p>${[ex.s ?? ex.m, basisShort(ex.basis)].filter(Boolean).join(', ')}</p></button>
      <button class="icon-btn" aria-label=${`${ex.name} 더 보기`} onClick=${() => openSheet('item', { k: it.k })}><${Icon} name="more" /></button>
    </header>
    <p class="ex-last">${last ? html`지난번 <b>${agoText(last.date, day.date)}</b>, ${shortDateDow(last.date)}${last.gym && last.gym !== day.gym ? `, ${gymShort(last.gym)}` : ''}` : '처음 하는 종목이에요'}</p>
    ${last?.memo && html`<p class="ex-tip"><${Icon} name="note" size=${16} /> ${last.memo}</p>`}
    ${it.memo && html`<p class="ex-memo" onClick=${() => openSheet('memo', { k: it.k })}>${it.memo}</p>`}
    <ol class="tray" style=${`--n:${Math.min(5, Math.max(4, it.sets.length + 1))}`}>
      ${it.sets.map((s, i) => html`<${Piece} key=${i} s=${s} i=${i} ex=${ex} prev=${last?.sets[i]} on=${on === i} rec=${rec?.[i]} onTap=${() => { active.value = on === i ? null : { k: it.k, i }; pad.value = null; }} />`)}
      <li><button class="piece add" aria-label=${`${ex.name} 세트 추가`} onClick=${() => A.addSet(it.k)}><${Icon} name="plus" /></button></li>
    </ol>
    ${on != null && it.sets[on] && html`<${SetPanel} it=${it} i=${on} ex=${ex} day=${day} card=${card} />`}
    ${on == null && !left && it.sets.length > 0 && html`<${NextUp} day=${day} n=${n} />`}
  </section>`;
}

// 다 한 종목 아래에는 다음에 할 종목을 바로 이어 준다.
function NextUp({ day, n }) {
  const next = day.items.slice(n + 1).find(x => x.sets.some(s => !isDone(s)));
  if (!next || active.value || day.items.slice(0, n).some(x => x.sets.some(s => !isDone(s)))) return null;
  const i = next.sets.findIndex(s => !isDone(s));
  return html`<button class="next-up" onClick=${() => { active.value = { k: next.k, i }; document.getElementById(`ex-${next.k}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>다음: ${catalog.value[next.ex]?.name}</button>`;
}

const load = s => (s.sec !== undefined ? (s.sec ? `${num(s.sec / 60, 1)}분` : '') : s.w === undefined ? '' : s.w === null ? '맨몸' : num(s.w));
const reps = s => (s.sec !== undefined ? (s.km ? `${num(s.km)}km` : '') : s.r ? `${s.r}회` : '');

function Piece({ s, i, ex, prev, on, rec, onTap }) {
  const done = isDone(s), kind = setType(s), time = s.sec !== undefined;
  const words = `${i + 1}세트, ${load(s) || (time ? '시간 없음' : '무게 없음')}${typeof s.w === 'number' ? (s.u ?? 'kg') : ''} ${reps(s)}${s.rir != null ? `, RIR ${num(s.rir)}` : ''}${done ? ', 완료' : ''}${rec ? ', 신기록' : ''}`;
  return html`<li><button class=${cx('piece', done ? 'eaten' : 'seed', on && 'on', kind !== 'work' && kind)} aria-label=${words} aria-pressed=${on} onClick=${onTap}>
    <span class="load">${load(s) || (time ? '시간' : '무게')}${typeof s.w === 'number' && html`<small>${s.u ?? 'kg'}</small>`}</span>
    <span class="reps">${reps(s) || (time ? '' : '횟수')}${done && s.rir != null && html`<em>R${num(s.rir)}</em>`}</span>
    <span class="was">${prev ? `${load(prev)}${reps(prev) ? (prev.sec !== undefined ? ` ${reps(prev)}` : `×${prev.r}`) : ''}` : kind === 'work' ? '' : ' '}</span>
    ${kind !== 'work' && html`<b class="kind">${setTypeShort(s)}</b>`}
    ${rec && html`<b class="risen">꽤액</b>`}
  </button></li>`;
}

// ── 지금 적는 세트 ───────────────────────────────

const RIRS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5];

function SetPanel({ it, i, ex, day, card }) {
  const s = it.sets[i], done = isDone(s), assist = ex.basis === 'assist';
  const [kinds, showKinds] = useState(false), [lack, setLack] = useState(null);
  useEffect(() => { setLack(null); showKinds(false); }, [i, it.k]);
  const past = useMemo(() => (history.value[ex.id] ?? []).filter(h => h.date < day.date).flatMap(h => h.sets), [history.value, ex.id, day.date]);
  const earlier = past.length ? [...past, ...it.sets.slice(0, i).filter(isDone)] : [];
  const time = ex.mode === 'time';

  const finish = rir => {
    const l = A.complete(it.k, i, rir);
    if (!l) return;
    setLack(l); setTimeout(() => setLack(null), 600);
    if (l === 'w' || l === 'r') openPad(l);
  };
  const openPad = kind => {
    if (!touch) { card.current?.querySelector(`[data-cell=${kind}] input`)?.focus(); return; }
    pad.value = { kind, k: it.k, i };
    requestAnimationFrame(() => card.current?.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  const step = dir => A.setWeight(it.k, i, stepWeight(s.w ?? 0, dir, ex.step ?? 2.5, s.u) || (ex.basis === 'body' ? null : 0));

  return html`<div class="panel">
    <div class="panel-top">
      <b>${i + 1}세트${done ? ' 고치기' : ''}</b>
      <button class="kind-btn" aria-expanded=${kinds} onClick=${() => showKinds(!kinds)}>${SET_TYPES.find(x => x.id === setType(s)).label} <${Icon} name="down" size=${16} /></button>
      <span class="grow"></span>
      ${it.sets.length > 1 && html`<button class="icon-btn" aria-label=${`${i + 1}세트 지우기`} onClick=${() => A.removeSet(it.k, i)}><${Icon} name="trash" size=${20} /></button>`}
    </div>
    ${kinds && html`<div class="kinds" role="group" aria-label="세트 종류">${SET_TYPES.map(t => html`<button class=${cx('chip', setType(s) === t.id && 'on')} onClick=${() => { A.setKind(it.k, i, t.id); showKinds(false); }}>${t.label}</button>`)}</div>`}
    ${time ? html`<${TimeCells} s=${s} it=${it} i=${i} lack=${lack} />` : html`
      <div class="cells">
        <${Cell} label=${assist ? '보조 무게' : '무게'} kind="w" value=${s.w} unit=${s.u ?? 'kg'} text=${s.w === null || (s.w === 0 && ex.basis === 'body') ? '맨몸' : null} shake=${lack === 'w'} onOpen=${() => openPad('w')} onType=${v => A.setWeight(it.k, i, v)} onStep=${step} stepText=${num(ex.step ?? 2.5)} />
        <${Cell} label="횟수" kind="r" value=${s.r} unit="회" shake=${lack === 'r'} onOpen=${() => openPad('r')} onType=${v => A.patchSet(it.k, i, { r: v == null ? null : Math.round(v) })} onStep=${d => A.patchSet(it.k, i, { r: Math.max(1, (s.r ?? 0) + d) })} stepText="1" />
      </div>
      <${Hint} s=${s} ex=${ex} earlier=${earlier} assist=${assist} />
      <div class="rir">
        <p><span id=${`rir-${it.k}`}>${done ? '더 할 수 있던 횟수 (RIR)' : '몇 개 더 할 수 있었어요?'}</span>${!done && html`<small>누르면 세트 완료</small>`}</p>
        <div class="rir-keys" role="group" aria-labelledby=${`rir-${it.k}`}>${RIRS.map(v => html`<button class=${cx(done && s.rir === v && 'on')} aria-label=${`RIR ${v}`} onClick=${() => finish(v)}>${v}</button>`)}</div>
      </div>`}
    <div class="panel-foot">
      ${done
        ? html`<button class="btn small" onClick=${() => A.reopen(it.k, i)}>안 한 세트로</button><button class="btn small primary" onClick=${() => { active.value = null; pad.value = null; }}>닫기</button>`
        : time ? html`<button class="btn primary wide" onClick=${() => finish(null)}><${Icon} name="check" /> 완료</button>`
        : html`<button class="btn small" onClick=${() => finish(null)}><${Icon} name="check" size=${18} /> RIR 없이 완료</button>`}
    </div>
  </div>`;
}

// 무게 / 횟수 칸. 손가락이면 숫자판, 마우스면 바로 입력.
function Cell({ label, kind, value, unit, text, shake, onOpen, onType, onStep, stepText }) {
  const shown = text ?? (value == null ? '' : num(value));
  return html`<div class=${cx('cell', shake && 'shake')} data-cell=${kind}>
    <span class="cell-label">${label}</span>
    <div class="cell-box">
      <${HoldButton} cls="step" label=${`${label} ${stepText} 줄이기`} onStep=${() => onStep(-1)}><${Icon} name="minus" /><//>
      ${touch
        ? html`<button class=${cx('cell-value', pad.value?.kind === kind && 'typing')} onClick=${onOpen} aria-label=${`${label} ${shown || '비어 있음'} 고치기`}><b>${shown || '?'}</b>${!text && html`<small>${unit}</small>`}</button>`
        : html`<label class="cell-value"><input inputmode="decimal" aria-label=${label} placeholder="?" value=${shown} onFocus=${e => e.currentTarget.select()} onChange=${e => { const v = e.currentTarget.value.trim(); onType(v === '' ? (kind === 'w' ? undefined : null) : v === '맨몸' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : value); }} onKeyDown=${e => { if (e.key === 'Enter') { e.currentTarget.blur(); if (kind === 'w') e.currentTarget.closest('.cells').querySelector('[data-cell=r] input')?.focus(); } }} />${!text && html`<small>${unit}</small>`}</label>`}
      <${HoldButton} cls="step" label=${`${label} ${stepText} 늘리기`} onStep=${() => onStep(1)}><${Icon} name="plus" /><//>
    </div>
  </div>`;
}

function Hint({ s, ex, earlier, assist }) {
  const parts = [];
  if (s.w !== undefined && setType(s) === 'work') {
    const now = s.r ? judge({ ...s, ok: 1 }, earlier, { assist }) : null;
    const t = earlier.length ? target(earlier, s.w, s.u, { assist }) : null;
    if (now) parts.push(html`<b class="go">${isDone(s) ? '신기록이에요!' : '이대로 하면 신기록이에요'}</b>`);
    else if (t && !t.heavier) parts.push(html`<span>${t.best ? `이 무게 최고 ${t.best}회, ` : ''}${t.reps}회면 신기록</span>`);
  }
  const bar = ex.basis === 'bar' && ex.type === 'barbell' && !/이지바|ez/i.test(ex.name) ? (ex.bar ?? 20) : 0;
  if (typeof s.w === 'number' && s.w > bar && (s.u ?? 'kg') === 'kg' && (ex.basis === 'plates' || bar)) {
    const p = platesPerSide(s.w, bar);
    if (p.plates.length && p.plates.length <= 6 && !p.rest) parts.push(html`<span>한쪽 ${platesText(p)}</span>`);
  }
  if (s.u === 'lb') parts.push(html`<span>${kgHint(s.w, 'lb')}</span>`);
  return parts.length ? html`<p class="hint">${parts}</p>` : null;
}

function TimeCells({ s, it, i, lack }) {
  const min = s.sec == null ? null : s.sec / 60;
  const setMin = v => A.patchSet(it.k, i, { sec: v == null ? null : Math.max(0, Math.round(v * 60)) });
  const setKm = v => A.patchSet(it.k, i, { km: v == null ? null : Math.max(0, Math.round(v * 100) / 100) });
  return html`<div class="cells">
    <${Cell} label="시간" kind="m" value=${min} unit="분" shake=${lack === 'sec'} onOpen=${() => { pad.value = { kind: 'm', k: it.k, i }; }} onType=${setMin} onStep=${d => setMin(Math.max(1, (min ?? 0) + d * ((min ?? 0) >= 10 || d > 0 ? 5 : 1)))} stepText="5" />
    <${Cell} label="거리" kind="km" value=${s.km} unit="km" onOpen=${() => { pad.value = { kind: 'km', k: it.k, i }; }} onType=${setKm} onStep=${d => setKm(Math.max(0, (s.km ?? 0) + d * 0.5))} stepText="0.5" />
  </div>`;
}

