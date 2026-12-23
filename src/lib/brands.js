// 기구 브랜드. 이름에 섞여 있는 표기(해머, Hammer Strength, Iso-Lateral)를 하나로 모은다.
// 이 목록이 있어서 '가슴 + 해머'처럼 브랜드로 종목을 거를 수 있다.
export const BRANDS = [
  { id: 'hammer', label: '해머', words: ['해머스트렝스', '해머 스트렝스', 'hammer strength', 'hammer', 'iso-lateral', 'iso lateral', 'mts ', 'dy 로우', 'dy로우', '해머'], not: /해머\s*컬|hammer\s*curl/i, say: ['해머', 'hammer', '해머스트렝스', 'hammer strength'] },
  { id: 'gym80', label: '짐80', words: ['짐80', 'gym80', 'gym 80'] },
  { id: 'newtech', label: '뉴텍', words: ['뉴텍', 'newtech'] },
  { id: 'nautilus', label: '너틸러스', words: ['너틸러스', '노틸러스', 'nautilus'] },
  { id: 'lifefitness', label: '라이프피트니스', words: ['라이프피트니스', '라이프 피트니스', 'life fitness', 'lifefitness', '라이프', 'life '] },
  { id: 'startrac', label: '스타트랙', words: ['스타트랙', 'star trac', 'startrac'] },
  { id: 'hoist', label: '호이스트', words: ['호이스트', 'hoist'] },
  { id: 'matrix', label: '매트릭스', words: ['매트릭스', 'matrix'] },
  { id: 'panatta', label: '파나타', words: ['파나타', 'panatta'] },
  { id: 'prime', label: '프라임', words: ['프라임', 'prime'] },
  { id: 'atlantis', label: '아틀란티스', words: ['아틀란티스', 'atlantis'] },
  { id: 'cybex', label: '싸이벡스', words: ['싸이벡스', '사이벡스', 'cybex'] },
  { id: 'arsenal', label: '아스날', words: ['아스날', 'arsenal'] },
  { id: 'watson', label: '왓슨', words: ['왓슨', 'watson'] },
  { id: 'usp', label: 'USP', words: ['usp'] },
  { id: 'terzu', label: '테르주', words: ['테르주'] },
  { id: 'citadel', label: '시타델', words: ['시타델', 'citadel'] },
  { id: 'shinko', label: '신코', words: ['신코', 'shinko'] },
  { id: 'bootybuilder', label: '부티빌더', words: ['부티빌더', '부티 빌더', 'booty builder', 'bootybuilder'] },
  { id: 'freemotion', label: '프리모션', words: ['프리모션', 'freemotion'] },
  { id: 'gymleco', label: '짐레코', words: ['짐레코', 'gymleco'] },
  { id: 'focus', label: '포커스', words: ['포커스', 'focus'] },
  { id: 'dynamic', label: '다이나믹', words: ['다이나믹', 'dynamic'] },
  { id: 'technogym', label: '테크노짐', words: ['테크노짐', 'technogym'] },
  { id: 'legend', label: '레전드', words: ['레전드', 'legend'] },
  { id: 'precor', label: '프리코', words: ['프리코', 'precor'] },
  { id: 'drax', label: '드랙스', words: ['드랙스', 'drax'] },
];

const BY_ID = new Map(BRANDS.map(b => [b.id, b]));
export const brandLabel = id => BY_ID.get(id)?.label ?? (id || '');
// 검색용 표기. 이름을 알아보려고 쓰는 낱말(DY 로우, MTS)은 검색에 넣으면 엉뚱한 종목까지 걸리므로 따로 둔다.
export const brandWords = id => BY_ID.get(id)?.say ?? BY_ID.get(id)?.words ?? [];

export function guessBrand(name) {
  const n = ` ${String(name || '').toLowerCase()} `;
  for (const b of BRANDS) {
    if (b.not?.test(n)) continue;
    if (b.words.some(w => n.includes(w))) return b.id;
  }
  return null;
}
