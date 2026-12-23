import { TripNudge, TripScreen } from './trip.js';
import { html, useMemo, useState } from '../../vendor/preact.js';
import { catalog, days, history, records, routines, settings, saveSettings, saveExercises, saveRoutine, deleteRoutine, updateDay } from '../data/store.js';
import { addDays, agoText, durationText, longDate, shortDate, shortDateDow, monthWeeks, shiftMonth, dayOf, dowIndex } from '../lib/dates.js';
import { bests, e1rm } from '../lib/history.js';
import { recordSummary } from '../lib/records.js';
import { setText, shareText, timeText } from '../lib/share-text.js';
import { MUSCLES, toneOf } from '../lib/muscles.js';
import { dayMuscles, dayStats, hasWorkout, isDone, newKey, competes } from '../lib/workout.js';
import { num, toKg } from '../lib/units.js';
import { matches, rankExercises } from '../lib/search.js';
import { STAGES, goranis, unlockedAt } from '../lib/field.js';
import * as A from './actions.js';
import { closeAll, closeSheet, date, goDay, openSheet, say, sheets, tab, today } from './state.js';
import { Icon } from './icons.js';
import { Chip, ChipRow, Field, Sheet, Sticker, SureButton, Toggle, cx } from './bits.js';
import { ExerciseSheet, PickerSheet } from './picker.js';
import { gymShort } from './log.js';
import { weeklySets } from '../lib/weekly.js';
import { ImportSheet, GoalsSheet, GymsSheet, CatalogSheet } from './more.js';
import { FriendSheet } from './friend.js';
import { FriendsSheet, NameSheet, growth, josa } from './field-tab.js';
import { PasswordSheet } from './login.js';
import { CardioSheet, Earned, ProteinSheet } from './care.js';
import { OddsSheet, RaniSheet } from './draw-tab.js';

const VIEWS = { trip: TripScreen, picker: PickerSheet, exercise: ExerciseSheet, load: LoadSheet, item: ItemSheet, history: HistorySheet, gym: GymSheet, jump: JumpSheet, summary: SummarySheet, memo: MemoSheet, merge: MergeSheet, routine: RoutineSheet, import: ImportSheet, goals: GoalsSheet, gyms: GymsSheet, catalog: CatalogSheet, name: NameSheet, friends: FriendsSheet, password: PasswordSheet, rani: RaniSheet, odds: OddsSheet, friend: FriendSheet, cardio: CardioSheet, protein: ProteinSheet };
export const Sheets = () => sheets.value.map(s => html`<${VIEWS[s.view]} key=${s.id} ...${s.props} />`);

const dayItem = k => days.value[date.value]?.items.find(it => it.k === k);

// ── 지난 운동, 루틴 불러오기 ─────────────────────────

