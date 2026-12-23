import { computed, html, signal, useEffect } from '../../vendor/preact.js';
import { days, saveSettings, settings, status } from '../data/store.js';
import { CARDIO_KM, CARDIO_MIN, DAY_MAX, GIFT, HARD, MAX_COPY, MEALS, PAY, RANI, RATE, SOFT, WORK_SETS, drawTickets, left5, owned, pickupOf, rani, readGame, ticketsOf } from '../lib/gacha.js';
import { muscle, toneOf } from '../lib/muscles.js';
import { longDate, monthOf } from '../lib/dates.js';
import { buzz, closeSheet, hush, openSheet, say, toast, today, user } from './state.js';
import { Icon } from './icons.js';
import { Sheet, Sticker, cx } from './bits.js';
import { josa, skyOf } from './field-tab.js';
import { brag } from './friend-link.js';
import { PairRules } from './pair.js';

// 뽑은 기록을 서버에서 다 받기 전에는 몇 장 남았는지 알 수 없으므로 0장으로 둔다.
const known = computed(() => status.value.ready && status.value.meta);
const box = computed(() => readGame(settings.value)), left = computed(() => (known.value ? ticketsOf(days.value, box.value, undefined, today.value) : 0));
export const game = () => box.value, tickets = () => left.value;
const nowPick = () => pickupOf(Number(today.value.slice(0, 4)), monthOf(today.value));
export const Stars = ({ n, size = 17 }) => html`<i class="stars" data-star=${n} role="img" aria-label=${`별 ${n}개`}>${Array.from({ length: n }, () => html`<svg width=${size} height=${size} viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.7-4.6 6.5-.9z" /></svg>`)}</i>`;

// ── 뽑기 탭 ──────────────────────────────────────
const HERE = '뽑으러 가기'; // 이 화면으로 보내는 알림은 와 있으면 필요 없다
export function DrawTab() {
  useEffect(() => { if (toast.value?.label === HERE) hush(); }, []);
  const g = game(), have = owned(g.pulls), n = tickets(), pick = nowPick(), kinds = RANI.filter(r => !r.season && have[r.id]).length, all = RANI.filter(r => !r.season).length;
  const lead = rani(g.lead ?? '') ?? rani(g.pulls.at(-1)?.id ?? '');
  return html`<div class="draw-tab">
    <div class="land meadow-land" data-sky=${skyOf(new Date().getHours())}>
      <header class="land-head"><h1>라니 뽑기</h1><p class="ticket-count"><${Icon} name="ticket" size=${24} /><b>${g.damaged ? '확인 필요' : known.value ? n : '…'}</b></p></header>
      <button class="thicket" aria-label="풀숲 흔들기, 1번 뽑기" onClick=${() => pull(1)}>
        <img class="back" src="assets/stickers/bush-back.webp" alt="" /><img class="peek" src=${`assets/stickers/${lead ? `rani-${lead.id}` : 'hello'}.webp`} alt="" /><img class="front" src="assets/stickers/bush-front.webp" alt="" />
      </button>
    </div>
    <div class="pulls"><button class="btn" disabled=${n < 1} onClick=${() => pull(1)}>1번 뽑기</button><button class="btn primary" disabled=${n < 10} onClick=${() => pull(10)}>10번 뽑기</button></div>
    <p class="pity">${g.damaged ? html`<span role="alert">뽑기 기록을 확인할 수 없어 뽑기를 멈췄어요. 더보기에서 먼저 백업해 주세요.</span>` : !known.value ? html`<span>기록을 불러오는 중이에요</span>` : n < 1 ? html`<span>운동하고 뽑기권 받아 오라니.</span>` : html`<span><b>${left5(g.pulls)}번</b> 안에 별 다섯이 꼭 나와요</span>`}<button class="link" onClick=${() => openSheet('odds')}>확률 보기</button></p>
    <button class="pickup" onClick=${() => openSheet('rani', { id: pick.id, peek: true })}><${Sticker} name=${`rani-${pick.id}`} size=${118} /><span><small>${monthOf(today.value)}월의 라니</small><b>${pick.name}</b><${Stars} n=${5} /><em>${pick.season ? `${pick.season}월에만 나와요` : '이번 달에 더 잘 나와요'}</em></span></button>
    <section class="album book"><header><h2>라니 도감</h2><p>${all}마리 중 ${kinds}마리</p></header>
      ${[5, 4, 3].map(star => html`<div key=${star} class="shelf" data-star=${star}><${Stars} n=${star} /><ul>${RANI.filter(r => r.star === star && (!r.season || have[r.id] || r.id === pick.id)).map(r => html`<li key=${r.id}>${have[r.id]
        ? html`<button onClick=${() => openSheet('rani', { id: r.id })}><${Sticker} name=${`rani-${r.id}`} size=${88} /><b>${r.name}</b>${have[r.id] > 1 && html`<i class="copy">+${Math.min(MAX_COPY, have[r.id]) - 1}</i>`}</button>`
        : html`<span class="unknown"><${Sticker} name=${`rani-${r.id}`} size=${88} /><b>???</b></span>`}</li>`)}</ul></div>`)}
    </section>
  </div>`;
}

