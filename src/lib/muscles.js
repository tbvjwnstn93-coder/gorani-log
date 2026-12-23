// 부위 분류. crop은 그 부위 밭에 심는 작물이고, tone은 화면에서 쓰는 작물 색이다.
export const MUSCLES = [
  { id: '가슴', subs: ['윗가슴', '중간 가슴', '아랫가슴'], tone: 'pink', crop: '비트' },
  { id: '등', subs: ['광배', '중부등', '승모', '기립근'], tone: 'green', crop: '배추' },
  { id: '어깨', subs: ['전면 어깨', '측면 어깨', '후면 어깨'], tone: 'yellow', crop: '옥수수' },
  { id: '하체', subs: ['대퇴사두', '햄스트링', '내전근', '종아리'], tone: 'purple', crop: '가지' },
  { id: '둔근', subs: ['둔근', '중둔근'], tone: 'lilac', crop: '적양파' },
  { id: '이두', subs: ['이두', '전완'], tone: 'orange', crop: '당근' },
  { id: '삼두', subs: ['삼두'], tone: 'red', crop: '고추' },
  { id: '복근', subs: ['복근', '옆구리'], tone: 'blue', crop: '도라지' },
  { id: '유산소', subs: ['유산소', '수업'], tone: 'mint', crop: '박하' },
];

const BY_ID = new Map(MUSCLES.map(m => [m.id, m]));
export const muscle = id => BY_ID.get(id) ?? MUSCLES[8];
export const toneOf = id => muscle(id).tone;
export const muscleOfSub = sub => MUSCLES.find(m => m.subs.includes(sub))?.id ?? null;

// 기구 종류
export const TYPES = [
  { id: 'plate', label: '원판 머신' },
  { id: 'pin', label: '핀 머신' },
  { id: 'cable', label: '케이블' },
  { id: 'barbell', label: '바벨' },
  { id: 'dumbbell', label: '덤벨' },
  { id: 'smith', label: '스미스' },
  { id: 'body', label: '맨몸' },
  { id: 'cardio', label: '유산소' },
];
export const typeLabel = id => TYPES.find(t => t.id === id)?.label ?? '';

// 적은 숫자가 무엇을 뜻하는지
export const BASES = [
  { id: 'stack', label: '기구 표시값', short: '표시값' },
  { id: 'plates', label: '원판 합계', short: '원판 합계' },
  { id: 'side', label: '한쪽 원판', short: '한쪽' },
  { id: 'bar', label: '바 포함 전체', short: '바 포함' },
  { id: 'db', label: '덤벨 한 개', short: '한 개' },
  { id: 'assist', label: '보조 무게', short: '보조 무게' },
  { id: 'body', label: '맨몸 / 체중', short: '체중' },
];
export const basisLabel = id => BASES.find(b => b.id === id)?.label ?? '';
export const basisShort = id => BASES.find(b => b.id === id)?.short ?? '';
