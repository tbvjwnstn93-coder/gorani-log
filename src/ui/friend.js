import { html, useState } from '../../vendor/preact.js';
import { NICK_MAX, josa, partWords, readCode, showCode } from '../lib/friend.js';
import { addDays, longDate, weekStart } from '../lib/dates.js';
import { accept, board, cancel, cheer, invite, leave, link, login, needLogin, peek, view } from './friend-link.js';
import { W } from './friend-words.js';
import { GoalRow, PairWeek } from './pair.js';
import { PAIR_MAX, didPairWorkout } from '../lib/pair.js';
import { days, settings } from '../data/store.js';
import { SINCE, rani } from '../lib/gacha.js';
import { openSheet, say, today } from './state.js';
import { Icon } from './icons.js';
import { Field, Sheet, SureButton, cx } from './bits.js';

// 친구 소식 카드와 '친구와 잇기' 창. 두 앱에 같은 파일이 있다.
const Pic = ({ name, size = 58 }) => html`<img src=${`assets/${name.startsWith('rani-') ? 'stickers' : 'friend'}/${name}.webp`} width=${size} height=${size} alt="" decoding="async" />`;

// 카드에 쓸 말. '며칠째 쉬었다' 같은 말은 하지 않는다.
export function cardWords(v) {
  const also = v.cheered ? ` ${W.cheerIn}도 왔어요.` : '', r = v.brag && rani(v.brag);
  if (v.theirs) {
    const extra = also + (r ? ` ${'★'.repeat(r.star)} ${josa(r.name, '을', '를')} 뽑았어요.` : '');
    const date = today.value, week = weekStart(date);
    const has = d => d >= SINCE && settings.value['pair_d_' + d] === 1 && didPairWorkout(days.value[d]);
    if (v.me) return { pic: W.picBoth, title: '오늘 둘 다 했어요!', sub: `${josa(v.name, '은', '는')} ${partWords(v.theirs)}.${has(date) && v.week.both.filter(d => d >= SINCE).length <= PAIR_MAX ? ' 뽑기권도 1장!' : ''}${extra}` };
    const paid = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter(d => d <= date && has(d)).length;
    const hint = date >= SINCE && paid < PAIR_MAX && !has(date) ? '나도 오늘 하면 뽑기권 1장 더' : W.visitIn();
    return { pic: W.pic, title: `${v.name}, 오늘 ${partWords(v.theirs)} 했어요`, sub: hint + extra };
  }
  if (r) return { pic: `rani-${r.id}`, title: `${josa(v.name, '이', '가')} ${josa(r.name, '을', '를')} 뽑았어요`, sub: `${'★'.repeat(r.star)}${also}` };
  if (v.cheered) return { pic: W.pic, title: `${josa(v.name, '이', '가')} ${josa(W.cheerIn, '을', '를')} 보냈어요`, sub: W.cheerInSub };
  if (v.me) return { pic: W.pic, title: '소식을 보냈어요', sub: W.visitOut() };
  return { pic: W.pic, title: `${v.name} 소식을 기다리는 중`, sub: v.before ? `어제는 ${partWords(v.before)} 했어요` : '운동하면 여기에 떠요' };
}

export function FriendCard() {
  const v = view.value;
  if (!link.value?.on) return null;
  if (!v) {
    if (needLogin.value) return html`<button class="friend-card" onClick=${() => openSheet('friend')}><${Pic} name=${W.pic} /><span><b>친구 소식 보기</b><small>이 기기에서도 한 번 로그인하면 보여요</small></span><${Icon} name="right" size=${20} /></button>`;
    return html`<div class="friend-card wait"><${Pic} name=${W.pic} /><span><b>친구 소식</b><small>${board.value?.error ? '지금은 못 불러왔어요. 연결되면 다시 볼게요.' : '불러오는 중'}</small></span></div>`;
  }
  const w = cardWords(v);
  return html`<section class="friend-card" aria-label="친구 소식" aria-live="polite">
    <button class="friend-open" aria-label="친구와 잇기 열기" onClick=${() => openSheet('friend')}><${Pic} name=${w.pic} /></button>
    <span key=${w.title}><b>${w.title}</b><small>${w.sub}</small></span>
    <button class="btn small" disabled=${v.sent} aria-label=${v.sent ? `오늘 ${josa(W.cheerOut, '을', '를')} 보냈어요` : `${v.name}에게 ${W.cheerOut} 보내기`} onClick=${cheer}>${v.sent ? html`<${Icon} name="check" size=${16} /> 보냄` : `${W.cheerOut} 보내기`}</button>
    <${PairWeek} v=${v} />
  </section>`;
}

