import { computed, html, signal, useEffect, useRef, useState } from '../../vendor/preact.js';
import { catalog, days, saveSettings, settings, status } from '../data/store.js';
import { BOSS, FOES, PRIZE, REST, STOPS, TEAM, bossPatch, card, cardPatch, fight, fightPatch, foeOf, nextLevel, offerOn, ready, teamOf, tripOf } from '../lib/trip.js';
import { MAX_COPY, RANI, owned, rani, readGame } from '../lib/gacha.js';
import { addDays, dow, shortDate } from '../lib/dates.js';
import { dayMuscles } from '../lib/workout.js';
import { toneOf } from '../lib/muscles.js';
import { buzz, closeSheet, demo, openSheet, say, today, user } from './state.js';
import { Icon } from './icons.js';
import { Sheet, cx } from './bits.js';
import { CUTIN, Fx, MOVES, cast, skillOf, starOf } from './skill-fx.js';

// 주간 원정. 규칙은 src/lib/trip.js, 이펙트는 skill-fx.js. 이 화면은 기록을 읽기만 하고, 남기는 것은 설정의 trip_ 칸뿐이다.
const skip = signal(false);     // 지난주 보스를 두고 이번 주로 넘어갔는지
const early = signal(false);    // 둘러보기에서만: 토요일이 아니어도 보스를 만나 본다
const view = computed(() => tripOf({ settings: settings.value, days: days.value, today: today.value, skipLate: skip.value, partsOf: d => dayMuscles(days.value[d], catalog.value).map(x => x.m), ...(demo.value && { since: '2000-01-01' }) }));
const pulls = computed(() => readGame(settings.value).pulls), team = computed(() => teamOf(pulls.value, settings.value.tripTeam));
const known = () => status.value.ready && status.value.meta;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pic = id => `assets/stickers/${id === 'me' ? 'stage-3' : id === 'pal' ? 'hello' : `rani-${id}`}.webp`, foePic = id => `assets/stickers/foe-${id}.webp`;
const nameOf = id => (id === 'me' ? settings.value.gorani : id === 'pal' ? '동네 고라니' : rani(id).name);
const bossOpen = v => v.boss || (demo.value && early.value && v.fights.length > 0 && !v.won);

// ── 밭 아래의 칸 ──────────────────────────────────
function lineOf(v) {
  if (v.choose) return ['능력을 고를 차례예요', '고르러 가기'];
  if (v.pending) return [`'${foeOf(v.trip).name}'${v.fights.length ? '도' : '가'} 길을 막았어요`, '싸우러 가기'];
  if (bossOpen(v)) return [v.lost ? '이불이 아직 버티고 있어요' : '이불이 앞을 막았어요', '보스 만나기'];
  if (v.won) return ['이번 주 보스를 이겼어요', '원정 보기'];
  if (!v.fights.length) return ['운동하면 핑계와 싸우러 가요', '원정 보기'];
  return ['다음 운동 날에 또 나아가요', '원정 보기'];
}
export function TripCard() {
  if (!known()) return null;
  const v = view.value, [text, go] = lineOf(v), hot = v.choose || v.pending || bossOpen(v);
  return html`<button class=${cx('trip-card', hot && 'hot')} onClick=${() => openSheet('trip')}><img src=${foePic(v.pending && !v.choose ? foeOf(v.trip).id : 'blanket')} alt="" /><span><small>${v.late ? '지난주 원정' : '이번 주 원정'}, ${v.level}단계</small><b>${text}</b><em>${go}</em></span><${Icon} name="right" size=${22} /></button>`;
}
// 운동을 끝낸 창에서 바로 싸우러 가는 버튼
export function TripNudge() {
  if (!known() || !view.value.pending) return null;
  return html`<button class="btn wide trip-nudge" onClick=${() => openSheet('trip')}><img src=${foePic(foeOf(view.value.trip).id)} alt="" /> 핑계와 싸우러 가기</button>`;
}

