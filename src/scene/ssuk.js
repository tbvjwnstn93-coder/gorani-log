// 놀러 온 친구 쑥떡이. 준수 로그(junsu-log)의 src/scene/tteok.js에서 쑥떡이만 옮겨 왔다.
import { T, V, lump, clay, mochi, surfacePoints, sprinkle, seeded, Batch, rbox } from './ssuk-kit.js';

// 떡 회원들. 모두 여기서 직접 빚은 모양이다. 앞은 +z, 발바닥은 y=0.

const INK = '#2b1d18', CHEEK = '#f58ea6';
const eyeMat = clay('#fff', { rough: 0.22, vertexColors: true });
const faceMat = clay('#fff', { rough: 0.55, vertexColors: true });
const GRAIN = new T.SphereGeometry(1, 8, 6); GRAIN.scale(0.042, 0.016, 0.02);

// 둥근 덩어리의 앞면 z
const front = ([a, b, c, e1, e2], x, y) => {
  const r = 1 - Math.abs(y / b) ** (2 / e1);
  if (r <= 0) return 0;
  const k = r ** (e1 / e2) - Math.abs(x / a) ** (2 / e2);
  return k > 0 ? c * k ** (e2 / 2) : 0;
};

// 얼굴. mood: open 눈 뜬 얼굴 / smile 웃는 눈 / sleep 자는 눈 / wow 놀람 / firm 힘주는 얼굴
function makeFace(at, { gap = 0.15, size = 1, mood = 'open', cheek = CHEEK, tilt = 0, ink = INK } = {}) {
  const g = new T.Group(), b = new Batch(), e = new Batch();
  const ball = new T.SphereGeometry(1, 14, 10), arc = (r, t, a) => new T.TorusGeometry(r, t, 7, 14, a);
  for (const s of [-1, 1]) {
    const x = s * gap, z = at(x, 0);
    if (mood === 'open' || mood === 'wow' || mood === 'firm') {
      const [w, h, d] = [0.043 * size, 0.056 * size, 0.026 * size];
      e.add(ball, ink, x, 0, z + 0.004, { s: [w, h, d] }).add(ball, ink === INK ? '#ffffff' : INK, x - w * 0.34, h * 0.42, z + 0.004 + d * 0.8, { s: [w * 0.32, h * 0.32, d * 0.32] });
      if (mood === 'firm') b.add(rbox(0.12 * size, 0.026 * size, 0.03, 0.01), ink, x, 0.092 * size, z + 0.004, { rz: s * 0.42 });
    } else {
      const up = mood === 'smile';
      b.add(arc(0.052 * size, 0.0125 * size, Math.PI), ink, x, up ? -0.016 * size : 0.022 * size, z + 0.006, { rz: up ? 0 : Math.PI });
    }
    const cx = s * (gap + 0.125 * size), cy = -0.088 * size;
    b.add(ball, cheek, cx, cy, at(cx, cy) - 0.004, { s: [0.06 * size, 0.038 * size, 0.017], ry: s * 0.5 });
  }
  const my = -0.088 * size, mz = at(0, my) + 0.004;
  if (mood === 'wow') b.add(ball, '#7a2c36', 0, my - 0.012, mz, { s: [0.034 * size, 0.043 * size, 0.012] });
  else if (mood === 'firm') b.add(arc(0.04 * size, 0.0115 * size, Math.PI), ink, 0, my - 0.032 * size, mz);
  else if (mood === 'sleep') b.add(ball, '#7a2c36', 0, my, mz, { s: [0.018 * size, 0.016 * size, 0.01] });
  else if (mood === 'smile') { b.add(new T.CircleGeometry(0.058 * size, 18, Math.PI, Math.PI), '#7a2c36', 0, my + 0.018 * size, mz + 0.006); b.add(arc(0.058 * size, 0.0115 * size, Math.PI), ink, 0, my + 0.018 * size, mz + 0.004, { rz: Math.PI }); }
  else for (const s of [-1, 1]) b.add(arc(0.024 * size, 0.0105 * size, Math.PI), ink, s * 0.024 * size, my + 0.008, mz, { rz: Math.PI });
  g.add(new T.Mesh(b.geometry(), faceMat)); g.rotation.z = tilt;
  if (e.parts.length) { g.userData.eyes = new T.Mesh(e.geometry(), eyeMat); g.add(g.userData.eyes); }
  return g;
}

