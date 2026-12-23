// 검사용으로 지어낸 기록. 실제 사용자 기록이 아니다.
export const catalog = {
  bench: { id: 'bench', name: '바벨 벤치프레스', m: '가슴', s: '중간 가슴', type: 'barbell', basis: 'bar', unit: 'kg', gyms: ['g1'] },
  hammer: { id: 'hammer', name: '해머 인클라인 프레스', m: '가슴', s: '윗가슴', brand: 'hammer', type: 'plate', basis: 'plates', unit: 'kg', gyms: ['g2'] },
  row: { id: 'row', name: 'Hammer Low Row', m: '등', s: '중부등', brand: 'hammer', type: 'plate', basis: 'plates', unit: 'kg', gyms: ['g2'] },
  fly: { id: 'fly', name: '다이나믹 체스트플라이', m: '가슴', s: '중간 가슴', brand: 'dynamic', type: 'pin', basis: 'stack', unit: 'lb', gyms: [] },
  assist: { id: 'assist', name: '어시스트 풀업', m: '등', s: '광배', type: 'pin', basis: 'assist', unit: 'kg', gyms: [] },
  legraise: { id: 'legraise', name: '행잉 레그레이즈', m: '복근', s: '복근', type: 'body', basis: 'body', unit: 'kg', gyms: [] },
  abd: { id: 'abd', name: '힙 어브덕션', m: '둔근', s: '중둔근', type: 'pin', basis: 'stack', unit: 'kg', gyms: [] },
  run: { id: 'run', name: '트레드밀', m: '유산소', s: '유산소', type: 'cardio', mode: 'time', basis: null, unit: 'kg', gyms: [] },
};
export const set = (w, r, rir = 2, extra = {}) => ({ w, r, rir, ok: 1, ...extra });
export const day = (date, items, extra = {}) => ({ date, gym: null, memo: '', items: items.map(([ex, sets, memo], i) => ({ k: `${date}-${i}`, ex, sets, ...(memo ? { memo } : {}) })), ...extra });