// ── 원정 화면 ────────────────────────────────────
const AT = [[11, 84], [28, 73], [12, 57], [31, 46], [52, 56], [72, 68], [88, 82]];
const Hp = ({ now, max, name, foe }) => html`<div class=${cx('trip-hp', foe ? 'foe' : now * 2 < max && 'low')} style=${`--w:${Math.max(0, now / max) * 100}%`}><span>${name}</span><i></i><span>${now} / ${max}</span></div>`;
const Head = ({ v, title }) => html`<header><button class="icon-btn" aria-label="닫기" onClick=${() => closeSheet()}><${Icon} name="close" /></button><h1>${title}</h1><p>${v.level}단계<small>싸움 ${v.fights.length} / ${STOPS}</small></p></header>`;
const Cards = ({ trip }) => trip.cards.length > 0 && html`<h3>고른 능력</h3><ul class="trip-have">${trip.cards.map(id => html`<li key=${id}><b>${card(id).name}</b> ${card(id).text}</li>`)}</ul>`;
const Team = ({ awake = [] }) => html`<div class="trip-team"><div><img src=${pic('me')} alt="" />${nameOf('me')}<small>늘 함께</small></div>${team.value.map(({ id }) => { const p = rani(id).part, up = awake.includes(p); return html`<div key=${id} class=${cx(up && 'up')} data-tone=${toneOf(p)}><img src=${pic(id)} alt="" />${nameOf(id)}<small>${p}${up ? ' 깨어남' : ''}</small></div>`; })}
  ${Array.from({ length: TEAM - team.value.length }, (_, i) => html`<div key=${i}><img src=${pic('pal')} alt="" />동네 고라니<small>빈자리</small></div>`)}</div>`;

export function TripScreen() {
  const [scene, setScene] = useState(null), box = useRef(null), v = view.value; // scene: null 길, { kind: 'fight' | 'team' | 'rules' | 'end' }
  useEffect(() => { document.documentElement.classList.add('pulling'); box.current?.focus({ preventScroll: true }); const key = e => { if (e.key === 'Escape') closeSheet(); }; document.addEventListener('keydown', key); return () => { document.documentElement.classList.remove('pulling'); document.removeEventListener('keydown', key); }; }, []);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [scene?.kind, v.choose?.date]);
  const start = boss => {
    if (!known() || !user.value?.uid) { say('기록을 다 불러온 다음에 갈 수 있어요'); return; }
    const trip = boss ? ready(v.full) : v.trip, foe = foeOf(trip, boss), awake = boss ? trip.parts : dayMuscles(days.value[v.pending], catalog.value).map(x => x.m), result = fight(trip, team.value, foe, awake);
    // 싸움이 나오는 도중에 앱을 꺼도 결과가 남게 먼저 저장한다. 둘러보기에서 미리 만난 보스는 남기지 않는다.
    if (!boss) saveSettings(fightPatch(v, result, team.value)); else if (v.boss) saveSettings(bossPatch(v, result, today.value));
    setScene({ kind: 'fight', boss, trip, foe, result, level: v.level });
  };
  const body = scene?.kind === 'fight' ? html`<${Fight} key=${scene.foe.name + scene.trip.stops} f=${scene} v=${v} onDone=${() => setScene(scene.boss ? { ...scene, kind: 'end' } : null)} />`
    : scene?.kind === 'team' ? html`<${TeamPick} onDone=${() => setScene(null)} />` : scene?.kind === 'rules' ? html`<${Rules} onDone=${() => setScene(null)} />`
    : scene?.kind === 'end' ? html`<${End} f=${scene} v=${v} onTeam=${() => setScene({ kind: 'team' })} onDone=${() => setScene(null)} />`
    : v.choose ? html`<${Pick} v=${v} />` : html`<${Road} v=${v} start=${start} go=${kind => setScene({ kind })} />`;
  return html`<div class="trip-full" role="dialog" aria-modal="true" aria-label="주간 원정" tabindex="-1" ref=${box}><div class="trip-col">${body}</div></div>`;
}

