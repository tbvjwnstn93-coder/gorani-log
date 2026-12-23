import { signal } from '../../vendor/preact.js';
import { settings } from '../data/store.js';
import { josa } from '../lib/friend.js';
import { isDone } from '../lib/workout.js';
import { today } from './state.js';

// '오늘 운동 끝내기'를 누른 날. 누르지 않아도 마지막 세트에서 세 시간이 지나면 끝난 것으로 본다.
const KEY = 'gorani-log:over', OPEN = 3 * 3600e3;
const over = signal((() => { try { return localStorage.getItem(KEY); } catch { return null; } })());
export function markOver(date) { if (over.value === date) return; over.value = date; try { localStorage.setItem(KEY, date); } catch { /* 없어도 된다 */ } }

export const W = {
  prefix: 'gorani-log', host: false, beat: over,
  pic: 'ssuk', picBoth: 'ssuk-yay', picMe: 'gorani',
  cheerIn: '떡', cheerOut: '당근', cheerInSub: '먹고 오늘도 운동하라니',
  visitIn: () => '밭에 놀러 왔어요', visitOut: () => `${josa(settings.value.gorani, '이', '가')} 친구 체육관에 놀러 갔어요`,
  nick: () => settings.value.gorani, rowSub: '준수 로그를 쓰는 친구와 소식 주고받기',
  loginWhy: '로그인이 끊겼어요. 다시 로그인하면 이어서 할 수 있어요.',
  inviteText: '운동하라니에서 같이 운동 소식 주고받자. 준수 로그의 더보기, 친구와 잇기에서 번호를 넣어 줘.', inviteHow: '친구가 준수 로그의 더보기, 친구와 잇기에서 넣으면 돼요.',
  overItems(day, date, posted, now) {
    const at = day.items.flatMap(it => it.sets.filter(isDone).map(s => s.at ?? 0));
    return date < today.value || posted || over.value === date || (Math.max(0, ...at) > 0 && now - Math.max(...at) > OPEN) ? day.items : [];
  },
};
