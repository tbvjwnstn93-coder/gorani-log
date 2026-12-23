import { computed, html, signal, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import { catalog, days, progress, saveSettings, settings } from '../data/store.js';
import { addDays, shortDate } from '../lib/dates.js';
import { goalProgress, lastTrained, weeklySets } from '../lib/weekly.js';
import { muscle, muscleOfSub, toneOf } from '../lib/muscles.js';
import { HURDLES, NAMES, NAME_MAX, STAGES, goranis, isXmas } from '../lib/field.js';
import { dayMuscles } from '../lib/workout.js';
import { closeAll, closeSheet, openSheet, say, tab, today } from './state.js';
import { FRIENDS, friendsOf, rani, readGame } from '../lib/gacha.js';
import { Icon } from './icons.js';
import { Sheet, Sticker, cx } from './bits.js';
import { PartBars } from './part-bars.js';

const friends = computed(() => friendsOf(readGame(settings.value).pulls, settings.value.friends));
const week = signal(0);            // 0은 이번 주, -1은 지난주
const pickLine = list => list[Math.floor(Math.random() * list.length)];
// 받침에 따라 달라지는 조사
const hasEnd = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };
export const josa = (w, a, b) => w + (hasEnd(w) ? a : b);
export const skyOf = h => (h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night');

export function FieldTab() {
  const p = progress.value, name = settings.value.gorani;
  return html`<div class="field-tab">
    <div class="land" data-sky=${skyOf(new Date().getHours())}>
      <header class="land-head"><h1><button aria-label=${`${name}, 이름 바꾸기`} onClick=${() => openSheet('name')}>${name}<${Icon} name="pencil" size=${20} /></button></h1><p>운동 ${p.workouts}일째<br /><b>${p.stage.name}</b></p></header>
      <${Scene} p=${p} />
    </div>
    <${Friends} />
    <${Next} p=${p} />
    <${Week} />
    <${Hurdles} p=${p} />
    <${Growth} p=${p} />
    <${Totals} p=${p} />
  </div>`;
}

function Scene({ p }) {
  const canvas = useRef(null), api = useRef(null);
  const [state, setState] = useState('loading'), [bubble, setBubble] = useState(null);
  const now = weeklySets(days.value, catalog.value, today.value, settings.value.weekStart), clock = new Date();
  const latest = useRef(null); latest.current = { now, p };   // 장면은 한 번만 만들고, 말풍선은 늘 지금 기록으로 말한다
  const info = { stage: p.stage, hurdle: p.hurdle?.id ?? null, sets: now.main, workouts: p.workouts, risen: p.risen, hour: clock.getHours(), month: clock.getMonth() + 1, xmas: isXmas(clock), friends: friends.value };
  useEffect(() => {
    let dead = false;
    import('../scene/field-scene.js').then(async m => {
      if (dead) return;
      api.current = await m.mountField(canvas.current, info, {
        onTap: hit => setBubble(hit && { ...hit, ...lineFor(hit, latest.current.now, latest.current.p), key: Date.now() }),
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      });
      if (dead) api.current?.stop(); else setState('ready');
    }).catch(() => setState('flat'));
    return () => { dead = true; api.current?.stop(); api.current = null; };
  }, []);
  useEffect(() => { api.current?.update(info); }, [JSON.stringify(info)]);
  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 4200); return () => clearTimeout(t); }, [bubble?.key]);
  return html`<div class=${cx('scene', state)}>
    ${state === 'flat' ? html`<${Sticker} name="graze" size=${240} alt="풀 뜯는 고라니" />` : html`<canvas ref=${canvas} aria-label="고라니 밭. 고라니와 밭을 누르면 말을 걸어요" role="img"></canvas>`}
    ${state === 'loading' && html`<div class="scene-wait"><${Sticker} name="graze" size=${104} /><span>밭에 나가는 중</span></div>`}
    ${bubble && html`<div class=${cx('bubble', bubble.loud && 'loud')} key=${bubble.key} style=${`left:${bubble.x}%;top:${bubble.y}%`} role="status"><b>${bubble.name}</b>${bubble.text}</div>`}
  </div>`;
}

