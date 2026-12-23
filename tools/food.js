import { T, V, Batch, clay, disc, lump, painted, rbox, seeded, tube } from '../src/scene/kit.js';
import { ball, dome, flat, glass, lathe, one, ring, rope, smooth, INK } from './rani.js';

// 단백질을 고를 때 보는 음식 그림. 모두 도형으로 직접 빚는다.
const PI = Math.PI, G = (...xs) => { const g = new T.Group(); g.add(...xs); return g; };
// 도형의 점을 하나씩 옮겨 모양을 바꾼다.
const bend = (geo, fn) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, ...v); } geo.computeVertexNormals(); return geo; };
const leaf = (b, x, y, z, ry = 0, k = 1) => { for (const [a, r] of [[0, 1], [0.8, 0.8], [-0.8, 0.8]]) b.add(ball, '#5fa83a', x + Math.sin(ry + a) * 0.045 * k, y, z + Math.cos(ry + a) * 0.045 * k, { ry: ry + a, s: [0.024 * k * r, 0.011, 0.05 * k * r] }); };

const MAKE = {
  plate() { return G(new Batch().add(lathe([[0, 0], [0.24, 0], [0.27, 0.012], [0.43, 0.052], [0.45, 0.064], [0.44, 0.072], [0.42, 0.068], [0.27, 0.03], [0, 0.026]], 64), '#ffffff').add(lathe([[0.385, 0.0605], [0.418, 0.0695], [0.419, 0.0735], [0.384, 0.0645]], 64), '#8fcdf0').mesh({ rough: 0.35 })); },
  chicken() {
    const top = (x, z) => { const k = 1 - smooth(-0.1, 0.46, x) * 0.62, q = 1 - (x / 0.42) ** 2 - (z / (0.27 * k)) ** 2; return 0.045 + 0.155 * Math.sqrt(Math.max(0, q)); };
    const b = new Batch().add(bend(lump(0.42, 0.13, 0.27, 0.9, 0.95, 64, 34), (x, y, z) => { const k = 1 - smooth(-0.1, 0.46, x) * 0.62; return [x, y * (y > 0 ? 1.15 : 0.6) + 0.06, z * k]; }), '#eeb877');
    for (const x0 of [-0.27, -0.13, 0.01, 0.15]) b.add(rope(Array.from({ length: 9 }, (_, i) => { const u = i / 8 - 0.5, k = 1 - smooth(-0.1, 0.46, x0) * 0.62, z = u * 0.44 * k, x = x0 + u * 0.16; return [x, top(x, z) + 0.004, z]; }), 0.017), '#8a4a20');
    leaf(b, 0.3, 0.06, 0.2, 0.4, 1.2); return G(b.mesh({ rough: 0.6 }));
  },
  meat() {
    const b = new Batch().add(bend(lump(0.29, 0.2, 0.2, 0.85, 0.95, 48, 30), (x, y, z) => [x, y * (1 + 0.12 * Math.sin(x * 6 + 1)) + 0.21, z]), '#a24d28').add(bend(lump(0.2, 0.05, 0.12, 0.9, 1, 30, 18), (x, y, z) => [x - 0.03, y + 0.385, z + 0.03]), '#c8703f');
    for (const s of [-1, 1]) { b.add(tube(0.042, 0.2), '#fff3df', s * 0.35, 0.21, 0, { rz: PI / 2 }); for (const q of [-1, 1]) b.add(ball, '#fff3df', s * 0.455, 0.21 + q * 0.042, 0, { s: 0.055 }); b.add(new T.TorusGeometry(0.062, 0.022, 10, 26), '#7d3519', s * 0.272, 0.21, 0, { ry: PI / 2 }); }
    return G(b.mesh({ rough: 0.5 }));
  },
  fish() {
    const g = new T.Group(), body = bend(lump(0.36, 0.17, 0.085, 0.95, 1, 60, 36), (x, y, z) => { const k = 1 - smooth(0.02, 0.4, x) * 0.72; return [x, y * k, z * k]; }), c = new T.Color(), a = [], p = body.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); c.set('#4f86b0').lerp(new T.Color('#eef6fa'), smooth(0.045, -0.04, y)); if (x < -0.2) c.lerp(new T.Color('#5d93ba'), 0.55 * smooth(-0.2, -0.24, x)); a.push(c.r, c.g, c.b); }
    body.setAttribute('color', new T.Float32BufferAttribute(a, 3)); const m = new T.Mesh(body, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })); m.castShadow = m.receiveShadow = true;
    const b = new Batch().add(flat([[0, 0.03], [0.17, 0.17], [0.13, 0], [0.17, -0.17], [0, -0.03]], 0.03, 0.012), '#3d6f96', 0.33, 0, 0).add(flat([[-0.13, 0], [-0.04, 0.12], [0.14, 0.02], [0.12, -0.02]], 0.02, 0.01), '#3d6f96', -0.01, 0.15, 0).add(flat([[0, 0.02], [0.13, 0.035], [0.12, -0.06]], 0.012, 0.008), '#3d6f96', -0.09, -0.03, 0.083, { ry: -0.25 })
      .add(ball, '#ffffff', -0.255, 0.035, 0.066, { s: [0.032, 0.032, 0.016] }).add(ball, INK, -0.26, 0.035, 0.08, { s: [0.017, 0.017, 0.009] }).add(rope([[-0.35, -0.018, 0.026], [-0.31, -0.032, 0.05], [-0.275, -0.03, 0.062]], 0.007), '#2f5a7d').add(rope([[-0.17, 0.095, 0.066], [-0.145, 0.02, 0.083], [-0.165, -0.065, 0.074]], 0.008), '#3d6f96');
    for (const [x, y] of [[-0.03, 0.05], [0.05, 0.035], [0.13, 0.03], [0.01, -0.01], [0.09, -0.015]]) b.add(rope([[x, y + 0.026, 0.0835 - x * 0.09], [x + 0.016, y, 0.0855 - x * 0.09], [x, y - 0.026, 0.0835 - x * 0.09]], 0.0055, 10), '#8fb9d6');
    g.add(m, b.mesh({ rough: 0.4 })); g.position.y = 0.21; g.rotation.set(-0.42, 0.1, 0.06); return G(g);
  },
  egg() {
    const b = new Batch(), half = (x, z, ry, t) => { const p = new T.Matrix4().compose(V(x, 0.11, z), new T.Quaternion().setFromEuler(new T.Euler(t, ry, 0, 'YXZ')), V(1, 1, 1)); b.add(bend(new T.SphereGeometry(1, 40, 20, 0, PI * 2, PI / 2, PI / 2), (u, v, w) => [u * 0.165, v * 0.115, w * (w < 0 ? 0.23 : 0.19)]), '#fffdf8', 0, 0, 0, { parent: p }).add(bend(new T.SphereGeometry(1, 40, 10, 0, PI * 2, 0, PI / 2), (u, v, w) => [u * 0.165, v * 0.012, w * (w < 0 ? 0.23 : 0.19)]), '#ffffff', 0, 0, 0, { parent: p }).add(ball, '#ffb21f', 0, 0.006, 0.01, { parent: p, s: [0.092, 0.045, 0.092] }); };
    b.add(bend(new T.SphereGeometry(1, 40, 28), (u, v, w) => [u * 0.18, v * (v > 0 ? 0.24 : 0.19), w * 0.18]), '#f3cda4', 0.02, 0.21, -0.17); half(-0.2, 0.1, 0.5, 0.42); half(0.2, 0.13, -0.45, 0.42); return G(b.mesh({ rough: 0.45 }));
  },
  tofu() {
    const b = new Batch().add(rbox(0.56, 0.27, 0.4, 0.045), '#fffaf0', 0, 0.145, 0, { ry: 0.32 }); const k = seeded(4);
    b.add(ball, '#7a4420', 0.0, 0.283, 0.01, { ry: 0.32, s: [0.19, 0.012, 0.115] }).add(rope([[-0.04, 0.283, 0.1], [-0.055, 0.279, 0.185], [-0.07, 0.24, 0.222], [-0.072, 0.17, 0.224]], 0.021), '#7a4420');
    for (let i = 0; i < 11; i++) { const a = k() * 6.28, d = k() * 0.12; b.add(ring(0.024, 0.009, PI * 2, 14), i % 3 ? '#6fb23a' : '#a9d86a', Math.cos(a) * d * 1.3, 0.302 + k() * 0.012, Math.sin(a) * d * 0.8, { rx: PI / 2 + (k() - 0.5) * 0.8, rz: k() * 3 }); }
    for (let i = 0; i < 9; i++) { const a = k() * 6.28, d = 0.04 + k() * 0.13; b.add(ball, '#e2402f', Math.cos(a) * d, 0.297, Math.sin(a) * d * 0.7, { s: 0.0085 }); } return G(b.mesh({ rough: 0.55 }));
  },
  tuna() {
    const g = new T.Group(), b = new Batch(), S = '#d5dbe2'; b.add(lathe([[0, 0.01], [0.27, 0.01], [0.285, 0.025], [0.285, 0.04], [0.272, 0.05], [0.272, 0.25], [0.285, 0.26], [0.285, 0.276], [0.27, 0.284], [0.262, 0.262], [0, 0.262]], 64), S).add(lathe([[0.2735, 0.06], [0.2745, 0.065], [0.2745, 0.235], [0.2735, 0.24]], 64), '#2f86d0').add(ring(0.19, 0.007, PI * 2, 60), '#b9c1cb', 0, 0.264, 0, { rx: PI / 2 }).add(ring(0.06, 0.014), '#aab3be', 0.045, 0.288, 0.07, { rx: PI / 2 - 0.14 }).add(ball, '#aab3be', -0.012, 0.275, -0.005, { s: [0.04, 0.012, 0.04] });
    const s = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * PI * 2; return t; }), at = (u, v) => { const a = 0.16 + u / 0.276; return [Math.sin(a) * 0.278, 0.15 + v, Math.cos(a) * 0.278]; }; const f = new Batch(); // 상표의 물고기
    for (const t of s) f.add(ball, '#ffffff', ...at(-0.02 + Math.cos(t) * 0.052, Math.sin(t) * 0.026), { ry: 0.12, s: [0.042, 0.03, 0.006] }); f.add(ball, '#ffffff', ...at(-0.02, 0), { ry: 0.1, s: [0.085, 0.05, 0.007] }); for (const q of [-1, 1]) f.add(ball, '#ffffff', ...at(0.098, q * 0.028), { ry: 0.5, rz: q * 0.7, s: [0.036, 0.018, 0.007] }); f.add(ball, '#1f5f9b', ...at(-0.066, 0.01), { ry: -0.05, s: [0.0095, 0.0095, 0.01] });
    g.add(b.mesh({ rough: 0.28 }), f.mesh({ rough: 0.6, cast: false })); return g;
  },
  shake() {
    const g = new T.Group(), b = new Batch().add(lathe([[0, 0.03], [0.135, 0.03], [0.15, 0.05], [0.166, 0.34], [0, 0.345]], 48), '#d9a27a').add(lathe([[0, 0.505], [0.19, 0.505], [0.2, 0.515], [0.2, 0.58], [0.185, 0.6], [0.12, 0.612], [0, 0.614]], 48), '#ff8a2b').add(lathe([[0, 0.61], [0.068, 0.61], [0.066, 0.67], [0.05, 0.685], [0, 0.686]], 30), '#ffffff', 0.055, 0, 0.03).add(rope([[-0.13, 0.6, -0.02], [-0.13, 0.7, -0.02], [-0.02, 0.715, -0.05], [0.02, 0.62, -0.06]], 0.017), '#e06f14');
    for (const y of [0.15, 0.23, 0.31]) b.add(rbox(0.055, 0.01, 0.008, 0.003), '#ffffff', -0.075, y, 0.142 + y * 0.03, { ry: -0.5 }); for (const s of [-1, 1]) b.add(ball, '#ffffff', 0.05 + s * 0.022, 0.23, 0.152, { ry: 0.3, s: [0.016, 0.034, 0.007] });
    const c = one(lathe([[0, 0.012], [0.14, 0.012], [0.16, 0.035], [0.182, 0.5], [0.178, 0.51]], 48), glass('#e6f4ff', 0.32), 0, 0, 0); c.renderOrder = 3; g.add(b.mesh({ rough: 0.4 }), c); g.scale.setScalar(0.86); g.position.y = -0.06; g.rotation.z = -0.07; return G(g);
  },
  etc() {
    const g = new T.Group(), b = new Batch().add(lathe([[0, 0], [0.34, 0], [0.39, 0.018], [0.4, 0.034], [0.37, 0.036], [0, 0.03]], 60), '#e9eef4').add(dome(PI / 2), '#d3dbe5', 0, 0.036, 0, { s: [0.305, 0.29, 0.305] }).add(new T.TorusGeometry(0.302, 0.014, 10, 60), '#f5bd3a', 0, 0.045, 0, { rx: PI / 2 }).add(tube(0.018, 0.05), '#f5bd3a', 0, 0.342, 0).add(ball, '#f5bd3a', 0, 0.385, 0, { s: 0.042 });
    b.add(rope([[-0.062, 0.25, 0.2], [-0.045, 0.283, 0.176], [0.012, 0.29, 0.17], [0.05, 0.262, 0.19], [0.04, 0.222, 0.216], [0.004, 0.2, 0.23], [0.0, 0.168, 0.244]].map(([x, y, z]) => { const d = V(x / 0.305, (y - 0.036) / 0.29, z / 0.305).normalize(); return [d.x * 0.312, 0.036 + d.y * 0.297, d.z * 0.312]; }), 0.017), '#ffffff'); { const d = V(0, 0.27, 0.86).normalize(); b.add(ball, '#ffffff', 0, 0.036 + d.y * 0.297, d.z * 0.312, { s: 0.023 }); }
    g.add(b.mesh({ rough: 0.25 })); return g;
  },
};
export const FOODS = Object.keys(MAKE);
export const makeFood = id => MAKE[id]();
