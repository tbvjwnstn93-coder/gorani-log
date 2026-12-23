import * as T from '../vendor/three.js';
import * as M from '../src/scene/gorani.js';
import { shade } from '../src/scene/kit.js';
const canvas = document.getElementById('c'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
export function studio() {
  const s = new T.Scene(); s.add(new T.HemisphereLight('#fffdf8', '#d9c4ad', 1.95));
  const k = new T.DirectionalLight('#fff4e2', 2.1); k.position.set(-2.4, 4.4, 3.6); k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 12 }); k.shadow.radius = 6; k.shadow.bias = -0.0006; k.shadow.normalBias = 0.02; k.shadow.intensity = 0.45;
  const f = new T.DirectionalLight('#dcecff', 0.5); f.position.set(3, 1.4, 2); s.add(k, f); return s;
}
window.look = list => {
  const cell = 360, cols = 5, rows = Math.ceil(list.length / cols); renderer.setPixelRatio(1); renderer.setSize(cell * cols, cell * rows, false); renderer.setScissorTest(true); renderer.setClearColor('#cdeaf7', 1);
  list.forEach(([kind, opt, view = {}], i) => {
    const s = studio(), o = M[kind](opt), { from = [0.42, 0.3, 1], size = 1.5, y = 0.62, pose } = view;
    if (pose) Function('o', 'u', 'M', 'T', pose)(o, o.userData, M, T);
    s.add(o, Object.assign(shade(1.3, 1.1, 0.28), { }));
    const cam = new T.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0.1, 40); cam.position.copy(new T.Vector3(...from).normalize().multiplyScalar(12)).add(new T.Vector3(0, y, 0)); cam.lookAt(0, y, 0);
    const x = (i % cols) * cell, yy = (rows - 1 - Math.floor(i / cols)) * cell; renderer.setViewport(x, yy, cell, cell); renderer.setScissor(x, yy, cell, cell); renderer.render(s, cam);
  });
  return canvas.toDataURL('image/png');
};
window.ready = true;
