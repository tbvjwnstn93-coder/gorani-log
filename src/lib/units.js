export const LB = 0.45359237;
export const toKg = (w, unit = 'kg') => (w == null ? null : unit === 'lb' ? w * LB : w);

// 80, 37.5, 18.14 → '80', '37.5', '18.1'. 뒤쪽 0은 붙이지 않는다.
export function num(v, digits = 2) {
  if (v == null || !Number.isFinite(Number(v))) return '';
  return String(Number(Number(v).toFixed(digits)));
}

// 화면용 무게 글자. 무게가 비어 있으면 맨몸이다.
export function weightText(w, unit = 'kg') {
  return w == null ? '맨몸' : `${num(w)}${unit}`;
}

// 파운드는 숫자를 바꾸지 않고 저장하고, kg은 옆에 참고로만 보여 준다.
export function kgHint(w, unit) {
  return unit === 'lb' && w != null ? `약 ${num(toKg(w, 'lb'), 1)}kg` : '';
}

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

// 바벨이나 원판 머신에 한쪽마다 끼울 원판. 딱 맞지 않으면 rest에 남은 무게를 적는다.
export function platesPerSide(total, bar = 0) {
  let left = (total - bar) / 2;
  if (!(left > 0)) return { plates: [], rest: 0 };
  const plates = [];
  for (const p of PLATES) while (left >= p - 1e-6) { plates.push(p); left -= p; }
  return { plates, rest: Math.round(left * 100) / 100 };
}

export function platesText({ plates, rest }) {
  if (!plates.length) return '';
  return plates.map(p => num(p)).join(' + ') + (rest > 0.01 ? ` (${num(rest)} 모자람)` : '');
}

// ± 버튼. 36.3, 27.2처럼 파운드 눈금을 kg으로 옮겨 적은 무게는 파운드 눈금을 따라 움직인다.
export function stepWeight(w, dir, step = 2.5, unit = 'kg') {
  const lb = Math.round(w / LB / 5) * 5, odd = Math.abs(w * 4 - Math.round(w * 4)) > 1e-6;
  if (unit !== 'lb' && odd && Math.abs(lb * LB - w) < 0.06) return Math.max(0, Math.round((lb + dir * (step >= 10 ? 10 : 5)) * LB * 10) / 10);
  return Math.max(0, Math.round((w + dir * step) * 100) / 100);
}
