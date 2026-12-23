import { SINCE, careOf, friendsOf, owned, rani, ticketRandom } from './gacha.js';
import { addDays, dowIndex, weekStart } from './dates.js';
import { PRIZE, bossOf, bossWeeks, fightOn } from './trip-save.js';

// 주간 원정. 한 주가 한 판이다. 운동한 날마다 핑계 하나와 싸우고 능력을 하나 고른다. 마지막 날에 보스를 만난다.
// 무게나 세트 수는 힘이 되지 않는다. 하루에 한 번, 한 주에 다섯 번까지만 나아가고, 쉬는 날에는 체력이 찬다.
export const STOPS = 5, TEAM = 3, HP = 40, REST = 10, ROUNDS = 8;
export { PRIZE };
const POWER = { me: 10, 3: 5, 4: 6, 5: 8, pal: 4 };   // pal: 라니가 모자랄 때 빈자리를 채우는 동네 고라니
export const FOES = [
  { id: 'alarm', name: '5분만 더', hp: 55, hit: 4, says: '알람 끄고 5분만 더 누워 있자.' },
  { id: 'cloud', name: '비 오는데', hp: 68, hit: 5, says: '비 오는데 굳이 나가야 해?' },
  { id: 'phone', name: '하나만 더 보고', hp: 82, hit: 5, says: '이 영상만 다 보고 일어나자.' },
  { id: 'tomorrow', name: '내일부터', hp: 96, hit: 6, says: '오늘 말고 내일부터 하자.' },
  { id: 'alarm', name: '진짜 5분만', hp: 112, hit: 6, says: '이번엔 진짜 5분만.' },
];
export const BOSS = { id: 'blanket', name: '이불 밖은 위험해', hp: 195, hit: 6, boss: true, says: '밖은 춥고 이불은 따뜻해.' };

export const CARDS = [
  { id: 'paw', name: '앞발 단련', text: '고라니의 힘이 5 늘어요', kind: '힘' },
  { id: 'yelp', name: '꽤애액', text: '싸움의 첫 공격이 4배로 들어가요', kind: '힘' },
  { id: 'awake', name: '물 만난 라니', text: '깨어난 라니의 힘이 2배에서 3배가 돼요', kind: '라니' },
  { id: 'front', name: '앞장서라니', text: '맨 앞 라니가 두 번씩 공격해요', kind: '라니' },
  { id: 'combo', name: '몸이 풀렸다', text: '한 바퀴 돌 때마다 모두 힘이 1 늘어요', kind: '힘' },
  { id: 'grass', name: '풀 뜯을 시간', text: '한 바퀴 돌 때마다 체력이 3 차요', kind: '체력' },
  { id: 'lunch', name: '당근 도시락', text: '최대 체력이 15 늘고 그만큼 차요', kind: '체력' },
  { id: 'thorn', name: '가시덤불', text: '맞은 만큼 그대로 돌려줘요', kind: '체력' },
  { id: 'crit', name: '네 번째 발차기', text: '네 번째 공격마다 3배로 들어가요', kind: '힘' },
  { id: 'spurt', name: '막판 스퍼트', text: '체력이 절반 아래면 모두 힘이 1.5배예요', kind: '힘' },
  { id: 'full', name: '밥심', text: '체력이 절반을 넘으면 모두 힘이 2 늘어요', kind: '체력' },
  { id: 'small', name: '작은 라니의 힘', text: '별 셋 라니의 힘이 4 늘어요', kind: '라니' },
  { id: 'split', name: '골고루', text: '이번 주에 운동한 부위마다 고라니의 힘이 1 늘어요', kind: '힘' },
  { id: 'nap', name: '쉬는 것도 운동', text: '이번 주에 쉰 날마다 모두 힘이 1 늘어요', kind: '체력' },
];
export const card = id => CARDS.find(c => c.id === id);

