import { T, V, Batch, rbox, tube, disc, lump, painted, shade, seeded } from './kit.js';

// 고라니 밭. 흙 한 덩어리 위에 부위마다 밭이 하나씩 있고, 앞쪽 풀밭에서 고라니가 뛴다.
export const SIZE = 8.8, HALF = SIZE / 2, PI = Math.PI;
// 부위마다 심는 작물과 색. [진한 색, 글자 색]
export const CROPS = {
  가슴: { crop: '비트', c: '#ee6f9f', ink: '#8b2350' }, 등: { crop: '배추', c: '#8cc152', ink: '#37591f' }, 어깨: { crop: '옥수수', c: '#ffc83d', ink: '#744d00' },
  하체: { crop: '가지', c: '#9b7be0', ink: '#4a3385' }, 둔근: { crop: '적양파', c: '#cf8fe0', ink: '#6a3987' }, 이두: { crop: '당근', c: '#ff9340', ink: '#86400e' },
  삼두: { crop: '고추', c: '#ef5b49', ink: '#87291f' }, 복근: { crop: '도라지', c: '#6f9bf0', ink: '#1d4a90' }, 유산소: { crop: '박하', c: '#55c9a6', ink: '#145e4d' },
};
export const PARTS = Object.keys(CROPS);
const PW = 2.52, PD = 1.46, XS = [-2.84, -0.14, 2.56], ZS = [-3.3, -1.62, 0.06];
export const PLOT = Object.fromEntries(PARTS.map((id, i) => [id, { x: XS[i % 3], z: ZS[Math.floor(i / 3)], w: PW, d: PD }]));
export const LANE = 2.62;                    // 고라니가 뛰는 풀밭의 z

export const seasonOf = month => (month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn');
const GRASS = { winter: ['#f1f6fa', '#dfeaf2', '#c8bb84'], spring: ['#9fd45c', '#86c044', '#c6e88a'], summer: ['#7fc544', '#68ad34', '#a5dc68'], autumn: ['#c9bd5a', '#b3a544', '#e2d684'] };

function slab(w, d, h, r, bevel) {
  const s = new T.Shape(), x = w / 2 - bevel, y = d / 2 - bevel, k = Math.max(0.01, r - bevel);
  s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k); s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y); s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k); s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
  const g = new T.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
  g.rotateX(-PI / 2); g.translate(0, bevel, 0); g.deleteAttribute('uv'); return g;
}
// 작은 것일수록 덜 쪼갠다. 멀리서 보면 차이가 없고 휴대폰이 훨씬 편하다.
const ball = new T.SphereGeometry(1, 14, 10), bit = new T.SphereGeometry(1, 8, 6), leaf = new T.SphereGeometry(1, 7, 4), cone = (r, h, n = 6) => new T.ConeGeometry(r, h, n, 1, true);
const cap = (r, l, n = 8) => new T.CapsuleGeometry(r, l, 2, n);

// ── 땅 ──
export function buildLand(season) {
  const g = new T.Group(), rnd = seeded(12), W = SIZE + 0.7, [G, G2, G3] = GRASS[season], b = new Batch();
  // 흙 층: 위에서부터 풀, 검은흙, 황토
  b.add(slab(W - 0.14, W - 0.14, 0.62, 0.95, 0.2), '#b5793f', 0, -1.3, 0).add(slab(W - 0.04, W - 0.04, 0.5, 0.95, 0.1), '#7a4c2b', 0, -0.76, 0).add(slab(W, W, 0.36, 0.95, 0.15), G, 0, -0.36, 0);
  // 단면에 박힌 돌과 풀이 흘러내린 가장자리
  for (let i = 0; i < 46; i++) { const a = (rnd() - 0.5) * (W - 1.7), y = -0.42 - rnd() * 0.72, e = W / 2 - 0.05, s = 0.035 + rnd() * 0.06, c = ['#d8a869', '#c79457', '#8f623c', '#e6c493'][i % 4]; i % 2 ? b.add(bit, c, a, y, e, { s: [s * 1.3, s, s * 0.6] }) : b.add(bit, c, e, y, a, { s: [s * 0.6, s, s * 1.3] }); }
  for (let i = 0; i < 40; i++) { const a = -W / 2 + 0.75 + (i / 39) * (W - 1.5), h = 0.07 + rnd() * 0.13, e = W / 2 - 0.045; b.add(bit, i % 3 ? G : G2, a, -0.25, e, { s: [0.14, h, 0.05] }).add(bit, i % 3 ? G : G2, e, -0.25, a, { s: [0.05, h, 0.14] }); }
  // 밭 아홉 개. 두둑이 세 줄씩 있다.
  for (const p of Object.values(PLOT)) {
    b.add(rbox(PW, 0.2, PD, 0.09), '#6f4527', p.x, 0.03, p.z);
    for (const k of [-1, 0, 1]) b.add(cap(0.15, PW - 0.52, 12), '#8a5932', p.x, 0.11, p.z + k * 0.45, { rz: PI / 2, s: [0.7, 1, 1] });
  }
  // 풀 포기
  const blade = cone(0.02, 0.17, 4); blade.translate(0, 0.085, 0);
  for (let i = 0; i < 74; i++) { const x = (rnd() - 0.5) * 8.4, z = i % 4 ? 1.15 + rnd() * 3.1 : (rnd() - 0.5) * 8.4; if (z < 1 && Object.values(PLOT).some(p => Math.abs(x - p.x) < PW / 2 + 0.05 && Math.abs(z - p.z) < PD / 2 + 0.05)) continue; for (const k of [-1, 0, 1]) b.add(blade, season === 'winter' ? (k ? '#b9ab72' : G3) : k ? G2 : G3, x + k * 0.03, 0, z, { rz: -k * 0.4, s: 0.7 + rnd() * 0.6 }); }
  if (season === 'spring' || season === 'summer') for (let i = 0; i < 22; i++) { const x = (rnd() - 0.5) * 8, z = 1.2 + rnd() * 2.9; b.add(bit, i % 3 ? '#fffdf2' : '#ffe27a', x, 0.1, z, { s: [0.04, 0.02, 0.04] }).add(bit, '#f5b32e', x, 0.118, z, { s: 0.015 }); }
  if (season === 'autumn') for (let i = 0; i < 46; i++) b.add(leaf, ['#e07a2f', '#d5512e', '#f0b23a'][i % 3], (rnd() - 0.5) * 8.2, 0.012, 1.1 + rnd() * 3.1, { ry: rnd() * 3, s: [0.07, 0.012, 0.04] });
  if (season === 'winter') { // 쌓인 눈더미와 고라니 발자국
    for (let i = 0; i < 20; i++) { const x = (rnd() - 0.5) * 8.2, z = i % 3 ? 1.15 + rnd() * 3 : -4.15 + rnd() * 0.12, s = 0.24 + rnd() * 0.5; b.add(bit, '#ffffff', x, -0.01, z, { s: [s, 0.07 + rnd() * 0.05, s * 0.6] }); }
    for (const p of Object.values(PLOT)) for (const [dx, dz, s] of [[-1.16, -0.62, 0.24], [1.2, 0.3, 0.16], [-0.3, 0.7, 0.34], [0.6, -0.7, 0.3], [-1.24, 0.3, 0.2]]) b.add(bit, '#ffffff', p.x + dx, 0.11, p.z + dz, { s: [s, 0.075, s * 0.42] });
    for (let i = 0; i < 15; i++) { const x = -3.7 + i * 0.5, z = 3.52 + Math.sin(i * 0.7) * 0.12 + (i % 2 ? 0.11 : -0.11); for (const k of [-1, 1]) b.add(bit, '#cfdde8', x, 0.004, z + k * 0.026, { s: [0.05, 0.004, 0.021] }); }
  }
  g.add(b.mesh({ rough: 0.95 }));

  // 뒤쪽 갈대밭
  const reed = new Batch(), stem = new T.CylinderGeometry(0.014, 0.018, 1, 4, 1, true), RC = { winter: ['#c9a566', '#f3e3bf'], spring: ['#8dbb57', '#d8dfa0'], summer: ['#6faa45', '#d9cf95'], autumn: ['#c2a05c', '#f3dfb4'] }[season];
  for (let i = 0; i < 104; i++) { const back = i % 2, a = -HALF + 0.35 + rnd() * (SIZE - 0.9), o = -HALF + 0.02 + rnd() * 0.22, h = 0.72 + rnd() * 0.75, x = back ? a : o, z = back ? o : a, lean = (rnd() - 0.5) * 0.24; reed.add(stem, RC[0], x, h / 2, z, { rz: lean, s: [1, h, 1] }).add(bit, RC[1], x - Math.sin(lean) * h * 0.6, h + 0.05, z, { rz: lean, s: [0.055, 0.19, 0.055] }); for (const k of i % 3 ? [1] : [1, -1]) reed.add(leaf, RC[0], x + k * 0.07, h * (0.42 + (i % 5) * 0.05), z, { rz: k * 0.95, s: [0.2, 0.012, 0.03] }); }
  g.add(reed.mesh({ rough: 0.95 }));

  g.add(persimmon(season), cautionSign());
  const under = shade(W * 1.3, W * 1.3, 0.2); under.position.y = -1.32; g.add(under);
  return g;
}