function LoadSheet({ m: first = null }) {
  const [m, setM] = useState(first), [open, setOpen] = useState(null), [limit, setLimit] = useState(12);
  const past = useMemo(() => Object.values(days.value).filter(d => d.date < date.value && hasWorkout(d)).sort((a, b) => b.date.localeCompare(a.date))
    .map(d => ({ d, parts: dayMuscles(d, catalog.value) })), [days.value, date.value]);
  const list = past.filter(x => !m || (x.parts[0] && x.parts.some(p => p.m === m && p.sets >= x.parts[0].sets * 0.5)));
  const saved = m ? [] : Object.values(routines.value);
  const start = (items, gym) => { closeSheet(); A.loadPlan(items, { gym }); };
  return html`<${Sheet} full title="불러오기" sub="무게와 횟수는 그 종목을 가장 최근에 한 기록으로 채워요.">
    <${ChipRow} label="부위">${MUSCLES.filter(x => x.id !== '유산소').map(x => html`<${Chip} tone=${x.tone} on=${m === x.id} onClick=${() => { setM(m === x.id ? null : x.id); setLimit(12); }}>${x.id}<//>`)}<//>
    ${saved.length > 0 && html`<h3 class="list-title">저장한 루틴</h3><ul class="cards">${saved.map(r => html`<${Plan} key=${r.id} title=${r.name} sub=${`${r.items.length}종목`} items=${r.items} open=${open === r.id} onOpen=${() => setOpen(open === r.id ? null : r.id)} onStart=${() => start(r.items)} extra=${html`<button class="btn small" onClick=${() => openSheet('routine', { id: r.id })}>고치기</button>`} />`)}</ul>`}
    <h3 class="list-title">지난 운동</h3>
    <ul class="cards">${list.slice(0, limit).map(({ d, parts }) => html`<${Plan} key=${d.date} title=${parts.slice(0, 2).map(p => p.m).join(', ') || '유산소'} tone=${parts[0] && toneOf(parts[0].m)} sub=${`${shortDateDow(d.date)}, ${agoText(d.date, today.value)}${d.gym ? `, ${gymShort(d.gym)}` : ''}`} items=${d.items} open=${open === d.date} onOpen=${() => setOpen(open === d.date ? null : d.date)} onStart=${() => start(d.items, d.gym)} />`)}</ul>
    ${!list.length && html`<p class="quiet">${m ? `${m}을 한 날이 아직 없어요.` : '아직 지난 운동이 없어요.'}</p>`}
    ${list.length > limit && html`<button class="btn wide" onClick=${() => setLimit(limit + 20)}>더 보기</button>`}
  <//>`;
}

function Plan({ title, sub, items, open, onOpen, onStart, tone, extra }) {
  return html`<li class=${cx('plan', open && 'open')} data-tone=${tone}>
    <button class="plan-head" aria-expanded=${open} onClick=${onOpen}>${tone && html`<i class="dot big"></i>`}<span><b>${title}</b><small>${sub}</small></span><${Icon} name=${open ? 'up' : 'down'} size=${20} /></button>
    ${open ? html`<ol class="plan-list">${items.map(it => html`<li>${catalog.value[it.ex]?.name ?? '지워진 종목'}<small>${it.sets.length}세트</small></li>`)}</ol><div class="row">${extra}<button class="btn primary grow" onClick=${onStart}>이대로 시작</button></div>` : ''}
  </li>`;
}

function RoutineSheet({ id }) {
  const r = routines.value[id];
  const [name, setName] = useState(r?.name ?? ''), [items, setItems] = useState(r?.items ?? []);
  if (!r) return null;
  const move = (i, d) => { const next = [...items], j = i + d; if (j < 0 || j >= next.length) return; [next[i], next[j]] = [next[j], next[i]]; setItems(next); };
  return html`<${Sheet} title="루틴 고치기" foot=${html`<button class="btn primary wide" disabled=${!name.trim() || !items.length} onClick=${() => { saveRoutine({ ...r, name: name.trim(), items }); closeSheet(); }}>저장하기</button>`}>
    <${Field} label="이름"><input value=${name} maxlength="40" onInput=${e => setName(e.currentTarget.value)} /><//>
    <ol class="order">${items.map((it, i) => html`<li key=${it.ex}><span>${catalog.value[it.ex]?.name ?? '지워진 종목'}</span><button class="icon-btn" aria-label="위로" disabled=${!i} onClick=${() => move(i, -1)}><${Icon} name="up" size=${20} /></button><button class="icon-btn" aria-label="아래로" disabled=${i === items.length - 1} onClick=${() => move(i, 1)}><${Icon} name="down" size=${20} /></button><button class="icon-btn" aria-label="빼기" onClick=${() => setItems(items.filter((_, j) => j !== i))}><${Icon} name="close" size=${20} /></button></li>`)}</ol>
    <${SureButton} onSure=${() => { deleteRoutine(id); closeSheet(); say('루틴을 지웠어요'); }}>루틴 지우기<//>
  <//>`;
}

// ── 종목 메뉴 ────────────────────────────────────

