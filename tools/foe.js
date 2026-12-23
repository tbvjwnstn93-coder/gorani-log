import { T, V, Batch, disc, lump, painted, rbox, tube } from '../src/scene/kit.js';
import { ball, ring, rope, smooth, INK } from './rani.js';

// 주간 원정의 적: 운동을 미루게 하는 핑계들. 모두 도형으로 직접 빚는다.
const PI = Math.PI, G = (...xs) => { const g = new T.Group(); g.add(...xs); return g; };
const bend = (geo, fn) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i))); geo.computeVertexNormals(); return geo; };
// 졸린 듯 능글맞은 눈. lid는 내려온 눈꺼풀, 0이면 동그랗게 뜬 눈
function eyes(b, x, y, z, { r = 0.085, lid = 0.45, skin = '#888888', brow = null, look = 0 } = {}) {
  for (const s of [-1, 1]) {
    b.add(ball, '#ffffff', s * x, y, z, { s: [r, r * 1.08, r * 0.5] }).add(ball, INK, s * x + look, y - r * 0.12, z + r * 0.36, { s: [r * 0.52, r * 0.58, r * 0.25] }).add(ball, '#ffffff', s * x + look - r * 0.16, y + r * 0.14, z + r * 0.58, { s: r * 0.15 });
    if (lid) b.add(new T.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI * lid), skin, s * x, y + r * 0.02, z, { rx: 0.12, s: [r * 1.12, r * 1.2, r * 0.66] });
    if (brow) b.add(rope([[s * (x + r), y + r * 1.75, z + 0.02], [s * x, y + r * 1.6, z + 0.045], [s * (x - r * 0.9), y + r * 1.05, z + 0.04]], r * 0.17), brow);
  }
  return b;
}
const grin = (b, y, z, w = 0.12, c = INK) => b.add(rope([[-w, y + 0.03, z - 0.012], [-w * 0.45, y - 0.018, z], [w * 0.4, y - 0.015, z], [w, y + 0.05, z - 0.012]], 0.0135), c);
const cheeks = (b, x, y, z, c = '#ff9d9d') => { for (const s of [-1, 1]) b.add(ball, c, s * x, y, z, { s: [0.05, 0.032, 0.014] }); return b; };

