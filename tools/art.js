// 앱에서 쓰는 고라니 스티커와 아이콘을 3D 모형에서 찍어 낸다. (tools/art.py가 이 화면을 열어 그림을 받아 간다)
import { FOES, makeFoe } from './foe.js';
import * as T from '../vendor/three.js';
import { makeGorani, makeRunner } from '../src/scene/gorani.js';
import { makeHurdle } from '../src/scene/field.js';
import { FOODS, makeFood } from './food.js';
import { DRAWN, makeRani } from './rani.js';
import { HURDLES, STAGES } from '../src/lib/field.js';
import { Batch, disc, painted, rbox, seeded, shade, tube } from '../src/scene/kit.js';

await document.fonts.load('20px Sign', '꽤액Zz?!고라니주의어명');
const canvas = document.getElementById('c'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;

function studio() {
  const s = new T.Scene(); s.add(new T.HemisphereLight('#fffdf8', '#d9c4ad', 1.95));
  const k = new T.DirectionalLight('#fff4e2', 2.1); k.position.set(-2.4, 4.4, 3.6); k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -2.4, right: 2.4, top: 3.4, bottom: -2, near: 0.1, far: 14 }); k.shadow.radius = 6; k.shadow.bias = -0.0006; k.shadow.normalBias = 0.02; k.shadow.intensity = 0.45;
  const f = new T.DirectionalLight('#dcecff', 0.5); f.position.set(3, 1.4, 2); s.add(k, f); return s;
}
function shoot(build, { w = 480, h = w, size = 1.6, look = [0, 0.6, 0], from = [0.36, 0.24, 1], bg = null } = {}) {
  const k = 2; renderer.setPixelRatio(1); renderer.setSize(w * k, h * k, false); // 두 배로 그려서 줄이면 가장자리가 부드럽다
  const s = studio(), cam = new T.OrthographicCamera(-size * w / h / 2, size * w / h / 2, size / 2, -size / 2, 0.1, 40); if (bg) s.background = new T.Color(bg);
  cam.position.set(...look).add(new T.Vector3(...from).normalize().multiplyScalar(12)); cam.lookAt(...look); s.add(build(cam)); renderer.render(s, cam); return canvas.toDataURL('image/png');
}
const G = (...xs) => { const g = new T.Group(); g.add(...xs); return g; };
const at = (o, x, y, z, r = {}) => { o.position.set(x, y, z); for (const k of ['x', 'y', 'z']) if (r[k] != null) o.rotation[k] = r[k]; return o; };
const ground = (w = 1.15, d = 0.95, o = 0.3) => at(shade(w, d, o), 0, 0.004, 0);
function letter(text, size, color, cam, { stroke = '#ffffff', tilt = 0 } = {}) { // 카메라를 보는 글자
  const n = [...text].length, p = painted(n * 0.92 + 0.3, 1.2, g => { g.font = '0.94px Sign'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 0.18; g.strokeStyle = stroke; const x = (n * 0.92 + 0.3) / 2; g.strokeText(text, x, 0.62); g.fillStyle = color; g.fillText(text, x, 0.62); }); p.paint();
  const m = new T.Mesh(new T.PlaneGeometry(size * (n * 0.92 + 0.3), size * 1.2), new T.MeshBasicMaterial({ map: p.tex, transparent: true, depthWrite: false, depthTest: false })); m.quaternion.copy(cam.quaternion); m.rotateZ(tilt); m.renderOrder = 5; return m;
}
const LEAF = ['#8cc152', '#6fae3c', '#a9d86a', '#5fa83a'];
function flyingLeaves(seed = 5, n = 22) { const r = seeded(seed), b = new Batch(), g = new T.SphereGeometry(1, 12, 8); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 0.66 + r() * 0.28; b.add(g, LEAF[i % 4], Math.cos(a) * d * 1.02, 0.72 + Math.sin(a) * d * 0.86, (r() - 0.5) * 0.3, { rx: r() * 6, ry: r() * 6, rz: r() * 6, s: [0.062, 0.012, 0.036] }); } return b.mesh({ cast: false }); }
const dumbbell = (c = '#2f86d0') => { const b = new Batch().add(tube(0.02, 0.18), '#d9dee2', 0, 0, 0, { rz: Math.PI / 2 }); for (const k of [-1, 1]) b.add(disc(0.078, 0.064, 0.022, 22), c, k * 0.108, 0, 0, { rz: Math.PI / 2 }).add(disc(0.056, 0.036, 0.014, 22), c, k * 0.154, 0, 0, { rz: Math.PI / 2 }); return b.mesh({ rough: 0.45 }); };
const arms = (g, l, r) => { g.userData.arms.l.rotation.set(...l); g.userData.arms.r.rotation.set(...r); return g; };
const straw = () => { const b = new Batch(), r = seeded(3); for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 0.18 + r() * 0.48; b.add(rbox(0.36, 0.02, 0.022, 0.008), ['#e8c878', '#d7b05a', '#f3dc9c'][i % 3], Math.cos(a) * d, 0.02 + r() * 0.06, Math.sin(a) * d * 0.8, { ry: r() * 3.1, rz: (r() - 0.5) * 0.3 }); } return b.mesh(); };
const grass = (n = 34, w = 0.62, h = 0.2, seed = 6) => { const b = new Batch(), r = seeded(seed), c = new T.ConeGeometry(0.02, h, 5); c.translate(0, h / 2, 0); for (let i = 0; i < n; i++) b.add(c, LEAF[i % 4], (r() - 0.5) * 2 * w, 0, (r() - 0.5) * 0.7 * w, { rz: (r() - 0.5) * 0.6, rx: (r() - 0.5) * 0.4, s: 0.7 + r() * 0.7 }); return b.mesh(); };
const lookUp = (g, y = 0) => { g.userData.head.rotation.y = y; return g; };

