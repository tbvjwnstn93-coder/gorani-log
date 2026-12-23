import * as T from '../../vendor/three.js';

// 쑥떡이를 빚는 도형과 재질 도우미. 준수 로그의 src/scene/kit.js를 그대로 옮겨 왔다. 모든 모양은 여기 있는 도형으로 직접 빚는다.
const V = (x, y, z) => new T.Vector3(x, y, z);

// 떡은 빛을 살짝 머금는다. rim만큼 가장자리를 밝혀서 말랑해 보이게 한다.
// 값만 바꿔 끼우고 셰이더는 모두 같은 것을 쓴다. 셰이더 종류가 적을수록 체육관 문이 빨리 열린다.
const glow = rim => s => {
  s.uniforms.rim = { value: rim };
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float rim;').replace('#include <opaque_fragment>', `
    if (rim > 0.0) { float edge = pow(1.0 - clamp(dot(geometryViewDir, normal), 0.0, 1.0), 2.4); outgoingLight += diffuseColor.rgb * edge * rim + vec3(edge * 0.05); }
    #include <opaque_fragment>`);
};
export function clay(color, { rough = 0.82, rim = 0, ...more } = {}) {
  const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...more });
  m.onBeforeCompile = glow(rim); m.customProgramCacheKey = () => 'clay';
  return m;
}
export const mochi = (color, opt = {}) => clay(color, { rough: 0.62, rim: 0.34, ...opt });

// 모서리가 둥근 덩어리(초타원체). e가 작을수록 네모나고, 1이면 공이다. 떡의 말랑한 모양은 모두 여기서 나온다.
export function lump(a, b, c, e1 = 0.4, e2 = 0.4, nu = 36, nv = 24) {
  const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e, pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const p = -Math.PI / 2 + (Math.PI * j) / nv;
    for (let i = 0; i <= nu; i++) {
      const t = -Math.PI + (2 * Math.PI * i) / nu, cp = pow(Math.cos(p), e1);
      const y = b * pow(Math.sin(p), e1);
      pos.push(a * cp * pow(Math.sin(t), e2), y, c * cp * pow(Math.cos(t), e2));
      uv.push(i / nu, (y / b + 1) / 2);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  // 이어 붙인 자리와 위아래 꼭짓점의 법선을 맞춰서 솔기가 보이지 않게 한다.
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) { const l = j * (nu + 1), r = l + nu, m = V(n.getX(l) + n.getX(r), n.getY(l) + n.getY(r), n.getZ(l) + n.getZ(r)).normalize(); n.setXYZ(l, m.x, m.y, m.z); n.setXYZ(r, m.x, m.y, m.z); }
  for (let i = 0; i <= nu; i++) { n.setXYZ(i, 0, -1, 0); n.setXYZ(nv * (nu + 1) + i, 0, 1, 0); }
  return g;
}

// 도형 표면의 아무 자리나 고른다(밥알, 콩, 고물을 박을 자리).
export function surfacePoints(geo, count, rnd, ok = () => true) {
  const p = geo.attributes.position, n = geo.attributes.normal, out = [];
  for (let tries = 0; out.length < count && tries < count * 60; tries++) {
    const i = Math.floor(rnd() * p.count), at = V(p.getX(i), p.getY(i), p.getZ(i)), up = V(n.getX(i), n.getY(i), n.getZ(i));
    at.x += (rnd() - 0.5) * 0.05; at.y += (rnd() - 0.5) * 0.05;
    if (!ok(at, up) || out.some(o => o.at.distanceTo(at) < 0.085)) continue;
    out.push({ at, up });
  }
  return out;
}

export function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 작은 알갱이를 한꺼번에 박는다.
const WHITE = new T.Color('#fff');
export function sprinkle(geo, mat, spots, { sink = 0.4, size = 1, flat = true, rnd = Math.random } = {}) {
  const mesh = new T.InstancedMesh(geo, mat, spots.length), m = new T.Matrix4(), q = new T.Quaternion(), spin = new T.Quaternion(), y = V(0, 1, 0);
  spots.forEach(({ at, up }, i) => {
    q.setFromUnitVectors(y, up); if (flat) q.multiply(spin.setFromAxisAngle(y, rnd() * 6.3));
    const s = size * (0.82 + rnd() * 0.36);
    m.compose(at.clone().addScaledVector(up, -sink * 0.02), q, V(s, s, s));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, WHITE);   // 떡 쌓기와 같은 셰이더를 쓰려고 흰색을 넣어 둔다
  });
  mesh.castShadow = false; mesh.receiveShadow = true;
  return mesh;
}