const MAKE = {
  // 5분만 더: 알람시계
  alarm() {
    const b = new Batch(), R = '#ef5a4a', D = '#c23b2e', y = 0.6;
    b.add(disc(0.44, 0.3, 0.09, 56), R, 0, y, 0, { rx: PI / 2 }).add(disc(0.36, 0.05, 0.015, 56), '#fffaf0', 0, y, 0.145, { rx: PI / 2 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; b.add(rbox(i % 3 ? 0.014 : 0.024, i % 3 ? 0.035 : 0.055, 0.014, 0.004), '#8d7768', Math.sin(a) * 0.31, y + Math.cos(a) * 0.31, 0.172, { rz: -a }); }
    for (const s of [-1, 1]) { b.add(new T.SphereGeometry(1, 32, 16, 0, PI * 2, 0, PI / 2), '#ffd055', s * 0.27, y + 0.43, 0, { rz: -s * 0.55, s: [0.17, 0.13, 0.17] }).add(ball, D, s * 0.345, y + 0.56, 0, { s: 0.035 }).add(tube(0.05, 0.2), D, s * 0.24, 0.13, 0, { rz: s * 0.4 }).add(ball, D, s * 0.29, 0.055, 0.03, { s: [0.09, 0.055, 0.11] }).add(rope([[s * 0.42, y - 0.02, 0.04], [s * 0.56, y - 0.1, 0.1], [s * 0.6, y + 0.06, 0.14]], 0.034), D).add(ball, '#fffaf0', s * 0.6, y + 0.1, 0.14, { s: 0.07 }); }
    b.add(tube(0.02, 0.16), D, 0, y + 0.49, 0).add(ball, D, 0, y + 0.59, 0, { s: [0.06, 0.05, 0.05] });
    eyes(b, 0.125, y + 0.07, 0.165, { r: 0.095, lid: 0.5, skin: '#f5dcc4', look: 0.018 }); grin(b, y - 0.13, 0.185); cheeks(b, 0.235, y - 0.06, 0.172); return G(b.mesh({ rough: 0.45 }));
  },
  // 비 오는데: 먹구름과 우산
  cloud() {
    const b = new Batch(), C = '#8c9bb5';
    for (const [x, y, z, r] of [[0, 0.78, 0, 0.36], [-0.32, 0.68, 0.02, 0.26], [0.33, 0.69, 0.02, 0.27], [-0.17, 0.96, -0.04, 0.24], [0.17, 1.0, -0.05, 0.22], [0.5, 0.62, -0.02, 0.17], [-0.5, 0.61, -0.02, 0.16], [0, 0.6, 0.06, 0.28]]) b.add(ball, C, x, y, z, { s: [r, r * 0.86, r * 0.82] });
    for (const [x, y, k] of [[-0.42, 0.33, 1], [-0.18, 0.2, 1.15], [0.08, 0.32, 0.9], [0.3, 0.17, 1.1], [0.48, 0.34, 0.9]]) b.add(bend(new T.SphereGeometry(1, 20, 16), (u, v, w) => { const q = v > 0 ? 1 - v * 0.85 : 1; return [u * 0.042 * q * k, v * 0.075 * k, w * 0.042 * q * k]; }), '#58b7f0', x, y, 0.12);
    eyes(b, 0.13, 0.8, 0.29, { r: 0.09, lid: 0.36, skin: '#74839f', brow: '#46536e' }); b.add(ball, '#46536e', 0, 0.62, 0.315, { s: [0.075, 0.045, 0.03] }).add(ball, '#e9796f', 0, 0.603, 0.334, { s: [0.045, 0.02, 0.016] }); cheeks(b, 0.26, 0.69, 0.265, '#c08fb0'); return G(b.mesh({ rough: 0.9 }));
  },
  // 내일부터: 뜯는 달력
  tomorrow() {
    const g = new T.Group(), b = new Batch(), y = 0.63;
    b.add(rbox(0.86, 0.92, 0.14, 0.05), '#fffdf6', 0, y, 0).add(rbox(0.88, 0.25, 0.17, 0.05), '#4f9b8d', 0, y + 0.36, 0);
    for (const x of [-0.24, 0.24]) b.add(ring(0.065, 0.02), '#5a4a42', x, y + 0.5, 0.02, { ry: PI / 2 });
    b.add(bend(new T.BoxGeometry(0.8, 0.62, 0.012, 14, 14, 1), (x, v, z) => { const k = smooth(0.02, 0.45, x - v * 0.8 - 0.12); return [x - k * 0.1, v + k * 0.09, z + k * 0.17]; }), '#fff3d4', 0, y - 0.09, 0.083);
    for (const s of [-1, 1]) b.add(tube(0.042, 0.17), '#4f9b8d', s * 0.2, 0.12, 0).add(ball, '#36776b', s * 0.21, 0.045, 0.03, { s: [0.085, 0.045, 0.11] });
    b.add(rope([[-0.42, y - 0.02, 0.05], [-0.57, y + 0.02, 0.1], [-0.55, y + 0.2, 0.13]], 0.032), '#4f9b8d').add(ball, '#fffdf6', -0.55, y + 0.24, 0.13, { s: 0.065 }).add(rope([[0.42, y - 0.06, 0.05], [0.58, y - 0.14, 0.09], [0.47, y - 0.26, 0.16]], 0.032), '#4f9b8d').add(ball, '#fffdf6', 0.45, y - 0.27, 0.18, { s: 0.065 });
    eyes(b, 0.14, y + 0.05, 0.12, { r: 0.092, lid: 0.42, skin: '#f3ddb0', look: -0.02 }); grin(b, y - 0.14, 0.125, 0.13); cheeks(b, 0.27, y - 0.06, 0.115); g.add(b.mesh({ rough: 0.65 }));
    const p = painted(0.8, 0.2, c => { c.fillStyle = '#fff'; c.font = "0.15px Sign"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('내일부터', 0.4, 0.105); }, 512); p.paint();
    const t = new T.Mesh(new T.PlaneGeometry(0.8, 0.2), new T.MeshBasicMaterial({ map: p.tex, transparent: true })); t.position.set(0, y + 0.35, 0.09); g.add(t); g.rotation.z = -0.05; return g;
  },
  // 하나만 더 보고: 휴대폰
  phone() {
    const b = new Batch(), y = 0.66;
    b.add(rbox(0.62, 1.06, 0.13, 0.062), '#3d4660', 0, y, 0).add(rbox(0.54, 0.94, 0.02, 0.009), '#a9dcff', 0, y, 0.062).add(rbox(0.14, 0.026, 0.01, 0.004), '#3d4660', 0, y + 0.435, 0.073);
    b.add(rbox(0.46, 0.21, 0.02, 0.009), '#ffffff', 0, y - 0.31, 0.07); b.add(rbox(0.38, 0.026, 0.01, 0.004), '#d9e2ec', 0, y - 0.35, 0.083).add(rbox(0.15, 0.026, 0.01, 0.004), '#ff7f73', -0.115, y - 0.35, 0.087).add(ball, '#ff7f73', -0.04, y - 0.35, 0.085, { s: 0.028 });
    b.add(new T.ConeGeometry(0.05, 0.085, 3), '#ff7f73', 0, y - 0.27, 0.08, { rz: -PI / 2, s: [1, 1, 0.25] });
    for (const s of [-1, 1]) b.add(rope([[s * 0.3, y - 0.02, 0.02], [s * 0.45, y - 0.08, 0.1], [s * 0.5, y + (s > 0 ? 0.14 : 0.06), 0.16]], 0.032), '#3d4660').add(ball, '#ffffff', s * 0.5, y + (s > 0 ? 0.18 : 0.1), 0.17, { s: 0.066 }).add(tube(0.04, 0.12), '#3d4660', s * 0.15, 0.1, 0).add(ball, '#2a3147', s * 0.16, 0.045, 0.03, { s: [0.082, 0.045, 0.11] });
    eyes(b, 0.125, y + 0.17, 0.085, { r: 0.1, lid: 0, look: 0 }); b.add(ball, INK, 0, y - 0.02, 0.088, { s: [0.05, 0.036, 0.012] }).add(ball, '#e9796f', 0, y - 0.034, 0.097, { s: [0.032, 0.018, 0.008] }); cheeks(b, 0.2, y + 0.05, 0.078, '#ff9fb8');
    b.add(ball, '#ef4b3d', 0.31, y + 0.5, 0.07, { s: [0.085, 0.085, 0.05] }).add(rbox(0.022, 0.09, 0.02, 0.008), '#ffffff', 0.31, y + 0.5, 0.125); const g = G(b.mesh({ rough: 0.4 })); g.rotation.set(0, -0.14, 0.06); return g;
  },
  // 이불 밖은 위험해: 이불을 뒤집어쓴 보스
  blanket() {
    const g = new T.Group(), A = '#7b8fe0', B = '#b9c6ff', col = new T.Color(), body = bend(new T.SphereGeometry(1, 260, 180), (x, y, z) => { const low = smooth(0.35, -0.9, y), a = Math.atan2(x, z), w = 1 + low * (0.3 + 0.075 * Math.sin(a * 9)); return [x * 0.6 * w, Math.max(0.015, y * 0.68 + 0.63 + 0.02 * Math.sin(a * 5 + y * 4)), z * 0.5 * w]; });
    const p = body.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), u = a * 3.1 + y * 5.2, v = a * 3.1 - y * 5.2; const line = Math.min(Math.abs(Math.sin(u)), Math.abs(Math.sin(v))); col.set(A).lerp(new T.Color(B), smooth(0.2, 0.1, line)); if (y < 0.1) col.set('#ffffff'); c.push(col.r, col.g, col.b); }
    body.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const m = new T.Mesh(body, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.castShadow = m.receiveShadow = true; g.add(m);
    const b = new Batch(), hood = Array.from({ length: 41 }, (_, i) => { const t = PI + (i / 40) * (PI * 2 + 0.12); return [Math.sin(t) * 0.39, 0.72 + Math.cos(t) * 0.33, 0.55 - Math.cos(t) * 0.085 - Math.abs(Math.sin(t)) * 0.09]; });
    b.add(ball, '#2c2f55', 0, 0.72, 0.4, { rx: -0.22, s: [0.39, 0.35, 0.21] }).add(rope(hood, 0.062, 90), '#eef1ff');
    for (const s of [-1, 1]) { b.add(ball, '#ffe36b', s * 0.145, 0.76, 0.590, { s: [0.095, 0.1, 0.035] }).add(ball, '#2c2f55', s * 0.145 + 0.01, 0.745, 0.622, { s: [0.036, 0.062, 0.012] }).add(new T.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI * 0.4), '#2c2f55', s * 0.145, 0.775, 0.587, { rz: -s * 0.24, s: [0.112, 0.104, 0.052] }); b.add(ball, A, s * 0.56, 0.38, 0.5, { rz: s * 0.5, s: [0.13, 0.17, 0.13] }).add(ball, B, s * 0.55, 0.3, 0.58, { s: [0.09, 0.075, 0.08] }); }
    b.add(rope([[-0.13, 0.585, 0.6], [-0.065, 0.555, 0.62], [0, 0.58, 0.625], [0.065, 0.555, 0.62], [0.13, 0.585, 0.6]], 0.016), '#ffe36b');
    const pil = bend(lump(0.37, 0.12, 0.22, 0.75, 0.55, 48, 26), (x, y, z) => { const k = (Math.abs(x) / 0.37) ** 4 * (Math.abs(z) / 0.22) ** 3; return [x * (1 + k * 0.12), y * (1 - 0.18 * (Math.abs(x) / 0.37) ** 2), z * (1 + k * 0.12)]; });
    b.add(pil, '#fffaf2', 0.02, 1.36, 0.02, { rz: 0.13, rx: 0.16 }); for (const x of [-0.2, -0.06, 0.08, 0.22]) b.add(ring(0.128, 0.008, PI, 24), '#ff9d9d', x, 1.355 + x * 0.13, 0.02, { ry: PI / 2, rz: 0, s: [1.6, 0.98, 1] });
    g.add(b.mesh({ rough: 0.9 })); return g;
  },
};
export const FOES = Object.keys(MAKE);
export const makeFoe = id => MAKE[id]();
