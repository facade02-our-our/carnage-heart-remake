import type { ArenaDef, ObstacleRect } from '../types.ts';

export function normAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function dist2D(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Deterministic smooth alien terrain elevation (meters above datum) at world (x, y).
 * Uses compact Gaussian/bell hill & crater summation — O(hills) per query (< 0.001ms).
 */
export function getTerrainHeight(arena: ArenaDef, x: number, y: number): number {
  const hills = arena.hills;
  if (!hills || hills.length === 0) return 0;
  let z = 6; // Base datum so shallow valleys stay >= 0
  for (let i = 0; i < hills.length; i++) {
    const h = hills[i];
    const nx = (x - h.x) / h.radiusX;
    const ny = (y - h.y) / h.radiusY;
    const d2 = nx * nx + ny * ny;
    if (d2 < 3.6) {
      z += h.height * Math.exp(-d2 * 1.35);
    }
  }
  return Math.max(0, Math.min(40, z));
}

export function getTerrainNormal(
  arena: ArenaDef,
  x: number,
  y: number
): { nx: number; ny: number; nz: number } {
  const eps = 8;
  const hx1 = getTerrainHeight(arena, x - eps, y);
  const hx2 = getTerrainHeight(arena, x + eps, y);
  const hy1 = getTerrainHeight(arena, x, y - eps);
  const hy2 = getTerrainHeight(arena, x, y + eps);
  const dzdx = (hx2 - hx1) / (2 * eps);
  const dzdy = (hy2 - hy1) / (2 * eps);
  const len = Math.hypot(-dzdx, -dzdy, 1) || 1;
  return { nx: -dzdx / len, ny: -dzdy / len, nz: 1 / len };
}

export function getAimPitchDeg(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): number {
  const horiz = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  return (Math.atan2(z2 - z1, horiz) * 180) / Math.PI;
}

/** Liang-Barsky line-segment vs AABB intersection test. */
export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: ObstacleRect
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, x1 - r.x],
    [dx, r.x + r.w - x1],
    [-dy, y1 - r.y],
    [dy, r.y + r.h - y1]
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: ObstacleRect[]
): boolean {
  for (const ob of obstacles) {
    if (segmentIntersectsRect(x1, y1, x2, y2, ob)) return false;
  }
  return true;
}

/**
 * True 3D Line-of-Sight check across undulating alien terrain AND 3D rock heights.
 * High-ground mechs can cleanly shoot over low rock mounds, while intervening hill crests block flat fire!
 */
export function hasLineOfSight3D(
  arena: ArenaDef,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): boolean {
  const d = Math.hypot(x2 - x1, y2 - y1);
  if (d < 4) return true;
  const steps = Math.max(8, Math.min(36, Math.ceil(d / 14)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const pz = z1 + (z2 - z1) * t;
    const groundZ = getTerrainHeight(arena, px, py);
    if (pz < groundZ + 1.5) return false;
    for (const ob of arena.obstacles) {
      if (px >= ob.x && px <= ob.x + ob.w && py >= ob.y && py <= ob.y + ob.h) {
        const rockTop = groundZ + (ob.low ? 16 : 46);
        if (pz < rockTop) return false;
      }
    }
  }
  return true;
}

export function rayHitsWallOrObstacle(
  x: number,
  y: number,
  angle: number,
  maxDist: number,
  arenaW: number,
  arenaH: number,
  obstacles: ObstacleRect[]
): boolean {
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    const px = x + Math.cos(angle) * d;
    const py = y + Math.sin(angle) * d;
    if (px < 12 || px > arenaW - 12 || py < 12 || py > arenaH - 12) return true;
    for (const ob of obstacles) {
      if (px >= ob.x - 4 && px <= ob.x + ob.w + 4 && py >= ob.y - 4 && py <= ob.y + ob.h + 4) {
        return true;
      }
    }
  }
  return false;
}