// 감나무. 겨울에는 까치밥 몇 개만 남는다.
function persimmon(season) {
  const b = new Batch(), rnd = seeded(33), W = '#6f5140', X = -3.72, Z = -3.86;
  b.add(new T.CylinderGeometry(0.09, 0.15, 1.1, 10), W, X, 0.55, Z, { rz: 0.06 });
  const tips = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rnd() * 0.4, l = 0.6 + rnd() * 0.45, e = 0.55 + rnd() * 0.5, dx = Math.cos(a) * Math.cos(e), dz = Math.sin(a) * Math.cos(e), dy = Math.sin(e), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(dx, dy, dz))); b.add(new T.CylinderGeometry(0.018, 0.045, l, 6), W, X + dx * l / 2, 1.02 + dy * l / 2, Z + dz * l / 2, { rx: q.x, ry: q.y, rz: q.z }); tips.push([X + dx * l, 1.02 + dy * l, Z + dz * l]); }
  const leaf = { spring: '#a9d86a', summer: '#5b9a3a', autumn: '#d9772e' }[season];
  if (leaf) for (const [x, y, z] of [...tips, [X, 1.75, Z], [X + 0.2, 1.55, Z + 0.2], [X - 0.25, 1.5, Z]]) b.add(lump(0.42, 0.34, 0.42, 1, 1, 14, 10), leaf, x, y, z, { ry: rnd() * 3, s: 0.75 + rnd() * 0.35 });
  if (season !== 'spring') tips.slice(0, season === 'autumn' ? 9 : season === 'winter' ? 4 : 0).forEach(([x, y, z], i) => b.add(ball, '#f27a1d', x + 0.03, y - 0.1, z + 0.06, { s: [0.1, 0.085, 0.1] }).add(ball, '#7d8a3a', x + 0.03, y - 0.018, z + 0.06, { s: [0.045, 0.014, 0.045] }));
  if (season === 'winter') { tips.forEach(([x, y, z]) => b.add(ball, '#fbfdff', x, y + 0.03, z, { s: [0.09, 0.04, 0.07] })); b.add(ball, '#fbfdff', X, 0.02, Z, { s: [0.4, 0.06, 0.4] }); }
  return b.mesh({ rough: 0.9 });
}