function lineFor(hit, now, p) {
  if (hit.kind === 'plot') {
    const n = now.main[hit.id] ?? 0, last = lastTrained(days.value, catalog.value, today.value)[hit.id], crop = muscle(hit.id).crop;
    return { name: `${hit.id} ${crop}밭`, text: n ? `이번 주 ${n}세트, ${crop} ${n}포기` : last ? `${last.ago}일째 비어 있어요` : '아직 아무것도 안 심었어요' };
  }
  if (hit.kind === 'rani') { const r = rani(hit.id); return { name: r.name, text: r.says }; }
  if (hit.kind === 'hurdle') { const h = HURDLES.find(x => x.id === hit.id); return { name: `${h.name}, ${h.tall}`, text: h.says }; }
  if (hit.kind === 'sign') return { name: '고라니 주의', text: '저 때문에 세운 거래요.' };
  if (hit.kind === 'tree') return { name: '감나무', text: [12, 1, 2].includes(new Date().getMonth() + 1) ? '까치밥은 남겨 뒀어요.' : '떨어진 것만 먹어요. 아마도요.' };
  return { name: settings.value.gorani, text: hit.loud ? '꽤애애애액!' : pickLine(goraniLines(now, p)) };
}

function goraniLines(now, p) {
  const parts = dayMuscles(days.value[today.value], catalog.value), d = new Date(), h = d.getHours();
  const last = Object.entries(lastTrained(days.value, catalog.value, today.value)).filter(([m, v]) => m !== '유산소' && v.ago < 40).sort((a, b) => b[1].ago - a[1].ago)[0];
  const lines = [p.stage.note, ...(isXmas(d) ? [] : ['뿔은 없어요. 대신 송곳니가 있어요.']), '뭘 먹었는지는 금방 까먹어요. 운동만 적으라니 편해요.', '저 수영도 잘해요. 냇물은 그냥 건너요.'];
  if (parts.length) lines.push(`오늘 ${parts[0].m} ${parts[0].sets}세트. 풀맛이 좋아요.`, '물 한 모금 하고 와요. 저도 마실게요.');
  else if (last?.[1].ago >= 3) lines.push(`${last[0]}, ${last[1].ago}일째 쉬었어요. 슬슬 하라니?`);
  if (h >= 22 || h < 5) lines.push('이 시간에 깨어 있는 건 우리뿐이에요.');
  if (isXmas(d)) lines.push('이 뿔은 머리띠예요. 이틀만 루돌프 대타 뛰어요.');
  if (p.risen) lines.push(`신기록 ${p.risen}번. 그때마다 소리 질렀어요.`);
  if (now.total >= 50) lines.push(`이번 주 ${now.total}세트. 밭이 꽉 차라니 좋네요.`);
  return lines;
}

// 뽑은 라니를 밭에 풀어놓는다.
function Friends() {
  const list = friends.value, any = readGame(settings.value).pulls.length > 0;
  return html`<button class="friends" onClick=${() => { if (any) openSheet('friends'); else { tab.value = 'draw'; scrollTo(0, 0); } }}>
    <span><b>${any ? '밭에 나온 라니' : '밭에 풀어놓을 라니'}</b><small>${any ? `${list.length} / ${FRIENDS}마리, 눌러서 고르기` : '뽑으면 여기서 같이 놀아요'}</small></span>
    ${any && html`<i>${list.map(id => html`<${Sticker} key=${id} name=${`rani-${id}`} size=${40} />`)}</i>`}<${Icon} name="right" size=${20} /></button>`;
}
export function FriendsSheet() {
  const list = friends.value, pulls = readGame(settings.value).pulls, have = friendsOf(pulls, undefined, Infinity);
  const flip = id => { if (list.includes(id)) saveSettings({ friends: list.filter(x => x !== id) }); else if (list.length < FRIENDS) saveSettings({ friends: [...list, id] }); else say(`${FRIENDS}마리까지예요. 한 마리를 먼저 들여보내 주세요.`); };
  return html`<${Sheet} title="밭에 풀어놓기" sub=${`${FRIENDS}마리까지 풀어놓을 수 있어요. 지금 ${list.length}마리`} foot=${html`<button class="btn primary wide" onClick=${closeAll}>밭 보러 가기</button>`}>
    <div class="album book pick"><ul>${have.map(id => { const r = rani(id), on = list.includes(id); return html`<li key=${id} data-star=${r.star} class="shelf"><button class=${cx(on && 'on')} aria-pressed=${on} onClick=${() => flip(id)}><${Sticker} name=${`rani-${id}`} size=${88} /><b>${r.name}</b>${on && html`<i class="copy"><${Icon} name="check" size=${13} /></i>`}</button></li>`; })}</ul></div>
  <//>`;
}

