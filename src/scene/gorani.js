import { T, V, Batch, rbox, clay } from './kit.js';

// 고라니. 모든 모양을 여기서 직접 빚는다. 앞은 +z, 발바닥은 y=0.
// 진짜 고라니에서 가져온 것: 뿔이 없다, 귀가 크고 둥글다, 코와 턱이 하얗다, 수컷은 송곳니가 길게 자란다, 새끼는 등에 흰 점이 있다.
export const FUR = { back: '#b77a3e', side: '#dba463', pale: '#fff4e0', face: '#d1965a', brow: '#a06a38', blush: '#ee9c78', inner: '#f7cdb4', hoof: '#4a3323', tusk: '#fffdf6' };

const C = Object.fromEntries(Object.entries(FUR).map(([k, v]) => [k, new T.Color(v)]));
const clamp = v => Math.min(1, Math.max(0, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (c, to, k) => c.lerp(to, clamp(k));

// 빛을 살짝 머금은 보송한 재질. 가장자리를 밝혀서 털처럼 부드러워 보이게 한다.
export function fuzz(color = '#ffffff', { rim = 0.3, rough = 0.88, colors = false, ...opt } = {}) {
  const m = clay(color, { rough, ...opt }); m.vertexColors = colors;
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float fuzzRim = pow(1.0 - clamp(dot(geometryViewDir, normal), 0.0, 1.0), 2.2);
      outgoingLight += diffuseColor.rgb * fuzzRim * ${rim.toFixed(2)} + vec3(fuzzRim * 0.04);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `fuzz${rim}`;
  return m;
}
const COAT = fuzz('#ffffff', { colors: true });

// 방향(단위 벡터)마다 자리와 색을 정해서 한 겹의 살갗을 만든다. 이음새 없이 주둥이나 어깨를 밀어낼 수 있다.
export function skin(nu, nv, shape, paint) {
  const pos = [], col = [], idx = [], d = V(0, 0, 0), c = new T.Color();
  for (let j = 0; j <= nv; j++) {
    const p = -Math.PI / 2 + (Math.PI * j) / nv;
    for (let i = 0; i <= nu; i++) {
      const t = -Math.PI + (2 * Math.PI * i) / nu; // 솔기는 뒤쪽(-z)에 온다
      d.set(Math.cos(p) * Math.sin(t), Math.sin(p), Math.cos(p) * Math.cos(t));
      const q = shape(d); pos.push(q.x, q.y, q.z);
      paint(c, d, q); col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, w = nu + 1;
  for (let j = 0; j <= nv; j++) { const l = j * w, r = l + nu, m = V(n.getX(l) + n.getX(r), n.getY(l) + n.getY(r), n.getZ(l) + n.getZ(r)).normalize(); n.setXYZ(l, m.x, m.y, m.z); n.setXYZ(r, m.x, m.y, m.z); }
  for (const j of [0, nv]) { const m = V(0, 0, 0), a = j ? (nv - 1) * w : w; for (let i = 0; i < nu; i++) m.add(V(n.getX(a + i), n.getY(a + i), n.getZ(a + i))); m.normalize(); for (let i = 0; i <= nu; i++) n.setXYZ(j * w + i, m.x, m.y, m.z); }
  return g;
}
const solid = (geo, mat = COAT) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };

// ── 머리 ──
const R = [0.335, 0.295, 0.3], SNOUT = V(0, -0.34, 0.94).normalize(), NOSE = V(0, -0.2, 0.98).normalize();
const near = (d, to, s) => Math.exp(-(Math.acos(clamp(d.dot(to))) ** 2) / (2 * s * s));
// 머리 표면에서 그 방향의 점
export function onHead(d) {
  const e = 1 / Math.hypot(d.x / R[0], d.y / R[1], d.z / R[2]), m = d.dot(SNOUT) > 0 ? near(d, SNOUT, 0.43) : 0;
  const q = d.clone().multiplyScalar(e + 0.185 * m);
  q.x *= 1 - 0.1 * smooth(0.05, -0.9, d.y) - 0.06 * m;   // 턱으로 갈수록 갸름하게
  return q;
}
const dir = (x, y, z) => V(x, y, z).normalize();
const EYE = s => dir(s * 0.7, 0.17, 0.72);

function headPaint(c, d) {
  c.copy(C.face); mix(c, C.back, smooth(0.3, 0.98, d.y) * 0.8); mix(c, C.brow, near(d, dir(0, 0.78, 0.62), 0.2) * 0.6);
  for (const s of [-1, 1]) { mix(c, C.blush, near(d, dir(s * 0.86, -0.22, 0.5), 0.15) * 0.62); mix(c, C.pale, smooth(0.5, 0.95, near(d, dir(s * 0.62, 0.3, 0.72), 0.2)) * 0.62); }
  // 코를 두른 하얀 띠와 하얀 턱. 고라니를 알아보게 하는 무늬다.
  mix(c, C.pale, smooth(0.3, 0.6, near(d, dir(0, -0.34, 0.94), 0.33)));
  mix(c, C.pale, smooth(-0.55, -0.8, d.y) * smooth(-0.5, 0.2, d.z));
}

function makeEar(side) {
  const a = 0.158, b = 0.205, w = y => 0.56 + 0.44 * smooth(-1.05, 0, y) - 0.06 * smooth(0.5, 1, y);
  const g = skin(34, 26, d => { const r = Math.hypot(d.x, d.y), k = w(d.y); return V(a * d.x * k, b * d.y, d.z > 0 ? 0.014 * d.z - 0.072 * (1 - r * r) * smooth(0, 0.35, d.z) : 0.074 * d.z); },
    (c, d) => { const r = Math.hypot(d.x, d.y); c.copy(C.back); if (d.z > 0) { mix(c, C.pale, smooth(0.95, 0.84, r)); mix(c, C.inner, smooth(0.74, 0.35, r) * smooth(-0.9, 0, d.y) * 0.85); } else mix(c, C.brow, smooth(0.75, 1, d.y) * 0.5); });
  g.translate(0, b * 0.88, 0);
  const tuft = new Batch(), hair = new T.ConeGeometry(0.022, 0.13, 8); hair.translate(0, 0.055, 0);
  for (const [x, y, rz, k] of [[-0.05, 0.03, 0.42, 0.95], [0.05, 0.03, -0.42, 0.95], [0, 0.03, 0, 1.15], [-0.03, 0.02, 0.2, 0.9], [0.03, 0.02, -0.2, 0.9]]) tuft.add(hair, FUR.pale, x, y, 0.004, { rz, rx: 0.06, s: [k, k, k * 0.6] });
  const ear = new T.Group(); ear.add(solid(g), tuft.mesh({ rough: 0.95, cast: false })); ear.position.set(side * 0.205, 0.185, -0.02); ear.rotation.set(0.06, side * 0.3, -side * EAR);
  return ear;
}
const EAR = 0.68;
function makeTusk(side, len, gold) {
  const g = new T.CylinderGeometry(0.021, 0.0045, len, 12, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / len; p.setX(i, p.getX(i) + side * 0.02 * Math.sin(t * 2.6)); p.setZ(i, p.getZ(i) + 0.022 * Math.sin(t * Math.PI) - 0.03 * t * t); }
  g.computeVertexNormals(); g.translate(0, -len / 2, 0);
  const m = new T.Mesh(g, new T.MeshStandardMaterial(gold ? { color: '#ffc531', roughness: 0.22, emissive: '#b06a00', emissiveIntensity: 0.25 } : { color: FUR.tusk, roughness: 0.3 })); m.castShadow = true; return m;
}

const INK = '#1d120e', glossy = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0 }), matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
// 머리 표면을 따라 긋는 선. pts는 앞에서 본 [x, y] 방향.
const stroke = (b, pts, r = 0.0068) => { const q = pts.map(([x, y]) => onHead(dir(x, y, 0.94))), up = V(0, 1, 0), cap = new T.CylinderGeometry(1, 1, 1, 8); q.forEach((a, i) => { b.add(ball, INK, a.x, a.y, a.z, { s: r }); if (!i) return; const p = q[i - 1], m = p.clone().add(a).multiplyScalar(0.5), l = p.distanceTo(a), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, a.clone().sub(p).normalize())); b.add(cap, INK, m.x, m.y, m.z, { rx: e.x, ry: e.y, rz: e.z, s: [r, l, r] }); }); };
const ball = new T.SphereGeometry(1, 22, 16), arc = (r, t, a) => new T.TorusGeometry(r, t, 8, 18, a);