function ItemSheet({ k }) {
  const it = dayItem(k), list = days.value[date.value]?.items ?? [], n = list.findIndex(x => x.k === k);
  if (!it) return null;
  const ex = catalog.value[it.ex];
  const Row = ({ icon, onClick, children, danger, disabled }) => html`<button class=${cx('menu-row', danger && 'danger')} disabled=${disabled} onClick=${onClick}><${Icon} name=${icon} /> ${children}</button>`;
  return html`<${Sheet} title=${ex?.name ?? '종목'}>
    <div class="menu">
      <${Row} icon="chart" onClick=${() => openSheet('history', { exId: it.ex })}>지난 기록 보기<//>
      <${Row} icon="note" onClick=${() => openSheet('memo', { k })}>${it.memo ? '메모 고치기' : '메모 쓰기'}<//>
      <${Row} icon="swap" onClick=${() => openSheet('picker', { swap: k })}>다른 종목으로 바꾸기<//>
      <${Row} icon="pencil" onClick=${() => openSheet('exercise', { id: it.ex })}>종목 정보 고치기<//>
      <div class="row"><${Row} icon="up" disabled=${n <= 0} onClick=${() => A.moveItem(k, -1)}>위로<//><${Row} icon="down" disabled=${n >= list.length - 1} onClick=${() => A.moveItem(k, 1)}>아래로<//></div>
      <p class="quiet">지금 ${list.length}종목 중 ${n + 1}번째</p>
      <${Row} icon="trash" danger onClick=${() => { closeSheet(); A.removeItem(k); }}>오늘 기록에서 빼기<//>
    </div>
  <//>`;
}

function MemoSheet({ k }) {
  const it = dayItem(k), [text, setText] = useState(it?.memo ?? '');
  if (!it) return null;
  return html`<${Sheet} title="메모" sub="다음에 이 종목을 할 때 위에 보여 줘요. 시트 높이나 그립을 적어 두면 편해요." foot=${html`<button class="btn primary wide" onClick=${() => { A.setItemMemo(k, text); closeSheet(); }}>저장하기</button>`}>
    <textarea class="big-text" rows="4" maxlength="500" value=${text} onInput=${e => setText(e.currentTarget.value)} placeholder="예: 시트 4칸, 그립 넓게"></textarea>
  <//>`;
}

// ── 종목별 기록 ───────────────────────────────────

function HistorySheet({ exId }) {
  const ex = catalog.value[exId], list = history.value[exId] ?? [];
  const [limit, setLimit] = useState(10);
  const assist = ex?.basis === 'assist', { top, power } = bests(list, { assist });
  return html`<${Sheet} full title=${ex?.name ?? '종목'} sub=${`${list.length}번 했어요`}>
    ${!list.length ? html`<div class="none"><${Sticker} name="think" size=${112} /><p>아직 기록이 없어요. 오늘이 첫날이에요.</p></div>` : html`
      <div class="bests" data-tone=${toneOf(ex.m)}>
        ${top && html`<div><span>${assist ? '가장 적은 보조' : top.set.w == null ? '최고 횟수' : '최고 무게'}</span><b>${top.set.w == null ? `${top.set.r}회` : `${num(top.set.w)}${top.set.u ?? 'kg'}`}</b><small>${top.set.w == null ? '' : `${top.set.r}회, `}${shortDate(top.date)}</small></div>`}
        ${power && html`<div><span>추정 1RM</span><b>${num(power.value, 0)}kg</b><small>${num(power.set.w)}×${power.set.r}, ${shortDate(power.date)}</small></div>`}
      </div>
      <${Trend} list=${list} assist=${assist} tone=${toneOf(ex.m)} />
      <ul class="past">${list.slice(0, limit).map(h => { return html`<li key=${h.date}><button onClick=${() => { closeAll(); goDay(h.date); }}><b>${shortDateDow(h.date)}</b><span>${agoText(h.date, today.value)}${h.gym ? `, ${gymShort(h.gym)}` : ''}</span></button><p>${h.sets.map(s => html`<i class=${cx(!competes(s) && 'light')}>${setText(s)}</i>`)}</p>${h.memo ? html`<p class="ex-memo">${h.memo}</p>` : ''}</li>`; })}</ul>
      ${list.length > limit && html`<button class="btn wide" onClick=${() => setLimit(limit + 20)}>더 보기</button>`}`}
    <button class="btn ghost" onClick=${() => openSheet('exercise', { id: exId })}><${Icon} name="pencil" size=${20} /> 종목 정보 고치기</button>
  <//>`;
}