// '고라니 주의' 표지판
function cautionSign() {
  const g = new T.Group(), post = new Batch().add(tube(0.035, 1.25, 10), '#cfd4d6', 0, 0.62, -0.03);
  const p = painted(1.1, 1.36, c => {
    const tri = (r, col) => { c.fillStyle = col; c.strokeStyle = col; c.lineJoin = 'round'; c.lineWidth = 0.12; c.beginPath(); for (let i = 0; i < 3; i++) { const a = -PI / 2 + (i * 2 * PI) / 3; c.lineTo(0.55 + Math.cos(a) * r, 0.56 + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); };
    tri(0.5, '#ffffff'); tri(0.46, '#e23b2e'); tri(0.3, '#ffd23c');
    c.fillStyle = '#231712'; const o = (x, y, w, h, r = 0) => { c.save(); c.translate(x, y); c.rotate(r); c.beginPath(); c.ellipse(0, 0, w, h, 0, 0, 7); c.fill(); c.restore(); };
    o(0.53, 0.62, 0.13, 0.062, -0.22); o(0.655, 0.5, 0.036, 0.085, 0.45); o(0.71, 0.425, 0.066, 0.045, 0.25); o(0.672, 0.352, 0.022, 0.048, -0.5); o(0.722, 0.345, 0.022, 0.046, 0.1);
    c.strokeStyle = '#231712'; c.lineWidth = 0.024; c.lineCap = 'round'; for (const [x, y, x1, y1, x2, y2] of [[0.62, 0.62, 0.69, 0.65, 0.76, 0.63], [0.6, 0.64, 0.66, 0.7, 0.72, 0.71], [0.43, 0.66, 0.38, 0.72, 0.3, 0.73], [0.46, 0.67, 0.42, 0.75, 0.35, 0.79]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(0.06, 1.0, 0.98, 0.33, 0.06); c.fill(); c.fillStyle = '#231712'; c.font = '0.215px Sign, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('고라니 주의', 0.55, 1.18);
  }, 256); p.paint();
  const face = new T.Mesh(new T.PlaneGeometry(1.1, 1.36), new T.MeshBasicMaterial({ map: p.tex, transparent: true })); face.position.set(0, 1.28, 0.02);
  const back = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), new T.MeshBasicMaterial({ visible: false })); g.add(post.mesh({ rough: 0.5 }), face, back); g.position.set(3.72, 0, 3.72); g.rotation.y = PI / 4; g.scale.setScalar(0.86);
  return g;
}

// ── 밭 이름표 ──
export function buildSigns() {
  const g = new T.Group(), all = {}, stake = new Batch();
  for (const id of PARTS) {
    const p = PLOT[id], t = painted(1.02, 0.46, (c, n) => {
      c.fillStyle = '#fff8e6'; c.beginPath(); c.roundRect(0.01, 0.01, 1, 0.44, 0.1); c.fill(); c.lineWidth = 0.035; c.strokeStyle = CROPS[id].c; c.stroke();
      c.fillStyle = CROPS[id].ink; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = '0.29px Sign, sans-serif'; c.fillText(n ? `${id} ${n}` : id, 0.51, 0.245, 0.92);
    }, 220);
    const m = new T.Mesh(new T.PlaneGeometry(1.36, 0.613), new T.MeshBasicMaterial({ map: t.tex, transparent: true }));
    m.position.set(p.x + PW / 2 - 0.22, 0.5, p.z + PD / 2 - 0.1); m.rotation.set(-0.42, PI / 4, 0, 'YXZ'); m.renderOrder = 3; g.add(m); all[id] = t;
    stake.add(tube(0.026, 0.4, 7), '#9c6b3e', p.x + PW / 2 - 0.17, 0.18, p.z + PD / 2 - 0.09);
  }
  g.add(stake.mesh());
  return { group: g, paint: sets => { for (const id of PARTS) all[id].paint(sets[id] ?? 0); } };
}

// ── 작물 ──
const LEAF = '#5fa83a', LEAF2 = '#7cc24d', DARKLEAF = '#417f2c';
const leaves = (b, n, r, h, cols, tilt = 0.9, len = 0.12, w = 0.045) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; b.add(leaf, cols[i % cols.length], Math.cos(a) * r, h, Math.sin(a) * r, { ry: -a, rz: tilt, s: [len, 0.012, w] }); } };
const PLANT = {
  가슴(b) { b.add(ball, '#d93f7c', 0, 0.05, 0, { s: [0.115, 0.1, 0.115] }).add(bit, '#f07ba6', -0.03, 0.09, 0.05, { s: [0.045, 0.03, 0.03] }); leaves(b, 5, 0.06, 0.22, [LEAF, '#8f4a5a'], 1.12, 0.12, 0.05); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; b.add(tube(0.009, 0.14, 5), '#e25a8e', Math.cos(a) * 0.03, 0.16, Math.sin(a) * 0.03, { rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35 }); } },
  등(b) { b.add(ball, '#dff0a0', 0, 0.13, 0, { s: [0.1, 0.12, 0.1] }); leaves(b, 6, 0.085, 0.12, [LEAF2, '#a5d86a'], 1.05, 0.14, 0.085); leaves(b, 7, 0.13, 0.075, [LEAF, LEAF2], 0.55, 0.13, 0.085); },
  어깨(b) { b.add(tube(0.018, 0.34, 6), DARKLEAF, 0, 0.17, 0).add(cap(0.052, 0.11), '#ffc933', 0.03, 0.29, 0.02, { rz: -0.16 }).add(bit, LEAF2, 0.012, 0.21, 0.04, { rz: 1.3, s: [0.1, 0.02, 0.05] }).add(bit, LEAF, 0.055, 0.21, 0, { rz: 1.75, s: [0.1, 0.02, 0.05] }).add(bit, '#c9843a', 0.045, 0.4, 0.02, { s: [0.02, 0.035, 0.02] }); leaves(b, 4, 0.1, 0.17, [LEAF], 0.6, 0.13, 0.028); },
  하체(b) { b.add(ball, '#7a4fc4', 0, 0.14, 0, { s: [0.08, 0.13, 0.08] }).add(bit, '#a985ea', -0.028, 0.17, 0.052, { s: [0.022, 0.05, 0.018] }).add(bit, LEAF, 0, 0.255, 0, { s: [0.062, 0.03, 0.062] }).add(tube(0.013, 0.07, 6), DARKLEAF, 0, 0.29, 0, { rz: 0.3 }); leaves(b, 5, 0.12, 0.05, [LEAF, DARKLEAF], 0.4, 0.1, 0.05); },
  둔근(b) { b.add(ball, '#c37bdc', 0, 0.08, 0, { s: [0.11, 0.1, 0.11] }).add(cone(0.05, 0.1), '#d9a5ea', 0, 0.19, 0).add(bit, '#ecc9f5', -0.035, 0.11, 0.075, { s: [0.025, 0.045, 0.015] }); for (const [x, z, r] of [[-0.02, 0, 0.3], [0.025, 0.01, -0.28], [0, -0.02, 0]]) b.add(cap(0.014, 0.17, 6), LEAF, x, 0.29, z, { rz: r }); },
  이두(b) { b.add(new T.CylinderGeometry(0.078, 0.05, 0.13, 14), '#ff8a2a', 0, 0.045, 0).add(bit, '#ffa85c', 0, 0.11, 0, { s: [0.078, 0.03, 0.078] }); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, k = i % 2 ? 0.45 : 0.18; b.add(cone(0.022, 0.24, 5), i % 2 ? LEAF2 : LEAF, Math.cos(a) * k * 0.13, 0.23, Math.sin(a) * k * 0.13, { rz: -Math.cos(a) * k, rx: Math.sin(a) * k }); } },
  삼두(b) { b.add(tube(0.014, 0.24, 6), DARKLEAF, 0, 0.12, 0); leaves(b, 6, 0.07, 0.25, [LEAF, LEAF2], 0.35, 0.09, 0.045); for (const [a, h] of [[0.4, 0.15], [2.4, 0.17], [4.4, 0.13], [5.6, 0.19]]) b.add(cone(0.026, 0.14, 8), '#ea3f2d', Math.cos(a) * 0.085, h, Math.sin(a) * 0.085, { rx: PI, rz: Math.cos(a) * 0.2 }).add(bit, DARKLEAF, Math.cos(a) * 0.085, h + 0.07, Math.sin(a) * 0.085, { s: 0.02 }); },
  복근(b) { b.add(tube(0.011, 0.28, 5), DARKLEAF, 0, 0.14, 0); leaves(b, 4, 0.045, 0.12, [LEAF], 0.6, 0.07, 0.025); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; b.add(leaf, i % 2 ? '#7ea4f4' : '#6b93ee', Math.cos(a) * 0.062, 0.3, Math.sin(a) * 0.062, { ry: -a, rz: 0.35, s: [0.068, 0.012, 0.042] }); } b.add(bit, '#fff3c9', 0, 0.3, 0, { s: 0.024 }); },
  유산소(b) { b.add(tube(0.012, 0.26, 5), DARKLEAF, 0, 0.13, 0); [0.09, 0.17, 0.25].forEach((y, i) => { const a = i * PI / 2, L = 0.1 - i * 0.018; for (const s of [0, PI]) b.add(leaf, i % 2 ? '#7fdcc0' : '#4fc3a0', Math.cos(a + s) * 0.07, y, Math.sin(a + s) * 0.07, { ry: -(a + s), rz: 0.4, s: [L, 0.012, 0.045] }); }); b.add(bit, '#b7f0df', 0, 0.29, 0, { s: [0.03, 0.035, 0.03] }); },
};
export const makeCrop = id => { const b = new Batch(); PLANT[id](b); return b.mesh({ rough: 0.7 }); };

