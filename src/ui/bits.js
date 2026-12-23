import { html, useEffect, useRef, useState } from '../../vendor/preact.js';
import { Icon } from './icons.js';
import { closeSheet } from './state.js';

export const cx = (...xs) => xs.filter(Boolean).join(' ');

// 아래에서 올라오는 창. full이면 화면을 거의 다 쓴다.
export function Sheet({ title, children, full, onClose = () => closeSheet(), foot, sub }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus({ preventScroll: true });
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); before?.focus?.({ preventScroll: true }); };
  }, []);
  return html`<div class="scrim" onClick=${e => { if (e.target === e.currentTarget) onClose(); }}>
    <div class=${cx('sheet', full && 'full')} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${box}>
      <header class="sheet-head"><div><h2>${title}</h2>${sub && html`<p>${sub}</p>`}</div><button class="icon-btn" aria-label="닫기" onClick=${onClose}><${Icon} name="close" /></button></header>
      <div class="sheet-body">${children}</div>
      ${foot && html`<footer class="sheet-foot">${foot}</footer>`}
    </div>
  </div>`;
}

export function Chip({ on, onClick, children, tone, count, label }) {
  return html`<button type="button" class=${cx('chip', on && 'on')} data-tone=${tone} aria-pressed=${!!on} aria-label=${label} onClick=${onClick}>${tone && html`<i class="dot"></i>`}${children}${count != null && html`<small>${count}</small>`}</button>`;
}

export function ChipRow({ children, label }) {
  return html`<div class="chip-row" role="group" aria-label=${label}>${children}</div>`;
}

// 누르고 있으면 계속 움직이는 버튼. 손가락이 닿는 순간 반응한다.
export function HoldButton({ onStep, children, label, cls, disabled }) {
  const t = useRef(null), fn = useRef(onStep);
  fn.current = onStep;
  const stop = () => { clearTimeout(t.current); clearInterval(t.current); t.current = null; };
  useEffect(() => stop, []);
  return html`<button type="button" class=${cls} aria-label=${label} disabled=${disabled}
    onPointerDown=${e => { if (e.button > 0) return; fn.current(); stop(); t.current = setTimeout(() => { t.current = setInterval(() => fn.current(), 85); }, 380); }}
    onPointerUp=${stop} onPointerLeave=${stop} onPointerCancel=${stop} onContextMenu=${e => e.preventDefault()}
    onClick=${e => { if (e.detail === 0) fn.current(); }}>${children}</button>`;
}

export function Toggle({ checked, onChange, label, help }) {
  return html`<label class="toggle"><span><b>${label}</b>${help && html`<small>${help}</small>`}</span><input type="checkbox" role="switch" checked=${checked} onChange=${e => onChange(e.currentTarget.checked)} /><i></i></label>`;
}

export function Field({ label, help, children }) {
  return html`<label class="field"><span>${label}</span>${children}${help && html`<small>${help}</small>`}</label>`;
}

export function Select({ value, options, onChange, label }) {
  return html`<div class="select"><select aria-label=${label} value=${value ?? ''} onChange=${e => onChange(e.currentTarget.value || null)}>${options.map(([v, t]) => html`<option value=${v ?? ''} selected=${(v ?? '') === (value ?? '')}>${t}</option>`)}</select><${Icon} name="down" size=${20} /></div>`;
}

// 한 번 더 물어보는 버튼. 처음 누르면 말이 바뀌고, 3초 안에 다시 눌러야 실행된다.
export function SureButton({ onSure, children, ask = '한 번 더 누르면 지워요', cls = 'btn ghost danger' }) {
  const [armed, arm] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => arm(false), 3000); return () => clearTimeout(t); }, [armed]);
  return html`<button type="button" class=${cx(cls, armed && 'armed')} onClick=${() => (armed ? onSure() : arm(true))}>${armed ? ask : children}</button>`;
}

// 고라니 그림. 3D 모형에서 찍어 낸 스티커를 쓴다.
export function Sticker({ name, size = 120, alt = '' }) {
  return html`<img class="sticker" src=${`assets/stickers/${name}.webp`} width=${size} height=${size} alt=${alt} draggable=${false} decoding="async" />`;
}