const ME = { muscle: 0.34, tusk: 0.5 };
const SHOTS = {
  hello: { look: [-0.05, 0.63, 0], from: [0.12, 0.16, 1], build: () => { const g = arms(makeGorani(ME), [0, 0, -2.02], [0, 0, 0.42]); g.userData.head.rotation.z = -0.1; g.userData.head.position.x += 0.03; return G(g, ground()); } },
  think: { look: [0.04, 0.65, 0], build: cam => { const g = arms(makeGorani(ME), [-2.05, 0.55, 0.62], [0, 0, 0.36]); g.userData.head.rotation.z = -0.16; return G(g, ground(), at(letter('?', 0.34, '#e2402f', cam), 0.6, 0.94, 0.3)); } },
  rest: { size: 1.55, look: [0.04, 0.5, 0], build: cam => { const g = makeRunner({ ...ME, mood: 'sleep' }), u = g.userData; u.legs.forEach(l => { l.visible = false; }); u.torso.position.y = -0.33; u.neck.rotation.x = 0.36; u.head.rotation.x = -0.1; g.rotation.y = 0.55; g.position.y = 0.05; return G(g, straw(), ground(1.5, 1.2), at(letter('Z', 0.2, '#2f7fc4', cam), 0.62, 0.72, 0.4), at(letter('z', 0.15, '#2f7fc4', cam), 0.74, 0.94, 0.4)); } },
  graze: { size: 1.56, look: [0.12, 0.47, 0], from: [0.2, 0.2, 1], build: () => { const g = makeRunner(ME), u = g.userData; u.neck.rotation.x = 1.16; u.neck.position.y -= 0.04; u.head.rotation.x = -0.5; u.torso.rotation.x = 0.06; g.rotation.y = 0.98; g.position.x = -0.2; return G(g, at(grass(46, 0.4, 0.26), 0.5, 0, 0.42), ground(1.5, 1.1)); } },
  cheer: { size: 1.72, look: [0, 0.74, 0], build: cam => { const g = arms(makeGorani({ mood: 'scream', muscle: 0.5, tusk: 0.6 }), [0, 0, -2.06], [0, 0, 2.06]); g.position.y = 0.13; return G(g, at(shade(0.85, 0.68, 0.24), 0, 0.004, 0), flyingLeaves(), at(letter('꽤액', 0.27, '#e2402f', cam, { tilt: 0.16 }), -0.5, 1.4, 0.3)); } },
  done: { size: 1.66, look: [-0.08, 0.65, 0], from: [0.14, 0.18, 1], build: () => { const g = arms(makeGorani({ muscle: 0.55, tusk: 0.6 }), [0, 0, -2.16], [0, 0, 0.5]), d = dumbbell(); d.position.set(0, -0.28, 0.03); d.rotation.z = 2.16; d.scale.setScalar(1.2); g.userData.head.position.x += 0.02; g.userData.arms.l.add(d); return G(g, ground()); } },
  shy: { look: [0, 0.63, 0], build: () => { const g = arms(makeGorani({ ...ME, mood: 'smile' }), [-0.9, 0.3, 0.32], [-0.9, -0.3, -0.32]); return G(g, ground()); } },
};
// 자라는 모습. 송곳니가 잘 보이게 앞에서 찍는다.
STAGES.forEach((s, i) => { SHOTS[`stage-${i}`] = { w: 264, size: 1.62, look: [0, 0.69, 0], from: s.fawn ? [-0.95, 0.4, 0.75] : [0.14, 0.1, 1], build: () => { const g = makeGorani({ muscle: s.muscle, tusk: s.tusk, fawn: !!s.fawn, mood: i === 6 ? 'firm' : 'blank', towel: i > 0 }); g.scale.setScalar([0.72, 0.84, 0.9, 0.95, 1, 1.05, 1.1][i]); if (s.fawn) g.userData.head.rotation.y = -0.5; return G(g, ground(1, 0.8, 0.26)); } }; });
// 뛰어넘는 것들
const FIT = { ditch: [2.4, 0.08], cabbage: [1.9, 0.42], jars: [2, 0.5], fence: [2.2, 0.6], scarecrow: [2.3, 0.98], corn: [2.9, 0.92], tractor: [2.6, 0.92], greenhouse: [3.2, 0.7], hut: [3.3, 1.2], house: [3.2, 0.92], pole: [3.6, 1.62], tree: [3.4, 1.5], windmill: [4.2, 1.95], moon: [2.7, 0] };
for (const { id } of HURDLES) { const [size, y] = FIT[id]; SHOTS[`hurdle-${id}`] = { w: 264, size, look: [0, y, 0], from: [1, 0.62, 0.72], build: () => { const h = makeHurdle(id); h.group.position.y = 0; h.tick?.(0.7); return id === 'moon' ? G(h.group) : G(h.group, at(shade(Math.min(h.w * 2.7, size * 0.86), Math.min(2.8, size * 0.9), 0.24), 0, 0.004, 0)); } }; }
// 타이머 위에서 풀을 뜯는 얼굴. 오른쪽을 보고 뜯다가(1, 2), 다 쉬면 앞을 본다(3).
const bust = (pose, size, look) => ({ w: 176, h: 176, size, look, from: [0, 0.1, 1], build: () => { const g = makeRunner(ME), u = g.userData; u.torso.children.forEach(o => { if (o !== u.neck) o.visible = false; }); pose(g, u); return g; } });
const bite = (dip, chew) => bust((g, u) => { g.rotation.y = 0.98; u.neck.rotation.x = dip; u.head.rotation.x = -dip * 0.3 + chew; }, 1.2, [0.36, 0.9, 0]);
SHOTS['bite-1'] = bite(0.5, 0.06); SHOTS['bite-2'] = bite(0.62, 0.2); // 입이 그림의 78% 높이에 온다
SHOTS['bite-3'] = bust((g, u) => { g.rotation.y = 0.25; u.head.rotation.y = -0.15; }, 1.2, [0.06, 0.94, 0]);
// 홈 화면 아이콘. 고라니가 풀숲에서 고개를 내밀고 멀뚱히 본다.
const icon = (size, y) => ({ w: 512, size, look: [0, y, 0], from: [0.08, 0.05, 1], bg: '#8fd3f7', build: () => { const g = makeGorani({ muscle: 0.3, tusk: 0.6, towel: false }); g.userData.arms.l.visible = g.userData.arms.r.visible = false; const f = new Batch(), r = seeded(21), c = new T.ConeGeometry(0.036, 0.34, 6); c.translate(0, 0.17, 0); for (let i = 0; i < 120; i++) { const x = (r() - 0.5) * 2.1, z = 0.42 + r() * 0.3; f.add(c, LEAF[i % 4], x, 0.18 - Math.max(0, 0.05 - Math.abs(x) * 0.18), z, { rz: (r() - 0.5) * 0.5, s: 0.8 + r() * 0.5 }); } f.add(rbox(3, 1.2, 0.2, 0.02), '#6fae3c', 0, -0.36, 0.5); return G(g, f.mesh()); } });
SHOTS['icon-512'] = icon(1.14, 0.9); SHOTS['icon-maskable'] = icon(1.46, 0.86);