const SLOTS = 21, slot = (id, k) => { const p = PLOT[id], row = Math.floor(k / 7), i = [3, 4, 2, 5, 1, 6, 0][k % 7]; return [p.x - 0.98 + i * 0.327, p.z + [0, 1, -1][row] * 0.45]; };
// 이번 주에 마친 세트만큼 작물이 자란다.
export function buildCrops() {
  const g = new T.Group(), rows = {}, m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), p = V(0, 0, 0), s = V(0, 0, 0);
  for (const id of PARTS) { const one = makeCrop(id), mesh = new T.InstancedMesh(one.geometry, one.material, SLOTS); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; g.add(mesh); rows[id] = { mesh, born: [] }; }
  let busy = true;
  return { group: g,
    // how: 'all' 차례로 자라남 / 'new' 늘어난 것만 / 'none' 그냥 있음
    set(sets, t, how) { PARTS.forEach((id, i) => { const r = rows[id], n = Math.min(SLOTS, sets[id] ?? 0); let fresh = 0; r.born.length = Math.min(r.born.length, n); while (r.born.length < n) r.born.push(how === 'none' ? -1e9 : t + (how === 'all' ? 0.25 + i * 0.05 + r.born.length * 0.045 : fresh++ * 0.12)); r.mesh.count = n; }); busy = true; },
    tick(t) {
      if (!busy) return; busy = false;
      for (const id of PARTS) { const r = rows[id]; r.born.forEach((born, k) => { const d = (t - born) / 0.5, f = d >= 1 ? 1 : d <= 0 ? 0.001 : 1 - Math.pow(1 - d, 3) * Math.cos(d * 7); if (d < 1) busy = true; const [x, z] = slot(id, k), z0 = 0.94 + ((k * 7) % 5) * 0.05; m.compose(p.set(x + Math.sin(k * 5.1) * 0.02, 0.15, z + Math.cos(k * 3.7) * 0.03), q.setFromAxisAngle(up, k * 2.1), s.setScalar(Math.max(0.001, f) * z0)); r.mesh.setMatrixAt(k, m); }); r.mesh.instanceMatrix.needsUpdate = true; }
    },
  };
}