function Road({ v, start, go }) {
  const foe = foeOf(v.trip), here = Math.max(0, v.days.findIndex(d => d.date === (v.pending ?? today.value))), at = AT[v.late && !v.pending ? 6 : here], meet = bossOpen(v);
  const parts = v.pending ? dayMuscles(days.value[v.pending], catalog.value).map(x => x.m) : [];
  return html`<section class="trip noon"><${Head} v=${v} title=${v.late ? '지난주 원정' : '주간 원정'} />
    <ol class="trip-trail"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d=${`M${AT.map(p => p.join(' ')).join('L')}`} fill="none" stroke="#a9734a" stroke-width="5" stroke-linejoin="round" stroke-dasharray="1 9" stroke-linecap="round" vector-effect="non-scaling-stroke" /></svg>
      ${v.days.map((d, i) => html`<li key=${d.date} style=${`left:${AT[i][0]}%;top:${AT[i][1]}%`}><div class=${cx('trip-spot', d.state)}>${d.foe || d.state === 'foe' ? html`<img src=${foePic(d.foe ?? foe.id)} alt=${`${dow(d.date)}요일, ${d.state === 'won' ? '이김' : d.state === 'lost' ? '도망침' : '기다리는 핑계'}`} />` : d.state === 'rest' ? '쉼' : dow(d.date)}</div></li>`)}
      <li class=${cx('trip-boss', v.won && 'beaten')}><img src=${foePic('blanket')} alt="" /><b>${v.won ? '이겼어요' : '토요일의 보스'}</b></li>
      <img class="trip-me" src=${pic('me')} alt="" style=${`left:${at[0]}%;top:${at[1]}%`} /></ol></section>
  <section class="trip-panel"><${Hp} now=${v.trip.hp} max=${v.trip.max} name="체력" />
    ${v.pending ? html`<h2>${v.pending === today.value ? '오늘' : `${shortDate(v.pending)} ${dow(v.pending)}요일`}, '${foe.name}'</h2><p>${foe.says}</p><${Team} awake=${parts} /><button class="btn primary big wide" onClick=${() => start(false)}>싸우기</button>`
      : meet ? html`<h2>${v.lost ? '다시 싸울 수 있어요' : '이불이 앞을 막았어요'}</h2><p>보스 앞에서는 체력이 가득 차요. 이번 주에 운동한 부위의 라니가 모두 깨어나요.${v.lost ? ' 일요일까지 팀을 바꿔서 도전해요.' : ''}</p><${Team} awake=${v.full.parts} /><button class="btn primary big wide" onClick=${() => start(true)}>보스와 싸우기</button>`
      : v.won ? html`<h2>이번 주 원정을 마쳤어요</h2><p>새 원정은 일요일에 시작해요. 다음은 ${v.level + 1}단계예요.</p><${Team} />`
      : html`<h2>${v.fights.length >= STOPS ? '이번 주 싸움을 다 했어요' : v.fights.length ? '다음 운동 날을 기다려요' : '운동하면 원정이 시작돼요'}</h2><p>${v.fights.length ? '쉬는 날마다 체력이 10씩 차요. 토요일에 보스를 만나요.' : '본세트를 5개 하면 그날의 핑계와 싸울 수 있어요. 한 번도 안 한 주는 그냥 넘어가요.'}</p><${Team} />`}
    <button class="btn wide" onClick=${() => go('team')}>팀 바꾸기</button>
    ${v.late && html`<button class="btn wide" onClick=${() => { skip.value = true; }}>이번 주 원정으로 넘어가기</button>`}
    ${demo.value && !v.pending && !meet && !v.won && v.fights.length > 0 && html`<button class="btn wide" onClick=${() => { early.value = true; }}>둘러보기: 보스 미리 만나기</button>`}
    <${Cards} trip=${v.trip} /><button class="link" onClick=${() => go('rules')}>원정 규칙 보기</button></section>`;
}

// ── 싸움 ────────────────────────────────────────
const PLACE = [[2, 176], [29, 218], [0, 278], [58, 262]];
const middle = (el, box) => { const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }; };
function Cutin({ id, speed = 1 }) { return html`<div class="cutin" style=${`--t:${CUTIN / speed}ms`} aria-hidden="true"><i></i><img src=${pic(id)} alt="" /><b>${skillOf(id).name}</b></div>`; }
const Tag = ({ id }) => html`<p class="skill-tag" data-star=${starOf(id)}>${skillOf(id).name}</p>`;

