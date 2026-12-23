import { counts, isDone } from './workout.js';
import { addDays } from './dates.js';

// 라니 뽑기. 돈은 들지 않고, 뽑기권은 그날 실제로 한 것을 적어야 받는다. 누르기만 해서 받는 길은 없다.
// 무게나 세트 수로 더 주지 않는다. 많이 할수록 이득이면 무리하게 되기 때문이다. 하루에 받을 수 있는 장수가 정해져 있다.
export const PAY = { workout: 2, cardio: 1, protein: 1 };
export const DAY_MAX = 4;
export const WORK_SETS = 5;                   // 본세트 다섯 개부터 운동한 날로 친다
export const CARDIO_MIN = 10;                 // 유산소는 하루에 모두 더해 10분부터
export const MEALS = 3;                       // 단백질은 하루 세 번. 한 번은 20g쯤
export const SINCE = '2026-12-23';            // 뽑기가 생긴 날. 그 전 기록은 뽑기권이 되지 않는다
export const RATE = { 5: 0.03, 4: 0.17 };     // 나머지는 별 셋
export const SOFT = 10, HARD = 40;            // 10번 안에 별 넷 이상, 40번 안에 별 다섯
export const GIFT = 10;                       // 시작 선물. 첫 10번 안에는 별 다섯이 하나 꼭 나온다
export const MAX_COPY = 4;                    // 처음 한 장 + 돌파 세 번

// 단백질을 고르는 음식. 한 번에 20g쯤 되는 양으로 적었다.
export const FOODS = [
  { id: 'chicken', name: '닭가슴살', much: '1팩' }, { id: 'meat', name: '고기', much: '손바닥만큼' }, { id: 'egg', name: '달걀', much: '3개' }, { id: 'shake', name: '프로틴', much: '1잔' },
  { id: 'fish', name: '생선', much: '큰 한 토막' }, { id: 'tuna', name: '참치캔', much: '1캔' }, { id: 'tofu', name: '두부', much: '반 모 넘게' }, { id: 'etc', name: '다른 것', much: '20g쯤' },
];
export const food = id => FOODS.find(f => f.id === id) ?? FOODS.at(-1);

// 이름이 모두 '~라니'로 끝난다. part는 나중에 원정에서 쓸 부위. season은 그 달에만 픽업으로 나온다.
export const RANI = [
  { id: 'chef', name: '먹으라니', star: 3, part: '복근', says: '단백질부터 먹으라니.' },
  { id: 'sleep', name: '자라니', star: 3, part: '등', says: '지금이 몇 시인데. 얼른 자라니.' },
  { id: 'office', name: '일하라니', star: 3, part: '어깨', says: '퇴근했으면 운동하라니.' },
  { id: 'rest', name: '쉬라니', star: 3, part: '유산소', says: '쉬는 날엔 그냥 쉬라니.' },
  { id: 'wash', name: '씻으라니', star: 3, part: '이두', says: '땀 흘렸으면 씻으라니.' },
  { id: 'drink', name: '마시라니', star: 3, part: '유산소', says: '세트마다 물 마시라니.' },
  { id: 'padding', name: '입으라니', star: 3, part: '가슴', says: '밖에 추우니까 입으라니.' },
  { id: 'hike', name: '걸으라니', star: 3, part: '하체', says: '한 정거장은 걸으라니.' },
  { id: 'lift', name: '들라니', star: 3, part: '가슴', says: '무거우면 같이 들라니.' },
  { id: 'run', name: '뛰라니', star: 3, part: '하체', says: '신호 바뀌기 전에 뛰라니.' },
  { id: 'kick', name: '킥라니', star: 4, part: '둔근', says: '헬멧은 꼭 쓰라니.' },
  { id: 'swim', name: '헤엄치라니', star: 4, part: '등', says: '냇물쯤은 그냥 건너라니.' },
  { id: 'dance', name: '춤추라니', star: 4, part: '유산소', says: '쉬는 시간엔 춤추라니.' },
  { id: 'ninja', name: '숨으라니', star: 4, part: '삼두', says: '조용히 하고 숨으라니.' },
  { id: 'rider', name: '배달하라니', star: 4, part: '하체', says: '식기 전에 배달하라니.' },
  { id: 'photo', name: '찍으라니', star: 4, part: '이두', says: '펌핑됐을 때 찍으라니.' },
  { id: 'fire', name: '불끄라니', star: 4, part: '어깨', says: '근육에 불나면 불끄라니.' },
  { id: 'magic', name: '마법부리라니', star: 4, part: '복근', says: '통증아 사라지라니.' },
  { id: 'space', name: '우주가라니', star: 5, part: '어깨', says: '달까지 가라니. 그래서 왔어요.' },
  { id: 'king', name: '다스리라니', star: 5, part: '가슴', says: '오늘은 하체 하라니. 어명이니라.' },
  { id: 'fox', name: '홀리라니', star: 5, part: '둔근', says: '한 세트만 더 하고 가라니.' },
  { id: 'dragon', name: '날라니', star: 5, part: '등', says: '뛰지 말고 날라니. 진짜 날았어요.' },
  { id: 'guard', name: '지키라니', star: 5, part: '복근', says: '허리는 꼭 지키라니.' },
  { id: 'fight', name: '싸우라니', star: 5, part: '삼두', says: '어제의 나랑 싸우라니.' },
  { id: 'sleigh', name: '썰매끌라니', star: 5, part: '하체', season: 12, says: '루돌프 대신 끌라니. 배달은 해야죠.' },
];
export const rani = id => RANI.find(r => r.id === id);
// 달마다 돌아가는 픽업. 계절 라니가 있는 달은 그 라니다.
const FIVES = RANI.filter(r => r.star === 5 && !r.season);
export const pickupOf = (year, month) => RANI.find(r => r.season === month) ?? FIVES[(year * 12 + month) % FIVES.length];

