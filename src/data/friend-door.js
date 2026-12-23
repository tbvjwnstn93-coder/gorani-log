import { door as mine } from './cloud.js';
import { demo } from '../ui/state.js';

// 소식 게시판은 이 앱과 같은 Firebase에 있어서, 이미 한 로그인을 그대로 쓴다.
export const door = { works: () => !demo.value, open: mine, signIn: async () => {}, out: async () => {} };