function Fight({ f, v, onDone }) {
  const { log, crew, win } = f.result, arena = useRef(null), canvas = useRef(null), foe = useRef(null), stop = useRef(null);
  const [shown, setShown] = useState(-1), [act, setAct] = useState(null), [over, setOver] = useState(false);
  useEffect(() => {
    const fx = new Fx(canvas.current, arena.current), used = new Set(), later = (fn, ms) => fx.after(ms, () => !dead && fn()); let dead = false, speed = 1;
    for (const c of crew) if (MOVES[c.id]) { const im = new Image(); im.src = pic(c.id); fx.pics.set(c.id, im); }
    // 별 넷부터는 앞뒤의 기술과 겹치지 않게 화면이 깨끗해진 다음에 넘어간다.
    const next = (i, ms) => later(() => { const large = Math.max(starOf(log[i]?.who), starOf(log[i + 1]?.who)) >= 4; const go = () => { if (!dead) { setAct(null); step(i + 1); } }; if (large) fx.whenClear(go); else go(); }, ms);
    const finish = () => { setAct(null); setShown(log.length - 1); setOver(true); buzz(win ? [20, 40, 40] : 30); };
    const step = i => {
      if (i >= log.length) { finish(); return; }
      const e = log[i]; speed = e.round < 2 ? 1 : e.round < 4 ? 1.5 : 2.2; fx.speed = speed;
      if (still()) { setShown(i); later(() => step(i + 1), 320); return; }
      if (e.who === 'foe') { setAct({ foe: true }); later(() => { setShown(i); buzz(); }, 190); next(i, 520); return; }
      if (e.k === undefined) { setShown(i); next(i, 380); return; }
      const first = !used.has(e.who); used.add(e.who);
      const at = arena.current.querySelector(`[data-crew="${e.k}"]`), r = cast(fx, e.who, middle(at, canvas.current), middle(foe.current, canvas.current), { big: e.big, first });
      setAct({ k: e.k, id: e.who, first, speed, cut: r.wait > 0 });
      if (r.wait) later(() => setAct(a => a && { ...a, cut: false }), r.wait);
      if (MOVES[e.who]) { later(() => setAct(a => a && { ...a, away: true }), r.from); later(() => setAct(a => a && { ...a, away: false }), r.from + MOVES[e.who]); }
      later(() => { setShown(i); buzz(starOf(e.who) === 5 ? [30, 40, 50] : 12); }, r.hit);
      next(i, r.end);
    };
    later(() => step(0), still() ? 300 : 1300);
    const quit = () => { dead = true; fx.clear(); };
    stop.current = () => { quit(); finish(); };
    return quit;
  }, []);
  const e = log[shown], hp = e?.hp ?? f.trip.hp, left = e?.left ?? f.foe.hp, mine = e && !['foe', 'heal'].includes(e.who), up = crew.filter(c => c.up);
  return html`<section class=${cx('trip', !f.boss && 'noon')}><${Head} v=${{ ...v, level: f.level }} title=${f.foe.name} />
    <div class="trip-arena" ref=${arena}>${shown < 0 && !act && html`<p class="trip-speech">${f.foe.says}</p>`}
      <div class=${cx('trip-foe', f.boss && 'boss', act?.foe && 'strike', over && win && 'down')} ref=${foe}><img key=${mine ? shown : 'f'} class=${cx(mine && 'hurt')} src=${foePic(f.foe.id)} alt=${f.foe.name} /></div>
      ${crew.map((c, k) => html`<div key=${k} data-crew=${k} class=${cx('trip-crew', act?.k === k && 'cast', act?.k === k && act.away && 'away', c.up && 'up', e?.who === 'foe' && act?.foe && 'hit')} style=${`left:${PLACE[k][0]}%;top:${PLACE[k][1]}px;z-index:${act?.k === k ? 7 : k + 1}`}><img src=${pic(c.id)} alt=${nameOf(c.id)} /></div>`)}
      <canvas class="trip-fx" ref=${canvas} aria-hidden="true"></canvas>
      ${e && html`<b key=${shown} class=${cx('trip-pop', e.big && 'big', starOf(e.who) === 5 && 'five', e.who === 'foe' ? 'bad' : e.who === 'heal' && 'good')} style=${mine ? 'right:22%;top:86px' : 'left:25%;top:226px'}>${e.who === 'foe' ? '-' : e.who === 'heal' ? '+' : ''}${e.p}</b>`}
      ${act?.first && !act.foe && starOf(act.id) !== 5 && act.id !== 'pal' && html`<${Tag} id=${act.id} />`}
    </div>${act?.cut && html`<${Cutin} key=${act.k} id=${act.id} speed=${act.speed} />`}</section>
  <section class="trip-panel"><${Hp} foe now=${left} max=${f.foe.hp} name="핑계" /><${Hp} now=${hp} max=${f.trip.max} name="우리" />
    ${over ? html`<h2 class="verdict">${win ? '핑계를 물리쳤어요' : f.boss ? '이불에 말려들었어요' : '일단 도망쳤어요'}</h2>${!win && !f.boss && html`<p>져도 원정은 이어져요. 대신 고를 능력이 셋에서 둘로 줄어요.</p>`}<button class="btn primary big wide" onClick=${onDone}>${f.boss ? '결과 보기' : '능력 고르기'}</button>`
      : html`<p>${up.length ? `${up.map(c => nameOf(c.id)).join(', ')} 깨어남. 힘이 ${f.trip.cards.includes('awake') ? 3 : 2}배예요.` : '이번에는 깨어난 라니가 없어요.'}</p><button class="btn wide" onClick=${() => stop.current?.()}>건너뛰기</button>`}</section>`;
}

