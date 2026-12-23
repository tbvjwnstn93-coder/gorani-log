import { html, useRef, useState } from '../../vendor/preact.js';
import { applyMany, catalog, conflicts, days, flush, resolveConflict, history, progress, routines, saved, settings, saveSettings, status } from '../data/store.js';
import { setText } from '../lib/share-text.js';
import { makeBackup, mergePlan, readBundle } from '../lib/bundle.js';
import { shortDate, longDate, todayKey } from '../lib/dates.js';
import { MUSCLES, toneOf } from '../lib/muscles.js';
import { food, readGame } from '../lib/gacha.js';
import { filterExercises, rankExercises } from '../lib/search.js';
import { newKey } from '../lib/workout.js';
import { closeAll, closeSheet, demo, openSheet, say, tab, user } from './state.js';
import { Icon } from './icons.js';
import { Chip, ChipRow, Field, Select, Sheet, Sticker, SureButton, Toggle, cx } from './bits.js';
import { mailLine, whoAmI } from './login.js';
import { friendSub } from './friend.js';
import { VERSION } from '../version.js';

export function MoreTab({ onSignOut }) {
  const s = settings.value, p = progress.value, st = status.value, n = Object.keys(catalog.value).length;
  const Row = ({ icon, title, sub, onClick }) => html`<button class="menu-row tall" onClick=${onClick}><${Icon} name=${icon} /><span><b>${title}</b>${sub && html`<small>${sub}</small>`}</span><${Icon} name="right" size=${20} /></button>`;
  return html`<div class="more">
    <h1 class="page-title">더보기</h1>
    ${Object.entries(conflicts.value).map(([date, remote]) => html`<${Conflict} key=${date} date=${date} remote=${remote} />`)}
    <section class="group"><h2>기록</h2>
      <${Row} icon="upload" title="기록 가져오기" sub="트레이닝 버디나 이 앱의 백업 파일" onClick=${() => openSheet('import')} />
      <${Row} icon="download" title="백업 파일 받기" sub=${`운동 ${p.workouts}일, 종목 ${n}개`} onClick=${() => backup()} />
    </section>
    <section class="group"><h2>운동</h2>
      <${Row} icon="list" title="내 종목" sub="이름, 부위, 중량 기준 고치기" onClick=${() => openSheet('catalog')} />
      <${Row} icon="pin" title="헬스장" sub=${s.gyms.filter(g => !g.off).map(g => g.short || g.name).join(', ') || '아직 없어요'} onClick=${() => openSheet('gyms')} />
      <${Row} icon="chart" title="주간 목표 세트" sub=${s.goals.map(g => g.label).join(', ') || '정하지 않아도 돼요'} onClick=${() => openSheet('goals')} />
      <div class="menu-row tall"><${Icon} name="history" /><span><b>기본 쉬는 시간</b><small>종목마다 따로 정할 수도 있어요</small></span><${Select} label="기본 쉬는 시간" value=${String(s.rest)} options=${[['0', '타이머 끄기'], ['60', '1분'], ['90', '1분 30초'], ['120', '2분'], ['150', '2분 30초'], ['180', '3분'], ['240', '4분']]} onChange=${v => saveSettings({ rest: Number(v ?? 0) })} /></div>
      <div class="menu-row tall"><${Icon} name="calendar" /><span><b>한 주의 시작</b></span><${Select} label="한 주의 시작" value=${String(s.weekStart)} options=${[['0', '일요일'], ['1', '월요일']]} onChange=${v => saveSettings({ weekStart: Number(v ?? 0) })} /></div>
      <${Toggle} label="쉬는 시간 끝나면 소리" help="아이폰은 무음 모드에서 소리가 안 나요" checked=${s.sound} onChange=${v => saveSettings({ sound: v })} />
      <${Toggle} label="쉬는 동안 화면 켜 두기" help="화면이 꺼지면 소리도 못 내서, 켜 두는 게 좋아요" checked=${s.awake} onChange=${v => saveSettings({ awake: v })} />
    </section>
    ${!demo.value && html`<section class="group"><h2>친구</h2><${Row} icon="swap" title="친구와 잇기" sub=${friendSub()} onClick=${() => openSheet('friend')} /></section>`}
    <section class="group"><h2>계정</h2>
      <p class="account">${demo.value ? '로그인 없이 둘러보는 중이에요. 기록은 이 기기에만 남아요.' : html`<b>${whoAmI(user.value)}</b>${mailLine(user.value) && html`<br /><small>${mailLine(user.value)}</small>`}`}</p>
      ${!demo.value && html`<p class="quiet">${st.cacheError ? '기기 저장 실패' : st.writeError || st.error ? '서버 연결 또는 저장에 문제가 있어요.' : !st.online ? '지금은 서버와 끊겨 있어요. 연결되면 다시 보낼게요.' : st.unsynced || st.pending || st.queued || !st.ready ? '서버 저장을 아직 확인하지 못했어요.' : '모든 기록이 서버에 저장돼 있어요.'}</p>`}
      ${(st.writeError || st.cacheError) && html`<button class="btn small" onClick=${flush}>저장 다시 시도</button>`}
      ${!demo.value && user.value?.ways?.length > 0 && !user.value.ways.includes('password') && html`<${Row} icon="pencil" title="비밀번호 만들기" sub="Google 창이 안 열려도 메일로 들어올 수 있어요" onClick=${() => openSheet('password')} />`}
      <${SureButton} cls="btn ghost" ask=${demo.value ? '한 번 더 누르면 나가요' : '한 번 더 누르면 로그아웃해요'} onSure=${onSignOut}>${demo.value ? '둘러보기 끝내기' : '로그아웃'}<//>
    </section>
    <p class="quiet ver">버전 ${VERSION}</p>
  </div>`;
}