export const newTrip = (level = 1) => ({ level, hp: HP, max: HP, cards: [], stops: 0, rests: 0, parts: [] });
export const scale = (level, boss) => 1 + (level - 1) * (boss ? 0.08 : 0.04);
export const foeOf = (trip, boss = false) => { const f = boss ? BOSS : FOES[Math.min(trip.stops, STOPS - 1)], k = scale(trip.level, boss); return { ...f, hp: Math.round(f.hp * k), hit: Math.round(f.hit * k) }; };

// team: [{ id, copy }] 앞에서부터. awake: 깨어난 부위들. 주사위는 굴리지 않는다. 같은 팀과 능력이면 결과도 같다.
export function fight(trip, team, foe, awake) {
  const has = id => trip.cards.includes(id), log = [], max = trip.max;
  let hp = trip.hp, left = foe.hp, blows = 0;
  const crew = [{ id: 'me', power: POWER.me + (has('paw') ? 5 : 0) + (has('split') ? trip.parts.length : 0) },
    ...team.slice(0, TEAM).map(({ id, copy = 1 }, i) => { const r = rani(id), up = awake.includes(r.part); return { id, up, power: (POWER[r.star] + Math.min(3, copy - 1) + (has('small') && r.star === 3 ? 4 : 0)) * (up ? (has('awake') ? 3 : 2) : 1), twice: i === 0 && has('front') }; }),
    ...Array.from({ length: Math.max(0, TEAM - team.length) }, () => ({ id: 'pal', power: POWER.pal }))];
  for (let round = 0; round < ROUNDS && left > 0 && hp > 0; round++) {
    for (const [k, c] of crew.entries()) for (let n = c.twice ? 2 : 1; n > 0 && left > 0; n--) {
      let p = c.power + (has('combo') ? round : 0) + (has('full') && hp * 2 > max ? 2 : 0) + (has('nap') ? trip.rests : 0), big = false;
      if (has('spurt') && hp * 2 < max) p *= 1.5;
      blows++;
      if (blows === 1 && has('yelp')) { p *= 4; big = true; } else if (blows % 4 === 0 && has('crit')) { p *= 3; big = true; }
      p = Math.round(p); left = Math.max(0, left - p); log.push({ who: c.id, k, round, p, big, left, hp });
    }
    if (left <= 0) break;
    hp = Math.max(0, hp - foe.hit); log.push({ who: 'foe', round, p: foe.hit, left, hp });
    if (has('thorn') && hp > 0) { left = Math.max(0, left - foe.hit); log.push({ who: 'thorn', round, p: foe.hit, left, hp }); }
    if (has('grass') && hp > 0 && left > 0) { const h = Math.min(3, max - hp); hp += h; if (h) log.push({ who: 'heal', round, p: h, left, hp }); }
  }
  return { win: left <= 0, hp, left, log, crew };
}
// 져도 판이 끝나지 않는다. 체력 1로 달아나고 고를 능력이 하나 줄어든다.
export const afterRoad = (trip, r) => ({ ...trip, hp: Math.max(1, r.hp), stops: trip.stops + 1 });
export const offer = (trip, win, rnd) => { const pool = CARDS.filter(c => !trip.cards.includes(c.id)), out = []; while (out.length < (win ? 3 : 2) && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id); return out; };
export const take = (trip, id) => ({ ...trip, cards: [...trip.cards, id], ...(id === 'lunch' && { max: trip.max + 15, hp: trip.hp + 15 }) });
export const rest = trip => ({ ...trip, rests: trip.rests + 1, hp: Math.min(trip.max, trip.hp + REST) });
// 보스 앞에서는 푹 쉬고 체력을 가득 채운다. 많이 운동한 주가 지쳐서 불리해지지 않게 하려는 것이다.
export const ready = trip => ({ ...trip, hp: trip.max });
export const train = (trip, parts) => ({ ...trip, parts: [...new Set([...trip.parts, ...parts])] });
// 이기면 한 단계 오르고 지면 한 단계 내려간다. 한 주에 몇 번 운동하든 자기에게 맞는 단계에 머물게 된다.
export const nextLevel = (level, win) => (win ? level + 1 : Math.max(1, level - 1));

