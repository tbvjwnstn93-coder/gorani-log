import { html, signal, useEffect, useMemo, useRef } from '../../vendor/preact.js';
import { catalog, days, records, settings } from '../data/store.js';
import { addDays, durationText, longDate, monthWeeks, shiftMonth, shortDate } from '../lib/dates.js';
import { dayMuscles, dayStats, hasWorkout } from '../lib/workout.js';
import { recordCount } from '../lib/records.js';
import { lastTrained, partDays, weekDows, weeklySets } from '../lib/weekly.js';
import { MUSCLES, toneOf } from '../lib/muscles.js';
import { num } from '../lib/units.js';
import { goDay, today } from './state.js';
import { Icon } from './icons.js';
import { MonthGrid } from './sheets.js';
import { PartBars } from './part-bars.js';
import { food } from '../lib/gacha.js';
import { gymShort } from './log.js';
import { cx } from './bits.js';

// 하루, 한 주, 한 부위 가운데 하나만 고른다. 아무것도 안 고르면 아래에 한 달이 나온다.
const month = signal(null), picked = signal(null), week = signal(null), focus = signal(null);
const pick = (what, value) => { for (const s of [picked, week, focus]) s.value = s === what && s.value !== value ? value : null; };

export function CalendarTab() {
  const [y, m] = month.value ?? [Number(today.value.slice(0, 4)), Number(today.value.slice(5, 7))];
  const go = to => { month.value = to; pick(null); };
  const prefix = `${y}-${String(m).padStart(2, '0')}`;
  const sum = useMemo(() => monthSum(prefix), [days.value, prefix, records.value, catalog.value]);
  const isNow = today.value.startsWith(prefix);
  // 고른 것이 화면 아래에 가려지면 조금만 올려서 보여 준다.
  const below = useRef(null), chosen = picked.value ?? week.value ?? focus.value;
  useEffect(() => {
    if (!chosen || !below.current) return;
    const floor = innerHeight - (matchMedia('(min-width: 900px)').matches ? 0 : 64), { top } = below.current.getBoundingClientRect();
    if (top > floor - 190) scrollBy({ top: top - (floor - 310), behavior: 'smooth' });
  }, [chosen]);
  return html`<div class="calendar">
    <header class="cal-head big"><h1><small>${y}년</small>${m}월</h1><div>${!isNow && html`<button class="btn small" onClick=${() => go(null)}>이번 달</button>`}<button class="icon-btn" aria-label="지난달" onClick=${() => go(shiftMonth(y, m, -1))}><${Icon} name="left" /></button><button class="icon-btn" aria-label="다음 달" onClick=${() => go(shiftMonth(y, m, 1))}><${Icon} name="right" /></button></div></header>
    <${MonthGrid} y=${y} m=${m} picked=${picked.value} focus=${focus.value} week=${{ picked: week.value, onPick: from => pick(week, from) }}
      onPick=${key => { if (!hasWorkout(days.value[key]) && !days.value[key]) goDay(key); else pick(picked, key); }} />
    <div class="legend" role="group" aria-label=${`${m}월 부위별 세트`}>${MUSCLES.filter(x => sum.parts[x.id]).map(x => html`<button key=${x.id} data-tone=${x.tone} class=${cx(focus.value === x.id && 'on')} aria-pressed=${focus.value === x.id} onClick=${() => pick(focus, x.id)}><i class="dot"></i>${x.id}<b>${x.id === '유산소' && sum.minutes ? durationText(sum.minutes) : sum.parts[x.id]}</b></button>`)}</div>
    <div ref=${below}>${picked.value ? html`<${DayCard} date=${picked.value} />` : week.value ? html`<${WeekCard} from=${week.value} />` : focus.value ? html`<${PartCard} m=${focus.value} prefix=${prefix} month=${m} sets=${sum.parts[focus.value] ?? 0} />` : html`<${MonthCard} y=${y} m=${m} sum=${sum} />`}</div>
  </div>`;
}

function monthSum(prefix) {
  const list = Object.values(days.value).filter(d => d.date.startsWith(prefix) && hasWorkout(d)), parts = {};
  let sets = 0, minutes = 0, risen = 0;
  for (const d of list) { const s = dayStats(d); sets += s.sets; minutes += s.minutes; risen += recordCount(records.value[d.date]); for (const p of dayMuscles(d, catalog.value)) parts[p.m] = (parts[p.m] ?? 0) + p.sets; }
  return { n: list.length, sets, minutes, risen, parts };
}

// ── 한 달 ──
function MonthCard({ y, m, sum }) {
  return html`<dl class="month-sum"><div><dt>운동한 날</dt><dd>${sum.n}<small>일</small></dd></div><div><dt>세트</dt><dd>${sum.sets.toLocaleString()}</dd></div><div><dt>신기록</dt><dd>${sum.risen}<small>번</small></dd></div></dl>
  ${sum.n > 0 && html`<${WeekTable} y=${y} m=${m} />`}`;
}

