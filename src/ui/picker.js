import { html, useMemo, useRef, useState } from '../../vendor/preact.js';
import { catalog, days, history, settings } from '../data/store.js';
import { agoText } from '../lib/dates.js';
import { DEFAULTS } from '../lib/defaults.js';
import { MUSCLES, toneOf, TYPES, typeLabel, BASES } from '../lib/muscles.js';
import { BRANDS, brandLabel } from '../lib/brands.js';
import { facets, filterExercises, rankExercises, sameName } from '../lib/search.js';
import { classify } from '../lib/classify.js';
import { muscle } from '../lib/muscles.js';
import { num } from '../lib/units.js';
import { newKey } from '../lib/workout.js';
import { saveExercises } from '../data/store.js';
import * as A from './actions.js';
import { closeSheet, date, openSheet, say, today } from './state.js';
import { Icon } from './icons.js';
import { Chip, ChipRow, Field, Select, Sheet, Sticker, cx } from './bits.js';

// 부위를 고른 상태는 앱을 켜 둔 동안 기억한다. 같은 부위 종목을 이어서 고르는 일이 많기 때문이다.
const kept = { m: null, brand: null, type: null, here: false };

export function PickerSheet({ swap = null }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState({ ...kept });
  const [added, setAdded] = useState([]);
  const gymId = days.value[date.value]?.gym ?? null, gym = settings.value.gyms.find(g => g.id === gymId);
  const set = patch => { const next = { ...f, ...patch }; setF(next); Object.assign(kept, next); };

  const all = useMemo(() => {
    const mine = Object.values(catalog.value).filter(ex => !ex.off);
    return [...mine, ...DEFAULTS.filter(d => !catalog.value[d.id] && !mine.some(ex => sameName(ex.name, d.name)))];
  }, [catalog.value]);
  const filters = { query: q, m: f.m, brand: f.brand, type: f.type, gym: f.here ? gymId : null };
  const list = useMemo(() => rankExercises(filterExercises(all, filters), history.value, gymId), [all, q, f, gymId, history.value]);
  const facet = useMemo(() => facets(all, filters), [all, q, f, gymId]);
  const here = new Set((days.value[date.value]?.items ?? []).map(it => it.ex));
  const [limit, setLimit] = useState(60);
  const box = useRef(null);

  const pick = (ex, stay) => {
    if (swap) { A.swapExercise(swap, ex); closeSheet(2); return; }
    const [k] = A.addExercises([ex], { stay });
    if (stay) { setAdded([...added, ex.id]); say(`${ex.name}, 넣었어요`, { ms: 1400 }); return; }
    closeSheet();
    setTimeout(() => document.getElementById(`ex-${k}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  };
  const make = () => openSheet('exercise', { draft: { name: q.trim(), ...(f.m ? { m: f.m } : {}), ...(f.brand ? { brand: f.brand } : {}), ...(f.type ? { type: f.type } : {}) }, add: !swap, swap });
  const dirty = q || f.m || f.brand || f.type || f.here;

  return html`<${Sheet} full title=${swap ? '어떤 종목으로 바꿀까요?' : '종목 고르기'} foot=${added.length ? html`<button class="btn primary wide" onClick=${() => closeSheet()}>${added.length}종목 넣고 닫기</button>` : null}>
    <div class="find" ref=${box}>
      <div class="search"><${Icon} name="search" size=${20} /><input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck=${false} placeholder="가슴 해머, 로우, ㅅㄹㄹ" aria-label="종목 검색" value=${q} onInput=${e => { setQ(e.currentTarget.value); setLimit(60); }} />${q && html`<button class="icon-btn" aria-label="검색어 지우기" onClick=${() => setQ('')}><${Icon} name="close" size=${18} /></button>`}</div>
      <${ChipRow} label="부위">${MUSCLES.map(m => html`<${Chip} key=${m.id} tone=${m.tone} on=${f.m === m.id} onClick=${() => set({ m: f.m === m.id ? null : m.id, brand: null })}>${m.id}<//>`)}<//>
      ${facet.brand.length > 0 && html`<${ChipRow} label="기구 브랜드">${facet.brand.map(b => html`<${Chip} key=${b.id} on=${f.brand === b.id} count=${b.count} onClick=${() => set({ brand: f.brand === b.id ? null : b.id })}>${brandLabel(b.id)}<//>`)}<//>`}
      <${ChipRow} label="기구 종류">
        ${gym && html`<${Chip} on=${f.here} onClick=${() => set({ here: !f.here })}><${Icon} name="pin" size=${15} /> ${gym.short || gym.name}<//>`}
        ${TYPES.filter(t => facet.type.some(x => x.id === t.id)).map(t => html`<${Chip} key=${t.id} on=${f.type === t.id} count=${facet.type.find(x => x.id === t.id).count} onClick=${() => set({ type: f.type === t.id ? null : t.id })}>${t.label}<//>`)}
      <//>
    </div>
    <div class="find-info"><span>${list.length}종목</span>${dirty && html`<button class="link" onClick=${() => { setQ(''); set({ m: null, brand: null, type: null, here: false }); }}>조건 지우기</button>`}</div>
    <ul class="ex-list">
      ${list.slice(0, limit).map(ex => html`<${Row} key=${ex.id} ex=${ex} inDay=${here.has(ex.id)} onPick=${() => pick(ex, false)} onStay=${swap ? null : () => pick(ex, true)} />`)}
      ${list.length > limit && html`<li><button class="btn wide" onClick=${() => setLimit(limit + 80)}>${list.length - limit}종목 더 보기</button></li>`}
    </ul>
    ${!list.length && html`<div class="none"><${Sticker} name="think" size=${104} /><p>${q ? html`<b>${q}</b>, 아직 없는 종목이에요.` : '이 조건에 맞는 종목이 없어요.'}</p></div>`}
    <button class="btn wide" onClick=${make}><${Icon} name="plus" /> ${q.trim() ? `'${q.trim()}' 새 종목으로 만들기` : '새 종목 만들기'}</button>
  <//>`;
}

function Row({ ex, inDay, onPick, onStay }) {
  const h = history.value[ex.id], top = h?.[0]?.sets.reduce((a, s) => ((s.w ?? 0) > (a?.w ?? -1) ? s : a), null);
  return html`<li class=${cx('ex-row', inDay && 'has')} data-tone=${toneOf(ex.m)}>
    <button class="ex-pick" onClick=${onPick}>
      <i class="dot big"></i>
      <span><b>${ex.name}</b><small>${[ex.s ?? ex.m, brandLabel(ex.brand), typeLabel(ex.type)].filter(Boolean).join(', ')}</small></span>
      ${h ? html`<em>${agoText(h[0].date, today.value)}${top?.r ? html`<small>${top.w == null ? '맨몸' : num(top.w)}×${top.r}</small>` : ''}</em>` : ''}
    </button>
    ${onStay && html`<button class="icon-btn add" aria-label=${`${ex.name} 넣고 계속 고르기`} onClick=${onStay}><${Icon} name=${inDay ? 'check' : 'plus'} /></button>`}
  </li>`;
}

// ── 종목 만들기 / 고치기 ───────────────────────────

const RESTS = [[null, '기본값 쓰기'], [45, '45초'], [60, '1분'], [90, '1분 30초'], [120, '2분'], [150, '2분 30초'], [180, '3분'], [240, '4분'], [300, '5분']];

export function ExerciseSheet({ id, draft = {}, add, swap }) {
  const old = id ? catalog.value[id] : null;
  const [ex, setEx] = useState(() => old ?? { name: '', ...classify(draft.name || '', { muscleHint: draft.m }), step: 5, ...draft });
  const [touched, setTouched] = useState({ ...Object.fromEntries(Object.keys(draft).map(k => [k, 1])), name: 0 });
  const put = (k, v) => { setTouched({ ...touched, [k]: 1 }); setEx({ ...ex, [k]: v, ...(k === 'm' ? { s: muscle(v).subs[0] } : {}) }); };
  // 새 종목은 이름을 치는 동안 부위와 브랜드를 알아서 채운다. 직접 고른 칸은 건드리지 않는다.
  const rename = name => {
    if (old) { setEx({ ...ex, name }); return; }
    const g = classify(name, { muscleHint: touched.m ? ex.m : null });
    const auto = Object.fromEntries(Object.entries({ ...g, step: g.type === 'dumbbell' ? 2 : g.type === 'pin' || g.type === 'cable' ? 5 : 5 }).filter(([k]) => !touched[k]));
    setEx({ ...ex, ...auto, name });
  };
  const twin = Object.values(catalog.value).find(x => x.id !== id && !x.off && ex.name.trim() && sameName(x.name, ex.name));
  const save = () => {
    const name = ex.name.trim();
    if (!name) return;
    const { base, ...clean } = ex;
    const next = { gyms: [], ...clean, name, id: id ?? `x_${newKey()}` };
    if (next.type === 'cardio') next.mode = 'time'; else delete next.mode;
    saveExercises([next]);
    if (swap) { A.swapExercise(swap, next); closeSheet(3); } else if (add) { A.addExercises([next]); closeSheet(2); } else { say('저장했어요'); closeSheet(); }
  };
  return html`<${Sheet} full title=${old ? '종목 정보' : '새 종목'} foot=${html`<button class="btn primary wide" disabled=${!ex.name.trim()} onClick=${save}>${old ? '저장하기' : add ? '만들어서 넣기' : '만들기'}</button>`}>
    <div class="form">
      <${Field} label="이름" help=${twin ? '같은 이름의 종목이 이미 있어요.' : old ? null : '기구 이름을 그대로 적으면 부위와 브랜드가 채워져요.'}><input value=${ex.name} maxlength="80" placeholder="예: 해머 인클라인 프레스" onInput=${e => rename(e.currentTarget.value)} /><//>
      <div class="field"><span>부위</span><div class="wrap">${MUSCLES.map(m => html`<${Chip} tone=${m.tone} on=${ex.m === m.id} onClick=${() => put('m', m.id)}>${m.id}<//>`)}</div></div>
      ${muscle(ex.m).subs.length > 1 && html`<div class="field"><span>세부 부위</span><div class="wrap">${muscle(ex.m).subs.map(s => html`<${Chip} on=${ex.s === s} onClick=${() => put('s', s)}>${s}<//>`)}</div></div>`}
      <div class="field"><span>기구 종류</span><div class="wrap">${TYPES.map(t => html`<${Chip} on=${ex.type === t.id} onClick=${() => put('type', t.id)}>${t.label}<//>`)}</div></div>
      <${Field} label="브랜드"><${Select} label="브랜드" value=${ex.brand} options=${[[null, '없음'], ...BRANDS.map(b => [b.id, b.label])]} onChange=${v => put('brand', v)} /><//>
      ${ex.type !== 'cardio' && html`
        <div class="field"><span>적는 무게가 뜻하는 것</span><div class="wrap">${BASES.map(b => html`<${Chip} on=${ex.basis === b.id} onClick=${() => put('basis', ex.basis === b.id ? null : b.id)}>${b.label}<//>`)}</div><small>기구마다 기준을 정해 두면 숫자를 헷갈리지 않아요. 원판 합계나 바 포함으로 두면 한쪽에 끼울 원판도 보여 줘요.</small></div>
        <div class="two">
          <${Field} label="단위"><${Select} label="단위" value=${ex.unit} options=${[['kg', 'kg'], ['lb', 'lb (파운드)']]} onChange=${v => put('unit', v)} /><//>
          <${Field} label="+ 버튼 한 번에"><${Select} label="무게 단위" value=${String(ex.step ?? 2.5)} options=${[1, 1.25, 2, 2.5, 5, 10, 20].map(v => [String(v), `${v}`])} onChange=${v => put('step', Number(v))} /><//>
        </div>
        <${Field} label="쉬는 시간"><${Select} label="쉬는 시간" value=${ex.rest == null ? '' : String(ex.rest)} options=${RESTS.map(([v, t]) => [v == null ? null : String(v), t])} onChange=${v => put('rest', v == null ? null : Number(v))} /><//>`}
      ${settings.value.gyms.length > 0 && html`<div class="field"><span>있는 헬스장</span><div class="wrap">${settings.value.gyms.map(g => html`<${Chip} on=${(ex.gyms ?? []).includes(g.id)} onClick=${() => put('gyms', (ex.gyms ?? []).includes(g.id) ? ex.gyms.filter(x => x !== g.id) : [...(ex.gyms ?? []), g.id])}>${g.short || g.name}<//>`)}</div></div>`}
      ${old && html`<button class="btn ghost" onClick=${() => openSheet('merge', { id })}><${Icon} name="merge" size=${20} /> 다른 종목과 합치기</button>
        <button class="btn ghost danger" onClick=${() => { saveExercises([{ ...old, off: old.off ? 0 : 1 }]); say(old.off ? '다시 보이게 했어요' : '목록에서 숨겼어요. 지난 기록은 그대로 있어요.'); closeSheet(); }}>${old.off ? '목록에 다시 보이기' : '목록에서 숨기기'}</button>`}
    </div>
  <//>`;
}