// ── 실제 기록과 잇기 ─────────────────────────────
export const levelAt = (settings, week) => bossWeeks(settings).filter(w => w < week).reduce((lv, w) => nextLevel(lv, !!bossOf(settings, w).win), 1);
export function teamOf(pulls, chosen) {
  const have = owned(pulls), ids = Array.isArray(chosen) ? [...new Set(chosen)].filter(id => have[id] && rani(id)) : friendsOf(pulls, undefined, TEAM);
  return ids.slice(0, TEAM).map(id => ({ id, copy: have[id] }));
}
function buildWeek({ settings, days, partsOf, today, since }, week) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i)), open = d => d >= since && d <= today, did = d => open(d) && careOf(days[d]).workout, rested = d => open(d) && d < today && !did(d);
  const fights = dates.map(d => ({ date: d, ...fightOn(settings, d) })).filter(f => f.n).sort((a, b) => a.n - b.n || (a.date < b.date ? -1 : 1)), level = levelAt(settings, week);
  let trip = newTrip(level), last = '';
  for (const f of fights) { trip = { ...trip, hp: Math.min(trip.max, f.hp), stops: trip.stops + 1 }; if (card(f.card) && !trip.cards.includes(f.card)) trip = take(trip, f.card); if (f.date > last) last = f.date; }
  const pending = fights.length < STOPS ? dates.find(d => did(d) && !fightOn(settings, d)) ?? null : null, until = pending ?? addDays(week, 7), parts = to => [...new Set(dates.filter(d => did(d) && d <= to).flatMap(partsOf))];
  const boss = bossOf(settings, week), full = { ...trip, parts: parts(today), rests: dates.filter(rested).length };
  trip = { ...trip, parts: parts(until), rests: dates.filter(d => rested(d) && d < until).length, hp: Math.min(trip.max, trip.hp + (fights.length ? REST * dates.filter(d => rested(d) && d > last && d < until).length : 0)) };
  return { week, level, trip, pending, full, fights, choose: fights.find(f => !card(f.card)) ?? null, won: !!boss?.win, lost: !!boss && !boss.win, boss: today >= addDays(week, 6) && fights.length > 0 && !boss?.win,
    days: dates.map(d => { const f = fightOn(settings, d); return { date: d, state: f ? (f.win ? 'won' : 'lost') : d === pending ? 'foe' : did(d) ? 'did' : rested(d) ? 'rest' : '', ...(f && { foe: FOES[Math.min(fights.findIndex(x => x.date === d), STOPS - 1)].id }) }; }) };
}
// 지금 보여 줄 원정. 일요일에는 지난주 보스가 남아 있으면 그쪽을 먼저 보여 준다.
export function tripOf(input) {
  const o = { since: SINCE, ...input }, week = weekStart(o.today, 0);
  if (dowIndex(o.today) === 0 && !o.skipLate) { const prev = buildWeek(o, addDays(week, -7)); if (!prev.won && (prev.fights.length || prev.pending)) return { ...prev, late: true }; }
  return buildWeek(o, week);
}
// 능력 후보는 계정과 날짜로 정해진다. 껐다 켜도 바뀌지 않는다.
export const offerOn = (view, fight, uid) => offer(view.trip, !!fight.win, ticketRandom(uid, `trip/${fight.date}`));
export const fightPatch = (view, result, team) => ({ [`trip_d_${view.pending}`]: { n: view.fights.length + 1, hp: Math.max(1, result.hp), win: result.win ? 1 : 0, team: team.map(t => t.id) } });
export const cardPatch = (fight, id) => ({ [`trip_d_${fight.date}`]: { n: fight.n, hp: fight.hp, win: fight.win, team: fight.team, card: id } });
export const bossPatch = (view, result, today) => ({ [`trip_b_${view.week}`]: { win: result.win ? 1 : 0, at: today } });
