import { DEFAULTS } from '../lib/defaults.js';
import { addDays, dowIndex, todayKey } from '../lib/dates.js';
import { kv } from './kv.js';
import { pullKey, pullMany, ticketsOf } from '../lib/gacha.js';
import { applyMany, attachBackend, attachCache, resetStore, restore, status } from './store.js';

// 로그인 없이 둘러보기. 지어낸 기록으로 채우고, 이 기기 안에만 저장한다.
const PLAN = {
  1: [['바벨 벤치프레스', 60, 10], ['인클라인 덤벨 벤치프레스', 24, 10], ['케이블 크로스오버', 15, 15], ['케이블 푸쉬다운', 25, 12]],
  2: [['풀업', null, 8], ['바벨로우', 60, 10], ['랫풀다운', 50, 12], ['바벨컬', 25, 10]],
  4: [['바벨 스쿼트', 80, 8], ['레그프레스', 160, 12], ['시티드 레그컬', 40, 12], ['카프레이즈', 60, 15]],
  5: [['바벨 오버헤드프레스', 35, 8], ['사레레', 8, 15], ['페이스풀', 20, 15], ['행잉 레그레이즈', null, 12]],
};

export function sampleDays(until, weeks = 10) {
  const out = {};
  for (let i = weeks * 7; i >= 1; i--) {
    const date = addDays(until, -i), plan = PLAN[dowIndex(date)];
    if (!plan) continue;
    const grown = Math.floor((weeks * 7 - i) / 14), t0 = Date.parse(`${date}T11:00:00Z`);
    out[date] = { date, gym: 'demo1', memo: '', items: plan.map(([name, w, r], n) => ({ k: `${date}${n}`, ex: `d_${name.replace(/\s+/g, '')}`, sets: [0, 1, 2].map(s => ({ w: w == null ? null : w + grown * 2.5, r: r - (s === 2 ? 1 : 0) + (i % 3 === 0 ? 1 : 0), rir: [2, 2, 1][s], ok: 1, at: t0 + (n * 3 + s) * 170e3 })) })) };
  }
  return out;
}

// 한 주쯤 뽑기를 해 온 사람처럼 채운다. 늘 같은 순서로 나오게 정해진 씨앗을 쓴다.
const EAT = { 1: ['chicken', 'egg', 'shake'], 2: ['chicken', 'meat', 'shake'], 4: ['egg', 'tuna', 'meat'], 5: ['chicken', 'fish'], 6: ['egg', 'meat', 'shake'] };
const WALK = { 2: ['걷기', 35], 6: ['달리기', 22] };
function sampleCare(all, until) {
  for (let i = 6; i >= 1; i--) {
    const date = addDays(until, -i), n = dowIndex(date), at = Date.parse(`${date}T12:30:00Z`);
    if (!EAT[n] && !WALK[n]) continue;
    const day = (all[date] ??= { date, gym: null, memo: '', items: [] });
    if (EAT[n]) day.protein = EAT[n];
    if (WALK[n]) day.items.push({ k: `${date}w`, ex: `d_${WALK[n][0]}`, sets: [{ sec: WALK[n][1] * 60, km: null, ok: 1, at }] });
  }
}
function sampleGame(all, catalog, until) {
  let s = 11; const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x80000000; };
  const LEFT = 50, at = addDays(until, -6), pulls = pullMany([], 3, { rnd, pickup: null }).map(p => ({ ...p, at }));   // 둘러보는 사람이 마음껏 뽑아 보게 넉넉히 둔다
  return { [pullKey(Date.parse(`${at}T12:00:00Z`), '00')]: pulls, gift: LEFT - ticketsOf(all, catalog, { gift: 1000, pulls }) + 1000 };
}

const SAMPLE = 3; // 지어낸 기록의 모양을 바꾸면 올린다. 옛 둘러보기 기록은 버리고 새로 채운다
export async function startDemo({ empty = false } = {}) {
  resetStore();
  const old = await kv.get('state:demo').catch(() => undefined);
  attachCache({ save: s => kv.set('state:demo', s) });
  attachBackend({ saveDay: async () => {}, saveMeta: async () => {}, saveMany: async () => {} });
  if (old?.settings?.sample === SAMPLE) restore(old);
  else if (empty) applyMany({ settings: { sample: SAMPLE } });
  else {
    const names = new Set([...Object.values(PLAN).flat().map(x => `d_${x[0].replace(/\s+/g, '')}`), ...Object.values(WALK).map(x => `d_${x[0]}`)]);
    const all = sampleDays(todayKey()), catalog = Object.fromEntries(DEFAULTS.filter(e => names.has(e.id)).map(({ base, ...e }) => [e.id, { ...e, gyms: ['demo1'], step: e.type === 'dumbbell' ? 2 : 5 }]));
    sampleCare(all, todayKey());
    applyMany({ days: all, catalog, settings: { sample: SAMPLE, gyms: [{ id: 'demo1', name: '동네 헬스장' }], ...sampleGame(all, catalog, todayKey()) } });
  }
  status.value = { ...status.value, ready: true };
}
export const endDemo = async () => { await kv.del('state:demo'); resetStore(); };