const TONE = { 힘: 'red', 라니: 'orange', 체력: 'green' };
function Pick({ v }) {
  const f = v.choose, list = offerOn(v, f, user.value?.uid ?? 'demo');
  return html`<section class="trip-panel first"><h2>능력을 하나 골라요</h2><p>고른 능력은 이번 원정에만 써요. 다음 주에는 새로 시작해요.</p>
    <div class="trip-picks">${list.map(id => { const c = card(id); return html`<button key=${id} data-tone=${TONE[c.kind]} onClick=${() => { saveSettings(cardPatch(f, id)); buzz(14); }}><i>${c.kind}</i><span><b>${c.name}</b>${c.text}</span></button>`; })}</div>
    <${Hp} now=${v.trip.hp} max=${v.trip.max} name="체력" /><${Cards} trip=${v.trip} /></section>`;
}

function TeamPick({ onDone }) {
  const have = owned(pulls.value), ids = team.value.map(t => t.id), list = RANI.filter(r => have[r.id]).sort((a, b) => b.star - a.star);
  const flip = id => { if (ids.includes(id)) saveSettings({ tripTeam: ids.filter(x => x !== id) }); else if (ids.length < TEAM) saveSettings({ tripTeam: [...ids, id] }); else say(`${TEAM}마리까지 데려갈 수 있어요. 한 마리를 먼저 빼 주세요.`); };
  return html`<section class="trip-panel first"><h2>라니를 ${TEAM}마리까지 골라요</h2><p>운동한 부위를 맡은 라니는 깨어나서 힘이 두 배가 돼요. 먼저 고른 라니가 맨 앞에 서요.</p>
    ${list.length ? html`<div class="trip-bench">${list.map(r => { const n = ids.indexOf(r.id) + 1; return html`<button key=${r.id} class=${cx(n && 'on')} aria-pressed=${!!n} data-tone=${toneOf(r.part)} onClick=${() => flip(r.id)}>${n > 0 && html`<i>${n}</i>`}<img src=${pic(r.id)} alt="" />${r.name}<small>${r.part}, 별 ${r.star}${have[r.id] > 1 ? `, 돌파 ${Math.min(MAX_COPY, have[r.id]) - 1}` : ''}</small></button>`; })}</div>` : html`<p class="note-box">아직 라니가 없어요. 뽑기 전까지는 동네 고라니들이 같이 가요.</p>`}
    <button class="btn primary big wide" onClick=${onDone}>이 팀으로 가기</button></section>`;
}