// 세트에는 고유 번호가 없어 위치만으로 합치면 다른 세트를 덮어쓸 수 있다.
function Conflict({ date, remote }) {
  const mine = days.value[date];
  const version = (day, label, local) => html`<details class="note-box">
    <summary>${label} / ${day ? `${day.items.length}종목` : '삭제'}</summary>
    ${day && html`<p>${settings.value.gyms.find(g => g.id === day.gym)?.name ?? day.gym} ${day.memo}</p>
      ${day.protein?.length > 0 && html`<p>단백질 ${day.protein.map(f => food(f).name).join(', ')}</p>`}
      ${day.items.map(it => html`<p><b>${catalog.value[it.ex]?.name ?? it.ex}</b> ${it.memo}<br />
        ${it.sets.map(s => html`<span>${!s.ok && '미완료 / '}${s.sec != null || s.km != null ? `${s.sec ?? 0}초 / ${s.km ?? 0}km` : s.w === undefined ? `무게 미입력 / ${s.r ?? 0}회` : setText(s)}<br /></span>`)}</p>`)}
      <button class="btn small" onClick=${() => backup({ [date]: day }, date + (local ? '-local' : '-server'))}>이 기록 백업</button>`}
    <${SureButton} key=${JSON.stringify([mine, remote])} ask="한 번 더 누르면 이쪽만 남겨요" onSure=${() => resolveConflict(date, local)}>${day ? label + ' 기록 사용' : label + '의 삭제 적용'}<//>
  </details>`;
  return html`<section class="group"><h2>${date} 기록 비교</h2>
    <p class="quiet">한쪽을 선택하면 그날은 선택한 내용만 남아요. 둘 다 필요하면 먼저 각각 백업해 주세요.</p>
    ${version(mine, '이 기기', true)}${version(remote, '서버', false)}
  </section>`;
}

