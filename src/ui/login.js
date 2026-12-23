import { html, signal, useSignal } from '../../vendor/preact.js';
import * as cloud from '../data/cloud.js';
import { fromMail, idProblem, isMail } from '../lib/login-id.js';
import { closeSheet, say, user } from './state.js';
import { Field, Sheet, Sticker, cx } from './bits.js';

export const loginError = signal('');

const WHY = {
  'auth/popup-blocked': '로그인 창이 막혔어요. 팝업 차단을 풀거나, 아래에서 이메일이나 아이디로 들어와 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인하고 다시 눌러 주세요.',
  'auth/unauthorized-domain': 'Firebase의 승인된 도메인에 이 주소가 없어요.',
  'auth/operation-not-allowed': 'Firebase에서 이 로그인 방법이 아직 꺼져 있어요.',
  'auth/invalid-credential': "아이디나 비밀번호가 맞지 않아요. 가입한 적이 없으면 '처음이에요'를 눌러 주세요.",
  'auth/email-already-in-use': "이미 가입돼 있어요. '로그인'으로 바꿔서 들어와 주세요. Google로 시작했던 메일이면 Google로 들어오면 돼요.",
  'auth/weak-password': '비밀번호는 6자부터 쓸 수 있어요.',
  'auth/invalid-email': '메일 주소를 다시 확인해 주세요.',
  'auth/too-many-requests': '여러 번 틀려서 잠시 막혔어요. 몇 분 뒤에 다시 해 주세요.',
  'auth/requires-recent-login': '로그아웃했다가 다시 로그인한 뒤에 만들 수 있어요.',
  'auth/provider-already-linked': '이미 비밀번호가 있는 계정이에요.',
};
WHY['auth/wrong-password'] = WHY['auth/user-not-found'] = WHY['auth/invalid-login-credentials'] = WHY['auth/invalid-credential'];
const why = e => WHY[e?.code] ?? `로그인하지 못했어요. (${e?.code || e?.message || '알 수 없는 이유'})`;

export function Login({ onDemo }) {
  const form = useSignal(false), busy = useSignal(false);
  const run = async job => {
    if (busy.value) return;
    loginError.value = ''; busy.value = true;
    try { await job(); } catch (e) { if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e?.code)) loginError.value = why(e); }
    busy.value = false;
  };
  return html`<div class="login">
    <${Sticker} name="hello" size=${190} />
    <h1>운동하라니</h1>
    <p>운동만 적으면 돼요.<br />뛰는 건 고라니가 할게요.</p>
    <div class="ways">
      <button class=${cx('btn wide', !form.value && 'primary big')} disabled=${busy.value} onClick=${() => run(cloud.signIn)}>Google로 시작하기</button>
      ${form.value ? html`<${MailForm} run=${run} busy=${busy.value} />` : html`<button class="btn wide" onClick=${() => { form.value = true; loginError.value = ''; }}>이메일이나 아이디로 시작하기</button>`}
      ${loginError.value && html`<p class="note-box bad" role="alert">${loginError.value}</p>`}
      ${navigator.standalone && !form.value && html`<p class="note-box">Google 창을 닫아도 들어가지지 않으면 이메일이나 아이디로 시작해 주세요.</p>`}
    </div>
    <button class="link" onClick=${onDemo}>로그인 없이 둘러보기</button>
  </div>`;
}

