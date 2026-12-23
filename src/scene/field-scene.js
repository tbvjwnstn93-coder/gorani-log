import { T, V, shade } from './kit.js';
import { LANE, PARTS, PLOT, SIZE, buildCrops, buildLand, buildSigns, lightFor, makeCloud, makeHurdle, makeWeather, seasonOf } from './field.js';
import { blink, makeHead, makeRunner } from './gorani.js';

// 고라니 밭 장면. 비스듬히 내려다보는 작은 모형이고, 누르면 그쪽으로 다가간다.
// 밭을 누르면 이번 주 세트를, 넘을 것을 누르면 고라니가 뛰어넘고, 고라니를 누르면 말을 건다.
const K = 1.34, HERE = -2.5, THERE = 2.75, FRONT = 4.02, PI = Math.PI;
const ease = p => p * p * (3 - 2 * p), clamp = v => Math.min(1, Math.max(0, v)), lerp = (a, b, k) => a + (b - a) * k;

export async function mountField(canvas, first, { onTap = () => {}, reduced = false, still = false } = {}) {
  await document.fonts?.load('20px Sign', `고라니주의${PARTS.join('')}0123456789`).catch(() => {});
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: still });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  const hemi = new T.HemisphereLight('#fff', '#ccc', 1.6), key = new T.DirectionalLight('#fff', 2);
  key.position.set(-1.6, 10, 7.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.intensity = 0.5;
  Object.assign(key.shadow.camera, { left: -7.4, right: 7.4, top: 7.4, bottom: -7.4, near: 1, far: 26 });
  scene.add(hemi, key);

  let dead = false, info = first, t = 0, land = null, landLook = '', weather = null, weatherLook = '', hurdle = null, me = null;
  const signs = buildSigns(), crops = buildCrops(), spot = shade(1.25, 1.1, 0.32); scene.add(signs.group, crops.group, spot);
  const clouds = [[-4.9, 2.75, 1.7, 1], [2.1, 3.7, -4.4, 0.82], [-3.4, 4.35, -0.9, 0.6]].map(([x, y, z, k]) => { const c = makeCloud(k); c.position.set(x, y, z); c.rotation.y = PI / 4; scene.add(c); return { c, x, z }; });

  // ── 풀어놓은 라니 ── 도감 그림을 카메라 쪽으로 세워 둔다. 고라니가 달리는 길과 넘을 것, 표지판은 비워 둔 자리다.
  const SPOTS = [[1.35, 3.8], [-3.6, 1.35], [-0.85, 3.95], [3.95, 2.05], [-3.75, 3.9]], TALL = 1.62, folk = new Map(), leaf = new T.PlaneGeometry(TALL, TALL);
  leaf.translate(0, TALL * 0.44, 0); // 그림 속 발이 땅에 닿는 높이
  let tint = '#ffffff';
  function gather() {
    const want = info.friends ?? [];
    for (const [id, f] of folk) if (!want.includes(id)) { scene.remove(f.m, f.sh); f.m.material.map?.dispose(); f.m.material.dispose(); folk.delete(id); }
    want.slice(0, SPOTS.length).forEach((id, i) => {
      let f = folk.get(id);
      if (!f) {
        f = { id, m: new T.Mesh(leaf, new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, depthWrite: false })), sh: shade(0.6, 0.46, 0.3), hop: 0, seed: i * 1.7 + 0.6 };
        f.m.visible = false; f.m.renderOrder = 2; folk.set(id, f); scene.add(f.m, f.sh);
        const img = new Image();
        img.onload = () => { if (dead || folk.get(id) !== f) return; const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, 0, 0, 256, 256); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; f.m.material.map = map; f.m.material.needsUpdate = true; f.m.visible = true; f.hop = 1; if (reduced || still) { mill(0); draw(); } };
        img.src = `assets/stickers/rani-${id}.webp`;
      }
      [f.x, f.z] = SPOTS[i]; f.m.material.color.set(tint);
    });
  }
  // 제자리에서 숨 쉬고, 가끔 폴짝 뛰고, 천천히 옆으로 오간다.
  function mill(dt) {
    for (const f of folk.values()) {
      const s = t + f.seed * 3, c = s % 9; if (f.hop > 0) f.hop = Math.max(0, f.hop - dt * 2.4);
      const walk = Math.sin(s * 0.32) * 0.17, idle = c < 0.5 ? Math.sin((c / 0.5) * PI) * 0.13 : 0, y = Math.max(idle, Math.sin((1 - f.hop) * PI) * 0.4 * (f.hop > 0 ? 1 : 0)), breath = 1 + Math.sin(s * 2.1) * 0.012;
      f.at = V(f.x + walk, 0, f.z - walk); if (me?.seq && f.hop === 0 && Math.hypot(me.g.position.x - f.at.x, me.g.position.z - f.at.z) < 0.9) f.hop = 1; // 고라니가 지나가면 폴짝 비킨다
      f.m.position.set(f.at.x, y + 0.02, f.at.z); f.m.quaternion.copy(cam.quaternion); f.m.rotateZ(Math.sin(s * 1.05) * 0.025); f.m.scale.set(2 - breath, breath, 1); f.sh.position.set(f.at.x, 0.016, f.at.z); f.sh.scale.setScalar(1 / (1 + y));
    }
  }

  function wear() { // 장면을 info에 맞춘다
    const l = lightFor(info.hour), season = seasonOf(info.month), night = l.name === 'night';
    hemi.color.set(l.sky); hemi.groundColor.set(l.ground); hemi.intensity = l.hemi; key.color.set(l.key); key.intensity = l.keyI;
    for (const { c } of clouds) c.material.emissiveIntensity = night ? 0.02 : 0.28;
    if (landLook !== season) { if (land) scene.remove(land); land = buildLand(season); landLook = season; scene.add(land); }
    if (weatherLook !== season + night) { if (weather) scene.remove(weather.mesh); weather = makeWeather(season, night); weatherLook = season + night; if (weather) scene.add(weather.mesh); }
    tint = { dawn: '#fff1e2', day: '#ffffff', dusk: '#ffe3cc', night: '#a9b6dc' }[l.name] ?? '#ffffff'; gather();
    signs.paint(info.sets);
    if (hurdle?.id !== info.hurdle) { if (hurdle) scene.remove(hurdle.group, hurdle.sh); hurdle = null; if (info.hurdle) { hurdle = { id: info.hurdle, ...makeHurdle(info.hurdle) }; hurdle.group.position.x = 0.12; hurdle.group.position.z = LANE; hurdle.sh = shade(hurdle.w * 2.6, 3.1, hurdle.lift ? 0.16 : 0.24); hurdle.sh.position.set(0.12, 0.012, LANE); scene.add(hurdle.group, hurdle.sh); } }
    const look = `${info.stage.name}${!!info.xmas}`;
    if (me?.look !== look) {
      if (me) scene.remove(me.g);
      const opt = { muscle: info.stage.muscle, tusk: info.stage.tusk, fawn: !!info.stage.fawn, xmas: !!info.xmas }, g = makeRunner(opt), k = info.stage.fawn ? K * 0.82 : K; g.scale.setScalar(k);
      const u = g.userData, yell = makeHead({ mood: 'scream', tusk: opt.tusk, xmas: opt.xmas }); yell.scale.copy(u.head.scale); yell.position.copy(u.head.position); yell.rotation.x = -0.3; yell.visible = false; u.neck.add(yell); u.yell = yell;
      scene.add(g); me = { g, look, k, seq: null, hop: 0, shout: 0, seed: 0.4, next: 1.6 };
    }
  }

  // ── 고라니의 움직임 ──
  const legs = (u, f) => u.legs.forEach((l, i) => { l.rotation.x = f(i, l.userData.hind); });
  function rest(u) { u.torso.position.set(0, 0, 0); u.torso.rotation.set(0, 0, 0); u.neck.rotation.set(0, 0, 0); u.head.rotation.set(0, 0, 0); u.tail.rotation.set(0, 0, 0); legs(u, () => 0); }
  function idle(u) { // 풀을 뜯다가 고개를 들고 멀뚱히 본다
    const c = (t + 2.6) % 8.2, down = c < 4.4 ? ease(clamp(c / 0.6)) * ease(clamp((4.4 - c) / 0.5)) : 0, chew = Math.sin(t * 9) * down;
    u.neck.rotation.x = 1.62 * down + 0.02 * Math.sin(t * 1.8); u.neck.position.y = u.neck.userData.y - 0.12 * down; u.torso.rotation.x = 0.13 * down; u.head.rotation.x = -0.62 * down + chew * 0.05; u.head.position.y = 0.42 + chew * 0.008;
    u.neck.rotation.y = (1 - down) * -0.42; u.head.rotation.y = (1 - down) * -0.3; u.tail.rotation.x = c > 6 && c < 6.7 ? Math.sin(t * 34) * 0.35 : 0;
  }
  const jumpT = () => 0.82 + hurdle.h * 0.14;
  function go() { // 달려가서 넘고, 앞쪽으로 돌아온다
    if (!hurdle || me.seq) return;
    const D = Math.max(1.0, hurdle.w + 0.75); me.shout = info.risen && Math.random() < 0.4 ? 1 : 0;
    me.seq = [['run', 0.42, HERE, 0.12 - D], ['jump', jumpT(), 0.12 - D, 0.12 + D], ['run', 0.34, 0.12 + D, THERE], ['look', 1.5], ['back', 2.7], ['turn', 0.45]]; me.at = t;
  }
  function pose(dt) {
    const g = me.g, u = g.userData; u.neck.userData.y ??= u.neck.position.y; rest(u); u.neck.position.y = u.neck.userData.y; u.head.position.y = 0.42;
    let x = HERE, y = 0, z = LANE, face = PI / 2;
    if (me.seq) {
      let left = t - me.at, i = 0; while (i < me.seq.length && left > me.seq[i][1]) left -= me.seq[i++][1];
      const seg = me.seq[i];
      if (!seg) { me.seq = null; me.next = t + 11 + Math.random() * 6; }
      else {
        const [kind, dur, a, b] = seg, p = left / dur;
        if (kind === 'run') { x = lerp(a, b, p); const f = t * 20; legs(u, (k, hind) => Math.sin(f + (hind ? 1.9 : 0) + (k % 2) * 0.5) * 0.85); y = Math.abs(Math.sin(f * 0.5)) * 0.07; u.torso.rotation.x = Math.sin(f) * 0.07; u.neck.rotation.x = 0.16; }
        else if (kind === 'jump') { x = lerp(a, b, p); y = (hurdle.h + 0.2) * 4 * p * (1 - p); const c = Math.cos(p * PI); u.torso.rotation.x = -0.6 * c; u.neck.rotation.x = -0.1 + 0.3 * (1 - c) / 2; legs(u, (k, hind) => (hind ? 0.95 * Math.min(1, p * 5) * (0.4 + 0.6 * Math.abs(c)) * (p > 0.8 ? 0.35 : 1) : -1.15 * Math.min(1, p * 5) * (p > 0.72 ? 0.55 : 1)) + (k % 2) * 0.08); }
        else if (kind === 'look') { x = THERE; u.neck.rotation.y = -0.5 * ease(clamp(p * 4)); u.head.rotation.y = -0.35 * ease(clamp(p * 4)); }
        else if (kind === 'back') { const q = p * 3, w = [[THERE, LANE], [THERE - 0.3, FRONT], [HERE + 0.3, FRONT], [HERE, LANE]], s = Math.min(2, Math.floor(p < 0.17 ? 0 : p < 0.83 ? 1 : 2)), r = s === 0 ? p / 0.17 : s === 1 ? (p - 0.17) / 0.66 : (p - 0.83) / 0.17; x = lerp(w[s][0], w[s + 1][0], r); z = lerp(w[s][1], w[s + 1][1], r); face = Math.atan2(w[s + 1][0] - w[s][0], w[s + 1][1] - w[s][1]); const f = t * 15; legs(u, k => Math.sin(f + (k === 0 || k === 3 ? 0 : PI)) * 0.62); y = Math.abs(Math.sin(f)) * 0.035; u.neck.rotation.x = 0.1 + Math.sin(f * 2) * 0.03; }
        else { face = PI; }
      }
    } else { idle(u); if (hurdle && t > me.next) go(); }
    if (me.hop > 0) { me.hop = Math.max(0, me.hop - dt * 2.2); y += Math.sin((1 - me.hop) * PI) * 0.42; }
    g.position.set(x, y, z);
    // 방향은 부드럽게 돌린다.
    let d = face - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y = dt ? g.rotation.y + d * Math.min(1, dt * 11) : face;
    const loud = me.shout > 0 && me.seq && me.seq.length && t - me.at > 0.42 && t - me.at < 0.42 + jumpT() + 0.5; me.loud = me.cry > t || loud;
    u.yell.visible = !!me.loud; u.head.visible = !me.loud; if (me.loud) { u.neck.rotation.x = -0.12 + Math.sin(t * 46) * 0.035; u.yell.rotation.y = u.head.rotation.y + Math.sin(t * 52) * 0.05; }
    spot.position.set(x, 0.02, z); spot.scale.setScalar(1 / (1 + y * 0.45)); blink(g, t, me.seed);
  }
  function step(dt) { t += dt; pose(dt); mill(dt); crops.tick(t); hurdle?.tick?.(t); weather?.tick(t); clouds.forEach(({ c, x, z }, i) => { const s = Math.sin(t * 0.09 + i * 2.1) * 0.35; c.position.x = x + s; c.position.z = z - s; }); }

  // ── 카메라 ──
  const HOME = V(0, 0.3, 0), look = HOME.clone(), lookTo = HOME.clone(), ELEV = 0.66; let zoom = 1, zoomTo = 1, yaw = 0, yawTo = 0, half = 7, vhalf = 7;
  function aim(target = look, z = zoom, y = yaw) { const a = PI / 4 + y; cam.position.set(target.x + Math.sin(a) * Math.cos(ELEV) * 30, target.y + Math.sin(ELEV) * 30, target.z + Math.cos(a) * Math.cos(ELEV) * 30); cam.lookAt(target); cam.left = -half / z; cam.right = half / z; cam.top = vhalf / z; cam.bottom = -vhalf / z; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
  function fit() { const w = canvas.clientWidth || 390, h = canvas.clientHeight || 340; renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); half = Math.max((SIZE + 0.5) / Math.SQRT2, 5.35 * w / h); vhalf = half * h / w; }

  // ── 누르기 ──
  const ray = new T.Raycaster(), p2 = new T.Vector2(), pt = V(0, 0, 0);
  const hitBox = (o, w, h, d) => { let lo = 0, hi = 1e9; const c = [o.x, o.y, o.z], e = [[-w / 2, w / 2], [0, h], [-d / 2, d / 2]], ro = ray.ray.origin.toArray(), rd = ray.ray.direction.toArray(); for (let i = 0; i < 3; i++) { const a = (c[i] + e[i][0] - ro[i]) / rd[i], b = (c[i] + e[i][1] - ro[i]) / rd[i]; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); } return lo < hi ? lo : null; };
  function find(nx, ny) {
    p2.set(nx, ny); aim(); ray.setFromCamera(p2, cam);
    pt.copy(me.g.position); if (hitBox(pt, 1.7, 1.7, 1.3) != null) return { kind: 'gorani', id: 'gorani', top: 1.6 * me.k / K, at: pt.clone() };
    if (hurdle) { pt.set(0.12, hurdle.lift ? hurdle.lift - 0.75 : 0, LANE); const h = hurdle.lift ? 1.5 : hurdle.h; if (hitBox(pt, hurdle.w * 2, h, 2.5) != null) return { kind: 'hurdle', id: hurdle.id, top: h, at: pt.clone() }; }
    pt.set(3.72, 0, 3.72); if (hitBox(pt, 0.9, 1.7, 0.9) != null) return { kind: 'sign', id: 'sign', top: 1.7, at: pt.clone() };
    pt.set(-3.75, 0, -3.8); if (hitBox(pt, 1.5, 2.2, 1.2) != null) return { kind: 'tree', id: 'persimmon', top: 1.9, at: pt.clone() };
    const friend = [...folk.values()].filter(f => f.m.visible && f.at).sort((a, b) => b.at.x + b.at.z - a.at.x - a.at.z).find(f => hitBox(f.at, 0.8, 1.25, 0.8) != null);
    if (friend) return { kind: 'rani', id: friend.id, top: 1.35, at: friend.at.clone() };
    let best = null; for (const id of PARTS) { const p = PLOT[id]; pt.set(p.x, 0, p.z); const d = hitBox(pt, p.w, 0.45, p.d); if (d != null && (!best || d < best.d)) best = { d, kind: 'plot', id, top: 0.5, at: pt.clone() }; }
    return best;
  }
  let homeAt = Infinity;
  function tap(nx, ny) {
    const hit = find(nx, ny); if (!hit) { goHome(); onTap(null); return; }
    if (hit.kind === 'gorani') { me.hop = 1; if (!me.seq) me.next = t + 9; if (info.risen && Math.random() < 0.3) me.cry = t + 1.5; }
    if (hit.kind === 'hurdle') go();
    if (hit.kind === 'rani') folk.get(hit.id).hop = 1;
    zoomTo = hit.kind === 'hurdle' ? 1.3 : 1.7; lookTo.set(hit.at.x, hit.at.y + hit.top * 0.6, hit.at.z).lerp(HOME, hit.kind === 'hurdle' ? 0.1 : 0.2); homeAt = performance.now() + 4300;
    // 다가간 뒤의 화면에서 머리 위가 어디인지 미리 재서 말풍선 자리를 정한다.
    aim(lookTo, zoomTo, yawTo); const h = V(hit.at.x, hit.at.y + hit.top, hit.at.z).project(cam); aim();
    onTap({ kind: hit.kind, id: hit.id, loud: me.cry > t, x: Math.min(72, Math.max(28, (h.x + 1) * 50)), y: Math.min(96, Math.max(22, (1 - h.y) * 50)) }); wake();
  }
  function goHome() { zoomTo = 1; lookTo.copy(HOME); homeAt = Infinity; }

  let down = null;
  const onDown = e => { down = { x: e.clientX, y: e.clientY, yaw: yawTo, moved: false, id: e.pointerId }; };
  const onMove = e => { if (!down || e.pointerId !== down.id) return; const dx = e.clientX - down.x; if (Math.abs(dx) > 8) { if (!down.moved) { down.moved = true; canvas.setPointerCapture?.(e.pointerId); } yawTo = Math.max(-0.6, Math.min(0.6, down.yaw - dx * 0.0052)); wake(); } };
  const onUp = e => { if (!down) return; const d = down; down = null; if (d.moved) { yawTo = 0; return; } if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return; const r = canvas.getBoundingClientRect(); tap(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); };
  const onCancel = () => { down = null; yawTo = 0; };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onCancel);

  // ── 돌리기. 안 보이면 멈추고, 가만히 있을 때는 초당 30장만 그린다. ──
  let raf = 0, lastT = 0, seen = true, fast = 0, beat = 0;
  const wake = () => { fast = performance.now() + 900; };
  function draw(all = true) { aim(); renderer.shadowMap.needsUpdate = all || beat++ % 2 === 0; renderer.render(scene, cam); } // 그림자는 두 번에 한 번만 다시 그린다
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    if (!seen || document.hidden) { lastT = 0; return; }
    if (lastT && ms - lastT < (ms < fast || me.seq ? 12 : 31)) return;
    const dt = lastT ? Math.min(0.06, (ms - lastT) / 1000) : 0.016; lastT = ms;
    if (ms > homeAt) { goHome(); wake(); }
    const k = 1 - Math.exp(-dt * 7); zoom += (zoomTo - zoom) * k; look.lerp(lookTo, k); yaw += (yawTo - yaw) * k;
    if (!reduced) step(dt);
    draw(false);
  }
  const watch = new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; }); watch.observe(canvas);
  const size = new ResizeObserver(() => { if (dead) return; fit(); draw(); }); size.observe(canvas);

  fit(); wear(); crops.set(info.sets, 0, reduced || still ? 'none' : 'all');
  if (reduced || still) { me.next = Infinity; step(reduced ? 3.2 : 0.001); } else step(0.001);
  // 첫 장면을 그리다가 화면이 멎지 않게 셰이더부터 뒤에서 준비한다.
  aim(); await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
  draw();
  const play = () => { if (!dead && !raf && !still) { lastT = 0; raf = requestAnimationFrame(frame); } };
  play();

  return {
    update(next) { if (dead) return; info = next; wear(); crops.set(info.sets, t, reduced ? 'none' : 'new'); if (reduced) { step(0.001); draw(); } wake(); },
    play() { goHome(); zoom = 1; look.copy(HOME); yaw = yawTo = 0; fit(); draw(); play(); }, pause() { cancelAnimationFrame(raf); raf = 0; },
    // 다가가지 않은 모습의 사진. 바탕은 투명하다.
    photo(width = 780) {
      const was = [zoom, look.clone(), yaw]; zoom = 1; look.copy(HOME); yaw = 0; draw();
      const c = document.createElement('canvas'), k = Math.min(1, width / canvas.width); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      zoom = was[0]; look.copy(was[1]); yaw = was[2]; return c.toDataURL('image/webp', 0.86);
    },
    head() { const p = me.g.position; aim(HOME, 1, 0); const h = V(p.x, 1.6 * me.k / K, p.z).project(cam); aim(); return { kind: 'gorani', id: 'gorani', x: Math.min(72, Math.max(28, (h.x + 1) * 50)), y: Math.min(96, Math.max(22, (1 - h.y) * 50)) }; },
    // 그림을 점검하거나 찍을 때 쓰는 손잡이
    seek(s) { step(s); draw(); }, go, cry(s = 1.5) { me.cry = t + s; }, tap, settle() { zoom = zoomTo; look.copy(lookTo); yaw = yawTo; draw(); }, turn(y) { yaw = yawTo = y; draw(); }, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    stop() {
      dead = true; cancelAnimationFrame(raf); watch.disconnect(); size.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onCancel);
      scene.traverse(o => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) { m?.map?.dispose?.(); if (m?.type !== 'MeshStandardMaterial' || !m.vertexColors) m?.dispose?.(); } });
      renderer.dispose();
    },
  };
}