// mood: blank 멍 / smile / sleep / scream 꽤액 / firm 힘주는 얼굴 / side 곁눈질
export function makeHead({ mood = 'blank', tusk = 0, xmas = false, mask = null } = {}) {
  const g = new T.Group(), skull = solid(skin(56, 44, d => onHead(d), (c, d) => { headPaint(c, d); mask?.(c, d); })); g.add(skull);
  const eyes = new T.Group(), b = new Batch(), e = new Batch(), wide = mood === 'scream';
  for (const s of [-1, 1]) {
    const d = EYE(s), q = onHead(d), yaw = Math.atan2(d.x, d.z);
    const put = (batch, geo, color, x, y, z, o = {}) => { const v = V(x, y, z).applyAxisAngle(V(0, 1, 0), yaw); return batch.add(geo, color, q.x + v.x, q.y + v.y, q.z + v.z, { ry: yaw, ...o }); };
    if (mood === 'smile' || mood === 'sleep') put(b, arc(0.052, 0.0135, Math.PI), INK, 0, mood === 'smile' ? -0.012 : 0.022, 0.004, { rz: mood === 'smile' ? 0 : Math.PI });
    else if (wide) { put(e, ball, '#fffdf8', 0, 0.012, -0.012, { s: [0.074, 0.084, 0.046] }); put(e, ball, INK, -s * 0.012, 0.01, 0.026, { s: [0.024, 0.028, 0.014] }); }
    else {
      put(e, ball, INK, 0, 0, -0.008, { s: [0.056, 0.064, 0.038] });
      put(e, ball, '#ffffff', -0.016, 0.026, 0.024, { s: [0.0135, 0.015, 0.009] });
      if (mood === 'firm') put(b, rbox(0.13, 0.03, 0.034, 0.012), FUR.brow, 0, 0.082, 0.012, { rz: s * 0.4 });
      else { const lid = new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, 1.12); put(b, lid, '#d6a066', 0, 0.003, -0.012, { s: [0.064, 0.07, 0.05] }); }   // 반쯤 내려온 눈꺼풀이 무심한 표정을 만든다
    }
  }
  const front = y => onHead(dir(0, y, 0.94)), nq = onHead(NOSE), nose = xmas ? '#ee2f2a' : INK;
  e.add(ball, nose, 0, nq.y, nq.z - 0.006, { s: xmas ? [0.074, 0.068, 0.064] : [0.07, 0.048, 0.042] }).add(ball, '#ffffff', -0.021, nq.y + 0.023, nq.z + (xmas ? 0.046 : 0.027), { s: [0.016, 0.0095, 0.007] });
  const lipY = nq.y - 0.105, lip = front(-0.485);
  if (wide) {
    const q = front(-0.62);
    b.add(ball, '#6d1824', 0, lipY - 0.085, q.z - 0.045, { s: [0.094, 0.168, 0.09] }).add(ball, '#ee7587', 0, lipY - 0.19, q.z - 0.008, { s: [0.062, 0.052, 0.052] });
    for (const s of [-1, 1]) b.add(rbox(0.027, 0.032, 0.014, 0.006), '#fffdf6', s * 0.0165, lipY + 0.046, q.z + 0.026);
  } else {
    const L = -0.455, arcTo = (k, dy) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [k * t, L + dy(t)]; });
    stroke(b, [[0, -0.3], [0, -0.36], [0, -0.42], [0, L]]);
    if (mood === 'smile') for (const s of [-1, 1]) stroke(b, arcTo(s * 0.2, t => -0.075 * Math.sin(t * Math.PI) + 0.02 * t));
    else if (mood === 'firm') for (const s of [-1, 1]) stroke(b, arcTo(s * 0.13, t => -0.075 * t * t));
    else for (const s of [-1, 1]) stroke(b, arcTo(s * 0.135, t => -0.012 * t));       // 일자 입
  }
  if (tusk > 0) for (const s of [-1, 1]) { const len = 0.07 + tusk * 0.175, t = makeTusk(s, len, tusk >= 1), q = onHead(dir(s * 0.24, -0.46, 0.86)); t.position.set(wide ? s * 0.083 : q.x, lipY + (wide ? 0.034 : 0.012), q.z + (wide ? 0.012 : -0.002)); t.rotation.x = 0.1; g.add(t); }
  g.add(new T.Mesh(T.mergeGeometries(b.parts), matte)); eyes.add(new T.Mesh(T.mergeGeometries(e.parts), glossy)); g.add(eyes);
  const ears = [makeEar(-1), makeEar(1)]; g.add(...ears);
  if (xmas) g.add(antlers());
  g.userData = { ears, eyes, still: mood === 'smile' || mood === 'sleep' };
  return g;
}
// 뿔 머리띠. 고라니는 원래 뿔이 없다.
function antlers() {
  const b = new Batch(), W = '#8a5a34';
  b.add(new T.TorusGeometry(0.262, 0.016, 8, 40, Math.PI), '#2f8f4e', 0, 0.02, 0.03, { rx: -0.05 });
  for (const s of [-1, 1]) {
    b.add(new T.CapsuleGeometry(0.02, 0.22, 4, 10), W, s * 0.12, 0.42, 0.02, { rz: -s * 0.32 }).add(new T.CapsuleGeometry(0.016, 0.1, 4, 10), W, s * 0.2, 0.44, 0.02, { rz: -s * 1.05 }).add(new T.CapsuleGeometry(0.015, 0.075, 4, 10), W, s * 0.115, 0.52, 0.02, { rz: s * 0.35 });
    b.add(ball, '#f4c33a', s * 0.075, 0.285, 0.05, { s: 0.03 });
  }
  return b.mesh({ rough: 0.8 });
}

