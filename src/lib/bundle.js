import { BUDDY_FORMAT, convertBuddy } from './buddy-import.js';
import { isDateKey } from './dates.js';
import { ticketNumber, validGameSettings } from './gacha.js';
import { sameName } from './search.js';
import { countsStrength, hasWorkout, isBlank } from './workout.js';

export const BACKUP_SCHEMA = 'gorani-log.backup.v1';

export function makeBackup({ days, catalog, settings, routines }, now = new Date()) {
  // 초대 번호와 연결 상태는 백업을 공유할 때 따라가지 않는다.
  const copy = { ...settings };
  delete copy.friend;
  return { schema: BACKUP_SCHEMA, exportedAt: now.toISOString(), days, catalog, settings: copy, routines };
}

const isMap = x => x != null && typeof x === 'object' && !Array.isArray(x);
const validItem = it => typeof it?.k === 'string' && typeof it.ex === 'string' && Array.isArray(it.sets) && it.sets.every(isMap);

// 이 앱의 백업 파일과 트레이닝 버디의 백업 파일을 모두 읽는다.
export function readBundle(json, { demo = false } = {}) {
  if (json?.format === BUDDY_FORMAT) return { from: 'buddy', routines: {}, ...convertBuddy(json) };
  if (json?.schema === BACKUP_SCHEMA && isMap(json.days) && isMap(json.catalog)) {
    const settings = json.settings ?? {};
    if (!isMap(settings) || !validGameSettings(settings)) throw new Error('백업 파일의 뽑기 기록을 읽을 수 없어요. 다른 백업 파일을 골라 주세요.');
    const sample = Object.hasOwn(settings, 'sample') || settings.gift > 0;
    if (!demo && sample) throw new Error('둘러보기용 백업이에요. 예시 기록과 뽑기권이 섞이지 않도록 둘러보기에서만 가져올 수 있어요.');
    // 한 날짜라도 잘못되면 서버가 일괄 저장을 거절한다. 완료한 세트가 없는 날도 검사한다.
    for (const [date, day] of Object.entries(json.days)) {
      if (!isDateKey(date) || day?.date !== date) throw new Error('백업 파일에 잘못된 날짜가 있어요.');
      if (!Array.isArray(day.items) || !day.items.every(validItem)) throw new Error('백업 파일의 운동 기록을 읽을 수 없어요.');
      if (day.protein != null && (!Array.isArray(day.protein) || !day.protein.every(id => typeof id === 'string'))) throw new Error('백업 파일의 단백질 기록을 읽을 수 없어요.');
    }
    const dates = Object.keys(json.days).filter(d => hasWorkout(json.days[d])).sort();
    const sets = dates.reduce((n, d) => n + json.days[d].items.reduce((a, it) => a + it.sets.filter(countsStrength).length, 0), 0);
    return {
      from: 'backup', demo: sample, days: json.days, catalog: json.catalog, settings, routines: json.routines ?? {},
      report: { days: dates.length, sets, from: dates[0] ?? null, to: dates.at(-1) ?? null },
    };
  }
  throw new Error('읽을 수 없는 파일이에요. 트레이닝 버디나 이 앱에서 받은 백업 파일을 골라 주세요.');
}

// 지금 기록에 합친다. 이미 기록이 있는 날과 내가 고친 종목은 건드리지 않는다.
// 이름이 같은 종목과 헬스장은 번호가 달라도 하나로 본다. 그래야 지난 무게가 이어진다. (덮어쓰기는 파일 그대로 되돌린다.)
export function mergePlan(current, bundle, { overwrite = false, settingsReady = true } = {}) {
  const inGyms = bundle.settings?.gyms ?? [], myGyms = current.settings.gyms ?? [], sameEx = {}, sameGym = {};
  if (!overwrite) {
    const mine = Object.values(current.catalog).filter(ex => !ex.off);
    for (const [id, ex] of Object.entries(bundle.catalog)) { const twin = !current.catalog[id] && mine.find(x => sameName(x.name, ex.name)); if (twin) sameEx[id] = twin.id; }
    for (const g of inGyms) { const twin = !myGyms.some(x => x.id === g.id) && myGyms.find(x => sameName(x.name, g.name)); if (twin) sameGym[g.id] = twin.id; }
  }
  const gymOf = id => sameGym[id] ?? id, exOf = id => sameEx[id] ?? id;
  const items = list => list.map(it => (sameEx[it.ex] ? { ...it, ex: exOf(it.ex) } : it));

  const days = {}, skipped = [], keptProtein = [];
  for (const [date, day] of Object.entries(bundle.days)) {
    if (!overwrite && !isBlank(current.days[date])) { skipped.push(date); continue; }
    const eaten = !overwrite && current.days[date]?.protein; // 운동 없이 단백질만 적어 둔 날
    if (eaten?.length && isBlank(day) && !day.gym) { skipped.push(date); continue; }
    if (eaten?.length && day.protein?.length && JSON.stringify(eaten) !== JSON.stringify(day.protein)) keptProtein.push(date);
    days[date] = { ...day, gym: gymOf(day.gym ?? null), items: items(day.items), ...(eaten?.length && { protein: eaten }) };
  }
  const catalog = {};
  for (const [id, ex] of Object.entries(bundle.catalog)) if (!sameEx[id] && (overwrite || !current.catalog[id])) catalog[id] = ex.gyms?.some(g => sameGym[g]) ? { ...ex, gyms: [...new Set(ex.gyms.map(gymOf))] } : ex;
  const routines = {};
  for (const [id, r] of Object.entries(bundle.routines ?? {})) if (overwrite || !current.routines[id]) routines[id] = { ...r, ...(r.items && { items: items(r.items) }) };

  const settings = {}, newGyms = inGyms.filter(g => !sameGym[g.id] && !myGyms.some(x => x.id === g.id));
  if (newGyms.length) settings.gyms = [...myGyms, ...newGyms];
  // 다른 기기에서 같은 번호를 다른 날짜에 열었어도 기본 가져오기는 내 결과를 유지한다.
  const used = new Set(Object.keys(current.settings).map(ticketNumber).filter(Boolean));
  for (const [k, v] of Object.entries(bundle.settings ?? {})) {
    if (k === 'gyms' || k === 'friend' || (!overwrite && (current.settings[k] !== undefined || used.has(ticketNumber(k))))) continue;
    settings[k] = v;
  }
  // 같은 번호의 뽑기는 내 것만 남고 교환만 들어오거나, 덮어쓴 뒤 기존 교환에 쓴 도토리가 모자랄 수 있다.
  if (Object.keys(settings).some(k => k.startsWith('acorn_') || k.startsWith('trip_'))) {
    if (!settingsReady) return { error: '지금 뽑기 기록을 불러오고 있어요. 잠시 기다려 주세요.' };
    if (!validGameSettings({ ...current.settings, ...settings })) {
      return { error: '지금 기록과 합치면 도토리 교환 내역이 맞지 않아요. 다른 백업 파일을 골라 주세요.' };
    }
  }
  return { days, catalog, routines, settings, skipped, keptProtein };
}