// 한 날의 가장 센 세트를 이은 선. 맨몸은 횟수, 보조 무게는 낮을수록 위로 그린다.
function Trend({ list, assist, tone }) {
  const pts = list.slice(0, 24).reverse().map(h => {
    const sets = h.sets.filter(s => competes(s) && s.r);
    if (!sets.length) return null;
    const v = sets.every(s => s.w == null) ? Math.max(...sets.map(s => s.r)) : assist ? -Math.min(...sets.map(s => toKg(s.w ?? 0, s.u))) : Math.max(...sets.map(s => e1rm(s) ?? 0));
    return { v, date: h.date };
  }).filter(Boolean);
  if (pts.length < 3) return null;
  const W = 320, H = 112, x0 = 10, lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)), span = hi - lo || 1;
  const xy = pts.map((p, i) => [x0 + (i * (W - 2 * x0)) / (pts.length - 1), 20 + (1 - (p.v - lo) / span) * (H - 44)]);
  const unit = list[0].sets.every(s => s.w == null) ? '회' : 'kg', best = pts.findIndex(p => p.v === hi);
  return html`<figure class="trend" data-tone=${tone}><svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`최근 ${pts.length}번의 흐름. 가장 높을 때 ${num(Math.abs(hi), 0)}${unit}`}>
    <path d=${`M${xy.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}`} class="line" />
    ${xy.map(([x, y], i) => html`<circle cx=${x} cy=${y} r=${i === best ? 5.6 : 4.2} class=${cx('bead', i === best && 'top')} />`)}
    <text x=${Math.min(W - 26, Math.max(26, xy[best][0]))} y=${xy[best][1] - 9} text-anchor="middle">${num(Math.abs(hi), 0)}${unit}</text>
    <text x=${x0 - 4} y=${H - 3} class="axis">${shortDate(pts[0].date)}</text><text x=${W - x0 + 4} y=${H - 3} text-anchor="end" class="axis">${shortDate(pts.at(-1).date)}</text>
  </svg><figcaption>${assist ? '보조 무게' : unit === '회' ? '최고 횟수' : '추정 1RM'}, 최근 ${pts.length}번</figcaption></figure>`;
}

// ── 헬스장, 날짜 ──────────────────────────────────

