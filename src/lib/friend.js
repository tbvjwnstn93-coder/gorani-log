import { doneDays, goalOf, pairWeek } from './pair.js';
import { addDays, isDateKey } from './dates.js';
import { MUSCLES } from './muscles.js';
import { counts, dayMuscles } from './workout.js';

// 친구와 잇기. 두 앱(준수 로그, 운동하라니)에 같은 파일이 있다. 한쪽을 고치면 다른 쪽도 같이 고친다.
// 게시판에는 날짜, 부위, 유산소를 했는지만 올린다. 무게, 횟수, 메모, 헬스장은 여기서 아예 꺼내지 않는다.

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 헷갈리는 I, L, O, 0, 1은 뺀다
export const CODE = 8, NICK_MAX = 8, OPEN_HOURS = 24, WINDOW = 14, KEEP = 60;
export function newCode(bytes = crypto.getRandomValues(new Uint32Array(CODE))) { return Array.from(bytes, b => ABC[b % ABC.length]).join(''); }
// 붙여넣은 글에서 번호만 꺼낸다. 'ABCD-EFGH'도, 소문자도, 앞뒤에 다른 글이 있어도 된다.
export function readCode(text) {
  const up = String(text ?? '').toUpperCase(), ok = c => c.length === CODE && [...c].every(x => ABC.includes(x));
  const found = up.match(/[A-Z0-9]{4}\s*-\s*[A-Z0-9]{4}/)?.[0].replace(/[^A-Z0-9]/g, '');
  if (found && ok(found)) return found;
  const bare = up.replace(/[^A-Z0-9]/g, '');
  return ok(bare) ? bare : null;
}
export const showCode = c => `${c.slice(0, 4)}-${c.slice(4)}`;

export const newsId = n => `${n.date}_${n.kind}_${n.uid}`;
const labels = new Set(MUSCLES.map(m => m.id));
export function doneNews(uid, date, items, catalog) {
  // 가져온 종목의 부위 칸에 임의의 글이 있어도 정해 둔 부위만 공유한다.
  const all = dayMuscles({ items }, catalog).map(p => p.m).filter(m => labels.has(m));
  if (!all.length) return null;
  return { uid, kind: 'done', date, parts: all.filter(m => m !== '유산소').slice(0, 3), run: all.includes('유산소') };
}
// 내 기록에서 지금 게시판에 있어야 하는 소식. 연결한 날부터, 최근 두 주만.
// overItems(하루, 날짜, 이미 올렸는지)는 끝난 운동의 종목만 돌려준다. 이미 올린 날은 하는 중이어도 지우지 않고 부위만 더한다.
export function wantedNews({ days, catalog, uid, since, today, overItems, have = {} }) {
  if (!isDateKey(since)) return {};
  const from = [since, addDays(today, 1 - WINDOW)].sort().at(-1), out = {};
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (!days[d]) continue;
    const id = `${d}_done_${uid}`, items = overItems(days[d], d, !!have[id]);
    // 다른 기기에서 추가한 종목보다 운동 기록이 먼저 도착하면 기존 소식은 그대로 둔다.
    if (items.some(it => !catalog[it.ex] && it.sets.some(counts))) {
      if (have[id]) out[id] = have[id];
      continue;
    }
    const n = doneNews(uid, d, items, catalog);
    if (n) out[newsId(n)] = n;
  }
  return out;
}
const parts = n => Array.isArray(n.parts) ? n.parts : [];
const same = (a, b) => !!a.run === !!b.run && parts(a).length === parts(b).length && parts(a).every((m, i) => m === b.parts[i]);
// 게시판에 있는 내 소식과 견주어 올릴 것과 지울 것. 인터넷이 끊겼다 이어져도 이 비교 한 번이면 맞춰진다.
export function newsDiff({ have, want, uid, since, today }) {
  if (!isDateKey(since)) return { put: [], del: [] };
  const from = [since, addDays(today, 1 - WINDOW)].sort().at(-1), old = addDays(today, -KEEP), put = [], del = [];
  for (const [id, n] of Object.entries(want)) if (!have[id] || !same(have[id], n)) put.push(n);
  for (const [id, n] of Object.entries(have)) if (n.uid === uid && (n.date < old || (n.kind === 'done' && n.date >= from && n.date <= today && !want[id]))) del.push(id);
  return { put, del };
}
// 화면에 보여 줄 것
export function readBoard(board, uid, today) {
  if (!board?.members?.includes(uid)) return null;
  const other = board.members.find(m => m !== uid), at = (kind, who, date = today) => date < board.since ? null : board.news?.[`${date}_${kind}_${who}`] ?? null;
  const nick = (who, fallback) => typeof board.names?.[who] === 'string' && board.names[who] || fallback;
  return { other, name: nick(other, '친구'), mine: nick(uid, '나'), theirs: at('done', other), me: at('done', uid), cheered: !!at('cheer', other), sent: !!at('cheer', uid), before: at('done', other, addDays(today, -1)), brag: at('pull', other)?.rani ?? null, week: pairWeek(doneDays(board, uid, today), goalOf(board), today) };
}
// 받침에 따라 달라지는 조사. 한글로 끝나지 않는 별명은 받침이 없는 것으로 본다.
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
export const partWords = n => [...parts(n).filter(m => typeof m === 'string'), ...(n.run ? ['유산소'] : [])].join(', ') || '운동';
