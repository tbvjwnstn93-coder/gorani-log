// 밭에 풀어놓은 라니가 설 자리. 밭 한가운데가 (0, 0)이고 x와 z로 잰다.
export const EDGE = 4.6, STAND = 4.1;            // 밭 끝, 설 수 있는 끝
const clamp = (v, m) => Math.min(m, Math.max(-m, v)), round = v => Math.round(v * 100) / 100;
// 따로 옮기지 않았을 때 서는 자리. 고라니가 달리는 길과 넘을 것, 표지판을 비켜 간다.
const FIRST = [[1.35, 3.8], [-3.6, 1.35], [-0.85, 3.95], [3.95, 2.05], [-3.75, 3.9]];

export const isOff = (x, z) => Math.abs(x) > EDGE || Math.abs(z) > EDGE;
export const edgeOf = (x, z) => [clamp(x, EDGE + 0.65), clamp(z, EDGE + 0.65)];

// 밭 안에 세우되, 넘을 것(hurdle: { x, z, w })에 파묻히거나 다른 라니와 겹치면 옆으로 비켜 준다.
export function standAt(x, z, hurdle, others = []) {
  x = clamp(x, STAND); z = clamp(z, STAND);
  for (let turn = 0; turn < 4; turn++) {
    for (const [ox, oz] of others) {
      let dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz);
      if (d >= 0.75) continue;
      if (d < 0.01) { dx = 0.7; dz = -0.7; d = 1; }
      x = clamp(ox + (dx / d) * 0.78, STAND); z = clamp(oz + (dz / d) * 0.78, STAND);
    }
    if (hurdle && Math.abs(x - hurdle.x) < hurdle.w + 0.35 && Math.abs(z - hurdle.z) < 1.2) z = hurdle.z + (z >= hurdle.z ? 1.25 : -1.25);
  }
  return [round(clamp(x, STAND)), round(clamp(z, STAND))];
}

// 라니마다 서는 자리: 옮겨 둔 자리가 있으면 거기, 없으면 비어 있는 처음 자리
export function spotsFor(ids, moved = {}) {
  const ok = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite), out = {}, taken = ids.filter(id => ok(moved?.[id])).map(id => moved[id]);
  ids.forEach((id, i) => {
    if (ok(moved?.[id])) { out[id] = [clamp(moved[id][0], STAND), clamp(moved[id][1], STAND)]; return; }
    const free = s => taken.every(([x, z]) => Math.hypot(x - s[0], z - s[1]) > 0.75), mine = FIRST[i % FIRST.length];
    out[id] = free(mine) ? mine : FIRST.find((s, k) => k >= ids.length && free(s)) ?? mine;
  });
  return out;
}

// 놀러 온 친구가 서는 자리. 가까이 있던 라니는 그동안만 비켜 선다. 옮겨 둔 자리(설정의 spots)는 바꾸지 않는다.
export const VISIT = [1, 3.8];
const GAP = 1.35, distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);
export function giveWay([x, z], [gx, gz], gap = GAP) {
  if (Math.hypot(x - gx, z - gz) >= gap) return [x, z];
  return [round(clamp(gx + (x >= gx ? gap : -gap), STAND)), z];   // 밭 앞 가장자리를 따라 옆으로
}

// 비켜 설 때와 손으로 옮길 때 모두 손님과 다른 라니의 자리를 피한다.
export function visitSpot(spot, hurdle, others) {
  const free = p => distance(p, VISIT) >= GAP && others.every(o => distance(p, o) >= 0.75)
    && (!hurdle || Math.abs(p[0] - hurdle.x) >= hurdle.w + 0.35 || Math.abs(p[1] - hurdle.z) >= 1.2);
  const next = standAt(...giveWay(spot, VISIT), hurdle, others);
  if (free(next)) return next;
  // 밀려서 다시 손님과 겹치면 처음 자리 다섯 곳 중 가장 가까운 빈자리로 간다.
  return FIRST.map(p => giveWay(p, VISIT)).filter(free).sort((a, b) => distance(a, spot) - distance(b, spot))[0] ?? next;
}

export function visitingSpots(spots, hurdle) {
  const out = { ...spots }, taken = Object.values(spots).filter(p => distance(p, VISIT) >= GAP);
  for (const [id, p] of Object.entries(spots)) {
    if (distance(p, VISIT) >= GAP) continue;
    out[id] = visitSpot(p, hurdle, taken);
    taken.push(out[id]);
  }
  return out;
}
