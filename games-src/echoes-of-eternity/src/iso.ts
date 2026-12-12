/** Isometric helpers. World units: 80 per tile edge. Screen: tile 160x80 (v0.4 projection). */
export const TILE = 80;
export const isoX = (x: number, y: number) => x - y;
export const isoY = (x: number, y: number) => (x + y) / 2;

export type Dir = 'NE' | 'NW' | 'SW' | 'SE';

/** Angle in screen space (degrees, 0 = right, 90 = down) of a world-space vector. */
export function screenAngleDeg(vx: number, vy: number) {
  const sx = vx - vy;
  const sy = (vx + vy) / 2;
  let a = (Math.atan2(sy, sx) * 180) / Math.PI;
  if (a < 0) a += 360;
  return a;
}

const SECTORS: Dir[] = ['SE', 'SW', 'NW', 'NE']; // 0-90, 90-180, 180-270, 270-360
const CENTER: Record<Dir, number> = { SE: 45, SW: 135, NW: 225, NE: 315 };

/** Quantise a world vector to one of four screen diagonals, keeping the current one unless clearly past the boundary. */
export function pickDiagonal(vx: number, vy: number, current: Dir, hysteresis = 12): Dir {
  if (vx === 0 && vy === 0) return current;
  const a = screenAngleDeg(vx, vy);
  let diff = Math.abs(a - CENTER[current]);
  if (diff > 180) diff = 360 - diff;
  if (diff <= 45 + hysteresis) return current;
  return SECTORS[Math.floor(a / 90) % 4];
}

export const angleTo = (ax: number, ay: number, bx: number, by: number) => Math.atan2(by - ay, bx - ax);
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
export function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}
/** Distance from point to segment. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Small deterministic RNG (mulberry32) so a map table offer stays the same until you go out. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