export const owned = pulls => { const n = {}; for (const p of pulls) n[p.id] = (n[p.id] ?? 0) + 1; return n; };

// 한 번 뽑는다. rnd는 0 이상 1 미만의 수를 돌려주는 함수.
export function pullOne(pulls, { rnd, pickup, pool = RANI }) {
  const n = pulls.length, star = i => rani(pulls[i].id).star;
  let since5 = 0, since4 = 0;
  for (let i = n - 1; i >= 0 && star(i) < 5; i--) since5++;
  for (let i = n - 1; i >= 0 && star(i) < 4; i--) since4++;
  const first = n < GIFT && n === since5; // 첫 10번 안에 별 다섯이 아직 없다
  let s = rnd() < RATE[5] || since5 + 1 >= HARD || (first && n === GIFT - 1) ? 5 : rnd() < RATE[4] / (1 - RATE[5]) || since4 + 1 >= SOFT ? 4 : 3;
  const have = owned(pulls), any = list => list[Math.floor(rnd() * list.length)];
  if (s < 5) return { id: any(pool.filter(r => r.star === s)).id };
  // 별 다섯: 절반은 이달의 픽업. 지난번에 픽업이 아니었으면 이번에는 꼭 픽업이다. 나머지는 아직 없는 라니부터 나온다.
  const last = pulls.findLast(p => rani(p.id).star === 5), up = pickup && pool.some(r => r.id === pickup.id);
  if (up && (last?.lost || rnd() < 0.5)) return { id: pickup.id };
  const rest = pool.filter(r => r.star === 5 && !r.season && r.id !== pickup?.id), fresh = rest.filter(r => !have[r.id]);
  return { id: any(fresh.length ? fresh : rest).id, ...(up && { lost: 1 }) };
}
export function pullMany(pulls, times, opt) {
  const got = [];
  for (let i = 0; i < times; i++) got.push(pullOne([...pulls, ...got], opt));
  return got;
}
export const left5 = pulls => { let n = 0; for (let i = pulls.length - 1; i >= 0 && rani(pulls[i].id).star < 5; i--) n++; const pity = HARD - n; return pulls.length < GIFT && n === pulls.length ? Math.min(pity, GIFT - n) : pity; };

// 그날 한 것. 모두 기록에서 센다. 유산소는 시간, 단백질은 먹은 것을 적은 횟수로 안다.
export function careOf(day, catalog) {
  let sets = 0, sec = 0, km = 0;
  for (const it of day?.items ?? []) {
    if (catalog[it.ex]?.mode !== 'time') { sets += it.sets.filter(counts).length; continue; }
    for (const x of it.sets) if (isDone(x)) { sec += x.sec ?? 0; if (!x.sec) km += x.km ?? 0; }
  }
  const meals = day?.protein?.length ?? 0;
  return { workout: sets >= WORK_SETS, cardio: sec >= CARDIO_MIN * 60 || km >= 1, protein: meals >= MEALS, sets, min: Math.floor(sec / 60), meals };
}
export const payOf = care => Object.entries(PAY).reduce((n, [k, v]) => n + (care[k] ? v : 0), 0);
// 남은 뽑기권 = 시작 선물 + 뽑기가 생긴 날부터 한 것 - 뽑은 횟수. 따로 적어 두지 않으므로 기록과 어긋나지 않는다.
export function ticketsOf(days, catalog, game, since = SINCE) {
  let n = GIFT + (game.gift ?? 0) - game.pulls.length;
  for (const [date, day] of Object.entries(days)) if (date >= since) n += payOf(careOf(day, catalog));
  return Math.max(0, n);
}
// 유산소와 단백질을 바로 적을 수 있는 날. 깜빡한 날을 위해 어제까지 열어 둔다.
export const canCheck = (date, today) => date === today || date === addDays(today, -1);

// ── 뽑은 기록을 두는 곳 ──
// 한 번 뽑을 때마다 설정 문서에 새 칸을 하나 만든다. 칸이 따로라서 두 기기에서 뽑아도 서로 덮어쓰지 않는다.
// 이름에 시각이 들어 있어 이름 순서가 곧 뽑은 순서다.
const PULL = 'pull_';
export const pullKey = (time, salt) => `${PULL}${time.toString(36).padStart(9, '0')}${salt}`;
export const isPullKey = k => k.startsWith(PULL);
export function readGame(settings) {
  const pulls = Object.keys(settings).filter(isPullKey).sort().flatMap(k => settings[k] ?? []).filter(p => rani(p.id));
  return { pulls, lead: settings.lead ?? null, gift: settings.gift ?? 0 };
}