// 같은 요일에 자주 간 헬스장을 먼저 보여 준다.
function usual(key) {
  const n = {};
  for (let w = 1; w <= 8; w++) { const g = days.value[addDays(key, -7 * w)]?.gym; if (g) n[g] = (n[g] ?? 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function GymSheet() {
  const cur = days.value[date.value]?.gym ?? null, guess = usual(date.value);
  const [name, setName] = useState('');
  const list = [...settings.value.gyms].filter(g => !g.off).sort((a, b) => (b.id === guess) - (a.id === guess));
  const pick = id => { A.setGym(id); closeSheet(); };
  return html`<${Sheet} title="어디서 운동해요?" sub="고르면 이 헬스장 기구와 기록을 먼저 보여 줘요.">
    <ul class="cards">${list.map(g => html`<li key=${g.id}><button class=${cx('gym-row', cur === g.id && 'on')} onClick=${() => pick(cur === g.id ? null : g.id)}><${Icon} name="pin" /> <span><b>${g.name}</b>${g.id === guess ? html`<small>${'일월화수목금토'[dowIndex(date.value)]}요일에 자주 가요</small>` : ''}</span>${cur === g.id && html`<${Icon} name="check" />`}</button></li>`)}</ul>
    <form class="row" onSubmit=${e => { e.preventDefault(); if (!name.trim()) return; const g = { id: `g_${newKey()}`, name: name.trim() }; saveSettings({ gyms: [...settings.value.gyms, g] }); pick(g.id); }}><input class="grow" aria-label="새 헬스장 이름" placeholder="새 헬스장 이름" maxlength="30" value=${name} onInput=${e => setName(e.currentTarget.value)} /><button class="btn" disabled=${!name.trim()}>추가</button></form>
  <//>`;
}

function JumpSheet() {
  const [[y, m], set] = useState([Number(date.value.slice(0, 4)), Number(date.value.slice(5, 7))]);
  return html`<${Sheet} title="날짜 고르기">
    <div class="cal-head"><button class="icon-btn" aria-label="지난달" onClick=${() => set(shiftMonth(y, m, -1))}><${Icon} name="left" /></button><strong>${y}년 ${m}월</strong><button class="icon-btn" aria-label="다음 달" onClick=${() => set(shiftMonth(y, m, 1))}><${Icon} name="right" /></button></div>
    <${MonthGrid} y=${y} m=${m} picked=${date.value} onPick=${key => { closeSheet(); goDay(key); }} />
  <//>`;
}

// 하루 = 밭 한 칸. 그날 한 부위가 세트가 많은 순으로 셋까지 두둑으로 쌓이고, 두둑마다 부위 이름이 적힌다.
// week = { picked, onPick }을 주면 줄 끝에 그 주의 세트 수가 버튼으로 나온다. focus를 주면 그 부위를 한 날만 또렷하다.
export function MonthGrid({ y, m, picked, onPick, week, focus }) {
  const start = settings.value.weekStart, weeks = monthWeeks(y, m, start);
  return html`<div class=${cx('month', week && 'with-week')} role="grid" aria-label=${`${y}년 ${m}월`}>
    <div class="dow" role="row">${Array.from({ length: 7 }, (_, i) => '일월화수목금토'[(i + start) % 7]).map(d => html`<span role="columnheader">${d}</span>`)}${week && html`<span role="columnheader">주 합계</span>`}</div>
    ${weeks.map(w => { const from = w[0].key, sum = week && weeklySets(days.value, catalog.value, from, start); return html`<div class=${cx('week', week && week.picked === from && 'picked', from > today.value && 'later')} role="row">${w.map(({ key, inMonth }) => {
      const all = dayMuscles(days.value[key], catalog.value), cardio = !all.length && hasWorkout(days.value[key]);
      const parts = cardio ? [{ m: '유산소' }] : all.slice(0, 3), risen = records.value[key];
      return html`<button role="gridcell" class=${cx('day', !inMonth && 'out', key === today.value && 'today', key === picked && 'picked', key > today.value && 'future', focus && !all.some(p => p.m === focus) && 'dim')} aria-label=${`${longDate(key)}${all.length ? `, ${all.map(p => (p.m === '유산소' ? p.m : `${p.m} ${p.sets}세트`)).join(', ')}` : ''}`} onClick=${() => onPick(key)}>
        <span>${dayOf(key)}</span>
        ${parts.length ? html`<i class="bed" data-n=${parts.length}>${parts.map(p => html`<u data-tone=${toneOf(p.m)} class=${cx(p.m.length > 2 && 'long', focus && p.m !== focus && 'faint')}>${p.m}</u>`)}</i>` : html`<i class="crumb"></i>`}
        ${risen && html`<b class="rise-dot"></b>`}
      </button>`;
    })}${week && (sum.total ? html`<button class="week-btn" aria-pressed=${week.picked === from} aria-label=${`${shortDate(sum.from)}부터 한 주, ${sum.total}세트. 부위별로 보기`} onClick=${() => week.onPick(from)}><b>${sum.total}</b><small>세트</small></button>` : html`<span class="week-btn none"></span>`)}</div>`; })}
  </div>`;
}

// ── 오늘 정리 ────────────────────────────────────

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 한 번 더 */ }
  const el = document.createElement('textarea');
  el.value = text; el.setAttribute('readonly', ''); el.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.append(el); el.select(); el.setSelectionRange(0, text.length);
  const ok = document.execCommand('copy'); el.remove();
  return ok;
}

const canShare = matchMedia('(pointer: coarse)').matches && !!navigator.share;

function SummarySheet() {
  const key = date.value, day = days.value[key];
  const [open, setOpen] = useState(false), [name, setName] = useState(null);
  const [sharedMemo, setSharedMemo] = useState(null);
  if (!day) return null;
  const s = dayStats(day), parts = dayMuscles(day, catalog.value), rec = records.value[key] ?? {};
  const risen = recordSummary(rec);
  const p = growth.value, isToday = key === today.value;
  const nth = isToday ? p.workouts : Object.values(days.value).filter(d => d.date <= key && hasWorkout(d)).length;
  const gifts = isToday ? unlockedAt(nth) : [];
  const undone = day.items.reduce((n, it) => n + it.sets.filter(x => !isDone(x)).length, 0);
  const includeDayMemo = !!day.memo?.trim() && sharedMemo === day.memo;
  const text = shareText(day, catalog.value, rec, { includeDayMemo }), many = goranis(s.volume);
  const copy = async () => { const ok = await copyText(text); say(ok ? '복사했어요. 카톡에 붙여 넣으면 돼요.' : '복사하지 못했어요. 아래 글을 길게 눌러 복사해 주세요.'); if (!ok) setOpen(true); };
  const send = async () => { if (!canShare) { copy(); return; } try { await navigator.share({ text }); } catch (e) { if (e?.name !== 'AbortError') copy(); } };
  return html`<${Sheet} full title=${isToday ? '오늘 운동' : longDate(key)} foot=${isToday && html`<button class="btn primary wide" onClick=${() => { closeAll(); tab.value = 'field'; scrollTo(0, 0); }}>밭 보러 가기</button>`}>
    <div class="sum">
      <${Sticker} name=${risen.length ? 'cheer' : 'done'} size=${172} />
      <h1>${risen.length ? `${risen.length}종목 신기록, 꽤액!` : isToday ? '오늘도 해내다니!' : '이날의 운동'}</h1>
      <p class="sum-sub">${nth}번째 운동 날${s.span ? `, ${durationText(s.span)}` : ''}</p>
      <div class="sum-parts">${parts.map(x => html`<span data-tone=${toneOf(x.m)}><i class="dot"></i>${x.m}${x.m === '유산소' ? html` <b>${timeText(s)}</b>` : x.sets ? html` <b>${x.sets}</b>` : ''}</span>`)}</div>
      ${s.volume > 0 && html`<p class="sum-total">모두 더해 <b>${s.volume.toLocaleString()}kg</b>${many > 1 ? html`, 고라니 <b>${many.toLocaleString()}마리</b>를 들었어요` : '을 들었어요'}</p>`}
    </div>
    <${Earned} day=${day} />
    ${isToday && html`<${TripNudge} />`}
    ${gifts.length > 0 && html`<div class="gifts">${gifts.map(g => html`<p key=${g.kind + g.at}><${Sticker} name=${g.kind === 'hurdle' ? `hurdle-${g.id}` : `stage-${STAGES.findIndex(x => x.at === g.at)}`} size=${64} /><span>${g.kind === 'hurdle' ? html`<b>${josa(g.name, '을', '를')}</b> 뛰어넘었어요` : html`<b>${josa(g.name, '이', '가')}</b> 됐어요`}</span></p>`)}</div>`}
    ${risen.length > 0 && html`<ul class="risen-list">${risen.map(r => html`<li><b class="risen">신기록</b><span>${catalog.value[r.ex]?.name}</span><em>${r.set.w == null ? '맨몸' : `${num(r.set.w)}${r.set.u ?? 'kg'}`} × ${r.set.r}</em></li>`)}</ul>`}
    ${undone > 0 && html`<p class="note-box">아직 안 한 세트가 ${undone}개 남아 있어요. 세트 수와 보내는 글에는 안 들어가요. <button class="link" onClick=${() => updateDay(key, d => { for (const it of d.items) it.sets = it.sets.filter(isDone); d.items = d.items.filter(it => it.sets.length); })}>남은 세트 지우기</button></p>`}
    ${day.memo?.trim() && html`<${Toggle} label="공유 글에 하루 메모 포함" help="가져온 메모에 운동 장소가 있을 수 있어요" checked=${includeDayMemo} onChange=${v => { setSharedMemo(v ? day.memo : null); if (v) setOpen(true); }} />`}
    <button class=${cx('btn wide', !isToday && 'primary')} onClick=${send}><${Icon} name=${canShare ? 'share' : 'copy'} /> ${canShare ? '운동 기록 보내기' : '운동 기록 글로 복사'}</button>
    <button class="btn wide" onClick=${() => setOpen(!open)}>${open ? '글 접기' : '보낼 글 미리 보기'}</button>
    ${open && html`<pre class="export" tabindex="0">${text}</pre>`}
    ${name == null ? html`<button class="btn wide" onClick=${() => setName(parts.slice(0, 2).map(x => x.m).join(', '))}><${Icon} name="star" size=${20} /> 이 구성을 루틴으로 저장</button>`
      : html`<form class="row" onSubmit=${e => { e.preventDefault(); if (!name.trim()) return; A.saveAsRoutine(name); setName(null); say('루틴으로 저장했어요'); }}><input class="grow" aria-label="루틴 이름" value=${name} maxlength="40" onInput=${e => setName(e.currentTarget.value)} /><button class="btn primary" disabled=${!name.trim()}>저장</button></form>`}
    ${p.next && html`<p class="quiet mid">${p.next.at - p.workouts}번 더 운동하면 ${p.next.kind === 'hurdle' ? `${josa(p.next.name, '을', '를')} 넘어요.` : `${josa(p.next.name, '이', '가')} 돼요.`}</p>`}
  <//>`;
}

// ── 종목 합치기 ───────────────────────────────────

function MergeSheet({ id }) {
  const [q, setQ] = useState(''), [to, setTo] = useState(null);
  const ex = catalog.value[id], n = (history.value[id] ?? []).length;
  const list = rankExercises(Object.values(catalog.value).filter(x => x.id !== id && !x.off && x.m === ex.m && matches(x, q)), history.value, null).slice(0, 40);
  const go = () => {
    const hit = Object.values(days.value).filter(d => d.items.some(it => it.ex === id));
    for (const d of hit) updateDay(d.date, x => { for (const it of x.items) if (it.ex === id) it.ex = to; }, { delay: 0 });
    for (const r of Object.values(routines.value)) if (r.items.some(it => it.ex === id)) saveRoutine({ ...r, items: r.items.map(it => (it.ex === id ? { ...it, ex: to } : it)) });
    saveExercises([{ ...ex, off: 1, mergedTo: to }, { ...catalog.value[to], gyms: [...new Set([...(catalog.value[to].gyms ?? []), ...(ex.gyms ?? [])])] }]);
    say(`${hit.length}일의 기록을 옮겼어요`); closeAll();
  };
  return html`<${Sheet} full title="종목 합치기" sub=${`${ex.name} 기록 ${n}번을 다른 종목으로 옮기고, 이 이름은 목록에서 숨겨요.`} foot=${to && html`<${SureButton} cls="btn primary wide" ask="되돌릴 수 없어요. 한 번 더 누르면 합쳐요" onSure=${go}>${catalog.value[to].name}, 여기로 합치기<//>`}>
    <div class="search"><${Icon} name="search" size=${20} /><input type="search" aria-label="합칠 종목 검색" placeholder="합칠 종목 찾기" value=${q} onInput=${e => setQ(e.currentTarget.value)} /></div>
    <ul class="ex-list">${list.map(x => html`<li class=${cx('ex-row', to === x.id && 'has')} data-tone=${toneOf(x.m)}><button class="ex-pick" onClick=${() => setTo(x.id)}><i class="dot big"></i><span><b>${x.name}</b><small>${(history.value[x.id] ?? []).length}번 기록</small></span>${to === x.id && html`<${Icon} name="check" />`}</button></li>`)}</ul>
  <//>`;
}
