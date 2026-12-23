import { classify } from './classify.js';
import { isDateKey } from './dates.js';
import { newKey } from './workout.js';

// 전에 쓰던 '트레이닝 버디'의 전체 수치 백업 파일을 이 앱의 모양으로 바꾼다.
// 운동 기록만 옮긴다. 식단과 몸무게는 이 앱에 자리가 없어서 읽지 않는다.
export const BUDDY_FORMAT = 'junsu-training-v1';

const PART = {
  광배: ['등', '광배'], 중부등: ['등', '중부등'], 척추기립근: ['등', '기립근'], 전면어깨: ['어깨', '전면 어깨'], 측면어깨: ['어깨', '측면 어깨'], 후면어깨: ['어깨', '후면 어깨'],
  이두: ['이두', '이두'], 삼두: ['삼두', '삼두'], 대퇴사두: ['하체', '대퇴사두'], 햄스트링: ['하체', '햄스트링'], 내전근: ['하체', '내전근'], 종아리: ['하체', '종아리'], 둔근: ['둔근', '둔근'], 복부: ['복근', '복근'],
};
const BASIS = { display: 'stack', perSide: 'side', perDumbbell: 'db', assistance: 'assist', bodyweight: 'body' };
const TYPE = { cable: 'cable', smith: 'smith', barbell: 'barbell', dumbbell: 'dumbbell', bodyweight: 'body' };
const KIND = { warmup: 'warmup', assisted: 'assist', partial: 'partial' };
const squash = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const isMap = x => x != null && typeof x === 'object' && !Array.isArray(x);
const validExercise = e => isMap(e) && (e.sets == null || (Array.isArray(e.sets) && e.sets.every(isMap)));

function toExercise(e, id) {
  const guess = classify(e.name), prime = e.targets?.find(t => t.role === 'primary')?.muscle;
  const type = TYPE[e.equipment] ?? guess.type;
  if (type !== 'cardio') delete guess.mode;
  const basis = e.loadBasis === 'total' ? (type === 'barbell' ? 'bar' : 'plates') : BASIS[e.loadBasis] ?? guess.basis;
  const [m, s] = prime === '가슴' ? ['가슴', guess.m === '가슴' ? guess.s : '중간 가슴'] : PART[prime] ?? [guess.m, guess.s];
  return { id, name: e.name.trim(), ...guess, m, s, type, basis, unit: e.weightUnit ?? 'kg', step: type === 'dumbbell' ? 2 : 5, gyms: [] };
}

const toSet = (s, unit) => ({
  w: s.weight ?? null, r: s.reps, rir: s.rir ?? (s.rpe != null ? Math.max(0, 10 - s.rpe) : null), ok: 1,
  ...((s.weightUnit ?? unit) === 'lb' ? { u: 'lb' } : {}), ...(KIND[s.type] ? { t: KIND[s.type] } : {}),
});

export function convertBuddy(json) {
  if (json?.format !== BUDDY_FORMAT || !Array.isArray(json.workouts)) throw new Error('트레이닝 버디 백업 파일이 아니에요.');
  for (const w of json.workouts) {
    if (!isDateKey(w?.date)) throw new Error('백업 파일에 잘못된 날짜가 있어요.');
    const list = w.exercises ?? [];
    if (!Array.isArray(list) || !list.every(validExercise)) throw new Error('백업 파일의 운동 기록을 읽을 수 없어요.');
  }
  const catalog = {}, gyms = [], days = {};
  const gymId = name => {
    const label = name?.trim();
    if (!label) return null;
    let g = gyms.find(x => x.name === label);
    if (!g) gyms.push(g = { id: `bg_${squash(label)}`, name: label });
    return g.id;
  };
  // 버디는 하루에 여러 번 적을 수 있고 이 앱은 하루가 한 장이다. 순서대로 이어 붙이고, 헬스장이 달랐으면 메모에 남긴다.
  for (const w of [...json.workouts].sort((a, b) => a.date.localeCompare(b.date) || (a.sessionOrder ?? 0) - (b.sessionOrder ?? 0))) {
    const gym = gymId(w.gym), day = (days[w.date] ??= { date: w.date, gym, memo: '', items: [] });
    const other = gym !== day.gym && w.gym ? `${w.sessionOrder ?? 2}번째 운동은 ${w.gym.trim()}` : '';
    day.memo = [day.memo, other, w.note?.trim()].filter(Boolean).join(' / ');
    for (const e of w.exercises ?? []) {
      if (!e.name?.trim() || !e.sets?.length) continue;
      const id = `b_${squash(e.name)}`, ex = (catalog[id] ??= toExercise(e, id));
      if (gym && !ex.gyms.includes(gym)) ex.gyms.push(gym);
      const memo = e.sets.map((s, i) => s.note?.trim() && `${i + 1}세트 ${s.note.trim()}`).filter(Boolean).join(' / ');
      day.items.push({ k: newKey(), ex: id, ...(memo ? { memo } : {}), sets: e.sets.map(s => toSet(s, e.weightUnit)) });
    }
  }
  const dates = Object.keys(days).filter(d => days[d].items.length).sort();
  const sets = dates.reduce((n, d) => n + days[d].items.reduce((a, it) => a + it.sets.length, 0), 0);
  return { days, catalog, settings: { gyms }, report: { days: dates.length, sets, from: dates[0] ?? null, to: dates.at(-1) ?? null } };
}
