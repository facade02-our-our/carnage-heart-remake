import type { ObstacleRect } from '../types.ts';

export function normAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function dist2D(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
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