// 뽑기로 나오는 라니
for (const id of DRAWN) SHOTS[`rani-${id}`] = { w: 480, ...(({ size = 1.6, look = [0, 0.63, 0], from = [0.12, 0.16, 1] }) => ({ size, look, from }))(makeRani(id)), build: cam => { const { g, noshade, letters = [] } = makeRani(id); return G(g, ...(noshade ? [] : [ground()]), ...letters.map(([t, size, color, x, y]) => at(letter(t, size, color, cam), x, y, 0.4))); } };
// 주간 원정의 적
for (const id of FOES) SHOTS[`foe-${id}`] = { w: 480, size: 1.72, look: [0, 0.72, 0], from: [0.12, 0.16, 1], build: () => G(makeFoe(id), at(shade(1.35, 0.95, 0.3), 0, 0.004, 0)) };
// 뽑기 풀숲. 앞과 뒤 두 장 사이로 라니가 튀어나온다.
const GREEN = ['#6fb23a', '#83c64a', '#5c9c2d', '#95d45c', '#4f8c26'];
const thicket = (seed, n, w, lo, hi, z, reeds = 0) => () => { const r = seeded(seed), b = new Batch(), ball = new T.SphereGeometry(1, 20, 14), blade = new T.ConeGeometry(0.03, 0.42, 6); blade.translate(0, 0.21, 0);
  for (let i = 0; i < n; i++) { const t = r() * 2 - 1, x = t * w, top = (1 - t * t * 0.72) * hi + lo, y = r() * top, s = 0.13 + r() * 0.09; b.add(ball, GREEN[Math.floor(r() * 5)], x, y, z + (r() - 0.5) * 0.3 + (1 - y / top) * 0.12, { s: [s, s * 0.9, s] }); }
  for (let i = 0; i < n * 0.9; i++) { const t = r() * 2 - 1, x = t * (w + 0.1), top = (1 - t * t * 0.72) * hi + lo; b.add(blade, GREEN[Math.floor(r() * 5)], x, Math.max(0, top - 0.32) * r(), z + 0.16 + r() * 0.2, { rz: (r() - 0.5) * 0.9 - t * 0.35, rx: 0.12, s: 0.7 + r() * 0.8 }); }
  for (let i = 0; i < reeds; i++) { const t = (i + 0.5 + (r() - 0.5) * 0.7) / reeds * 2 - 1, x = t * w * 0.98, h = 0.78 + r() * 0.42 - t * t * 0.2, lean = -t * 0.12 + (r() - 0.5) * 0.14; b.add(new T.CylinderGeometry(0.011, 0.015, h, 6), '#c9a566', x - Math.sin(lean) * h * 0.5, h / 2, z - 0.25, { rz: lean }).add(ball, '#f3e3bf', x - Math.sin(lean) * (h + 0.06), h + 0.06, z - 0.25, { rz: lean, s: [0.042, 0.13, 0.042] }); }
  return b.mesh({ rough: 0.95 }); };
