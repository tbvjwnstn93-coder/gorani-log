import { countsStrength, isDone, isTimeSet } from './workout.js';
import { addDays, isDateKey, todayKey } from './dates.js';
import { didPairWorkout, pairCount, validClaim } from './pair.js';

// 라니 뽑기. 돈은 들지 않고, 뽑기권은 그날 실제로 한 것을 적어야 받는다. 누르기만 해서 받는 길은 없다.
// 무게나 세트 수로 더 주지 않는다. 많이 할수록 이득이면 무리하게 되기 때문이다. 하루에 받을 수 있는 장수가 정해져 있다.
export const PAY = { workout: 2, cardio: 1, protein: 1 };
export const DAY_MAX = 4;
export const WORK_SETS = 5;                   // 준비세트를 제외한 완료 세트
export const CARDIO_MIN = 10, CARDIO_KM = 1;  // 두 기준을 모두 채워도 한 장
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

// 밭에 풀어놓은 라니. 직접 고르기 전에는 별이 많은 라니부터, 같으면 최근에 만난 라니부터 저절로 나온다.
export const FRIENDS = 5;                     // 더 많으면 부위 팻말과 넘을 것에 가려진다
export function friendsOf(pulls, chosen, most = FRIENDS) {
  const have = [...new Set([...pulls].reverse().map(p => p.id))].filter(rani);
  if (Array.isArray(chosen)) return [...new Set(chosen)].filter(id => have.includes(id)).slice(0, FRIENDS);
  return have.sort((a, b) => rani(b).star - rani(a).star).slice(0, most);
}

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

// 종목 정보를 아직 못 받았어도 판정할 수 있게 마친 세트만 본다.
export function careOf(day) {
  let sets = 0, sec = 0, meters = 0;
  for (const it of day?.items ?? []) for (const x of it.sets) {
    if (countsStrength(x)) sets++;
    if (isTimeSet(x) && isDone(x)) {
      if (x.sec > 0) sec += Number(x.sec);
      if (x.km > 0) meters += x.km * 1000;
    }
  }
  const meals = day?.protein?.length ?? 0, km = meters / 1000;
  return { workout: sets >= WORK_SETS, cardio: sec >= CARDIO_MIN * 60 || km >= CARDIO_KM, protein: meals >= MEALS, sets, min: Math.floor(sec / 60), km, meals };
}
export const payOf = care => Object.entries(PAY).reduce((n, [k, v]) => n + (care[k] ? v : 0), 0);
// 남은 뽑기권 = 시작 선물 + 뽑기가 생긴 날부터 한 것 + 친구와 함께 받은 것 - 뽑은 횟수. 따로 적어 두지 않으므로 기록과 어긋나지 않는다.
export const eligibleDate = (date, today, since = SINCE) => date >= since && date <= today;
export function ticketsOf(days, game, since = SINCE, today = todayKey()) {
  if (game.damaged) return 0;
  let n = GIFT + (game.gift ?? 0) - game.pulls.length;
  for (const [date, day] of Object.entries(days)) if (eligibleDate(date, today, since)) n += payOf(careOf(day));
  return Math.max(0, n + pairCount(game.pair, date => didPairWorkout(days[date]), today));
}
// 유산소와 단백질을 바로 적을 수 있는 날. 깜빡한 날을 위해 어제까지 열어 둔다.
export const canCheck = (date, today) => date === today || date === addDays(today, -1);

// 기존 시각별 묶음은 그대로 둔다. 새 기록은 한 장씩 번호를 매긴다.
// 같은 계정에서 같은 번호를 열면 인터넷이 없어도 같은 추첨 순서를 따른다.
// 시드에는 계정과 번호만 쓰며 계정 식별자는 뽑기 기록에 저장하지 않는다.
const PULL = 'pull_', NUMBERED = 'pull_v2_';
const ticketPattern = /^pull_v2_(\d{9})_(\d{4}-\d{2}-\d{2})$/;
export const ticketNumber = key => Number(ticketPattern.exec(key)?.[1] ?? 0);
export const pullKey = (time, salt) => `${PULL}${time.toString(36).padStart(9, '0')}${salt}`;
export const isPullKey = k => k.startsWith(PULL);

function ticketRandom(uid, number) {
  let state = 2166136261;
  for (const c of `${uid}/${number}`) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  // Mulberry32. 한 장씩 열어도 열 장을 한꺼번에 열어도 같은 순서다.
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawTickets(game, times, uid, date) {
  const pickup = pickupOf(Number(date.slice(0, 4)), Number(date.slice(5, 7)));
  const got = [], patch = {};
  for (let i = 1; i <= times; i++) {
    const number = (game.numbered ?? 0) + i;
    const result = { ...pullOne([...game.pulls, ...got], { rnd: ticketRandom(uid, number), pickup }), at: date };
    patch[`${NUMBERED}${String(number).padStart(9, '0')}_${date}`] = [result];
    got.push(result);
  }
  return { got, patch };
}

const validPull = p => !!rani(p?.id) && (p.at === undefined || isDateKey(p.at)) && (p.lost === undefined || p.lost === 1);
// 둘러보기는 예시 운동이 이미 벌어 둔 장수만큼 시작 잔액을 조정한다.
const validGift = ({ gift, sample }) => gift === undefined || (Number.isSafeInteger(gift) && (gift >= 0 || sample != null));
export function validGameSettings(settings) {
  return !!settings && typeof settings === 'object' && !Array.isArray(settings) && !readGame(settings).damaged
    && Object.entries(settings).every(([k, v]) => !k.startsWith('pair_') || validClaim(k, v));
}
export function readGame(settings) {
  const pulls = [], slots = new Map();
  let damaged = !validGift(settings);
  for (const k of Object.keys(settings).filter(isPullKey).sort()) {
    const list = settings[k];
    if (!Array.isArray(list) || list.length === 0) { damaged = true; continue; }
    if (k.startsWith(NUMBERED)) {
      const match = ticketPattern.exec(k);
      if (!match || list.length !== 1 || !validPull(list[0]) || list[0].at !== match[2]) { damaged = true; continue; }
      const number = Number(match[1]);
      // 날짜를 달리해 같은 번호를 연 경우 먼저 연 날을 쓴다. 다른 쪽 원본도 지우지 않는다.
      if (!slots.has(number)) slots.set(number, list[0]);
    } else {
      for (const p of list) { if (validPull(p)) pulls.push(p); else damaged = true; }
    }
  }
  let numbered = 0;
  for (const [number, result] of slots) {
    if (number !== ++numbered) damaged = true;
    pulls.push(result);
  }
  const pair = Object.fromEntries(Object.entries(settings).filter(([k]) => k.startsWith('pair_')));
  const lead = settings.lead && pulls.some(p => p.id === settings.lead) ? settings.lead : null;
  return { pulls, lead, gift: damaged ? 0 : settings.gift ?? 0,
    ...(numbered && { numbered }), ...(Object.keys(pair).length && { pair }), ...(damaged && { damaged: true }) };
}
