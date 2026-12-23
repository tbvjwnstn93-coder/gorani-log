import { guessBrand } from './brands.js';
import { muscleOfSub } from './muscles.js';

// 종목 이름만 보고 부위, 기구 종류, 중량 기준을 짐작한다.
// 새 종목을 만들 때 미리 채워 주는 용도라, 틀리면 사용자가 고치면 된다.
// 위에서부터 먼저 맞는 규칙을 쓴다(순서가 뜻을 가진다).
const SUB_RULES = [
  [/팀\s*버핏|크로스핏|수업|클래스|요가|필라테스|스피닝|복싱/, '수업'],
  [/트레드밀|러닝|런닝|달리기|조깅|사이클|자전거|스텝밀|스텝퍼|천국의\s*계단|로잉|유산소|걷기|줄넘기|등산|하이킹|수영|treadmill|cycle/, '유산소'],
  [/토르소|torso|옆구리|사이드\s*벤드|오블리크\s*트위스트/, '옆구리'],
  [/크런치|crunch|(레그|니)\s*레이즈|플랭크|싯\s*업|윗몸|업도미널|abdominal|복근|복부|ab\s*(wheel|롤)/, '복근'],
  [/카프|calf|종아리/, '종아리'],
  [/레그\s*컬|leg\s*curl|루마니안|\brdl\b|햄스트링|굿모닝|스티프|데드리프트|deadlift/, '햄스트링'],
  [/백\s*익스텐션|back\s*extension|하이퍼|기립근/, '기립근'],
  [/어브덕|abduct|외전/, '중둔근'],
  [/어덕션|adduct|내전/, '내전근'],
  [/힙\s*쓰러|hip\s*thrust|글루트|glute|힙\s*프레스|힙\s*킥|브릿지/, '둔근'],
  [/레그\s*익스|leg\s*ext|스쿼|squat|레그\s*프레스|leg\s*press|핵\s*(프레스|스)|런지|lunge|스플릿|스텝\s*업/, '대퇴사두'],
  [/하부\s*승모|능형근/, '중부등'],
  [/리어\s*델|rear\s*delt|레어\s*델|리버스|벤트\s*오버\s*레터럴|bent\s*over\s*lateral|페이스\s*풀|face\s*pull|후면|\bl\s*레이즈/, '후면 어깨'],
  [/사레레|레터럴\s*레이즈|래터럴\s*레이즈|사이드\s*레이즈|lateral\s*raise|업라이트/, '측면 어깨'],
  [/숄더|shoulder|오버헤드\s*프레스|\bohp\b|밀리터리|넥\s*프레스|프론트.*레이즈|아놀드/, '전면 어깨'],
  [/슈러그|shrug/, '승모'],
  [/어시스트\s*(풀|친)|chin\s*\/\s*dip|assisted\s*(pull|chin)/, '광배'],
  [/이두|바이셉|bicep/, '이두'],
  [/삼두|(푸쉬|푸시)\s*다운|push\s*down|트라이셉|tricep|오버헤드\s*익스|스컬\s*크러|클로즈\s*그립|딥스|\bdips?\b|킥백/, '삼두'],
  [/(?<!버티)컬|curl/, '이두'],
  [/로우|\brow\b|롱\s*풀|티\s*바|t-?bar/, '중부등'],
  [/풀\s*다운|pull\s*down|풀\s*업|pull\s*up|친\s*업|chin|암\s*풀|(?<!플)랫|\blat\b|풀오버\s*머신/, '광배'],
  [/인클라인|incline|윗가슴/, '윗가슴'],
  [/디클라인|decline|아랫가슴/, '아랫가슴'],
  [/벤치|체스트|chest|펙|pec|플라이|\bfly\b|(푸쉬|푸시)\s*업|크로스\s*오버|풀오버|가슴/, '중간 가슴'],
];

const TYPE_RULES = [
  [/트레드밀|러닝|런닝|달리기|조깅|사이클|자전거|스텝|천국의|로잉|유산소|걷기|줄넘기|등산|하이킹|수영|버핏|크로스핏|수업|클래스|요가|필라테스|스피닝|복싱/, 'cardio'],
  [/스미스|smith/, 'smith'],
  [/덤벨|dumbbell/, 'dumbbell'],
  [/케이블|cable|(푸쉬|푸시)\s*다운|암\s*풀|페이스\s*풀|롱\s*풀|로프|크로스\s*오버/, 'cable'],
  [/사레레/, 'dumbbell'],
  [/바벨|barbell|이지바|데드리프트|deadlift|밀리터리|스컬\s*크러|라잉\s*트라이셉|클로즈\s*그립\s*벤치/, 'barbell'],
];
const PLATE_BRANDS = new Set(['hammer', 'gym80', 'nautilus', 'usp', 'atlantis', 'arsenal', 'watson', 'panatta', 'prime', 'citadel', 'terzu', 'bootybuilder', 'legend']);

function guessType(n, brand) {
  if (/어시스트|assist/.test(n)) return 'pin';
  for (const [re, type] of TYPE_RULES) if (re.test(n)) return type;
  if (!brand && /풀\s*업|친\s*업|(푸쉬|푸시)\s*업|(레그|니)\s*레이즈|플랭크|싯\s*업|맨몸|딥스$/.test(n)) return 'body';
  if (/원판|플레이트|plate|레버리지|leverage|iso-?\s*lateral|티\s*바|t-?bar|핵\s*(프레스|스)/.test(n)) return 'plate';
  if (brand) return PLATE_BRANDS.has(brand) ? 'plate' : 'pin';
  if (/머신|machine|익스텐션|레그\s*컬|덕션|레그\s*프레스|leg\s*press|체스트\s*프레스|(?<!플)랫|플라이|\bfly\b/.test(n)) return 'pin';
  if (/스쿼트|벤치\s*프레스|로우|프레스|컬|런지/.test(n)) return 'barbell';
  return 'pin';
}

const BASIS_OF_TYPE = { plate: 'plates', pin: 'stack', cable: 'stack', barbell: 'bar', dumbbell: 'db', smith: null, body: 'body', cardio: null };

export function classify(name, { muscleHint = null } = {}) {
  const n = String(name || '').toLowerCase();
  const brand = guessBrand(n);
  let s = null;
  for (const [re, sub] of SUB_RULES) if (re.test(n)) { s = sub; break; }
  let m = s ? muscleOfSub(s) : null;
  // 원본 앱이 부위를 알려 줬는데 짐작과 다르면, 큰 부위는 원본을 따른다. 단 이름이 확실한 하체/둔근 구분은 이름을 따른다.
  if (muscleHint && m !== muscleHint && !(['하체', '둔근'].includes(m) && ['하체', '둔근', '등'].includes(muscleHint))) { m = muscleHint; s = null; }
  if (!m) m = muscleHint ?? '가슴';
  const type = guessType(n, brand);
  const assist = /어시스트|assist/.test(n);
  return {
    m, s, brand, type,
    basis: assist ? 'assist' : BASIS_OF_TYPE[type],
    unit: 'kg',
    ...(type === 'cardio' ? { mode: 'time' } : {}),
  };
}