// ── 뛰어넘는 것들 ── 모두 (0, 0)에 짓는다. h는 뛰어야 하는 높이, w는 누르는 영역의 반쪽 너비.
const thatch = '#d9b25f', WOOD = '#a8733f', WOOD2 = '#c08b52';
const MAKE = {
  ditch() { const b = new Batch(); b.add(rbox(0.62, 0.06, 2.3, 0.03), '#6f4a2c', 0, 0.0, 0).add(rbox(0.5, 0.03, 2.22, 0.012), '#63b9ea', 0, 0.022, 0).add(rbox(0.1, 0.012, 0.5, 0.005), '#c7ebfb', -0.08, 0.04, 0.4).add(rbox(0.07, 0.012, 0.36, 0.005), '#c7ebfb', 0.11, 0.04, -0.45); for (const [x, z, s] of [[-0.36, -0.8, 1], [0.36, -0.3, 1.2], [-0.35, 0.15, 0.8], [0.37, 0.7, 1], [-0.36, 0.95, 1.1]]) b.add(ball, '#b9b6ae', x, 0.05, z, { s: [0.12 * s, 0.08 * s, 0.14 * s] }); return { group: b.mesh(), h: 0.35, w: 0.5 }; },
  cabbage() { // 속이 꽉 찬 배추. 잎마다 하얀 줄기가 있다.
    const b = new Batch(); b.add(lump(0.34, 0.44, 0.34, 0.9, 1, 22, 14), '#eef6b8', 0, 0.47, 0);
    for (const [n, r, y, out, h, c, off] of [[6, 0.29, 0.5, 0.1, 0.42, '#cfe88f', 0], [7, 0.36, 0.4, 0.26, 0.42, '#a3d35f', 0.4], [8, 0.45, 0.27, 0.62, 0.4, '#74b542', 0.1]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + off, m = new T.Matrix4().compose(V(Math.cos(a) * r, y, Math.sin(a) * r), new T.Quaternion().setFromEuler(new T.Euler(0, PI / 2 - a, 0)), V(1, 1, 1)); b.add(ball, c, 0, 0, 0, { rx: out, s: [0.21, h, 0.055], parent: m }).add(ball, '#fbfdf0', 0, -h * 0.42, 0.026, { rx: out, s: [0.062, h * 0.52, 0.046], parent: m }); }
    return { group: b.mesh({ rough: 0.7 }), h: 0.95, w: 0.6 };
  },
  jars() { const b = new Batch(), jar = (h, r) => new T.LatheGeometry([[0, 0], [r * 0.6, 0], ...Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [r * (0.62 + 0.38 * Math.sin(PI * (0.08 + t * 0.78))), h * (0.02 + t * 0.88)]; }), [r * 0.8, h * 0.94], [0, h * 0.95]].map(p => new T.Vector2(...p)), 28); b.add(rbox(1.1, 0.1, 2.0, 0.04), '#c4c0b6', 0, 0.05, 0); for (const [x, z, h, r, c] of [[0, -0.6, 0.82, 0.33, '#7a4630'], [0.05, 0.12, 0.64, 0.28, '#8c5236'], [-0.02, 0.7, 0.46, 0.22, '#6b3c2a']]) b.add(jar(h, r), c, x, 0.1, z).add(ball, '#5a3223', x, 0.1 + h * 0.96, z, { s: [r * 0.86, h * 0.09, r * 0.86] }).add(ball, '#5a3223', x, 0.1 + h * 1.05, z, { s: 0.045 }); return { group: b.mesh({ rough: 0.35 }), h: 0.95, w: 0.6 }; },
  fence() { const b = new Batch(); for (const z of [-1, -0.34, 0.34, 1]) b.add(rbox(0.13, 1.12, 0.15, 0.04), WOOD, 0, 0.54, z).add(cone(0.11, 0.13, 4), WOOD, 0, 1.15, z, { ry: PI / 4 }); for (const [y, r] of [[0.4, 0.02], [0.82, -0.025]]) b.add(rbox(0.07, 0.13, 2.5, 0.03), WOOD2, 0.075, y, 0, { rx: r }); return { group: b.mesh(), h: 1.2, w: 0.45 }; },
  scarecrow() {
    const g = new T.Group(), b = new Batch(), sway = new T.Group(); b.add(tube(0.045, 0.8, 8), WOOD, 0, 0.4, 0); const s = new Batch();
    s.add(tube(0.035, 1.5, 8), WOOD, 0, 0.42, 0, { rx: PI / 2 }).add(rbox(0.36, 0.56, 0.52, 0.12), '#d8443a', 0, 0.24, 0).add(rbox(0.3, 0.2, 0.42, 0.07), '#d8443a', 0, 0.42, 0.42).add(rbox(0.3, 0.2, 0.42, 0.07), '#d8443a', 0, 0.42, -0.42);
    for (const y of [0.12, 0.28, 0.44]) s.add(rbox(0.37, 0.035, 0.53, 0.012), '#ffd9a0', 0, y, 0); for (const z of [-0.16, 0, 0.16]) s.add(rbox(0.37, 0.52, 0.035, 0.012), '#8f2620', 0, 0.24, z);
    for (const z of [-0.68, 0.68]) for (let i = 0; i < 6; i++) s.add(cone(0.018, 0.2, 5), thatch, 0.03 * Math.cos(i), 0.42 + 0.04 * Math.sin(i * 1.1), z + Math.sign(z) * 0.06, { rx: Math.sign(z) * (PI / 2 + (i - 2.5) * 0.12) });
    s.add(ball, '#f0d9a8', 0, 0.76, 0, { s: [0.23, 0.24, 0.23] }).add(disc(0.44, 0.035, 0.012, 30), thatch, 0, 0.93, 0, { rz: 0.06 }).add(new T.CylinderGeometry(0.15, 0.23, 0.2, 20), '#e6c477', 0, 1.03, 0, { rz: 0.06 }).add(new T.TorusGeometry(0.222, 0.022, 8, 26), '#c23c32', 0.004, 0.96, 0, { rx: PI / 2, ry: 0.06 });
    for (const z of [-0.085, 0.085]) s.add(ball, '#2a1a14', 0.165, 0.79, z + 0.06, { s: 0.024 }).add(rbox(0.012, 0.012, 0.09, 0.004), '#2a1a14', 0.178, 0.845, z + 0.06, { rx: z > 0 ? 0.35 : -0.35 }); for (let i = 0; i < 5; i++) s.add(rbox(0.012, 0.03, 0.01, 0.004), '#2a1a14', 0.196 - Math.abs(i - 2) * 0.005, 0.69 + Math.abs(i - 2) * 0.01, 0.06 + (i - 2) * 0.034);
    sway.add(s.mesh({ rough: 0.9 })); sway.position.y = 0.72; sway.rotation.y = -0.5; g.add(b.mesh(), sway); return { group: g, h: 1.85, w: 0.75, tick: t => { sway.rotation.z = Math.sin(t * 1.3) * 0.03; } };
  },
  corn() { const b = new Batch(), rnd = seeded(8); for (let i = 0; i < 14; i++) { const x = (i % 2 ? 0.22 : -0.22) + (rnd() - 0.5) * 0.1, z = -1.05 + Math.floor(i / 2) * 0.35, h = 1.35 + rnd() * 0.35; b.add(tube(0.032, h, 7), '#5f9a35', x, h / 2, z); for (let k = 0; k < 5; k++) { const a = k * 2.4 + i; b.add(ball, k % 2 ? LEAF : LEAF2, x + Math.cos(a) * 0.17, 0.35 + k * 0.23, z + Math.sin(a) * 0.17, { ry: -a, rz: 0.55, s: [0.24, 0.016, 0.045] }); } b.add(cap(0.06, 0.16), '#ffc933', x + 0.07, h * 0.62, z + 0.05, { rz: -0.3 }).add(ball, LEAF2, x + 0.05, h * 0.57, z + 0.06, { rz: 1.2, s: [0.13, 0.03, 0.065] }); for (const s of [-1, 0, 1]) b.add(cone(0.014, 0.24, 5), '#e2b45a', x + s * 0.04, h + 0.08, z, { rz: -s * 0.4 }); } return { group: b.mesh(), h: 1.85, w: 0.6 }; },
  tractor() { // 장난감처럼 둥근 트랙터
    const g = new T.Group(), b = new Batch(), R = '#e0432f', K = '#3a3431', Y = '#f6c544';
    b.add(rbox(0.6, 0.46, 0.92, 0.14), R, 0, 0.74, 0.5).add(rbox(0.62, 0.3, 0.2, 0.06), K, 0, 0.7, 0.94).add(rbox(0.7, 0.3, 0.86, 0.1), R, 0, 0.66, -0.4).add(rbox(0.52, 0.12, 0.42, 0.05), K, 0, 0.88, -0.42).add(rbox(0.48, 0.36, 0.1, 0.05), K, 0, 1.06, -0.64).add(tube(0.035, 0.46, 10), K, 0.17, 1.1, 0.62).add(tube(0.05, 0.1, 10), '#8d8782', 0.17, 1.34, 0.62).add(new T.TorusGeometry(0.13, 0.022, 8, 20), K, 0, 1.12, -0.02, { rx: 1.0 }).add(rbox(0.86, 0.07, 0.8, 0.03), R, 0, 1.72, -0.42);
    for (const x of [-0.36, 0.36]) for (const z of [-0.76, -0.08]) b.add(tube(0.022, 0.86, 6), K, x, 1.3, z); for (const z of [0.2, -0.2]) b.add(ball, '#fff3c0', z, 0.8, 1.03, { s: [0.07, 0.07, 0.03] });
    const wheel = (x, y, z, r, w) => { b.add(disc(r, w, 0.05, 30), K, x, y, z, { rz: PI / 2 }).add(disc(r * 0.56, w + 0.03, 0.02, 24), Y, x, y, z, { rz: PI / 2 }).add(disc(r * 0.18, w + 0.07, 0.01, 14), K, x, y, z, { rz: PI / 2 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.add(rbox(w, 0.07, 0.06, 0.015), K, x, y + Math.cos(a) * r, z + Math.sin(a) * r, { rx: a }); } };
    for (const s of [-1, 1]) { wheel(s * 0.46, 0.46, -0.44, 0.46, 0.22); wheel(s * 0.38, 0.28, 0.6, 0.28, 0.16); }
    g.add(b.mesh({ rough: 0.42 })); return { group: g, h: 1.95, w: 0.8 };
  },
  greenhouse() { const g = new T.Group(), b = new Batch(), L = 2.3, R = 1.0; for (let i = 0; i < 6; i++) b.add(new T.TorusGeometry(R, 0.028, 7, 26, PI), '#dfe6e8', 0, 0.28, -L / 2 + (i / 5) * L); for (const [a, r] of [[PI / 2, 0.024], [PI / 4, 0.018], [(3 * PI) / 4, 0.018]]) b.add(tube(r, L, 6), '#dfe6e8', Math.cos(a) * R, 0.28 + Math.sin(a) * R, 0, { rx: PI / 2 }); for (const s of [-1, 1]) b.add(rbox(0.05, 0.3, L, 0.02), '#cfd8da', s * R, 0.14, 0); for (let i = 0; i < 15; i++) b.add(ball, i % 2 ? LEAF2 : LEAF, -0.55 + (i % 3) * 0.55, 0.14, -0.9 + Math.floor(i / 3) * 0.44, { s: [0.2, 0.15, 0.18] }); b.add(rbox(0.5, 0.7, 0.03, 0.02), '#8aa7b0', 0, 0.36, L / 2 + 0.02); const film = new T.Mesh(new T.CylinderGeometry(R, R, L, 30, 1, true, -PI / 2, PI), new T.MeshStandardMaterial({ color: '#eaf7fb', transparent: true, opacity: 0.44, roughness: 0.12, side: T.DoubleSide, depthWrite: false })); film.rotation.x = PI / 2; film.rotation.y = PI; film.position.y = 0.28; g.add(b.mesh({ rough: 0.4 }), film); g.scale.setScalar(1.08); return { group: g, h: 1.65, w: 1.15 }; },
  hut() { const b = new Batch(); for (const x of [-0.62, 0.62]) for (const z of [-0.72, 0.72]) b.add(tube(0.055, 1.75, 8), WOOD, x, 0.87, z); b.add(rbox(1.5, 0.1, 1.7, 0.03), WOOD2, 0, 0.66, 0).add(rbox(0.06, 0.2, 1.6, 0.02), WOOD, 0.7, 0.86, 0).add(rbox(1.4, 0.2, 0.06, 0.02), WOOD, 0, 0.86, -0.78); for (let i = 0; i < 4; i++) b.add(rbox(0.32, 0.04, 0.06, 0.015), WOOD, 0.9, 0.12 + i * 0.16, 0.5); for (const z of [0.42, 0.58]) b.add(rbox(0.05, 0.75, 0.05, 0.015), WOOD, 0.86, 0.34, z + (z > 0.5 ? 0.06 : -0.06), { rz: 0.2 }); const roof = new T.ConeGeometry(1.5, 0.82, 4, 1); roof.rotateY(PI / 4); b.add(roof, thatch, 0, 2.05, 0, { s: [1, 1, 1.05] }); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, r = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 1.02; b.add(cone(0.05, 0.24, 5), i % 2 ? '#c69c49' : '#e6c477', Math.cos(a) * r, 1.62, Math.sin(a) * r * 1.05, { rx: PI }); } b.add(ball, '#3f8f3a', -0.15, 0.88, 0.25, { s: [0.24, 0.2, 0.2] }); for (const r of [-0.5, 0, 0.5]) b.add(new T.TorusGeometry(0.205, 0.013, 6, 24), '#1f5a27', -0.15, 0.88, 0.25, { ry: PI / 2, rx: r, s: [1, 1, 1.16] }); return { group: b.mesh(), h: 2.5, w: 1.0 }; },
  house() { const b = new Batch(), K = '#4a525c'; b.add(rbox(1.5, 0.16, 2.3, 0.05), '#c9c4b8', 0, 0.08, 0).add(rbox(1.14, 0.86, 1.9, 0.04), '#fdf8ec', 0, 0.58, 0); for (const z of [-0.94, -0.32, 0.32, 0.94]) for (const x of [-0.56, 0.56]) b.add(rbox(0.09, 0.9, 0.09, 0.02), '#8a5a34', x, 0.6, z); for (const z of [-0.63, 0, 0.63]) { b.add(rbox(0.04, 0.62, 0.46, 0.01), '#f4ead2', 0.58, 0.55, z); for (const k of [-0.12, 0, 0.12]) b.add(rbox(0.05, 0.6, 0.02, 0.005), '#8a5a34', 0.585, 0.55, z + k); for (const y of [0.4, 0.55, 0.7]) b.add(rbox(0.05, 0.02, 0.44, 0.005), '#8a5a34', 0.585, y, z); } const tile = (s) => { for (let i = 0; i < 12; i++) b.add(cap(0.075, 0.86, 8), i % 2 ? K : '#5b6570', s * 0.44, 1.28, -1.2 + i * 0.218, { rz: s * 0.98 }); }; tile(1); tile(-1); b.add(cap(0.1, 2.5, 10), '#39414a', 0, 1.62, 0, { rx: PI / 2 }); for (const s of [-1, 1]) b.add(ball, '#39414a', 0, 1.7, s * 1.34, { s: [0.12, 0.16, 0.12] }).add(rbox(0.8, 0.5, 0.08, 0.02), '#fdf8ec', 0, 1.16, s * 0.93); return { group: b.mesh({ rough: 0.8 }), h: 2.05, w: 0.95 }; },
  pole() { const g = new T.Group(), b = new Batch(); b.add(new T.CylinderGeometry(0.06, 0.095, 2.9, 12), '#b9b5ac', 0, 1.45, 0); for (const [y, w] of [[2.62, 1.5], [2.3, 1.1]]) { b.add(rbox(0.08, 0.08, w, 0.02), '#7c6a58', 0.05, y, 0); for (const z of [-w / 2 + 0.08, -0.22, 0.22, w / 2 - 0.08]) b.add(tube(0.035, 0.12, 8), '#eef3f3', 0.05, y + 0.1, z); } b.add(tube(0.14, 0.34, 14), '#8b9298', 0.17, 1.95, 0); for (let i = 0; i < 30; i++) { const a = i * 2.39; b.add(rbox(0.26, 0.018, 0.018, 0.006), i % 2 ? '#7a5a3a' : '#5f452d', Math.cos(a) * 0.1, 2.78 + (i % 6) * 0.03, Math.sin(a) * 0.1, { ry: a * 1.7, rz: (i % 5 - 2) * 0.2 }); } b.add(ball, '#23252b', 0.02, 3.03, 0.02, { s: [0.13, 0.08, 0.08] }).add(ball, '#23252b', 0.13, 3.1, 0.02, { s: 0.06 }).add(ball, '#ffffff', 0.03, 3.0, 0.02, { s: [0.09, 0.06, 0.086] }).add(cone(0.018, 0.07, 6), '#2f3138', 0.2, 3.1, 0.02, { rz: -PI / 2 }).add(rbox(0.2, 0.02, 0.05, 0.008), '#2d4a7a', -0.16, 3.04, 0.02, { rz: -0.25 }); g.add(b.mesh()); return { group: g, h: 3.0, w: 0.6 }; },
  tree() { const b = new Batch(), rnd = seeded(4); b.add(new T.CylinderGeometry(0.2, 0.34, 1.2, 14), '#7d5b43', 0, 0.6, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; b.add(ball, '#7d5b43', Math.cos(a) * 0.3, 0.06, Math.sin(a) * 0.3, { s: [0.2, 0.09, 0.12], ry: -a }); } for (let i = 0; i < 22; i++) { const a = i * 2.4, u = -0.35 + rnd() * 1.3, r = 0.78 * Math.sqrt(Math.max(0.1, 1 - u * u * 0.8)); b.add(lump(0.42, 0.36, 0.42, 1, 1, 16, 11), ['#6fb243', '#5b9d36', '#86c556'][i % 3], Math.cos(a) * r, 1.85 + u * 0.68, Math.sin(a) * r, { s: 0.85 + rnd() * 0.4 }); } b.add(new T.TorusGeometry(0.29, 0.03, 8, 24), '#f3ead0', 0, 0.62, 0, { rx: PI / 2 }); for (let i = 0; i < 6; i++) { const a = i * 1.05; b.add(rbox(0.05, 0.16, 0.012, 0.004), ['#e2483b', '#3d7fd0', '#ffffff'][i % 3], Math.cos(a) * 0.32, 0.53, Math.sin(a) * 0.32, { ry: PI / 2 - a }); } return { group: b.mesh({ rough: 0.95 }), h: 2.8, w: 1.1 }; },
  windmill() { const g = new T.Group(), b = new Batch(), rotor = new T.Group(), r = new Batch(); b.add(new T.CylinderGeometry(0.055, 0.11, 2.6, 16), '#f7fafb', 0, 1.3, 0).add(rbox(0.36, 0.17, 0.17, 0.07), '#f7fafb', 0.02, 2.64, 0).add(disc(0.34, 0.08, 0.03, 26), '#cfd3cf', 0, 0.04, 0); const blade = new T.Shape(); blade.moveTo(-0.045, 0); blade.lineTo(0.13, 0.26); blade.lineTo(0.035, 1.2); blade.lineTo(-0.03, 1.2); blade.closePath(); const bg = new T.ExtrudeGeometry(blade, { depth: 0.025, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }); for (let i = 0; i < 3; i++) { const m = new T.Matrix4().makeRotationZ((i * 2 * PI) / 3); r.add(bg, '#ffffff', 0, 0, 0, { parent: m }).add(rbox(0.05, 0.1, 0.05, 0.01), '#e8503f', 0, 1.06, 0.012, { parent: m }); } r.add(ball, '#e9eef0', 0, 0, 0.03, { s: [0.09, 0.09, 0.1] }); rotor.add(r.mesh({ rough: 0.4 })); rotor.position.set(0.24, 2.64, 0); rotor.rotation.y = PI / 2; g.add(b.mesh({ rough: 0.45 }), rotor); return { group: g, h: 2.75, w: 0.6, tick: t => { rotor.children[0].rotation.z = t * 1.3; } }; },
  moon() { const g = new T.Group(), b = new Batch(); b.add(new T.SphereGeometry(0.74, 40, 28), '#ffe48a', 0, 0, 0); for (const [x, y, z, r] of [[0.36, 0.28, 0.56, 0.17], [0.6, -0.2, 0.34, 0.12], [0.1, -0.3, 0.66, 0.1], [0.62, 0.32, 0.12, 0.08], [0.3, -0.02, 0.68, 0.07]]) { const d = V(x, y, z).normalize(); b.add(ball, '#f2c95c', d.x * 0.69, d.y * 0.69, d.z * 0.69, { s: r }); } const m = b.mesh({ rough: 0.8, receive: false }); m.material.emissive = new T.Color('#ffce5c'); m.material.emissiveIntensity = 0.38; m.material.emissive = new T.Color('#ffd65a'); m.material.emissiveIntensity = 0.35; const st = new Batch(); for (const [x, y, z, s] of [[-1.2, 0.5, 0.4, 0.07], [1.1, 0.8, -0.3, 0.06], [-0.8, 1.0, -0.4, 0.05], [1.3, -0.1, 0.6, 0.05], [-1.3, -0.3, -0.2, 0.05]]) st.add(new T.OctahedronGeometry(s), '#fff6cf', x, y, z); const stars = st.mesh({ cast: false }); stars.material.emissive = new T.Color('#fff1b0'); stars.material.emissiveIntensity = 0.7; g.add(m, stars); return { group: g, h: 2.75, w: 0.8, lift: 1.85, tick: t => { m.position.y = Math.sin(t * 0.9) * 0.05; m.rotation.y = Math.sin(t * 0.2) * 0.2; stars.rotation.y = t * 0.12; } }; },
};
export const makeHurdle = id => { const h = MAKE[id](); h.group.position.y = h.lift ?? 0; return h; };