SHOTS['bush-front'] = { w: 760, h: 380, size: 1.06, look: [0, 0.44, 0], from: [0, 0.1, 1], build: thicket(8, 140, 0.76, 0.16, 0.42, 0) };
SHOTS['bush-back'] = { w: 760, h: 520, size: 1.45, look: [0, 0.63, 0], from: [0, 0.1, 1], build: thicket(21, 140, 0.76, 0.24, 0.6, -0.2, 20) };

// 단백질을 고를 때 쓰는 음식과 접시
for (const id of FOODS) SHOTS[`food-${id}`] = { w: 256, size: 1, look: [0, 0.17, 0], from: [0.16, 0.62, 1], build: () => G(makeFood(id)) };
// 유산소를 재는 동안 달리는 고라니. 여섯 장을 art.py가 한 줄로 이어 붙인다.
const FRAMES = 6;
for (let i = 0; i < FRAMES; i++) SHOTS[`run-${i}`] = { w: 176, size: 1.74, look: [0.19, 0.775, 0], from: [0, 0.1, 1], build: () => { const g = makeRunner(ME), u = g.userData, f = (i / FRAMES) * Math.PI * 2; g.rotation.y = Math.PI / 2 - 0.12;
  u.legs.forEach((l, k) => { l.rotation.x = Math.sin(f + (l.userData.hind ? 1.9 : 0) + (k % 2) * 0.5) * 0.85; }); g.position.y = 0.05 + (0.5 + 0.5 * Math.sin(f + 0.9)) * 0.09; u.torso.rotation.x = Math.sin(f) * 0.09; u.neck.rotation.x = 0.16 + Math.sin(f + 0.8) * 0.05; u.tail.rotation.x = -0.5; return g; } };

window.names = Object.keys(SHOTS);
window.take = name => { const { build, ...o } = SHOTS[name]; return shoot(build, o); };
window.ready = true;