// 도형의 점과 면을 한 번만 꺼내 둔다. 같은 상자를 백 번 써도 다시 풀지 않는다.
const taken = new WeakMap();
function take(geo) {
  let f = taken.get(geo);
  if (!f) {
    const p = geo.attributes.position, n = geo.attributes.normal, ix = geo.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i);
    taken.set(geo, f = { p: p.array, n: n.array, ix, count: p.count });
  }
  return f;
}

// 가만히 있는 물건들을 색만 다르게 한 덩어리로 합친다. 그리는 횟수가 줄어서 휴대폰이 뜨거워지지 않는다.
export class Batch {
  constructor() { this.parts = []; }
  add(geo, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, parent = null } = {}) {
    const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : V(...s));
    this.parts.push({ f: take(geo), m: parent ? parent.clone().multiply(m) : m, c: new T.Color(color) });
    return this;
  }
  geometry() {
    let nv = 0, ni = 0; for (const { f } of this.parts) { nv += f.count; ni += f.ix.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, k = 0;
    for (const { f, m, c } of this.parts) {
      const { p, n, ix, count } = f, [a, d, h, , b, e, i, , g, l, j, , tx, ty, tz] = m.elements;
      // 법선은 여인수 행렬로 돌린다. 찌그러뜨린 모양도 빛을 제대로 받는다.
      const A = e * j - l * i, B = l * h - d * j, C = d * i - e * h, D = g * i - b * j, E = a * j - g * h, F = b * h - a * i, G = b * l - g * e, H = g * d - a * l, I = a * e - b * d, sign = a * A + b * B + g * C < 0 ? -1 : 1;
      for (let q = 0; q < ix.length; q++) idx[k++] = ix[q] + v;
      for (let q = 0, o = v * 3, end = count * 3; q < end; q += 3, o += 3) {
        const x = p[q], y = p[q + 1], z = p[q + 2], u = n[q], w = n[q + 1], t = n[q + 2];
        pos[o] = a * x + b * y + g * z + tx; pos[o + 1] = d * x + e * y + l * z + ty; pos[o + 2] = h * x + i * y + j * z + tz;
        const nx = A * u + B * w + C * t, ny = D * u + E * w + F * t, nz = G * u + H * w + I * t, len = sign / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        nor[o] = nx * len; nor[o + 1] = ny * len; nor[o + 2] = nz * len; col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
      }
      v += count;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setIndex(new T.BufferAttribute(idx, 1));
    return geo;
  }
  mesh({ rough = 0.8, cast = true, receive = true } = {}) {
    const mesh = new T.Mesh(this.geometry(), clay('#fff', { rough, vertexColors: true }));
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    return mesh;
  }
}
export const place = (x, y, z, ry = 0) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1));

const boxes = new Map();
export function rbox(w, h, d, r = 0.06) {
  const key = [w, h, d, r].join();
  // 모서리가 작을수록 덜 쪼갠다. 멀리서 보면 차이가 없고 훨씬 가볍다.
  if (!boxes.has(key)) boxes.set(key, new T.RoundedBoxGeometry(w, h, d, r > 0.065 ? 3 : r > 0.035 ? 2 : 1, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
  return boxes.get(key);
}
export const tube = (r, h, seg = 14) => new T.CylinderGeometry(r, r, h, seg);
// 테두리가 둥근 원판
export function disc(r, h, bevel = 0.03, seg = 24) {
  const b = Math.min(bevel, h / 2), pts = [[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]];
  return new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg);
}

// 그림을 그려 넣는 판(간판, 가격표, 포스터, 창밖)
export function painted(w, h, draw, scale = 256) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d'), tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const paint = (...a) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.scale(scale, scale); draw(g, ...a); tex.needsUpdate = true; };
  return { tex, paint };
}

// 바닥에 닿은 곳의 부드러운 그늘
let blobTex;
export function shade(w, d, opacity = 0.34) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(58,34,30,1)'); grad.addColorStop(0.45, 'rgba(58,34,30,.55)'); grad.addColorStop(1, 'rgba(58,34,30,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    blobTex = new T.CanvasTexture(c);
  }
  const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}
export { T, V };