// 팔. 어깨를 축으로 돌아간다. bulk가 커지면 어깨와 알통이 붙는다.
function makeArm(side, mat, { len = 0.2, r = 0.072, bulk = 0 } = {}) {
  const b = new Batch(), ball = new T.SphereGeometry(1, 18, 12);
  b.add(new T.CapsuleGeometry(r * (1 + bulk * 0.3), len, 6, 14), '#fff', 0, -len / 2 - r * 0.4, 0);
  b.add(ball, '#fff', 0, -len - r * 0.55, 0, { s: r * (1.12 + bulk * 0.22) });
  if (bulk > 0.15) {
    const d = r * (1.1 + bulk * 0.95), k = r * (0.9 + bulk * 0.62);
    b.add(ball, '#fff', 0, 0, 0, { s: [d, d * 0.94, d * 0.98] }).add(ball, '#fff', -side * r * 0.1, -len * 0.5, r * bulk * 0.42, { s: [k * 0.96, k * 1.24, k] });
  }
  const g = new T.Mesh(b.geometry(), mat);
  g.castShadow = true; g.userData = { reach: len + r * 0.55, cap: bulk > 0.15 ? r * (1.03 + bulk * 0.9) : r * 0.6 };   // 어깨에서 손까지, 어깨 뒤로 둥글게 나온 길이
  return g;
}

function assemble({ shape, y, body, face, arms, legs, extra = [], armY, armX, armZ = 0.04, spread = 0.3 }) {
  const root = new T.Group(), torso = new T.Group();
  root.add(torso);
  body.position.y = y; body.castShadow = true; body.receiveShadow = true;
  torso.add(body, ...extra);
  if (face) torso.add(face);
  const A = {};
  if (arms) [-1, 1].forEach((s, i) => { const a = arms[i]; a.position.set(s * armX, armY, armZ); a.userData.home = a.position.clone(); a.rotation.z = s * spread; torso.add(a); A[s < 0 ? 'l' : 'r'] = a; });
  if (legs) root.add(legs);
  root.userData = { torso, face, eyes: face?.userData.eyes, arms: A, legs, h: y + shape[1], half: shape[0], deep: shape[2] };
  return root;
}
function feet(color, x = 0.17, r = 0.085, z = 0.03) {
  const b = new Batch(), g = new T.SphereGeometry(1, 14, 10);
  for (const s of [-1, 1]) b.add(g, color, s * x, r * 0.62, z, { s: [r, r * 0.72, r * 1.24] });
  const m = b.mesh({ rough: 0.6 }); return m;
}