// 이름 바꾸기. 추천 이름을 고르거나 직접 짓는다.
export function NameSheet() {
  const [name, setName] = useState(settings.value.gorani), v = name.trim();
  const save = e => { e?.preventDefault(); if (!v) return; saveSettings({ gorani: v }); closeSheet(); say(`이제 ${josa(v, '이라고', '라고')} 불러요`); };
  return html`<${Sheet} title="뭐라고 부를까요?" foot=${html`<button class="btn primary wide" disabled=${!v} onClick=${save}>이 이름으로 부르기</button>`}>
    <div class="name-tag" aria-hidden="true"><${Sticker} name="hello" size=${116} /><b style=${`--n:${Math.max(3, v.length)}`}>${v || '이름'}</b></div>
    <form onSubmit=${save}><input aria-label="고라니 이름" value=${name} maxlength=${NAME_MAX} placeholder="직접 짓기" onInput=${e => setName(e.currentTarget.value)} /></form>
    <ul class="cards">${NAMES.map(n => html`<li><button class=${cx('gym-row', v === n.name && 'on')} aria-pressed=${v === n.name} onClick=${() => setName(n.name)}><span>${n.name}<small>${n.why}</small></span>${v === n.name && html`<${Icon} name="check" size=${20} />`}</button></li>`)}</ul>
  <//>`;
}

function Next({ p }) {
  if (!p.next) return html`<section class="next-goal"><div><b>이 동네 것은 다 넘었어요</b><span>그래도 풀은 계속 자라요</span></div></section>`;
  const left = p.next.at - p.workouts, ratio = (p.workouts - p.since) / (p.next.at - p.since);
  return html`<section class="next-goal"><div><b>${p.next.kind === 'hurdle' ? `${p.next.name} 뛰어넘기` : `${josa(p.next.name, '이', '가')} 되는 날`}</b><span>${left}번 더 운동하면</span></div><i class="trail"><u style=${`width:${Math.max(5, ratio * 100)}%`}></u></i></section>`;
}

