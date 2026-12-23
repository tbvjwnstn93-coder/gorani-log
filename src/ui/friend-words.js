import { signal } from '../../vendor/preact.js';
import { conflicts, settings, status } from '../data/store.js';
import { todayKey } from '../lib/dates.js';
import { josa } from '../lib/friend.js';
import { isDone } from '../lib/workout.js';
import { finishedAt, today } from './state.js';

// '오늘 운동 끝내기'를 누르면 바로 소식을 맞춰 보게 한다. 누르지 않아도 마지막 세트에서 세 시간이 지나면 끝난 것으로 본다.
const OPEN = 3 * 3600e3, over = signal(0);
export const nudge = () => { over.value++; };

export const W = {
  prefix: 'gorani-log', host: false, beat: over,
  settled() {
    const s = status.value;
    return !!(s.linkReady && s.newsReady && s.ready && s.online && !s.unsynced && !s.pending && !s.queued
      && !s.error && !s.writeError && !Object.keys(conflicts.value).length);
  },
  pic: 'ssuk', picBoth: 'ssuk-yay', picMe: 'gorani',
  cheerIn: '떡', cheerOut: '당근', cheerInSub: '먹고 오늘도 운동하라니',
  visitIn: () => '밭에 놀러 왔어요', visitOut: () => `${josa(settings.value.gorani, '이', '가')} 친구 체육관에 놀러 갔어요`,
  nick: () => settings.value.gorani, rowSub: '준수 로그를 쓰는 친구와 소식 주고받기',
  loginWhy: '로그인이 끊겼어요. 다시 로그인하면 이어서 할 수 있어요.',
  inviteText: '운동하라니에서 같이 운동 소식 주고받자. 준수 로그의 더보기, 친구와 잇기에서 번호를 넣어 줘.', inviteHow: '친구가 준수 로그의 더보기, 친구와 잇기에서 넣으면 돼요.',
  overItems(day, date, posted, now) {
    if (date < today.value || posted) return day.items;
    const last = Math.max(0, ...day.items.flatMap(it => it.sets.filter(isDone).map(s => s.at ?? 0)));
    // 가져온 세트에 시각이 없으면 그날 직접 끝냈을 때만 소식을 보낸다.
    const done = finishedAt(), ended = done > 0 && done >= last && todayKey(new Date(done)) === date;
    return ended || (last > 0 && now - last >= OPEN) ? day.items : [];
  },
};