// ── 팔다리 ──
function hoof(b, x, y, z, s = 1, rx = 0) { for (const k of [-1, 1]) b.add(ball, FUR.hoof, x + k * 0.024 * s, y, z, { rx, rz: k * 0.12, s: [0.032 * s, 0.045 * s, 0.047 * s] }); }
// 굵기가 r(t), 앞으로 휘는 정도가 z(t)인 팔다리. t는 위(0)에서 아래(1).
function limb(len, r, z = () => 0, color = C.side, x = () => 0) {
  return skin(20, 26, d => { const t = (1 - d.y) / 2, k = Math.sqrt(Math.max(0, 1 - d.y * d.y)) ** 0.55, a = Math.atan2(d.x, d.z); return V(Math.sin(a) * r(t) * k + x(t), r(0) * 0.6 - t * (len + r(0) * 0.6), Math.cos(a) * r(t) * k + z(t)); }, c => c.copy(color));
}
const bump = (t, at, w) => Math.exp(-((t - at) ** 2) / (2 * w * w));
function makeArm(side, { len = 0.2, r = 0.05, bulk = 0, sleeve = null } = {}) {
  const g = limb(len, t => r * (1 + bulk * (1.2 * bump(t, 0.2, 0.18) + 0.85 * bump(t, 0.58, 0.17) + 0.16)), t => r * bulk * 0.55 * bump(t, 0.56, 0.16), sleeve ? new T.Color(sleeve) : C.side, t => side * r * bulk * 0.3 * bump(t, 0.2, 0.17));
  const b = new Batch(); hoof(b, 0, -len - 0.012, 0.004, 1.04 + bulk * 0.12);
  const m = new T.Group(); m.add(solid(g), b.mesh({ rough: 0.55 })); m.userData.reach = len + 0.03; return m;
}