function End({ f, v, onTeam, onDone }) {
  const win = f.result.win, saved = v.won || v.lost;
  return html`<section class="trip"><${Head} v=${{ ...v, level: f.level }} title=${win ? '이불 밖으로 나왔어요' : '이불이 이겼어요'} /><div class="trip-ending"><img src=${win ? 'assets/stickers/cheer.webp' : foePic('blanket')} alt="" /></div></section>
  <section class="trip-panel">${win ? html`<h2>보스를 이겼어요</h2>${saved ? html`<div class="trip-prize"><img src=${foePic('blanket')} alt="" /><span>도토리 ${PRIZE}개를 받았어요<small>다음 원정은 ${nextLevel(f.level, true)}단계예요</small></span></div>` : html`<p>둘러보기라서 결과는 남지 않아요.</p>`}` : html`<h2>보스 체력이 ${f.result.left} 남았어요</h2><p>잃는 것은 없어요. 일요일까지 팀을 바꿔서 다시 싸울 수 있어요.</p><button class="btn wide" onClick=${onTeam}>팀 바꾸기</button>`}
    <button class="btn primary big wide" onClick=${onDone}>길로 돌아가기</button></section>`;
}

const Rules = ({ onDone }) => html`<section class="trip-panel first"><h2>한 주가 한 판이에요</h2>
  <ul class="rules"><li>운동한 날(본세트 5개부터)마다 핑계 하나와 싸우고, 이기면 능력 셋 중 하나를 골라요. 하루 한 번, 한 주 ${STOPS}번까지예요.</li><li>그날 운동한 부위를 맡은 라니는 깨어나서 힘이 두 배가 돼요. 무게와 세트 수는 힘이 되지 않아요.</li><li>쉬는 날마다 체력이 ${REST}씩 차요.</li><li>보스는 토요일에 나오고 일요일까지 다시 싸울 수 있어요. 이기면 도토리 ${PRIZE}개를 받아요.</li><li>이기면 한 단계 오르고 지면 한 단계 내려가요. 한 번도 안 한 주는 그대로 넘어가요.</li></ul>
  <div class="trip-foes">${[...FOES.slice(0, 4), BOSS].map(x => html`<figure key=${x.id}><img src=${foePic(x.id)} alt="" />${x.name}</figure>`)}</div><button class="btn primary big wide" onClick=${onDone}>알겠어요</button></section>`;

// ── 도감에서 기술 보기 ───────────────────────────────
export function SkillShow({ id }) {
  const box = useRef(null), canvas = useRef(null), foe = useRef(null), fx = useRef(null), [act, setAct] = useState(null);
  const quiet = () => fx.current?.clear();
  useEffect(() => quiet, []);
  const play = () => {
    quiet(); fx.current ??= new Fx(canvas.current, box.current); const im = new Image(); im.src = pic(id); fx.current.pics.set(id, im);
    const r = cast(fx.current, id, middle(box.current.querySelector('.skill-me'), box.current), middle(foe.current, box.current)), at = (fn, ms) => fx.current.after(ms, fn);
    setAct({ cut: r.wait > 0 }); const add = more => setAct(a => ({ ...a, ...more }));
    if (r.wait) at(() => add({ cut: false }), r.wait); if (MOVES[id]) { at(() => add({ away: true }), r.from); at(() => add({ away: false }), r.from + MOVES[id]); } at(() => { add({ hurt: true }); buzz(); }, r.hit); at(() => fx.current.whenClear(() => setAct(null)), r.end);
  };
  return html`<div class="skill-show" ref=${box}><img class="skill-me" src=${pic(id)} alt="" style=${act?.away ? 'opacity:0' : act ? 'z-index:7' : ''} /><div class="skill-foe" ref=${foe}><img class=${cx(act?.hurt && 'hurt')} src=${foePic('alarm')} alt="" /></div><canvas class="trip-fx" ref=${canvas} aria-hidden="true"></canvas>
    ${!act && html`<button class="btn small" onClick=${play}>기술 보기: ${skillOf(id).name}</button>`}${act && starOf(id) !== 5 && html`<${Tag} id=${id} />`}</div>${act?.cut && html`<${Cutin} id=${id} />`}`;
}