export function RaniSheet({ id, peek }) {
  const r = rani(id), g = game(), n = owned(g.pulls)[id] ?? 0, first = g.pulls.find(p => p.id === id)?.at, lead = g.lead === id, m = muscle(r.part);
  return html`<${Sheet} title=${r.name} foot=${n > 0 && html`<button class="btn primary wide" disabled=${lead} onClick=${() => { saveSettings({ lead: id }); closeSheet(); say(`${josa(r.name, '이', '가')} 첫 화면에서 맞아 줄 거예요`); }}>${lead ? '지금 첫 화면에 있어요' : '첫 화면에 세우기'}</button>`}>
    <div class="rani-card" data-star=${r.star}><${Sticker} name=${`rani-${id}`} size=${230} /><${Stars} n=${r.star} size=${28} /></div>
    <p class="says">${r.says}</p>
    ${n > 0 ? html`<dl class="facts"><div><dt>처음 만난 날</dt><dd>${first ? longDate(first) : '오늘'}</dd></div><div><dt>돌파</dt><dd class="break">${Array.from({ length: MAX_COPY - 1 }, (_, i) => html`<i class=${cx(n > i + 1 && 'on')}></i>`)} ${Math.min(MAX_COPY, n) - 1} / ${MAX_COPY - 1}</dd></div><div data-tone=${toneOf(r.part)}><dt>잘하는 부위</dt><dd><i class="dot"></i> ${r.part}, ${m.crop}</dd></div></dl>`
      : html`<p class="quiet mid">${peek ? '아직 못 만났어요. 별 다섯이 나오면 절반은 이 라니예요.' : '아직 못 만났어요.'}</p>`}
  <//>`;
}

export function OddsSheet() {
  return html`<${Sheet} title="확률과 규칙" sub="돈은 안 들어요. 뽑기권은 한 만큼만 받아요.">
    <dl class="facts"><div><dt><${Stars} n=${5} /></dt><dd>${RATE[5] * 100}%</dd></div><div><dt><${Stars} n=${4} /></dt><dd>${RATE[4] * 100}%</dd></div><div><dt><${Stars} n=${3} /></dt><dd>${Math.round((1 - RATE[5] - RATE[4]) * 100)}%</dd></div></dl>
    <ul class="rules"><li>${SOFT}번 안에 별 넷 이상, ${HARD}번 안에 별 다섯이 꼭 나와요.</li><li>별 다섯의 절반은 이달의 라니예요. 아니었으면 다음 별 다섯은 꼭 이달의 라니예요.</li><li>같은 라니가 또 나오면 돌파해요. 세 번까지 할 수 있어요.</li><li>처음 ${GIFT}장은 선물이고, 그 안에 별 다섯이 하나 꼭 있어요.</li></ul>
    <h3 class="list-title">뽑기권 받는 법</h3>
    <dl class="facts"><div><dt>운동 (준비세트 제외 ${WORK_SETS}세트)</dt><dd>${PAY.workout}장</dd></div><div><dt>유산소 (${CARDIO_MIN}분 또는 ${CARDIO_KM}km)</dt><dd>${PAY.cardio}장</dd></div><div><dt>단백질 (20g쯤씩 ${MEALS}번)</dt><dd>${PAY.protein}장</dd></div><${PairRules} /></dl>
    <p class="quiet">내 기록으로는 하루에 ${DAY_MAX}장까지예요. 더 많이 들거나 오래 한다고 더 주지 않아요. 쉬는 날에는 푹 쉬어요. 깜빡한 유산소와 단백질은 다음 날까지 적을 수 있어요.</p>
    <p class="quiet">여러 기기에서 같은 뽑기권을 열면 한 번만 반영돼요. 날짜가 다르면 먼저 연 날의 결과가 남아요.</p>
  <//>`;
}

// ── 뽑는 순간 ────────────────────────────────────
export const stage = signal(null); // { got, best, queue, step: 'bush' | 0.. | 'grid' }

export function clearDraw() {
  stage.value = null;
  globalThis.document?.documentElement?.classList.remove('pulling');
}