// ── 두 발로 선 고라니(그림, 운동하는 모습) ──
// wear로 옷을 입힌다. body(c, d)는 몸통에 칠하는 함수, sleeve와 legs는 팔다리 색, mask(c, d)는 얼굴에 칠하는 함수.
export function makeGorani({ mood = 'blank', muscle = 0.12, tusk = 0, fawn = false, xmas = false, towel = true, wear = {} } = {}) {
  const m = muscle, root = new T.Group(), torso = new T.Group(); root.add(torso);
  const S = [0.222 + m * 0.015, 0.245 + m * 0.02, 0.2 + m * 0.015], y = 0.345 + m * 0.02;
  const wide = v => 1 + m * 0.78 * smooth(-0.35, 0.62, v) - 0.06 * m + 0.1 * (1 - m) * smooth(0.1, -0.6, v);
  const body = solid(skin(44, 34, d => V(S[0] * d.x * wide(d.y) * (1 - 0.1 * smooth(0.4, 1, d.y)), S[1] * d.y, S[2] * d.z * (1 + m * 0.24 * smooth(-0.2, 0.6, d.y))), (c, d) => { c.copy(C.side); mix(c, C.back, smooth(0.2, -0.8, d.z)); mix(c, C.pale, smooth(0.45, 0.75, d.z - Math.abs(d.x) * 0.5 - d.y * 0.18)); wear.body?.(c, d); }));
  body.position.y = y; torso.add(body);
  if (fawn) torso.add(spots(p => V(S[0] * p.x * wide(p.y), y + S[1] * p.y, S[2] * p.z), [[0.9, [-0.9, -0.45]], [1.5, [-1.2, -0.6]], [2, [-0.8]]]));
  const head = makeHead({ mood, tusk, xmas, mask: wear.mask }); head.position.set(0, y + S[1] + 0.205 + m * 0.02, 0.02); if (mood === 'scream') head.rotation.x = -0.3; torso.add(head);
  const A = {}, armX = S[0] * wide(0.42) * 0.94, armY = y + S[1] * 0.5;
  for (const s of [-1, 1]) { const a = makeArm(s, { bulk: m, len: 0.205 + m * 0.03, r: 0.05 + m * 0.012, sleeve: wear.sleeve }); a.position.set(s * armX, armY, 0.02); a.rotation.z = s * (0.3 + m * 0.1); torso.add(a); A[s < 0 ? 'l' : 'r'] = a; }
  if (towel) torso.add(makeTowel(y + S[1] * 0.86, S[0] * 0.78 * (1 + m * 0.3), S[2] * (1 + m * 0.2)));
  const legs = new Batch(), tail = new Batch();
  for (const s of [-1, 1]) { legs.add(new T.CapsuleGeometry(0.068 + m * 0.01, 0.07, 6, 14), wear.legs ?? FUR.side, s * 0.1, 0.13, 0); hoof(legs, s * 0.1, 0.04, 0.014, 1.2); }
  const lm = new T.Mesh(T.mergeGeometries(legs.parts), COAT); lm.castShadow = true; root.add(lm);
  tail.add(ball, FUR.back, 0, y - 0.05, -S[2] - 0.015, { rx: 0.5, s: [0.05, 0.075, 0.04] }).add(ball, FUR.pale, 0, y - 0.085, -S[2] - 0.004, { rx: 0.5, s: [0.04, 0.05, 0.03] }); torso.add(tail.mesh());
  // 몸통 표면에서 그 방향의 점. 단추나 목걸이를 붙일 때 쓴다.
  const onBody = (dx, dy, dz, k = 1) => { const d = dir(dx, dy, dz); return V(S[0] * d.x * wide(d.y) * (1 - 0.1 * smooth(0.4, 1, d.y)) * k, y + S[1] * d.y * k, S[2] * d.z * (1 + m * 0.24 * smooth(-0.2, 0.6, d.y)) * k); };
  const neck = { y: y + S[1] * 0.86, x: S[0] * 0.78 * (1 + m * 0.3), z: S[2] * (1 + m * 0.2) };
  const hand = s => { root.updateMatrixWorld(true); return A[s].localToWorld(V(0, -A[s].userData.reach + 0.012, 0.012)); };
  root.userData = { torso, head, arms: A, legs: lm, h: y + S[1] + 0.5, eyes: head.userData.eyes, onBody, neck, hand, waist: { y, x: S[0] * wide(0), z: S[2] } };
  return root;
}
// 새끼 고라니의 흰 점. 등을 따라 줄지어 있다.
function spots(place, rows) {
  const b = new Batch();
  rows.forEach(([a, us]) => us.forEach((u, i) => { for (const s of [-1, 1]) { const p = place(dir(s * Math.sin(a), Math.cos(a), u)); b.add(ball, '#fff6e2', p.x, p.y, p.z, { s: 0.019 + (i % 3) * 0.003 }); } }));
  return b.mesh({ cast: false });
}
// 목에 두른 수건
function makeTowel(y, rx, rz) {
  const b = new Batch(), W = '#fdfefe', B = '#2f86d0';
  b.add(new T.TorusGeometry(1, 0.21, 10, 40), W, 0, y, 0.005, { rx: Math.PI / 2 + 0.16, s: [rx, rz * 1.02, 0.2] });
  for (const s of [-1, 1]) { b.add(rbox(0.085, 0.2, 0.026, 0.011), W, s * 0.082, y - 0.115, rz + 0.012, { rx: -0.1, rz: s * 0.1 }); for (const k of [0.168, 0.19]) b.add(rbox(0.087, 0.011, 0.028, 0.005), B, s * (0.082 + (k - 0.115) * 0.1), y - k, rz + 0.019, { rx: -0.1, rz: s * 0.1 }); }
  return b.mesh({ rough: 0.95 });
}