function Week() {
  const s = settings.value, anchor = addDays(today.value, week.value * 7);
  const now = useMemo(() => weeklySets(days.value, catalog.value, anchor, s.weekStart), [days.value, catalog.value, anchor, s.weekStart]);
  const before = useMemo(() => weeklySets(days.value, catalog.value, addDays(anchor, -7), s.weekStart), [days.value, catalog.value, anchor, s.weekStart]);
  const goals = goalProgress(s.goals, now.sub), ago = lastTrained(days.value, catalog.value, today.value);
  const title = week.value === 0 ? '이번 주' : week.value === -1 ? '지난주' : `${-week.value}주 전`;
  return html`<section class="week-box">
    <header><div><h2>${title} 밭</h2><p>${shortDate(now.from)} ~ ${shortDate(now.to)}, ${now.total ? `${now.workouts}번 ${now.total}세트` : week.value === 0 && before.total ? '지난주에 심은 건 고라니가 다 먹었어요' : '쉬었어요'}</p></div><div><button class="icon-btn" aria-label="이전 주" onClick=${() => { week.value--; }}><${Icon} name="left" /></button><button class="icon-btn" aria-label="다음 주" disabled=${week.value >= 0} onClick=${() => { week.value++; }}><${Icon} name="right" /></button></div></header>
    ${goals.length > 0 && html`<ul class="goals">${goals.map(g => html`<li key=${g.id} data-tone=${toneOf(muscleOfSub(g.subs[0]))} class=${g.state}>
      <div><b>${g.label}</b><span><strong>${g.n}</strong> / ${g.min}~${g.max}세트</span></div>
      <i class="blocks" aria-hidden="true">${Array.from({ length: Math.max(g.max, Math.min(g.n, g.max + 6)) }, (_, i) => html`<u class=${cx(i < g.n && 'on', i === g.min - 1 && 'goal', i >= g.max && 'extra')}></u>`)}</i>
      ${g.state !== 'under' ? html`<em>${g.state === 'in' ? '목표를 채웠어요' : '목표보다 많아요. 회복도 챙겨요'}</em>` : week.value === 0 ? html`<em>${g.min - g.n}세트 더</em>` : ''}
    </li>`)}</ul>`}
    <div class="bars-head">${goals.length > 0 && html`<h3>부위별 세트</h3>`}<p><i class="key"></i>${title}<i class="key was"></i>${week.value === 0 ? '지난주' : '그 전 주'}</p></div>
    <${PartBars} main=${now.main} before=${before.main} show=${m => !!ago[m]} none=${week.value === 0 ? '아직이에요' : '안 했어요'}
      note=${m => (before.main[m] ? `${week.value === 0 ? '지난주' : '전주'} ${before.main[m]}` : ago[m] ? `${ago[m].ago}일 전` : '')} />
    <button class="link" onClick=${() => openSheet('goals')}>${goals.length ? '주간 목표 바꾸기' : '주간 목표 정하기'}</button>
  </section>`;
}

// 뛰어넘은 것. 아직인 것은 그림자만 보여 준다.
function Hurdles({ p }) {
  const have = p.cleared.length;
  return html`<section class="album"><header><h2>뛰어넘은 것</h2><p>${HURDLES.length}개 중 ${have}개</p></header>
    <ul>${HURDLES.map(h => { const ok = p.workouts >= h.at; return html`<li key=${h.id} class=${cx(!ok && 'locked', p.next?.id === h.id && 'soon')}><${Sticker} name=${`hurdle-${h.id}`} size=${84} /><b>${ok || p.next?.id === h.id ? h.name : '???'}</b><small>${ok ? h.tall : `${h.at}일째`}</small></li>`; })}</ul>
  </section>`;
}

function Growth({ p }) {
  const strip = useRef(null), now = STAGES.findIndex(s => s.at === p.stage.at);
  useEffect(() => { const el = strip.current?.children[now]; if (el) strip.current.scrollLeft = el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2; }, [now]);
  return html`<section class="album"><header><h2>자라는 중</h2><p>${p.stage.note}</p></header>
    <ol class="growth" ref=${strip}>${STAGES.map((s, i) => html`<li key=${s.at} class=${cx(i > now && 'locked', i === now && 'now')}><${Sticker} name=${`stage-${i}`} size=${112} /><b>${i <= now + 1 ? s.name : '???'}</b><small>${i === now ? '지금' : s.at ? `${s.at}일째` : '처음'}</small></li>`)}</ol>
  </section>`;
}

function Totals({ p }) {
  if (!p.sets) return null;
  const ton = p.volume / 1000;
  return html`<section class="totals"><h2>지금까지</h2><p>${p.workouts}일 동안 <b>${p.sets.toLocaleString()}세트</b>${p.volume > 0 && html`, 모두 <b>${ton >= 10 ? Math.round(ton).toLocaleString() : Math.round(ton * 10) / 10}톤</b>을 들었어요. 고라니로 치면 <b>${goranis(p.volume).toLocaleString()}마리</b>예요`}.${p.risen > 0 ? html` 신기록은 <b>${p.risen}번</b> 세웠어요.` : ''}</p></section>`;
}