export const friendSub = () => (!link.value ? W.rowSub : !link.value.on ? '초대 번호를 만들어 뒀어요' : view.value ? `${josa(view.value.name, '과', '와')} 이어져 있어요` : '이어져 있어요');

const Seen = () => html`<div class="friend-seen">
  <div><h3>서로 보여요</h3><ul><li>운동한 날짜와 부위</li><li>유산소를 했는지</li><li>보낸 떡과 당근</li><li>별 넷부터 뽑은 라니</li><li>여기서 정한 별명</li></ul></div>
  <div><h3>안 보내요</h3><ul><li>무게, 횟수, 세트 수</li><li>종목 이름, 메모</li><li>헬스장</li><li>몸무게, 사진, 먹은 것</li><li>메일 주소</li></ul></div>
</div>`;

const WHY = {
  'no-invite': '이 번호를 찾지 못했어요. 끊었거나 이미 쓴 번호일 수 있어요.', expired: '하루가 지난 번호예요. 새 번호를 받아 주세요.', mine: '내가 만든 번호예요. 친구에게 보내 주세요.',
  offline: '인터넷 연결을 확인하고 다시 눌러 주세요.', unavailable: '인터넷 연결을 확인하고 다시 눌러 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인하고 다시 눌러 주세요.',
  'auth/popup-blocked': '로그인 창이 막혔어요. 브라우저의 팝업 차단을 풀고 다시 눌러 주세요.', 'permission-denied': '게시판이 받아 주지 않았어요. 번호를 이미 썼거나, 게시판 준비가 덜 됐을 수 있어요.',
};
const QUIET = ['changed', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export function FriendSheet() {
  const [step, setStep] = useState(''), [name, setName] = useState(() => W.nick().slice(0, NICK_MAX)), [text, setText] = useState(''), [host, setHost] = useState(null), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const l = link.value, v = view.value, nick = name.trim(), code = readCode(text);
  const run = fn => async () => {
    if (busy) return;
    setBusy(true); setBad('');
    try { await fn(); } catch (e) { const c = e?.code ?? ''; if (c !== 'login' && !QUIET.includes(c)) setBad(WHY[c] ?? `잘 안 됐어요. 잠시 뒤에 다시 눌러 주세요.${c ? ` (${c})` : ''}`); }
    setBusy(false);
  };
  const oops = bad && html`<p class="note-box bad" role="alert">${bad}</p>`;
  const NameField = html`<${Field} label="친구에게 보일 내 별명"><input value=${name} maxlength=${NICK_MAX} onInput=${e => setName(e.currentTarget.value)} /><//>`;

  if (needLogin.value) return html`<${Sheet} title="친구와 잇기" sub=${W.loginWhy} foot=${html`<button class="btn primary wide" disabled=${busy} onClick=${run(login)}>Google로 로그인</button>`}>
    <div class="friend-pair"><${Pic} name=${W.picMe} size=${96} /><${Pic} name=${W.pic} size=${96} /></div>${oops}<//>`;

  if (l?.on) return html`<${Sheet} title=${v ? `${josa(v.name, '과', '와')} 이어져 있어요` : '친구와 이어져 있어요'} sub=${board.value?.since ? `${longDate(board.value.since)}부터` : ''}>
    <div class="friend-pair"><figure><${Pic} name=${W.picMe} size=${96} /><figcaption>${v?.mine ?? '나'}</figcaption></figure><figure><${Pic} name=${W.pic} size=${96} /><figcaption>${v?.name ?? '친구'}</figcaption></figure></div>
    ${board.value?.error && html`<p class="note-box">지금은 소식을 못 불러왔어요. 내 기록은 그대로 저장되고 있어요.</p>`}
    <p class="quiet">운동을 마치면 소식이 가고, 앱을 열 때 서로의 소식이 보여요. 떡과 당근은 하루에 한 번씩 보낼 수 있어요.</p>
    <${GoalRow} />
    <${Seen} />
    ${oops}<${SureButton} key=${`leave-${l.code}`} ask="한 번 더 누르면 끊어요" onSure=${run(() => leave(l.code))}>${busy ? '끊는 중' : '연결 끊기'}<//>
    <p class="quiet">끊으면 게시판의 소식이 모두 지워져요. 두 사람의 운동 기록은 그대로예요.</p>
  <//>`;

  if (l && l.until > Date.now()) {
    const msg = `${W.inviteText}\n초대 번호 ${showCode(l.code)}\n하루 안에 한 번만 쓸 수 있어요.`;
    const copy = async () => { try { await navigator.clipboard.writeText(msg); say('복사했어요. 친구에게 보내 주세요.'); } catch { say('복사하지 못했어요. 번호를 직접 알려 주세요.'); } };
    const share = async () => { try { await navigator.share({ text: msg }); } catch (e) { if (e?.name !== 'AbortError') copy(); } };
    return html`<${Sheet} title="이 번호를 친구에게 보내 주세요" sub=${W.inviteHow} foot=${html`<button class="btn primary wide" onClick=${navigator.share ? share : copy}><${Icon} name=${navigator.share ? 'share' : 'copy'} /> ${navigator.share ? '번호 보내기' : '번호 복사'}</button>`}>
      <output class="friend-code" aria-label=${`초대 번호 ${[...l.code].join(' ')}`}>${showCode(l.code)}</output>
      <p class="quiet">하루 안에 한 번만 쓸 수 있어요. 친구가 수락하면 이 화면이 저절로 바뀌어요.</p>
      ${navigator.share && html`<button class="btn wide" onClick=${copy}><${Icon} name="copy" size=${20} /> 번호 복사</button>`}
      ${oops}<${SureButton} key=${`cancel-${l.code}`} ask="한 번 더 누르면 취소해요" onSure=${run(() => cancel(l.code))}>${busy ? '취소하는 중' : '초대 취소'}<//>
    <//>`;
  }

  if (step === 'invite') return html`<${Sheet} title="친구 초대하기" foot=${html`<button class="btn primary wide" disabled=${!nick || busy} onClick=${run(() => invite(nick))}>${busy ? '만드는 중' : '초대 번호 만들기'}</button>`}>
    ${NameField}<${Seen} />${oops}<//>`;

  if (host) return html`<${Sheet} title=${`${josa(host.name, '이', '가')} 같이 하재요`} sub="수락하면 오늘부터 서로의 운동 소식이 보여요." foot=${html`<button class="btn primary wide" disabled=${!nick || busy} onClick=${run(async () => { await accept(code, host, nick); say(`${josa(host.name, '과', '와')} 이어졌어요`); })}>${busy ? '잇는 중' : '수락하기'}</button>`}>
    <div class="friend-pair"><${Pic} name=${W.pic} size=${96} /></div>${NameField}<${Seen} />${oops}
    <button class="btn ghost" disabled=${busy} onClick=${() => { setHost(null); setBad(''); }}>다른 번호 넣기</button><//>`;

  if (step === 'enter') return html`<${Sheet} title="초대 번호 넣기" sub="받은 글을 통째로 붙여넣어도 돼요." foot=${html`<button class="btn primary wide" disabled=${!code || busy} onClick=${run(async () => setHost(await peek(code)))}>${busy ? '찾는 중' : '확인'}</button>`}>
    <input class="friend-code" aria-label="초대 번호" disabled=${busy} value=${text} placeholder="ABCD-EFGH" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck=${false} onInput=${e => { const c = readCode(e.currentTarget.value); setText(c ? showCode(c) : e.currentTarget.value); setBad(''); }} />
    ${oops}<//>`;

  return html`<${Sheet} title="친구와 잇기" sub="운동을 마치면 친구에게 소식이 가고, 캐릭터가 놀러 가요.">
    <div class="friend-pair"><${Pic} name=${W.picMe} size=${112} /><${Pic} name=${W.pic} size=${112} /></div>
    ${l && html`<p class="note-box">만들어 둔 초대 번호는 하루가 지났어요. 새로 만들어 주세요.</p>`}
    <button class=${cx('btn wide', W.host && 'primary')} onClick=${() => setStep('invite')}>친구 초대하기</button>
    <button class=${cx('btn wide', !W.host && 'primary')} onClick=${() => setStep('enter')}>초대 번호 넣기</button>
    <p class="quiet">두 사람의 기록은 지금처럼 따로 저장돼요. 둘만 보는 게시판에 날짜와 부위만 적어요.</p>
  <//>`;
}
