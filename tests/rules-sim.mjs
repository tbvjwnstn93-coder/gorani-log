import { readFileSync } from 'node:fs';
// firestore.rules를 자바스크립트로 옮겨서 돌려 보는 작은 흉내. 진짜 에뮬레이터가 없는 곳에서 논리만 확인한다.
// 문법이 맞는지는 Firebase 콘솔이 게시할 때 다시 본다.
const src = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');

const isDate = v => Object.prototype.toString.call(v) === '[object Date]';   // 다른 창에서 온 날짜도 알아본다
const wrap = v => {
  if (isDate(v) || v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return Object.assign(v.map(wrap), { hasOnly: xs => v.every(x => xs.includes(x)) });
  const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)]));
  Object.defineProperties(o, { keys: { value: () => wrap(Object.keys(v)) }, get: { value: (k, d) => (k in v ? o[k] : wrap(d)) } });
  return new Proxy(o, { get: (t, k) => { if (typeof k === 'string' && !(k in t)) throw new Error(`없는 칸 ${k}`); return t[k]; } });
};
const eq = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => eq(x, b[i])) : a === b);
const KIND = { string: v => typeof v === 'string', timestamp: isDate, list: Array.isArray, bool: v => typeof v === 'boolean', int: Number.isInteger };
const js = e => e.trim().replace(/get\(\/databases\/\$\(database\)\/documents\/([^)]*\$\(\w+\))\)/g, (_, p) => `$get(\`${p.replace(/\$\((\w+)\)/g, '${$1}')}\`)`)
  .replace(/([\w.]+(?:\([^()]*(?:\[\])?[^()]*\))?) is (\w+)/g, "$is($1,'$2')")
  .replace(/([\w.]+(?:\(\))?) in (\[[^\]]*\]|(?:\$get\(`[^`]*`\)|[\w]+)(?:\.\w+)*)/g, '$2.includes($1)')
  .replace(/([\w.]+(?:\(\))?(?:\[[\w.()]+\])?) == (\[[^\]]*\]|[\w.']+(?:\(\))?(?:\.\w+)*(?: \+ '_' \+ [\w.]+)?(?: \+ '_' \+ me\(\))?)/g, '$eq($1,$2)')
  .replace(/!=/g, '!==').replace(/\.size\(\)/g, '.length');

function block(text, head = '') { // { match 경로, 함수, allow, 안쪽 match }
  const out = { head, fns: [], allows: [], kids: [] };
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i), fn = /^\s*function (\w+)\(([^)]*)\)\s*{\s*return ([^;]*);\s*}/.exec(rest), al = /^\s*allow ([\w, ]+): if ([^;]*);/.exec(rest), m = /^\s*(?:match|service) (\S+)\s*{/.exec(rest);
    if (fn) { out.fns.push(`const ${fn[1]}=(${fn[2]})=>(${js(fn[3])});`); i += fn[0].length; } else if (al) { out.allows.push({ ops: al[1].split(',').flatMap(o => ({ read: ['get', 'list'], write: ['create', 'update', 'delete'] })[o.trim()] ?? [o.trim()]), code: js(al[2]) }); i += al[0].length; } else if (m) {
      let d = 1, j = i + m[0].length; while (d) { if (text[j] === '{') d++; if (text[j] === '}') d--; j++; }
      out.kids.push(block(text.slice(i + m[0].length, j - 1), m[1])); i = j;
    } else i++;
  }
  return out;
}
const root = block(src).kids[0].kids[0];
const toRe = p => new RegExp('^' + p.replace(/\{(\w+)=\*\*\}/g, '(?<$1>.+)').replace(/\{(\w+)\}/g, '(?<$1>[^/]+)'));

export function allowed({ store, auth, op, path, data, time = Date.now() }) {
  const now = store.get(path) ?? null, ctx = { request: { auth: auth ? { uid: auth } : null, time, resource: { data: data && wrap(data) } }, resource: now && { data: wrap(now) }, database: '(default)', duration: { value: (n, u) => n * { h: 3600e3 }[u] }, $get: p => { const d = store.get(p); if (!d) throw new Error('없는 문서'); return { data: wrap(d) }; }, $is: (v, k) => KIND[k](v), $eq: eq };
  const walk = (b, left, vars, fns) => b.kids.some(k => {
    const m = toRe(k.head).exec(left); if (!m) return false;
    const v = { ...vars, ...m.groups }, f = [...fns, ...k.fns], tail = left.slice(m[0].length);
    if (!tail && k.allows.some(a => { if (!a.ops.includes(op)) return false; try { return new Function(...Object.keys(ctx), ...Object.keys(v), `${f.join('')}return (${a.code})`)(...Object.values(ctx), ...Object.values(v)) === true; } catch (e) { if (e instanceof SyntaxError) throw new Error(`규칙을 못 옮김: ${a.code}`); return false; } })) return true;
    return walk(k, tail, v, f);
  });
  return walk(root, '/' + path, {}, root.fns);
}

// 규칙을 지키는 가짜 Firestore. 두 사람이 한 서버를 본다.
export function fakeServer() {
  const store = new Map(), ears = new Set();
  const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
  const clone = v => (isDate(v) ? v : Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
  const ring = () => { for (const e of [...ears]) e.run(); };
  const server = { store, time: null, log: [] };
  server.as = uid => {
    let on = true, queue = [];
    const can = (op, path, data) => allowed({ store, auth: uid, op, path, data, time: server.time ?? Date.now() });
    const commit = ops => {
      for (const o of ops) {
        if (o.update) {
          if (!store.has(o.path)) throw Object.assign(new Error('not-found'), { code: 'not-found' });
          o.data = { ...store.get(o.path), ...o.data };
        }
        // 게시판의 최상위 칸은 요청을 보낼 때가 아니라 처리할 때의 값과 합친다.
        if (o.mergeFields) o.data = { ...store.get(o.path), ...Object.fromEntries(o.mergeFields.map(k => [k, o.data[k]])) };
        if (!can(o.del ? 'delete' : store.has(o.path) ? 'update' : 'create', o.path, o.data)) throw denied();
      }
      for (const o of ops) { server.log.push([uid, o.del ? 'del' : 'set', o.path, o.data]); if (o.del) store.delete(o.path); else store.set(o.path, clone(o.data)); }
    };
    const send = ops => new Promise((ok, no) => { const go = () => { try { commit(ops); ok(); } catch (e) { no(e); } queueMicrotask(ring); }; on ? queueMicrotask(go) : queue.push(go); });
    const snap = path => { const d = store.get(path); return { id: path.split('/').at(-1), exists: () => !!d, data: () => clone(d), metadata: { fromCache: false, hasPendingWrites: false } }; };
    const fb = {
      doc: (_, ...p) => ({ path: p.join('/') }), collection: (_, ...p) => ({ path: p.join('/'), many: true }),
      setDoc: (r, data, options) => send([{ path: r.path, data, mergeFields: options?.mergeFields }]), deleteDoc: r => send([{ path: r.path, del: true }]),
      writeBatch: () => { const ops = []; return {
        set: (r, data) => ops.push({ path: r.path, data }),
        update: (r, data) => ops.push({ path: r.path, data, update: true }),
        delete: r => ops.push({ path: r.path, del: true }),
        commit: () => send(ops),
      }; },
      onSnapshot(r, _opt, next, error) {
        let last;
        const e = { run() {
          if (!on || !ears.has(e)) return;
          if (!can(r.many ? 'list' : 'get', r.many ? r.path + '/x' : r.path)) { ears.delete(e); error?.(denied()); return; }
          const docs = r.many && [...store.keys()].filter(k => k.startsWith(r.path + '/') && !k.slice(r.path.length + 1).includes('/')).map(snap), now = JSON.stringify(r.many ? docs.map(d => [d.id, d.data()]) : store.get(r.path) ?? null);
          if (now === last) return; last = now; next(r.many ? { docs, metadata: { fromCache: false } } : snap(r.path));
        } };
        ears.add(e); queueMicrotask(() => e.run()); return () => ears.delete(e);
      },
    };
    return { fb, db: {}, uid, offline() { on = false; }, online() { on = true; const q = queue; queue = []; q.forEach(f => f()); queueMicrotask(ring); } };
  };
  return server;
}