// 줄은 주, 칸은 부위. 달력과 같은 순서로 내려가서 어느 주에 무엇이 비었는지 바로 보인다.
function WeekTable({ y, m }) {
  const start = settings.value.weekStart;
  const rows = monthWeeks(y, m, start).map(w => w[0].key).filter(from => from <= today.value).map(from => weeklySets(days.value, catalog.value, from, start));
  const cols = MUSCLES.filter(x => x.id !== '유산소' && rows.some(r => r.main[x.id])), top = Math.max(16, ...rows.flatMap(r => Object.values(r.main)));
  return html`<section class="day-card"><header><div><h2>주별 부위 세트</h2><p>줄을 누르면 그 주를 자세히 봐요</p></div></header>
    <div class="week-table" style=${`--n:${cols.length}`} role="table">
      <div role="row"><span></span>${cols.map(x => html`<b role="columnheader" data-tone=${x.tone}>${x.id}</b>`)}</div>
      ${rows.map(r => html`<button role="row" key=${r.from} onClick=${() => pick(week, r.from)} aria-label=${`${shortDate(r.from)}부터 한 주`}><span>${shortDate(r.from)}~</span>${cols.map(x => { const n = r.main[x.id] ?? 0; return html`<i role="cell" data-tone=${x.tone} class=${cx(!n && 'none')} style=${n ? `--f:${0.35 + 0.65 * Math.min(1, n / top)}` : ''}>${n || ''}</i>`; })}</button>`)}
    </div>
  </section>`;
}

// ── 한 주 ──
function WeekCard({ from }) {
  const start = settings.value.weekStart, now = weeklySets(days.value, catalog.value, from, start), before = weeklySets(days.value, catalog.value, addDays(from, -7), start);
  const on = weekDows(days.value, catalog.value, now.from), ago = lastTrained(days.value, catalog.value, today.value);
  const isNow = today.value >= now.from && today.value <= now.to;
  const risen = Array.from({ length: 7 }, (_, i) => recordCount(records.value[addDays(now.from, i)])).reduce((a, b) => a + b, 0);
  return html`<section class="day-card">
    <header><div><h2>${isNow ? '이번 주' : `${shortDate(now.from)} ~ ${shortDate(now.to)}`}</h2><p>${isNow ? `${shortDate(now.from)} ~ ${shortDate(now.to)}, ` : ''}${now.workouts}번 ${now.total}세트${risen ? `, 신기록 ${risen}번` : ''}</p></div><button class="icon-btn" aria-label="닫기" onClick=${() => pick(null)}><${Icon} name="close" /></button></header>
    <p class="bars-key"><i class="key"></i>이 주<i class="key was"></i>전주</p>
    <${PartBars} main=${now.main} before=${before.main} show=${m => ago[m]?.ago < 60} none=${isNow ? '아직 안 했어요' : '안 했어요'} note=${m => on[m]?.join(', ') ?? (before.main[m] ? `전주 ${before.main[m]}` : '')} />
  </section>`;
}

// ── 한 부위 ──
function PartCard({ m, prefix, month: mm, sets }) {
  const { dates, every } = partDays(days.value, catalog.value, m, `${prefix}-01`, `${prefix}-31`), cardio = m === '유산소', mins = d => dayStats(days.value[d]).minutes;
  const amount = d => (cardio ? durationText(mins(d)) : `${dayMuscles(days.value[d], catalog.value).find(p => p.m === m).sets}세트`);
  return html`<section class="day-card" data-tone=${toneOf(m)}>
    <header><div><h2>${mm}월 ${m}</h2><p>${dates.length}번, ${cardio ? durationText(dates.reduce((n, d) => n + mins(d), 0)) : `${sets}세트`}${every ? `, 평균 ${num(every, 1)}일마다` : ''}</p></div><button class="icon-btn" aria-label="닫기" onClick=${() => pick(null)}><${Icon} name="close" /></button></header>
    <ul>${dates.toReversed().map(d => html`<li key=${d}><i class="dot"></i><span>${longDate(d)}</span><em>${amount(d)}</em><button class="link" onClick=${() => goDay(d)}>열기</button></li>`)}</ul>
  </section>`;
}

// ── 하루 ──
function DayCard({ date }) {
  const day = days.value[date], s = dayStats(day), rec = records.value[date] ?? {};
  if (!day) return null;
  return html`<section class="day-card">
    <header><div><h2>${longDate(date)}</h2><p>${[day.gym && gymShort(day.gym), s.sets && `${s.sets}세트${s.span ? ` (${durationText(s.span)})` : ''}`, s.minutes && `유산소 ${durationText(s.minutes)}`].filter(Boolean).join(', ')}</p></div><button class="btn small primary" onClick=${() => goDay(date)}>기록 열기</button></header>
    <ul>${day.items.map(it => { const ex = catalog.value[it.ex], done = it.sets.filter(x => x.ok); const top = done.reduce((a, x) => ((x.w ?? 0) > (a?.w ?? -1) ? x : a), null); return html`<li key=${it.k} data-tone=${toneOf(ex?.m)}><i class="dot"></i><span>${ex?.name ?? '지워진 종목'}</span>${rec[it.k] ? html`<b class="risen">신기록</b>` : ''}<em class=${cx(!top && 'quiet')}>${top ? (top.sec !== undefined ? durationText(done.reduce((n, x) => n + (x.sec ?? 0), 0) / 60) : `${top.w == null ? '맨몸' : num(top.w)}×${top.r}, ${done.length}세트`) : '안 함'}</em></li>`; })}</ul>
    ${day.protein?.length > 0 && html`<p class="quiet">단백질 ${day.protein.map(f => food(f).name).join(', ')}</p>`}
    ${day.memo && html`<p class="ex-memo">${day.memo}</p>`}
  </section>`;
}