// ── 날씨 ── 겨울 눈, 봄 꽃잎, 가을 낙엽, 여름밤 반딧불이
export function makeWeather(season, night) {
  const kind = season === 'summer' ? (night ? 'firefly' : null) : season; if (!kind) return null;
  const N = { winter: 60, spring: 26, autumn: 20, firefly: 16 }[kind], col = { winter: ['#ffffff'], spring: ['#ffc4d6', '#ffe3ec'], autumn: ['#e2762c', '#d14e2c', '#eeb23c'], firefly: ['#e9ff7a'] }[kind];
  const geo = kind === 'winter' || kind === 'firefly' ? new T.SphereGeometry(kind === 'winter' ? 0.042 : 0.036, 7, 6) : new T.SphereGeometry(0.06, 8, 6).scale(1, 0.18, 0.62);
  const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), N), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = V(0, 0, 0), s = V(1, 1, 1), rnd = seeded(77), seeds = Array.from({ length: N }, () => [rnd() * 9 - 4.5, rnd() * 5, rnd() * 9 - 4.5, 0.6 + rnd() * 0.8, rnd() * 6.3]);
  seeds.forEach((_, i) => mesh.setColorAt(i, new T.Color(col[i % col.length]))); mesh.frustumCulled = false;
  return { mesh, tick(t) {
    seeds.forEach(([x, y, z, v, a], i) => {
      if (kind === 'firefly') { p.set(x + Math.sin(t * 0.5 + a) * 0.6, 0.5 + (y % 1.6) + Math.sin(t * 0.8 + a) * 0.25, z + Math.cos(t * 0.4 + a) * 0.6); s.setScalar(0.35 + 0.65 * Math.max(0, Math.sin(t * 2 * v + a))); }
      else { const fall = (y + 50 - t * v * (kind === 'winter' ? 0.42 : 0.5)) % 5; p.set(x + Math.sin(t * 0.7 + a) * 0.35, fall, z + Math.cos(t * 0.5 + a) * 0.3); s.setScalar(Math.min(1, fall * 3, (5 - fall) * 3) * (0.7 + (i % 4) * 0.14)); }
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(t * v + a, a, t * 0.7)), s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  } };
}