// ── 네 발로 선 고라니(밭 장면) ──
export function makeRunner({ mood = 'blank', muscle = 0.12, tusk = 0, fawn = false, xmas = false } = {}) {
  const m = muscle, root = new T.Group(), torso = new T.Group(); root.add(torso);
  const L = 0.355, H = 0.555, S = [0.215, 0.212, L];
  const at = d => { const fr = smooth(-0.1, 0.8, d.z), back = smooth(0.1, -0.7, d.z); return V(S[0] * d.x * (1 + m * 0.42 * fr + 0.05 * back), S[1] * d.y * (1 + m * 0.34 * fr) + 0.045 * back + (d.y < 0 ? 0.03 * back : 0), S[2] * d.z); };
  const body = solid(skin(44, 32, at, (c, d) => { c.copy(C.side); mix(c, C.back, smooth(0.15, 0.85, d.y)); mix(c, C.pale, smooth(-0.35, -0.75, d.y)); mix(c, C.pale, smooth(-0.86, -0.97, d.z) * 0.9); }));
  body.position.y = H; torso.add(body);
  if (fawn) torso.add(spots(d => { const p = at(d); return V(p.x, H + p.y, p.z); }, [[0.35, [-1.5, -0.8, -0.25, 0.25, 0.75]], [0.78, [-1.9, -1.05, -0.5, 0, 0.5, 1]], [1.2, [-1.3, -0.7, -0.2, 0.3]]]));
  const neck = new T.Group(); neck.position.set(0, H + 0.04, L * 0.66);
  const nk = solid(skin(24, 18, d => V((0.115 + m * 0.05) * d.x, 0.24 * d.y, (0.125 + m * 0.05) * d.z), (c, d) => { c.copy(C.side); mix(c, C.back, smooth(0, -0.8, d.z)); mix(c, C.pale, smooth(0.35, 0.8, d.z)); })); nk.position.set(0, 0.13, 0.055); nk.rotation.x = 0.42;
  const head = makeHead({ mood, tusk, xmas }); head.scale.setScalar(0.97); head.position.set(0, 0.42, 0.17); neck.add(nk, head); torso.add(neck);
  const legs = [];
  for (const [sx, z, hind] of [[-1, 0.21, 0], [1, 0.21, 0], [-1, -0.225, 1], [1, -0.225, 1]]) {
    const len = H - 0.1, g = limb(len, t => (hind ? 0.043 + 0.066 * bump(t, 0.1, 0.2) : 0.04 + m * 0.012 + (0.04 + m * 0.03) * bump(t, 0.08, 0.2)) - 0.008 * t, t => (hind ? 0.03 * bump(t, 0.2, 0.2) - 0.035 * bump(t, 0.62, 0.16) : 0.012 * bump(t, 0.4, 0.2)));
    const c = g.attributes.color, y = g.attributes.position; for (let i = 0; i < c.count; i++) { const k = smooth(-len * 0.72, -len * 0.92, y.getY(i)); const q = C.side.clone().lerp(C.brow, k); c.setXYZ(i, q.r, q.g, q.b); }
    const b = new Batch(); hoof(b, 0, -len - 0.008, 0.008, 0.98);
    const leg = new T.Group(); leg.add(solid(g), b.mesh({ rough: 0.55 })); leg.position.set(sx * 0.118, H - 0.045, z); leg.userData.hind = hind; torso.add(leg); legs.push(leg);
  }
  const tail = new T.Mesh(T.mergeGeometries(new Batch().add(ball, FUR.back, 0, -0.03, -0.02, { rx: 0.4, s: [0.045, 0.085, 0.036] }).add(ball, FUR.pale, 0, -0.045, 0.004, { rx: 0.4, s: [0.036, 0.07, 0.03] }).parts), COAT); tail.position.set(0, H + 0.13, -L - 0.005); torso.add(tail);
  root.userData = { torso, neck, head, legs, tail, eyes: head.userData.eyes, h: 1.28 };
  return root;
}

// 눈 깜빡임과 귀 털기
export function blink(g, t, seed = 0) {
  const h = g.userData.head?.userData; if (!h) return;
  const k = (t + seed) % 3.9, shut = k < 0.14 ? Math.abs(k / 0.07 - 1) : 1;
  if (!h.still) { h.eyes.scale.y = 0.1 + 0.9 * shut; h.eyes.position.y = 0.04 * (1 - h.eyes.scale.y); }
  const e = (t * 0.5 + seed) % 2.7, f = e < 0.24 ? Math.sin((e / 0.24) * Math.PI * 4) * 0.22 : 0;
  h.ears.forEach((ear, i) => { const s = i ? 1 : -1; ear.rotation.z = -s * EAR + ((Math.floor(t * 0.5 + seed) % 2) === i ? f : 0); });
}