function MailForm({ run, busy }) {
  const fresh = useSignal(false), id = useSignal(''), pw = useSignal(''), sent = useSignal('');
  const go = e => {
    e.preventDefault(); sent.value = '';
    const bad = idProblem(id.value) || (pw.value.length < 6 ? '비밀번호는 6자부터 쓸 수 있어요.' : '');
    if (bad) { loginError.value = bad; return; }
    run(() => cloud.signInId(id.value, pw.value, { fresh: fresh.value }));
  };
  const reset = () => {
    loginError.value = ''; sent.value = '';
    if (id.value.trim() && !isMail(id.value)) { loginError.value = '아이디로 가입한 계정은 비밀번호를 메일로 다시 만들 수 없어요.'; return; }
    const bad = idProblem(id.value);
    if (bad) { loginError.value = '가입한 메일을 위에 적고 다시 눌러 주세요.'; return; }
    run(async () => { await cloud.resetPassword(id.value); sent.value = `비밀번호를 만드는 메일을 보냈어요. ${id.value.trim()} 메일함을 봐 주세요. 안 보이면 스팸함에 있을 수 있어요.`; });
  };
  return html`<form class="mail" onSubmit=${go}>
    <div class="seg" role="group" aria-label="로그인 또는 가입">${[[false, '로그인'], [true, '처음이에요']].map(([v, t]) => html`<button type="button" class=${cx(fresh.value === v && 'on')} aria-pressed=${fresh.value === v} onClick=${() => { fresh.value = v; loginError.value = ''; sent.value = ''; }}>${t}</button>`)}</div>
    <${Field} label="이메일 또는 아이디"><input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck=${false} inputmode="email" value=${id.value} onInput=${e => { id.value = e.currentTarget.value; }} /><//>
    <${Field} label="비밀번호" help=${fresh.value ? '6자 이상' : null}><input name="password" type="password" autocomplete=${fresh.value ? 'new-password' : 'current-password'} value=${pw.value} onInput=${e => { pw.value = e.currentTarget.value; }} /><//>
    ${fresh.value && id.value.trim() && !isMail(id.value) && html`<p class="note-box">아이디로 가입하면 비밀번호를 잊었을 때 다시 만들 수 없어요. 휴대폰에 꼭 저장해 두세요.</p>`}
    <button class="btn primary wide" disabled=${busy}>${fresh.value ? '가입하고 시작하기' : '로그인'}</button>
    ${sent.value ? html`<p class="note-box" role="status">${sent.value}</p>` : !fresh.value && html`<button type="button" class="link" onClick=${reset}>비밀번호를 잊었어요</button>`}
  </form>`;
}

// 내 계정을 뭐라고 부를지. Google 이름, 메일, 아이디 순서로 있는 것을 쓴다.
export const whoAmI = u => u?.displayName || (u?.email ? fromMail(u.email, cloud.HOME) : '나');
export const mailLine = u => (u?.email && fromMail(u.email, cloud.HOME) === u.email && u.displayName ? u.email : '');

// Google로 들어온 사람이 비밀번호도 만들어 둔다.
export function PasswordSheet() {
  const pw = useSignal(''), bad = useSignal(''), busy = useSignal(false);
  const save = async e => {
    e?.preventDefault();
    if (busy.value) return;
    if (pw.value.length < 6) { bad.value = '비밀번호는 6자부터 쓸 수 있어요.'; return; }
    busy.value = true; bad.value = '';
    try { await cloud.addPassword(pw.value); user.value = { ...user.value, ways: cloud.signInWays() }; closeSheet(); say('이제 메일로도 들어올 수 있어요'); } catch (x) { bad.value = why(x); }
    busy.value = false;
  };
  return html`<${Sheet} title="비밀번호 만들기" sub="Google 창이 안 열리는 곳에서도 메일과 비밀번호로 같은 기록에 들어올 수 있어요." foot=${html`<button class="btn primary wide" disabled=${busy.value} onClick=${save}>만들기</button>`}>
    <form class="form" onSubmit=${save}><${Field} label="메일"><input name="username" autocomplete="username" value=${user.value?.email ?? ''} readonly /><//><${Field} label="새 비밀번호" help="6자 이상"><input type="password" autocomplete="new-password" value=${pw.value} onInput=${e => { pw.value = e.currentTarget.value; }} /><//></form>
    ${bad.value && html`<p class="note-box bad" role="alert">${bad.value}</p>`}
  <//>`;
}
