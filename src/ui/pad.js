import { html, useEffect, useRef, useState } from '../../vendor/preact.js';
import { catalog, days, history } from '../data/store.js';
import { num, stepWeight } from '../lib/units.js';
import * as A from './actions.js';
import { buzz, date, pad } from './state.js';
import { Icon } from './icons.js';
import { cx } from './bits.js';

// 앱 안의 숫자판. 아이폰 키보드가 올라오고 내려가는 시간을 없애려고 직접 만들었다.
// 숫자는 손가락이 닿는 순간(pointerdown) 반응한다.
// 숫자판을 닫는 단추(ends)는 손을 뗀 뒤(click)에 반응한다. 닿자마자 닫으면 뒤따라오는 click이 밑에 있던 탭을 누른다.
function Key({ onTap, children, cls, label, ends }) {
  const act = () => { buzz(6); onTap(); };
  return html`<button type="button" class=${cx('key', cls)} aria-label=${label} onPointerDown=${ends ? undefined : e => { e.preventDefault(); act(); }} onClick=${e => { if (ends || e.detail === 0) act(); }}>${children}</button>`;
}

export function Pad() {
  const p = pad.value;
  const item = p && days.value[date.value]?.items.find(x => x.k === p.k), s = item?.sets[p.i];
  if (!p || !s) return null;
  const ex = catalog.value[item.ex];
  return p.kind === 'r' ? html`<${RepsPad} p=${p} s=${s} />` : html`<${NumberPad} key=${`${p.k}${p.i}${p.kind}`} p=${p} s=${s} ex=${ex} />`;
}

const close = () => { pad.value = null; };

// 횟수는 1부터 30까지 한 번에 고른다. 두 자리를 치는 것보다 빠르다.
function RepsPad({ p, s }) {
  const [more, setMore] = useState(false);
  if (more) return html`<${NumberPad} p=${p} s=${s} />`;
  return html`<div class="pad" role="dialog" aria-label="횟수 고르기">
    <div class="pad-head"><b>${p.i + 1}세트, 몇 회 했어요?</b><button class="btn small" onClick=${() => setMore(true)}>직접 치기</button><button class="icon-btn" aria-label="숫자판 닫기" onClick=${close}><${Icon} name="down" /></button></div>
    <div class="reps-grid">${Array.from({ length: 30 }, (_, n) => n + 1).map(n => html`<${Key} ends cls=${cx(s.r === n && 'on')} label=${`${n}회`} onTap=${() => { A.patchSet(p.k, p.i, { r: n }); close(); }}>${n}<//>`)}</div>
  </div>`;
}

const LABEL = { w: '무게', r: '횟수', m: '시간', km: '거리' };

function NumberPad({ p, s, ex }) {
  const read = () => (p.kind === 'w' ? s.w : p.kind === 'r' ? s.r : p.kind === 'm' ? (s.sec == null ? null : s.sec / 60) : s.km);
  const [text, setText] = useState(() => (read() == null ? '' : num(read())));
  const fresh = useRef(true); // 처음 누르는 숫자는 있던 값을 지우고 새로 쓴다
  const write = t => {
    setText(t);
    const v = t === '' || t === '.' ? null : Number(t);
    if (p.kind === 'w') A.setWeight(p.k, p.i, v ?? undefined);
    else if (p.kind === 'r') A.patchSet(p.k, p.i, { r: v ? Math.round(v) : null });
    else if (p.kind === 'm') A.patchSet(p.k, p.i, { sec: v == null ? null : Math.round(v * 60) });
    else A.patchSet(p.k, p.i, { km: v });
  };
  const type = c => {
    const base = fresh.current ? '' : text;
    fresh.current = false;
    if (c === '.' && (base.includes('.') || p.kind === 'r')) return;
    const next = (base === '0' && c !== '.' ? '' : base) + c;
    if (next.replace('.', '').length <= 5) write(next);
  };
  const back = () => { fresh.current = false; write(text.slice(0, -1)); };
  const nudge = dir => { fresh.current = true; const v = Number(text) || 0; write(num(p.kind === 'w' ? stepWeight(v, dir, ex?.step ?? 2.5, s.u) : Math.max(0, v + dir))); };
  useEffect(() => {
    const key = e => {
      if (/^[0-9.]$/.test(e.key)) type(e.key); else if (e.key === 'Backspace') back(); else if (e.key === 'Enter' || e.key === 'Escape') close(); else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });

  // 이 종목에서 최근에 쓴 무게들
  const recent = p.kind === 'w' ? [...new Set((history.value[ex.id] ?? []).slice(0, 6).flatMap(h => h.sets.map(x => x.w)).filter(w => typeof w === 'number'))].slice(0, 7).sort((a, b) => a - b) : [];
  const step = ex?.step ?? 2.5;
  return html`<div class="pad" role="dialog" aria-label=${`${LABEL[p.kind]} 입력`}>
    <div class="pad-head">
      <b>${p.i + 1}세트 ${LABEL[p.kind]}</b>
      ${p.kind === 'w' && html`<div class="unit" role="group" aria-label="단위">${['kg', 'lb'].map(u => html`<button class=${cx((s.u ?? 'kg') === u && 'on')} aria-pressed=${(s.u ?? 'kg') === u} onClick=${() => A.setUnit(p.k, p.i, u)}>${u}</button>`)}</div>`}
      <button class="icon-btn" aria-label="숫자판 닫기" onClick=${close}><${Icon} name="down" /></button>
    </div>
    ${recent.length > 0 && html`<div class="recent">${recent.map(w => html`<${Key} ends cls=${cx('pill', s.w === w && 'on')} onTap=${() => { fresh.current = true; write(num(w)); close(); }}>${num(w)}<//>`)}</div>`}
    <div class="num-grid">
      ${['1', '2', '3'].map(c => html`<${Key} onTap=${() => type(c)}>${c}<//>`)}<${Key} cls="side" label=${`${step} 늘리기`} onTap=${() => nudge(1)}>+${num(p.kind === 'w' ? step : 1)}<//>
      ${['4', '5', '6'].map(c => html`<${Key} onTap=${() => type(c)}>${c}<//>`)}<${Key} cls="side" label=${`${step} 줄이기`} onTap=${() => nudge(-1)}>-${num(p.kind === 'w' ? step : 1)}<//>
      ${['7', '8', '9'].map(c => html`<${Key} onTap=${() => type(c)}>${c}<//>`)}${p.kind === 'w' ? html`<${Key} ends cls="side" onTap=${() => { A.setWeight(p.k, p.i, null); close(); }}>맨몸<//>` : html`<${Key} cls="side" onTap=${() => write('')}>지움<//>`}
      <${Key} onTap=${() => type('.')} label="소수점">.<//><${Key} onTap=${() => type('0')}>0<//><${Key} onTap=${back} label="한 글자 지우기"><${Icon} name="back" /><//><${Key} ends cls="side ok" onTap=${() => { if (p.kind === 'w' && !s.r) pad.value = { ...p, kind: 'r' }; else close(); }}>확인<//>
    </div>
  </div>`;
}
