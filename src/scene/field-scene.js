import { T, V, shade } from './kit.js';
import { LANE, PARTS, PLOT, SIZE, buildCrops, buildLand, buildSigns, lightFor, makeCloud, makeHurdle, makeWeather, seasonOf } from './field.js';
import { edgeOf, isOff, spotsFor, standAt, VISIT, visitingSpots, visitSpot } from '../lib/spots.js';
import { blink, makeHead, makeRunner } from './gorani.js';

// 고라니 밭 장면. 비스듬히 내려다보는 작은 모형이고, 누르면 그쪽으로 다가간다.
// 밭을 누르면 이번 주 세트를, 넘을 것을 누르면 고라니가 뛰어넘고, 고라니를 누르면 말을 건다.
const K = 1.34, HERE = -2.5, THERE = 2.75, FRONT = 4.02, PI = Math.PI;
const ease = p => p * p * (3 - 2 * p), clamp = v => Math.min(1, Math.max(0, v)), lerp = (a, b, k) => a + (b - a) * k;

export async function mountField(canvas, first, { onTap = () => {}, onMoved = () => {}, reduced = false, still = false } = {}) {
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

  // ── 풀어놓은 라니 ── 도감 그림을 카메라 쪽으로 세워 둔다. 집어서 옮길 수 있고, 밭 밖에 놓으면 떨어졌다가 기어 올라온다.
  const TALL = 1.62, folk = new Map(), leaf = new T.PlaneGeometry(TALL, TALL);
  leaf.translate(0, TALL * 0.44, 0); // 그림 속 발이 땅에 닿는 높이
  let tint = '#ffffff';
  const obstacle = () => hurdle && { x: 0.12, z: LANE, w: hurdle.w };
  function gather() {
    const want = info.friends ?? [];
    for (const [id, f] of folk) if (!want.includes(id)) { scene.remove(f.m, f.sh); f.m.material.map?.dispose(); f.m.material.dispose(); folk.delete(id); }
    const home = spotsFor(want, info.spots), spots = info.guest ? visitingSpots(home, obstacle()) : home;
    want.forEach((id, i) => {
      let f = folk.get(id);
      if (!f) {
        f = { id, m: new T.Mesh(leaf, new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, depthWrite: false })), sh: shade(0.6, 0.46, 0.3), hop: 0, seed: i * 1.7 + 0.6, calm: 1, ox: 0, oz: 0, puff: 0 };
        f.m.visible = false; f.m.renderOrder = 2; folk.set(id, f); scene.add(f.m, f.sh);
        const img = new Image();
        img.onload = () => { if (dead || folk.get(id) !== f) return; const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, 0, 0, 256, 256); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; f.m.material.map = map; f.m.material.needsUpdate = true; f.m.visible = true; f.hop = 1; if (reduced || still) { mill(0); draw(); } };
        img.src = `assets/stickers/rani-${id}.webp`;
      }
      [f.x, f.z] = spots[id]; f.m.material.color.set(tint);
    });
  }
  // 발밑에 이는 흙먼지와 튀는 땀방울
  const ball = new T.SphereGeometry(1, 8, 6), bits = Array.from({ length: 22 }, () => { const m = new T.Mesh(ball, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return { m, life: 0 }; });
  function toss(kind, x, y, z) {
    const b = bits.find(q => q.life <= 0); if (!b) return;
    const r = () => Math.random() - 0.5, sweat = kind === 'sweat';
    Object.assign(b, { life: 1, kind, vx: r() * (sweat ? 2 : 0.8), vz: r() * (sweat ? 2 : 0.8), vy: sweat ? 2.2 + Math.random() : 0.5 }); b.m.material.color.set(sweat ? '#7fd0f5' : '#f1e2cc').multiply(new T.Color(tint)); b.m.scale.setScalar(0.045); b.m.material.opacity = sweat ? 1 : 0.75; b.m.position.set(x + r() * 0.3, y, z + r() * 0.3); b.m.visible = true;
  }
  function dust(dt) {
    for (const b of bits) if (b.life > 0) {
      b.life -= dt * (b.kind === 'sweat' ? 1.7 : 2.1); if (b.kind === 'sweat') b.vy -= dt * 7;
      b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt; b.m.scale.setScalar(b.kind === 'sweat' ? 0.045 : 0.07 + (1 - b.life) * 0.13); b.m.material.opacity = Math.max(0, b.life) * (b.kind === 'sweat' ? 1 : 0.75); b.m.visible = b.life > 0;
    }
  }
  // 떨어지고(0.8초), 잠깐 안 보이다가, 가장자리를 기어올라 제자리로 허겁지겁 뛰어온다.
  const FALL = 0.8, GONE = 1.15, CLIMB = 1.95;
  function comeBack(f, dt) {
    const r = f.run, s = t - r.at, [ex, ez] = r.edge, fall = s < FALL, climb = s >= GONE && s < CLIMB;
    f.m.visible = fall || s >= GONE; f.m.material.opacity = fall ? clamp((FALL - s) / 0.25) : 1; f.sh.visible = s >= CLIMB;
    if (fall) { const k = 1 - clamp(s / FALL) * 0.35; f.at.set(r.x, 0.45 + 1.1 * s - 9 * s * s, r.z); f.m.scale.setScalar(k); return s * 7 * r.side; }
    if (s < CLIMB) { const q = clamp((s - GONE) / (CLIMB - GONE)), up = (Math.floor(q * 4) + ease(clamp((q * 4 % 1) * 1.6))) / 4; f.at.set(ex, lerp(-1.75, 0.05, Math.min(1, up)), ez); if (climb && Math.random() < dt * 9) toss('sweat', ex, f.at.y + 1.2, ez); return Math.sin(s * 30) * 0.16; }
    const far = Math.hypot(f.x - ex, f.z - ez), took = Math.max(0.55, far / 4.4), q = (s - CLIMB) / took;
    if (q >= 1) { f.run = null; f.calm = 0; f.puff = 2.4; f.at.set(f.x, 0, f.z); say(f, 'back'); return 0; }
    f.at.set(lerp(ex, f.x, q), Math.abs(Math.sin(s * 19)) * 0.2, lerp(ez, f.z, q)); if (Math.random() < dt * 16) toss('dust', f.at.x, 0.08, f.at.z); if (Math.random() < dt * 9) toss('sweat', f.at.x, 1.25, f.at.z);
    return Math.sin(s * 19) * 0.2 + r.lean * 0.16;
  }
  // 제자리에서 숨 쉬고, 가끔 폴짝 뛰고, 천천히 옆으로 오간다.
  function mill(dt) {
    dust(dt);
    for (const f of folk.values()) {
      const s = t + f.seed * 3, c = s % 9; let y = 0, roll = 0, breath = 1 + Math.sin(s * 2.1) * 0.012; f.at ??= V(f.x, 0, f.z); f.m.scale.setScalar(1); if (f.hop > 0) f.hop = Math.max(0, f.hop - dt * 2.4);
      if (f.held) { // 손에 들려 버둥거린다. 밭 밖에서는 더 버둥거린다.
        const p = under(f.held.nx, f.held.ny), off = isOff(p.x + f.held.dx, p.z + f.held.dz); f.at.set(p.x + f.held.dx, 0.45, p.z + f.held.dz); roll = reduced ? 0 : Math.sin(t * (off ? 34 : 17)) * (off ? 0.2 : 0.11); f.sh.visible = !off; if (off && Math.random() < dt * 8) toss('sweat', f.at.x, 1.6, f.at.z);
      } else if (f.run) roll = comeBack(f, dt);
      else {
        f.calm = Math.min(1, f.calm + dt * 0.5); f.ox *= Math.exp(-dt * 9); f.oz *= Math.exp(-dt * 9); f.puff = Math.max(0, f.puff - dt); if (f.puff) { breath = 1 + Math.sin(t * 17) * 0.045; if (Math.random() < dt * 3) toss('sweat', f.x, 1.25, f.z); }
        const walk = Math.sin(s * 0.32) * 0.17 * f.calm, idle = c < 0.5 ? Math.sin((c / 0.5) * PI) * 0.13 * f.calm : 0; y = Math.max(idle, Math.sin((1 - f.hop) * PI) * 0.4 * (f.hop > 0 ? 1 : 0)); roll = Math.sin(s * 1.05) * 0.025;
        if (f.drop != null) { const d = t - f.drop; if (d > 0.55) f.drop = null; else { y = Math.max(0, 0.45 - 7 * d * d); if (!y) breath = 1 - Math.sin(clamp((d - 0.25) / 0.3) * PI) * 0.16; } }
        f.at.set(f.x + walk + f.ox, y, f.z - walk + f.oz); f.sh.visible = true;
        if (me?.seq && f.hop === 0 && Math.hypot(me.g.position.x - f.at.x, me.g.position.z - f.at.z) < 0.9) f.hop = 1; // 고라니가 지나가면 폴짝 비킨다
      }
      f.m.position.set(f.at.x, f.at.y + 0.02, f.at.z); f.m.quaternion.copy(cam.quaternion); f.m.rotateZ(roll); f.m.scale.x *= 2 - breath; f.m.scale.y *= breath; f.sh.position.set(f.at.x, 0.016, f.at.z); f.sh.scale.setScalar(1 / (1 + Math.max(0, f.at.y)));
    }
  }
  // 말풍선을 머리 위에 띄운다.
  function say(f, kind) { const h = V(f.x, 1.35, f.z).project(cam); onTap({ kind, id: f.id, x: Math.min(72, Math.max(28, (h.x + 1) * 50)), y: Math.min(96, Math.max(22, (1 - h.y) * 50)) }); }
  function lift(f, nx, ny) { goHome(); onTap(null); const p = under(nx, ny); f.held = { nx, ny, dx: f.at.x - p.x, dz: f.at.z - p.z }; f.run = null; f.drop = null; f.puff = 0; f.hop = 0; f.m.material.opacity = 1; f.m.visible = true; f.m.renderOrder = 3; }
  function letGo(f, back = false) {
    const { x, z } = f.at; f.held = null; f.m.renderOrder = 2; f.sh.visible = true; wake();
    if (back) { f.ox = f.oz = 0; return; }
    if (isOff(x, z)) {
      if (reduced) { say(f, 'back'); return; }
      const edge = edgeOf(x, z); f.run = { at: t, x, z, edge, side: x > z ? -1 : 1, lean: Math.sign((edge[0] - f.x) - (edge[1] - f.z)) || 1 }; return;
    }
    const others = [...folk.values()].filter(o => o !== f).map(o => [o.x, o.z]);
    [f.x, f.z] = info.guest ? visitSpot([x, z], obstacle(), others) : standAt(x, z, obstacle(), others);
    f.ox = reduced ? 0 : x - f.x; f.oz = reduced ? 0 : z - f.z; f.calm = 0; f.drop = reduced ? null : t; onMoved(f.id, [f.x, f.z]);
  }

  function wear() { // 장면을 info에 맞춘다
    const l = lightFor(info.hour), season = seasonOf(info.month), night = l.name === 'night';
    hemi.color.set(l.sky); hemi.groundColor.set(l.ground); hemi.intensity = l.hemi; key.color.set(l.key); key.intensity = l.keyI;
    for (const { c } of clouds) c.material.emissiveIntensity = night ? 0.02 : 0.28;
    if (landLook !== season) { if (land) scene.remove(land); land = buildLand(season); landLook = season; scene.add(land); }
    if (weatherLook !== season + night) { if (weather) scene.remove(weather.mesh); weather = makeWeather(season, night); weatherLook = season + night; if (weather) scene.add(weather.mesh); }
    tint = { dawn: '#fff1e2', day: '#ffffff', dusk: '#ffe3cc', night: '#a9b6dc' }[l.name] ?? '#ffffff';
    signs.paint(info.sets);
    if (hurdle?.id !== info.hurdle) { if (hurdle) scene.remove(hurdle.group, hurdle.sh); hurdle = null; if (info.hurdle) { hurdle = { id: info.hurdle, ...makeHurdle(info.hurdle) }; hurdle.group.position.x = 0.12; hurdle.group.position.z = LANE; hurdle.sh = shade(hurdle.w * 2.6, 3.1, hurdle.lift ? 0.16 : 0.24); hurdle.sh.position.set(0.12, 0.012, LANE); scene.add(hurdle.group, hurdle.sh); } }
    gather(); visit();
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
  function step(dt) { t += dt; stay(dt); pose(dt); mill(dt); crops.tick(t); hurdle?.tick?.(t); weather?.tick(t); clouds.forEach(({ c, x, z }, i) => { const s = Math.sin(t * 0.09 + i * 2.1) * 0.35; c.position.x = x + s; c.position.z = z - s; }); }

  // 놀러 온 친구. 친구가 오늘 운동한 날에만 파일을 받아서 세운다.
  let guest = null, calling = false;
  async function visit() {
    if (guest) { guest.g.visible = guest.sh.visible = !!info.guest; return; }
    if (!info.guest || calling) return;
    calling = true;
    try {
      const m = await import('./ssuk.js');
      if (dead || guest) return;
      const g = m.makeSsuk({ muscle: 0.7, mood: 'smile' }), sh = shade(1.5, 1.3, 0.3); g.scale.setScalar(1.35); g.position.set(VISIT[0], 0, VISIT[1]); g.rotation.y = 0.8; sh.position.set(VISIT[0], 0.02, VISIT[1]);
      guest = { g, sh, hop: 0, blink: m.blink }; scene.add(g, sh); visit(); if (reduced || still) { stay(0.001); draw(); }
    } catch { /* 못 받으면 카드로만 알린다 */ } finally { calling = false; }
  }
  function stay(dt) {
    if (!guest?.g.visible) return;
    const { g } = guest, u = g.userData, b = Math.sin(t * 2.1 + 0.8), wave = Math.max(0, Math.sin(t * 0.7)) ** 3;
    guest.hop = Math.max(0, guest.hop - dt * 2.4); g.position.y = (guest.hop ? Math.sin((1 - guest.hop) * Math.PI) * 0.34 : 0);
    u.torso.scale.set(1 - b * 0.012, 1 + b * 0.018, 1 - b * 0.012); u.arms.r.rotation.z = 2.45 + Math.sin(t * 9) * 0.22 * wave; u.arms.l.rotation.z = -0.34 - b * 0.06;
    if (me?.seq && !guest.hop && Math.hypot(me.g.position.x - g.position.x, me.g.position.z - g.position.z) < 1) guest.hop = 1;
    guest.blink(g, t, 1.9);
  }

  // ── 카메라 ──
  const HOME = V(0, 0.3, 0), look = HOME.clone(), lookTo = HOME.clone(), ELEV = 0.66; let zoom = 1, zoomTo = 1, yaw = 0, yawTo = 0, half = 7, vhalf = 7;
  function aim(target = look, z = zoom, y = yaw) { const a = PI / 4 + y; cam.position.set(target.x + Math.sin(a) * Math.cos(ELEV) * 30, target.y + Math.sin(ELEV) * 30, target.z + Math.cos(a) * Math.cos(ELEV) * 30); cam.lookAt(target); cam.left = -half / z; cam.right = half / z; cam.top = vhalf / z; cam.bottom = -vhalf / z; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
  function fit() { const w = canvas.clientWidth || 390, h = canvas.clientHeight || 340; renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); half = Math.max((SIZE + 0.5) / Math.SQRT2, 5.35 * w / h); vhalf = half * h / w; }

  // ── 누르기 ──
  const ray = new T.Raycaster(), p2 = new T.Vector2(), pt = V(0, 0, 0);
  const hitBox = (o, w, h, d) => { let lo = 0, hi = 1e9; const c = [o.x, o.y, o.z], e = [[-w / 2, w / 2], [0, h], [-d / 2, d / 2]], ro = ray.ray.origin.toArray(), rd = ray.ray.direction.toArray(); for (let i = 0; i < 3; i++) { const a = (c[i] + e[i][0] - ro[i]) / rd[i], b = (c[i] + e[i][1] - ro[i]) / rd[i]; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); } return lo < hi ? lo : null; };
  function find(nx, ny) {
    p2.set(nx, ny); aim(); ray.setFromCamera(p2, cam);
    if (guest?.g.visible) { pt.set(guest.g.position.x, 0, guest.g.position.z); if (hitBox(pt, 1.1, 1.6, 1.1) != null) return { kind: 'guest', id: 'guest', top: 1.5, at: pt.clone() }; }
    // 고라니와 라니가 겹쳐 있으면 손가락에서 가까운 쪽
    const away = (q, h) => { const c = V(q.x, q.y + h, q.z).project(cam); return Math.hypot((c.x - nx) * half, (c.y - ny) * vhalf); };
    const near = [...folk.values()].filter(f => f.m.visible && f.at && !(f.run && t - f.run.at < CLIMB)).map(f => ({ f, d: away(f.at, 0.62) })).filter(q => q.d < 0.72 * zoom).sort((a, b) => a.d - b.d)[0];
    pt.copy(me.g.position); const mine = hitBox(pt, 1.7, 1.7, 1.3) != null;
    if (near && !(mine && away(pt, 0.75 * me.k / K) < near.d)) return { kind: 'rani', id: near.f.id, top: 1.35, at: V(near.f.at.x, 0, near.f.at.z) };
    if (mine) return { kind: 'gorani', id: 'gorani', top: 1.6 * me.k / K, at: pt.clone() };
    if (hurdle) { pt.set(0.12, hurdle.lift ? hurdle.lift - 0.75 : 0, LANE); const h = hurdle.lift ? 1.5 : hurdle.h; if (hitBox(pt, hurdle.w * 2, h, 2.5) != null) return { kind: 'hurdle', id: hurdle.id, top: h, at: pt.clone() }; }
    pt.set(3.72, 0, 3.72); if (hitBox(pt, 0.9, 1.7, 0.9) != null) return { kind: 'sign', id: 'sign', top: 1.7, at: pt.clone() };
    pt.set(-3.75, 0, -3.8); if (hitBox(pt, 1.5, 2.2, 1.2) != null) return { kind: 'tree', id: 'persimmon', top: 1.9, at: pt.clone() };
    let best = null; for (const id of PARTS) { const p = PLOT[id]; pt.set(p.x, 0, p.z); const d = hitBox(pt, p.w, 0.45, p.d); if (d != null && (!best || d < best.d)) best = { d, kind: 'plot', id, top: 0.5, at: pt.clone() }; }
    return best;
  }
  function under(nx, ny) { p2.set(nx, ny); ray.setFromCamera(p2, cam); const { origin: o, direction: d } = ray.ray, k = -o.y / d.y; return V(o.x + d.x * k, 0, o.z + d.z * k); } // 손가락 밑의 땅
  let homeAt = Infinity;
  function tap(nx, ny) {
    const hit = find(nx, ny); if (!hit) { goHome(); onTap(null); return; }
    if (hit.kind === 'gorani') { me.hop = 1; if (!me.seq) me.next = t + 9; if (info.risen && Math.random() < 0.3) me.cry = t + 1.5; }
    if (hit.kind === 'hurdle') go();
    if (hit.kind === 'guest') guest.hop = 1;
    if (hit.kind === 'rani') folk.get(hit.id).hop = 1;
    zoomTo = hit.kind === 'hurdle' ? 1.3 : 1.7; lookTo.set(hit.at.x, hit.at.y + hit.top * 0.6, hit.at.z).lerp(HOME, hit.kind === 'hurdle' ? 0.1 : 0.2); homeAt = performance.now() + 4300;
    // 다가간 뒤의 화면에서 머리 위가 어디인지 미리 재서 말풍선 자리를 정한다.
    aim(lookTo, zoomTo, yawTo); const h = V(hit.at.x, hit.at.y + hit.top, hit.at.z).project(cam); aim();
    onTap({ kind: hit.kind, id: hit.id, loud: me.cry > t, x: Math.min(72, Math.max(28, (h.x + 1) * 50)), y: Math.min(96, Math.max(22, (1 - h.y) * 50)) }); wake();
  }
  function goHome() { zoomTo = 1; lookTo.copy(HOME); homeAt = Infinity; }

  let down = null;
  const spotOf = e => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; };
  const onDown = e => { if (down?.held) return; const hit = find(...spotOf(e)); down = { x: e.clientX, y: e.clientY, yaw: yawTo, moved: false, id: e.pointerId, rani: hit?.kind === 'rani' ? folk.get(hit.id) : null, at: spotOf(e) }; };
  // 라니를 집었을 때만 화면이 같이 밀리지 않게 한다. 다른 곳에서는 위아래로 그대로 넘어간다.
  const onTouch = e => { if (down?.rani && e.cancelable) e.preventDefault(); };
  const onMove = e => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    if (down.rani) {
      if (!down.held) { if (Math.hypot(dx, e.clientY - down.y) < 7) return; if (folk.get(down.rani.id) !== down.rani) { down = null; return; } down.held = true; canvas.setPointerCapture?.(e.pointerId); aim(); lift(down.rani, ...down.at); }
      const [nx, ny] = spotOf(e); Object.assign(down.rani.held, { nx, ny }); wake(); return;
    }
    if (Math.abs(dx) > 8) { if (!down.moved) { down.moved = true; canvas.setPointerCapture?.(e.pointerId); } yawTo = Math.max(-0.6, Math.min(0.6, down.yaw - dx * 0.0052)); wake(); }
  };
  const onUp = e => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; if (d.held) { mill(0); letGo(d.rani); return; } if (d.moved) { yawTo = 0; return; } if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return; tap(...spotOf(e)); };
  const onCancel = () => { const d = down; down = null; yawTo = 0; if (d?.held) letGo(d.rani, true); };
  canvas.addEventListener('touchstart', onTouch, { passive: false });
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onCancel);

  // ── 돌리기. 안 보이면 멈추고, 가만히 있을 때는 초당 30장만 그린다. ──
  let raf = 0, lastT = 0, seen = true, fast = 0, beat = 0;
  const busy = () => { for (const f of folk.values()) if (f.held || f.run) return true; return false; };
  const wake = () => { fast = performance.now() + 900; };
  function draw(all = true) { aim(); renderer.shadowMap.needsUpdate = all || beat++ % 2 === 0; renderer.render(scene, cam); } // 그림자는 두 번에 한 번만 다시 그린다
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    if (!seen || document.hidden) { lastT = 0; return; }
    if (lastT && ms - lastT < (ms < fast || me.seq || busy() ? 12 : 31)) return;
    const dt = lastT ? Math.min(0.06, (ms - lastT) / 1000) : 0.016; lastT = ms;
    if (ms > homeAt) { goHome(); wake(); }
    const k = 1 - Math.exp(-dt * 7); zoom += (zoomTo - zoom) * k; look.lerp(lookTo, k); yaw += (yawTo - yaw) * k;
    if (!reduced) step(dt); else if (folk.size) mill(0);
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
    play() { goHome(); zoom = 1; look.copy(HOME); yaw = yawTo = 0; fit(); draw(); play(); }, pause() { onCancel(); for (const f of folk.values()) if (f.run) { f.run = null; f.m.visible = true; f.m.material.opacity = 1; } cancelAnimationFrame(raf); raf = 0; },
    // 다가가지 않은 모습의 사진. 바탕은 투명하다.
    photo(width = 780) {
      const was = [zoom, look.clone(), yaw]; zoom = 1; look.copy(HOME); yaw = 0; draw();
      const c = document.createElement('canvas'), k = Math.min(1, width / canvas.width); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      zoom = was[0]; look.copy(was[1]); yaw = was[2]; return c.toDataURL('image/webp', 0.86);
    },
    head() { const p = me.g.position; aim(HOME, 1, 0); const h = V(p.x, 1.6 * me.k / K, p.z).project(cam); aim(); return { kind: 'gorani', id: 'gorani', x: Math.min(72, Math.max(28, (h.x + 1) * 50)), y: Math.min(96, Math.max(22, (1 - h.y) * 50)) }; },
    // 그림을 점검하거나 찍을 때 쓰는 손잡이
    where: () => [...folk.values()].map(f => { const h = V(f.at.x, f.at.y + 0.6, f.at.z).project(cam); return { id: f.id, x: (h.x + 1) / 2, y: (1 - h.y) / 2, spot: [f.x, f.z], run: !!f.run, held: !!f.held }; }),
    seek(s) { step(s); draw(); }, go, cry(s = 1.5) { me.cry = t + s; }, tap, settle() { zoom = zoomTo; look.copy(lookTo); yaw = yawTo; draw(); }, turn(y) { yaw = yawTo = y; draw(); }, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    stop() {
      dead = true; cancelAnimationFrame(raf); watch.disconnect(); size.disconnect();
      canvas.removeEventListener('touchstart', onTouch); canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onCancel);
      scene.traverse(o => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) { m?.map?.dispose?.(); if (m?.type !== 'MeshStandardMaterial' || !m.vertexColors) m?.dispose?.(); } });
      renderer.dispose();
    },
  };
}
