import { brandLabel, brandWords } from './brands.js';
import { typeLabel } from './muscles.js';

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const squash = s => String(s ?? '').toLowerCase().replace(/[\s\-_/()+,.&]+/g, '');

// '해머 로우' → 'ㅎㅁㄹㅇ'. 초성만 쳐도 찾을 수 있게 한다.
export function initials(s) {
  let out = '';
  for (const ch of squash(s)) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }
  return out;
}

// 기구 이름은 한글과 영어가 섞여 있다. '해머 로우'로 'Hammer Low Row'도, 'leg curl'로 '레그컬'도 찾게 짝을 이어 준다.
const PAIRS = [
  ['row', '로우'], ['low', '로우'], ['high', '하이'], ['press', '프레스'], ['pulldown', '풀다운'], ['curl', '컬'], ['leg', '레그'],
  ['chest', '체스트'], ['fly', '플라이'], ['incline', '인클라인'], ['decline', '디클라인'], ['extension', '익스텐션'], ['squat', '스쿼트'],
  ['shoulder', '숄더'], ['seated', '시티드'], ['lying', '라잉'], ['hip', '힙'], ['adduction', '어덕션'], ['abduction', '어브덕션'],
  ['bicep', '바이셉'], ['tricep', '트라이셉'], ['wide', '와이드'], ['front', '프론트'], ['cable', '케이블'], ['pullup', '풀업'], ['raise', '레이즈'],
  ['lateral', '레터럴'], ['reardelt', '리어델트'], ['dumbbell', '덤벨'], ['barbell', '바벨'], ['smith', '스미스'], ['crunch', '크런치'], ['dip', '딥스'],
];
function twins(name) {
  const n = squash(name);
  return PAIRS.flatMap(([en, ko]) => (n.includes(en) ? [ko] : n.includes(ko) ? [en] : []));
}

function haystack(ex) {
  const parts = [ex.name, ex.m, ex.s, typeLabel(ex.type), brandLabel(ex.brand), ...brandWords(ex.brand), ...twins(ex.name)];
  return parts.filter(Boolean);
}

const cache = new WeakMap();
function indexOf(ex) {
  let hit = cache.get(ex);
  if (!hit) {
    const parts = haystack(ex);
    hit = { text: parts.map(squash).join('\n'), cho: parts.map(initials).join('\n') };
    cache.set(ex, hit);
  }
  return hit;
}

// 띄어쓰기로 나눈 낱말이 모두 맞아야 한다. '가슴 해머'는 가슴이면서 해머인 종목만 찾는다.
export function matches(ex, query) {
  const words = String(query ?? '').trim().split(/\s+/).map(squash).filter(Boolean);
  if (!words.length) return true;
  const { text, cho } = indexOf(ex);
  return words.every(w => text.includes(w) || (/^[ㄱ-ㅎ]+$/.test(w) && cho.includes(w)));
}

export function filterExercises(list, { query = '', m = null, s = null, brand = null, type = null, gym = null } = {}) {
  return list.filter(ex => !ex.off
    && (!m || ex.m === m) && (!s || ex.s === s)
    && (!brand || ex.brand === brand) && (!type || ex.type === type)
    && (!gym || (ex.gyms ?? []).includes(gym))
    && matches(ex, query));
}

// 지금 걸린 조건에서 고를 수 있는 값과 개수. 자기 자신의 조건은 빼고 세서, 고른 뒤에도 다른 값으로 바로 바꿀 수 있다.
export function facets(list, filters) {
  const count = key => {
    const n = new Map();
    for (const ex of filterExercises(list, { ...filters, [key]: null })) {
      const v = ex[key];
      if (v) n.set(v, (n.get(v) ?? 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count }));
  };
  return { m: count('m'), brand: count('brand'), type: count('type') };
}

// 지금 있는 헬스장 기구, 최근에 한 종목 순서로.
export function rankExercises(list, history, gym) {
  const key = ex => {
    const h = history[ex.id];
    return [gym && (ex.gyms ?? []).includes(gym) ? 0 : 1, h?.[0]?.date ?? '', h?.length ?? 0];
  };
  const keyed = list.map(ex => [key(ex), ex]);
  keyed.sort(([a, x], [b, y]) => a[0] - b[0] || b[1].localeCompare(a[1]) || b[2] - a[2] || x.name.localeCompare(y.name, 'ko'));
  return keyed.map(([, ex]) => ex);
}

export const sameName = (a, b) => squash(a) === squash(b);
