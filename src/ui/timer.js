import { html, signal, useEffect } from '../../vendor/preact.js';
import { clock } from '../lib/dates.js';
import { catalog, saveExercises, settings } from '../data/store.js';
import { buzz, say } from './state.js';
import { Icon } from './icons.js';
import { cx } from './bits.js';

// 쉬는 시간 = 고라니가 풀 뜯는 시간. 끝나는 시각을 기억해서, 앱이 잠깐 멈춰도 시간이 틀어지지 않는다.
export const rest = signal(null);       // { end, total, from, exId }
export const now = signal(Date.now());
let ticking = null, rang = false, lock = null, audio = null;

export function startRest(sec, ex) {
  if (!sec) return;
  const t = Date.now();
  rest.value = { end: t + sec * 1000, total: sec, from: t, exId: ex?.id ?? null };
  rang = false; now.value = t;
  wakeAudio(); keepAwake();
  clearInterval(ticking);
  ticking = setInterval(tick, 250);
}
export function stopRest() { rest.value = null; clearInterval(ticking); letSleep(); }

export function nudgeRest(d) {
  const r = rest.value;
  if (!r) return;
  const total = Math.max(15, r.total + d);
  rest.value = { ...r, total, end: r.from + total * 1000 };
  rang = rest.value.end <= Date.now();
  tick();
  const ex = catalog.value[r.exId];
  if (ex) say(`이 종목은 다음부터 ${clock(total)} 쉴까요?`, { label: '기억하기', action: () => saveExercises([{ ...catalog.value[r.exId], rest: total }]) });
}

function tick() {
  now.value = Date.now();
  const r = rest.value;
  if (!r) return;
  if (!rang && now.value >= r.end) { rang = true; if (now.value - r.end < 4000) ring(); }
  if (now.value - r.end > 10 * 60e3) stopRest();
}

// 소리는 처음 손을 댄 뒤에만 낼 수 있어서, 세트를 마칠 때 미리 깨워 둔다.
function wakeAudio() {
  if (!settings.value.sound) return;
  try { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* 소리 없는 기기 */ }
}
function ring() {
  buzz([40, 60, 40]);
  if (!settings.value.sound || !audio) return;
  // 나무 종 같은 소리 세 번
  [0, 0.16, 0.32].forEach((at, i) => {
    const t = audio.currentTime + at, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime([659, 784, 988][i], t);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.28, t + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 0.55);
  });
}
async function keepAwake() {
  if (!settings.value.awake || lock || !navigator.wakeLock) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
}
function letSleep() { lock?.release?.(); lock = null; }
globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden && rest.value) { tick(); keepAwake(); } });

export function TimerBar() {
  const r = rest.value, t = now.value;
  useEffect(() => { document.documentElement.classList.toggle('resting', !!r); }, [!!r]);
  if (!r) return null;
  const left = (r.end - t) / 1000, done = left <= 0, ratio = Math.min(1, Math.max(0, 1 - left / r.total));
  return html`<aside class=${cx('timer', done && 'done')} role="timer" aria-label=${done ? '쉬는 시간이 끝났어요' : '쉬는 시간'}>
    <${Meadow} ratio=${ratio} done=${done} />
    <div class="timer-text"><strong>${done ? `+${clock(-left)}` : clock(Math.ceil(left))}</strong><span>${done ? '다음 세트 하라니!' : '풀 뜯는 중'}</span></div>
    ${!done && html`<button class="mini" onClick=${() => nudgeRest(-15)} aria-label="15초 줄이기">-15</button>`}
    <button class="mini" onClick=${() => nudgeRest(done ? Math.ceil(-left) + 30 : 15)} aria-label=${done ? '30초 더 쉬기' : '15초 늘리기'}>${done ? '+30' : '+15'}</button>
    <button class="icon-btn" onClick=${stopRest} aria-label="타이머 끄기"><${Icon} name="close" /></button>
  </aside>`;
}

// 타이머 위에 난 풀을 고라니가 왼쪽부터 먹어 간다. 남은 풀이 남은 시간이다. 다 먹으면 고개를 들고 쳐다본다.
function Meadow({ ratio, done }) {
  return html`<div class=${cx('meadow', done && 'done')} style=${`--p:${ratio}`} aria-hidden="true">
    <i class="stub"></i><i class="tall"></i>
    <span class="grazer">${done ? html`<img src="assets/stickers/bite-3.webp" alt="" />` : html`<img src="assets/stickers/bite-1.webp" alt="" /><img src="assets/stickers/bite-2.webp" alt="" />`}</span>
  </div>`;
}
