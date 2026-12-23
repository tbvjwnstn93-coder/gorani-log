// 메일 없이 아이디만으로도 가입할 수 있게 한다.
// Firebase는 메일 모양만 받으므로, 아이디 뒤에 이 프로젝트의 주소(home)를 붙여서 보낸다.
// 실제로 메일을 받는 주소가 아니라서, 아이디로 가입하면 비밀번호를 메일로 다시 만들 수 없다.
const hex = s => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = h => new TextDecoder().decode(Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16)));
const clean = s => s.trim().normalize('NFC').toLowerCase();

export const isMail = s => s.includes('@');

export function toMail(input, home) {
  const id = clean(input);
  if (isMail(id)) return id;
  return /^[a-z0-9]+([._-][a-z0-9]+)*$/.test(id) ? `${id}@${home}` : `${hex(id)}@ko.${home}`;
}

// 화면에 보여 줄 이름. 아이디로 가입한 사람에게는 붙여 둔 주소를 보이지 않는다.
export function fromMail(mail, home) {
  if (mail.endsWith(`@ko.${home}`)) return unhex(mail.slice(0, -home.length - 4));
  if (mail.endsWith(`@${home}`)) return mail.slice(0, -home.length - 1);
  return mail;
}

// 보낼 수 없는 값이면 이유를, 괜찮으면 빈 글을 돌려준다.
export function idProblem(input) {
  const id = clean(input);
  if (!id) return '이메일이나 아이디를 적어 주세요.';
  if (isMail(id)) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) ? '' : '메일 주소를 다시 확인해 주세요.';
  if (/\s/.test(id)) return '아이디에는 빈칸을 쓸 수 없어요.';
  if ([...id].length < 2) return '아이디는 두 글자부터 쓸 수 있어요.';
  return toMail(id, 'x').split('@')[0].length > 60 ? '아이디가 너무 길어요. 한글은 10자까지 쓸 수 있어요.' : '';
}