export function pull(times) {
  const g = game();
  if (times !== 1 && times !== 10) return;
  if (g.damaged) { say('뽑기 기록을 확인할 수 없어요. 더보기에서 먼저 백업해 주세요.'); return; }
  if (!known.value || !user.value?.uid) { say('기록을 다 불러온 다음에 뽑을 수 있어요'); return; }
  if (tickets() < times) { say('뽑기권이 모자라요. 오늘 한 걸 적으면 받아요.'); return; }
  const have = owned(g.pulls), { got, patch } = drawTickets(g, times, user.value.uid, today.value);
  // 연출 중에 앱을 꺼도 잃어버리지 않게 먼저 저장한다.
  saveSettings(patch);
  const list = got.map(p => { have[p.id] = (have[p.id] ?? 0) + 1; return { ...rani(p.id), copy: have[p.id] }; });
  const best = list.filter(r => r.star >= 4).sort((a, b) => b.star - a.star)[0];
  if (best) brag(best.id, old => (rani(old)?.star ?? 0) < best.star);
  const queue = times === 1 ? list : list.filter(r => r.star === 5 || (r.star === 4 && r.copy === 1)).sort((a, b) => a.star - b.star);
  stage.value = { got: [...list].sort((a, b) => b.star - a.star), best: Math.max(...list.map(r => r.star)), queue, step: 'bush' };
}

const LEAVES = Array.from({ length: 22 }, (_, i) => ({ x: Math.round(Math.cos(i * 2.4) * (90 + (i % 5) * 26)), y: -Math.round(70 + ((i * 47) % 190)), r: (i * 97) % 360, d: (i % 6) * 0.03 }));

export function PullStage() {
  const s = stage.value;
  const next = () => {
    const v = stage.value; if (!v || v !== s || v.step === 'grid') return; // 모아 보기는 버튼으로만 닫는다
    const i = v.step === 'bush' ? 0 : v.step + 1;
    if (i < v.queue.length) { stage.value = { ...v, step: i }; buzz(v.queue[i].star === 5 ? [30, 50, 30, 50, 60] : 14); } else stage.value = v.got.length > 1 ? { ...v, step: 'grid' } : null;
  };
  useEffect(() => { if (s?.step !== 'bush') return; buzz([14, 160, 14, 160, 22]); const t = setTimeout(next, matchMedia('(prefers-reduced-motion: reduce)').matches ? 400 : s.best === 5 ? 2500 : 1700); return () => clearTimeout(t); }, [s?.step, s?.got]);
  useEffect(() => { document.documentElement.classList.toggle('pulling', !!s); }, [!!s]);
  if (!s) return null;
  if (s.step === 'grid') return html`<div class="pull grid" role="dialog" aria-modal="true" aria-label="뽑은 라니">
    <h2>${s.got.filter(r => r.copy === 1).length ? `새 라니 ${s.got.filter(r => r.copy === 1).length}마리!` : '다 아는 얼굴이라니!'}</h2>
    <ul>${s.got.map((r, i) => html`<li key=${i} data-star=${r.star} style=${`--i:${i}`}><${Sticker} name=${`rani-${r.id}`} size=${92} /><b>${r.name}</b>${r.copy === 1 ? html`<i class="new">NEW</i>` : r.copy <= MAX_COPY && html`<i class="copy">돌파 ${r.copy - 1}</i>`}</li>`)}</ul>
    <div class="pulls"><button class="btn" onClick=${() => { stage.value = null; }}>확인</button><button class="btn primary" disabled=${tickets() < 10} onClick=${() => pull(10)}>10번 더 뽑기</button></div></div>`;
  if (s.step === 'bush') return html`<div class="pull" data-star=${s.best} role="dialog" aria-modal="true" aria-label="풀숲이 흔들려요" onClick=${next}>
    <div class="shaker"><i class="rays"></i><img class="back" src="assets/stickers/bush-back.webp" alt="" /><i class="leak"></i><img class="front" src="assets/stickers/bush-front.webp" alt="" /></div><p class="hush">부스럭…</p></div>`;
  const r = s.queue[s.step];
  return html`<div class="pull reveal" data-star=${r.star} key=${s.step} role="dialog" aria-modal="true" aria-label=${r.name} onClick=${next}>
    <i class="rays"></i>${r.star === 5 && html`<i class="flash"></i>`}
    <div class="actor">${LEAVES.map((l, i) => html`<i key=${i} class="leaf" style=${`--x:${l.x}px;--y:${l.y}px;--r:${l.r}deg;--d:${l.d}s`}></i>`)}<${Sticker} name=${`rani-${r.id}`} size=${310} />${r.star === 5 && html`<b class="yelp">꽤애애액!</b>`}</div>
    <div class="who"><${Stars} n=${r.star} size=${30} /><h2>${r.name}</h2><p>${r.says}</p>${r.copy === 1 ? html`<i class="new">NEW</i>` : html`<i class="copy">${r.copy <= MAX_COPY ? `돌파 ${r.copy - 1}` : '다 아는 사이'}</i>`}</div>
    <small class="tap">눌러서 계속</small></div>`;
}