// ── 쑥떡이 ──
export const SSUK = '#799a59';
export function makeSsuk({ muscle = 0.12, mood = 'open', dough = false, band = true, seed = 7 } = {}) {
  const rnd = seeded(seed), m = muscle;
  const S = dough ? [0.45, 0.38, 0.42, 0.95, 1] : [0.44 + m * 0.03, 0.43 + m * 0.03, 0.36 + m * 0.03, 0.52, 0.56];
  const geo = lump(...S, 48, 32), p = geo.attributes.position, y0 = dough ? 0.38 : S[1] + 0.07;
  // 어깨 쪽이 넓어진다: 떡 벌어진 어깨
  const widen = y => { const t = Math.min(1, Math.max(0, (y / S[1] + 0.35) / 1.1)); return 1 + m * 0.34 * t * t * (3 - 2 * t) - m * 0.07 * (1 - t); };
  if (!dough) { for (let i = 0; i < p.count; i++) { const k = widen(p.getY(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 + (k - 1) * 0.55)); } geo.computeVertexNormals(); fixSeam(geo, 48, 32); }
  const at = (x, y) => { const yy = y + (dough ? 0.03 : 0.07), k = dough ? 1 : widen(yy); return front(S, x / k, yy) * (dough ? 1 : 1 + (k - 1) * 0.55); };
  const mat = mochi(dough ? '#a9bd88' : SSUK), body = new T.Mesh(geo, mat);
  const keepFace = q => !(q.at.z > 0.12 && Math.abs(q.at.x) < 0.34 && q.at.y > -0.12 && q.at.y < 0.2);
  const spots = surfacePoints(geo, dough ? 16 : 72, rnd, (q, u) => keepFace({ at: q }) && u.y > -0.6);
  const grains = sprinkle(GRAIN, clay('#f7f0d2', { rough: 0.5 }), spots, { rnd, size: 0.94, sink: 0.55 });
  const dark = sprinkle(GRAIN, clay('#46652f', { rough: 0.7 }), surfacePoints(geo, dough ? 6 : 34, rnd, (q, u) => keepFace({ at: q }) && u.y > -0.6), { rnd, size: 0.6, sink: 0.6 });
  body.add(grains, dark);
  const extra = [];
  if (band && !dough) {
    // 머리띠
    const by = S[1] * 0.56, k = widen(by), ring = [], N = 56, w = 0.062;
    const pw = (v, e) => Math.sign(v) * Math.abs(v) ** e, r = (1 - (by / S[1]) ** (2 / S[3])) ** (S[3] / 2);
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI * 2, x = S[0] * r * k * pw(Math.sin(t), S[4]) * 1.018, z = S[2] * r * (1 + (k - 1) * 0.55) * pw(Math.cos(t), S[4]) * 1.018; ring.push(V(x, 0, z)); pos.push(x * 1.012, -w / 2, z * 1.012, x * 0.985, w / 2, z * 0.985); }
    for (let i = 0; i < N; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals();
    const bandMesh = new T.Mesh(bg, clay('#e0457c', { rough: 0.7 })); bandMesh.position.y = y0 + by; extra.push(bandMesh);
    const knot = new Batch(), kx = S[0] * r * k * 0.86;
    knot.add(new T.SphereGeometry(0.044, 12, 8), '#e0457c', 0, 0, 0).add(rbox(0.05, 0.17, 0.022, 0.01), '#d33b70', 0.055, -0.075, -0.012, { rz: 0.5 }).add(rbox(0.05, 0.14, 0.022, 0.01), '#ec5b8d', 0.012, -0.085, 0.022, { rz: 0.1 });
    const km = knot.mesh({ rough: 0.7 }); km.position.set(kx, y0 + by, -S[2] * r * 0.52); extra.push(km);
  }
  const face = makeFace((x, y) => at(x, y), { gap: dough ? 0.12 : 0.145 + m * 0.012, size: dough ? 0.9 : 1.08, mood });
  face.position.set(0, y0 + (dough ? 0.03 : 0.07), 0);
  const armMat = mochi('#6f9050');
  const g = assemble({
    shape: S, y: y0, body, face, extra,
    arms: dough ? null : [makeArm(-1, armMat, { bulk: m, len: 0.17 + m * 0.03, r: 0.07 + m * 0.012 }), makeArm(1, armMat, { bulk: m, len: 0.17 + m * 0.03, r: 0.07 + m * 0.012 })],
    armY: y0 + S[1] * (0.1 + m * 0.24), armX: S[0] * widen(S[1] * 0.2) * 0.97 + m * 0.012, spread: 0.34 + m * 0.12,
    legs: dough ? null : feet('#688a4b', 0.18, 0.09),
  });
  return g;
}
function fixSeam(g, nu, nv) {
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) { const l = j * (nu + 1), r = l + nu, m = V(n.getX(l) + n.getX(r), n.getY(l) + n.getY(r), n.getZ(l) + n.getZ(r)).normalize(); n.setXYZ(l, m.x, m.y, m.z); n.setXYZ(r, m.x, m.y, m.z); }
}

// 눈 깜빡임
export function blink(g, t, seed = 0) {
  const e = g.userData.eyes;
  if (!e) { g.userData.balls?.forEach((b, i) => blink(b, t, seed + i * 1.3)); return; }
  const k = (t + seed * 1.7) % (3.4 + (seed % 1.6)), shut = k < 0.13 ? Math.abs(k / 0.065 - 1) : 1;
  e.scale.y = 0.12 + 0.88 * shut;
}