// 뭉게구름
export function makeCloud(k = 1) { const b = new Batch(); for (const [x, y, r] of [[-0.62, 0, 0.3], [-0.2, 0.14, 0.42], [0.3, 0.08, 0.36], [0.68, -0.02, 0.25]]) b.add(new T.SphereGeometry(r, 18, 14), '#ffffff', x, y, 0, { s: [1, 0.86, 0.8] }); const m = b.mesh({ rough: 1, cast: false, receive: false }); m.material.emissive = new T.Color('#ffffff'); m.material.emissiveIntensity = 0.28; m.scale.setScalar(k); return m; }

// 시간대별 빛
export function lightFor(hour) {
  if (hour >= 5 && hour < 8) return { name: 'dawn', key: '#ffd9b0', keyI: 2.0, sky: '#fff1ea', ground: '#c9b48e', hemi: 1.6 };
  if (hour >= 8 && hour < 17) return { name: 'day', key: '#fff5df', keyI: 2.3, sky: '#ffffff', ground: '#cdbd92', hemi: 1.75 };
  if (hour >= 17 && hour < 20) return { name: 'dusk', key: '#ffbd85', keyI: 2.1, sky: '#ffe9de', ground: '#caa07e', hemi: 1.45 };
  return { name: 'night', key: '#c8d6ff', keyI: 1.35, sky: '#dfe6ff', ground: '#8d9a86', hemi: 1.12 };
}
