import { hasWorkout, countsStrength } from './workout.js';
import { toKg } from './units.js';
import { recordCount } from './records.js';

// 고라니 밭. 점수나 재화는 없고 규칙은 두 가지뿐이다.
// 1) 세트를 하나 마치면 그 부위 밭에 작물이 한 포기 자란다. 주가 바뀌면 고라니가 다 먹어 치우고 새로 시작한다.
// 2) 운동한 날이 쌓이면 고라니가 자라고(어깨와 송곳니), 더 높은 것을 뛰어넘는다.

export const NAME_MAX = 8;
export const NAMES = [
  { name: '고라니', why: '있는 그대로' },
  { name: '고란이', why: '사람 이름처럼' },
  { name: '들라니', why: '무거운 걸 들라니 들게요' },
  { name: '뛰라니', why: '일단 뛰고 봐요' },
  { name: '더하라니', why: '한 세트만 더 하라니' },
];

// 고라니의 성장. muscle은 어깨와 팔, tusk는 송곳니 길이(0~1).
// 고라니는 뿔이 없다. 성탄 전날과 성탄절 이틀만 뿔 머리띠와 빨간 코를 단다.
export const isXmas = d => d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25);

export const STAGES = [
  { at: 0, name: '아기 고라니', muscle: 0.02, tusk: 0, fawn: true, note: '등에 흰 점이 있어요. 크면 없어져요.' },
  { at: 1, name: '풀 뜯는 고라니', muscle: 0.12, tusk: 0, note: '일단 먹고 시작해요.' },
  { at: 20, name: '송곳니 난 고라니', muscle: 0.3, tusk: 0.24, note: '고라니는 뿔 대신 송곳니가 자라요.' },
  { at: 60, name: '잘 뛰는 고라니', muscle: 0.48, tusk: 0.46, note: '울타리가 낮아 보이기 시작했어요.' },
  { at: 120, name: '어깨 넓은 고라니', muscle: 0.68, tusk: 0.66, note: '문을 옆으로 지나가요.' },
  { at: 220, name: '갈대밭 대장', muscle: 0.85, tusk: 0.84, note: '이 동네 풀은 다 제 거예요.' },
  { at: 365, name: '전설의 고라니', muscle: 1, tusk: 1, note: '한 번 울면 옆 마을까지 들려요.' },
];

// 뛰어넘는 것들. at번째 운동 날에 넘는다. tall은 높이, says는 눌렀을 때 하는 말.
export const HURDLES = [
  { id: 'ditch', at: 1, name: '도랑', tall: '0.3m', says: '첫 점프였어요. 발은 젖었어요.' },
  { id: 'cabbage', at: 5, name: '배추', tall: '0.4m', says: '넘으려다 한 입 먹었어요.' },
  { id: 'jars', at: 12, name: '장독대', tall: '0.9m', says: '된장 냄새 맡고 잠깐 멈췄어요.' },
  { id: 'fence', at: 22, name: '나무 울타리', tall: '1.2m', says: '밭 주인이 어제 쳤대요.' },
  { id: 'scarecrow', at: 35, name: '허수아비', tall: '1.7m', says: '눈 마주치고 3초 굳었어요.' },
  { id: 'corn', at: 50, name: '옥수수밭', tall: '2.1m', says: '넘고 나서 길을 잃었어요.' },
  { id: 'tractor', at: 70, name: '트랙터', tall: '2.6m', says: '시동 걸리기 전에 넘었어요.' },
  { id: 'greenhouse', at: 90, name: '비닐하우스', tall: '3m', says: '위에서 보니 상추가 많았어요.' },
  { id: 'hut', at: 115, name: '원두막', tall: '3.6m', says: '수박은 안 건드렸어요. 진짜로요.' },
  { id: 'house', at: 145, name: '기와집', tall: '5m', says: '지붕에 발자국이 하나 남았어요.' },
  { id: 'pole', at: 180, name: '전봇대', tall: '10m', says: '까치가 비켜 줬어요.' },
  { id: 'tree', at: 230, name: '느티나무', tall: '20m', says: '동네에서 제일 나이 많은 분이에요. 인사하고 넘었어요.' },
  { id: 'windmill', at: 290, name: '풍력 발전기', tall: '90m', says: '날개 사이로 지나가는 게 요령이에요.' },
  { id: 'moon', at: 365, name: '달', tall: '38만km', says: '1년이에요. 이제 넘을 게 없어요.' },
];

export const GORANI_KG = 12; // 다 자란 고라니 한 마리
export const goranis = volume => Math.floor(volume / GORANI_KG);

const rewards = [...STAGES.map(s => ({ ...s, kind: 'stage' })), ...HURDLES.map(h => ({ ...h, kind: 'hurdle' }))].sort((a, b) => a.at - b.at);

export function fieldProgress(days, records) {
  let workouts = 0, sets = 0, volume = 0, risen = 0;
  for (const [date, day] of Object.entries(days)) {
    if (!hasWorkout(day)) continue;
    workouts++;
    risen += recordCount(records[date]);
    for (const it of day.items) for (const s of it.sets) if (countsStrength(s)) {
      sets++;
      if (s.w && s.r) volume += toKg(s.w, s.u) * s.r;
    }
  }
  const upcoming = rewards.filter(r => r.at > workouts), cleared = HURDLES.filter(h => workouts >= h.at);
  return { workouts, sets, volume: Math.round(volume), risen, stage: STAGES.findLast(s => workouts >= s.at), cleared, hurdle: cleared.at(-1) ?? null, next: upcoming[0] ?? null, upcoming, since: rewards.findLast(r => r.at <= workouts)?.at ?? 0 };
}

// 이번 운동으로 새로 생긴 것. 운동을 마치고 보여 준다.
export const unlockedAt = workouts => rewards.filter(r => r.at === workouts);