async function backup(records = days.value, label = todayKey()) {
  const data = makeBackup({ days: records, catalog: catalog.value, routines: routines.value, settings: saved.value });
  const file = new File([JSON.stringify(data)], `gorani-log-${demo.value ? 'demo-' : ''}${label}.json`, { type: 'application/json' });
  try {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  say('백업 파일을 받았어요');
}

// ── 가져오기 ─────────────────────────────────────

export function ImportSheet() {
  const [state, setState] = useState({ step: 'pick' }), [over, setOver] = useState(false), input = useRef(null);
  const read = async file => {
    if (!file) return;
    setOver(false);
    setState({ step: 'busy' });
    await new Promise(r => setTimeout(r, 60)); // '읽는 중'을 먼저 그린다
    try { setState({ step: 'check', bundle: readBundle(JSON.parse(await file.text()), { demo: demo.value }) }); }
    catch (e) { setState({ step: 'pick', error: e instanceof SyntaxError ? '파일이 깨졌거나 JSON 파일이 아니에요.' : e.message }); }
  };
  const currentPlan = () => mergePlan({ days: days.value, catalog: catalog.value, routines: routines.value, settings: saved.value },
    state.bundle, { overwrite: over, settingsReady: status.value.meta });
  const run = () => {
    const plan = currentPlan(); // 미리 보는 사이에 다른 기기의 뽑기가 도착할 수 있다.
    if (plan.error) return;
    applyMany(plan);
    setState({ step: 'done', bundle: state.bundle, count: Object.keys(plan.days).length });
  };
  if (state.step === 'busy') return html`<${Sheet} title="기록 가져오기"><div class="none"><${Sticker} name="graze" size=${150} /><p>파일을 읽는 중이에요</p></div><//>`;
  if (state.step === 'done') return html`<${Sheet} title="다 가져왔어요" foot=${html`<button class="btn primary wide" onClick=${() => { closeAll(); tab.value = 'field'; }}>고라니 보러 가기</button>`}><div class="none"><${Sticker} name="cheer" size=${160} /><p>${state.count ? html`<b>${state.count}일</b>의 기록이 들어왔어요.` : '새로 들어온 날은 없어요.'}<br />그동안 운동한 만큼 고라니도 자랐어요.</p></div><//>`;
  if (state.step === 'check') {
    const plan = currentPlan();
    if (plan.error) return html`<${Sheet} title="기록 가져오기">
      <p class="note-box bad" role="alert">${plan.error}</p>
      ${over && html`<button class="btn" onClick=${() => setOver(false)}>덮어쓰기 끄기</button>`}
      <button class="btn ghost" onClick=${() => setState({ step: 'pick' })}>다른 파일 고르기</button>
    <//>`;
    const { report: r } = state.bundle, add = Object.keys(plan.days).length;
    const pulls = readGame({ ...saved.value, ...plan.settings }).pulls.length - readGame(saved.value).pulls.length;
    const hasChanges = add || Object.keys(plan.catalog).length || Object.keys(plan.routines).length || Object.keys(plan.settings).length;
    return html`<${Sheet} title="이 기록을 가져올까요?" foot=${html`<button class="btn primary wide" disabled=${!hasChanges} onClick=${run}>${add ? `${add}일 ` : ''}가져오기</button>`}>
      <dl class="facts"><div><dt>파일</dt><dd>${state.bundle.from === 'buddy' ? '트레이닝 버디 백업' : state.bundle.demo ? '둘러보기용 백업' : '이 앱의 백업'}</dd></div><div><dt>기간</dt><dd>${r.from ? `${longDate(r.from)} ~ ${longDate(r.to)}` : '없음'}</dd></div><div><dt>운동한 날</dt><dd>${r.days}일</dd></div><div><dt>세트</dt><dd>${r.sets.toLocaleString()}세트</dd></div><div><dt>새 종목</dt><dd>${Object.keys(plan.catalog).length}개</dd></div>${pulls > 0 && html`<div><dt>뽑은 라니</dt><dd>${pulls}마리</dd></div>`}</dl>
      ${plan.skipped.length > 0 && html`<p class="note-box">이미 기록이 있는 날 ${plan.skipped.length}일은 건너뛰어요. (${plan.skipped.slice(0, 5).map(shortDate).join(', ')}${plan.skipped.length > 5 ? ' 등' : ''})</p>`}
      ${plan.keptProtein.length > 0 && html`<p class="note-box">${plan.keptProtein.length}일은 이미 적은 단백질을 그대로 두고 나머지 기록만 가져와요. (${plan.keptProtein.slice(0, 5).map(shortDate).join(', ')}${plan.keptProtein.length > 5 ? ' 등' : ''})</p>`}
      ${(plan.skipped.length > 0 || plan.keptProtein.length > 0 || over) && html`<${Toggle} label="있던 기록을 파일로 덮어쓰기" help="백업으로 되돌릴 때만 켜세요" checked=${over} onChange=${setOver} />`}
      <button class="btn ghost" onClick=${() => setState({ step: 'pick' })}>다른 파일 고르기</button>
    <//>`;
  }
  return html`<${Sheet} title="기록 가져오기" sub="트레이닝 버디에서는 운동 기록만, 이 앱의 백업에서는 단백질과 뽑기 기록, 설정도 가져와요.">
    <input ref=${input} type="file" accept=".json,application/json" class="hidden" aria-label="기록 파일" onChange=${e => read(e.currentTarget.files?.[0])} />
    ${state.error && html`<p class="note-box bad" role="alert">${state.error}</p>`}
    <button class="btn primary wide" onClick=${() => input.current?.click()}><${Icon} name="upload" /> 파일 고르기</button>
    <details class="note-box"><summary>트레이닝 버디에서 파일 받는 법</summary><ol class="how"><li>트레이닝 버디의 <b>더보기</b>에서 <b>상담용 요약 내보내기</b>를 눌러요.</li><li>맨 아래 <b>전체 수치 백업</b>을 누르면 파일이 저장돼요.</li><li>여기로 돌아와 그 파일을 골라요.</li></ol></details>
    <p class="quiet">이미 기록이 있는 날은 건드리지 않아요. 여러 번 가져와도 겹치지 않아요.</p>
  <//>`;
}

// ── 주간 목표 ─────────────────────────────────────

export function GoalsSheet() {
  const [goals, setGoals] = useState(settings.value.goals);
  const put = (i, patch) => setGoals(goals.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const all = MUSCLES.filter(m => m.id !== '유산소').flatMap(m => m.subs.map(s => [s, m.tone]));
  const starter = () => setGoals([['가슴', '가슴'], ['등', '등'], ['어깨', '어깨'], ['하체', '하체', '둔근'], ['팔', '이두', '삼두']].map(([label, ...ms]) => ({ id: newKey(), label, subs: ms.flatMap(m => MUSCLES.find(x => x.id === m).subs), min: 8, max: 16 })));
  return html`<${Sheet} full title="주간 목표 세트" sub="정해 두면 이번 주에 얼마나 채웠는지 고라니 탭에서 보여 줘요." foot=${html`<button class="btn primary wide" onClick=${() => { saveSettings({ goals: goals.filter(g => g.subs.length && g.label.trim()) }); say('저장했어요'); closeSheet(); }}>저장하기</button>`}>
    ${goals.map((g, i) => html`<section class="goal-edit" key=${g.id}>
      <div class="row"><input class="grow" aria-label="목표 이름" value=${g.label} maxlength="20" onInput=${e => put(i, { label: e.currentTarget.value })} /><button class="icon-btn" aria-label=${`${g.label} 목표 지우기`} onClick=${() => setGoals(goals.filter((_, j) => j !== i))}><${Icon} name="trash" size=${20} /></button></div>
      <div class="wrap">${all.map(([s, tone]) => html`<${Chip} tone=${tone} on=${g.subs.includes(s)} onClick=${() => put(i, { subs: g.subs.includes(s) ? g.subs.filter(x => x !== s) : [...g.subs, s] })}>${s}<//>`)}</div>
      <div class="two"><${Field} label="최소 세트"><input type="number" inputmode="numeric" min="0" max="60" value=${g.min} onInput=${e => put(i, { min: Math.max(0, Number(e.currentTarget.value) || 0) })} /><//><${Field} label="최대 세트"><input type="number" inputmode="numeric" min="1" max="60" value=${g.max} onInput=${e => put(i, { max: Math.max(1, Number(e.currentTarget.value) || 1) })} /><//></div>
    </section>`)}
    ${!goals.length && html`<div class="none"><${Sticker} name="think" size=${120} /><p>부위마다 한 주에 몇 세트 할지 정해요.<br />안 정해도 기록에는 상관없어요.</p></div><button class="btn wide" onClick=${starter}>다섯 부위, 8~16세트로 채우기</button>`}
    <button class="btn wide" onClick=${() => setGoals([...goals, { id: newKey(), label: '새 목표', subs: [], min: 8, max: 16 }])}><${Icon} name="plus" /> 목표 추가</button>
  <//>`;
}

// ── 헬스장 관리 ───────────────────────────────────

export function GymsSheet() {
  const [name, setName] = useState('');
  const put = (id, patch) => saveSettings({ gyms: settings.value.gyms.map(g => (g.id === id ? { ...g, ...patch } : g)) });
  return html`<${Sheet} full title="헬스장" sub="안 다니게 된 곳은 숨기면 돼요. 지난 기록은 그대로 남아요.">
    <ul class="cards">${settings.value.gyms.map(g => html`<li key=${g.id} class=${cx('gym-edit', g.off && 'off')}><div class="two"><${Field} label="이름"><input value=${g.name} maxlength="30" onChange=${e => e.currentTarget.value.trim() && put(g.id, { name: e.currentTarget.value.trim() })} /><//><${Field} label="짧은 이름"><input value=${g.short ?? ''} maxlength="10" placeholder=${g.name.slice(0, 6)} onChange=${e => put(g.id, { short: e.currentTarget.value.trim() })} /><//></div><button class="btn small" onClick=${() => put(g.id, { off: g.off ? 0 : 1 })}>${g.off ? '다시 보이기' : '숨기기'}</button></li>`)}</ul>
    <form class="row" onSubmit=${e => { e.preventDefault(); if (!name.trim()) return; saveSettings({ gyms: [...settings.value.gyms, { id: `g_${newKey()}`, name: name.trim() }] }); setName(''); }}><input class="grow" aria-label="새 헬스장 이름" placeholder="새 헬스장 이름" value=${name} maxlength="30" onInput=${e => setName(e.currentTarget.value)} /><button class="btn" disabled=${!name.trim()}>추가</button></form>
  <//>`;
}

// ── 내 종목 ──────────────────────────────────────

export function CatalogSheet() {
  const [q, setQ] = useState(''), [m, setM] = useState(null), [hidden, setHidden] = useState(false), [limit, setLimit] = useState(60);
  const pool = Object.values(catalog.value).filter(ex => !!ex.off === hidden).map(ex => (hidden ? { ...ex, off: 0 } : ex));
  const list = rankExercises(filterExercises(pool, { query: q, m }), history.value, null);
  return html`<${Sheet} full title="내 종목" sub=${`${pool.length}개`}>
    <div class="find"><div class="search"><${Icon} name="search" size=${20} /><input type="search" aria-label="종목 검색" placeholder="이름, 브랜드로 찾기" value=${q} onInput=${e => setQ(e.currentTarget.value)} /></div>
    <${ChipRow} label="부위"><${Chip} on=${hidden} onClick=${() => setHidden(!hidden)}>숨긴 종목<//>${MUSCLES.map(x => html`<${Chip} tone=${x.tone} on=${m === x.id} onClick=${() => setM(m === x.id ? null : x.id)}>${x.id}<//>`)}<//></div>
    <ul class="ex-list">${list.slice(0, limit).map(ex => html`<li class="ex-row" key=${ex.id} data-tone=${toneOf(ex.m)}><button class="ex-pick" onClick=${() => openSheet('exercise', { id: ex.id })}><i class="dot big"></i><span><b>${ex.name}</b><small>${ex.s ?? ex.m}, ${(history.value[ex.id] ?? []).length}번 기록</small></span><${Icon} name="right" size=${20} /></button></li>`)}</ul>
    ${list.length > limit && html`<button class="btn wide" onClick=${() => setLimit(limit + 100)}>더 보기</button>`}
    ${!hidden && html`<button class="btn wide" onClick=${() => openSheet('exercise', { draft: { name: q } })}><${Icon} name="plus" /> 새 종목 만들기</button>`}
  <//>`;
}
