function normAngle(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function dist2D(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Deterministic smooth alien terrain elevation (meters above datum) at world (x, y).
 * Supports V4 large-scale undulating hills, volcanic ridges, and flat corporate plazas.
 */
function getTerrainHeight(arena, x, y) {
  const hills = arena.hills;
  if (!hills || hills.length === 0) return 6;
  let z = 6;
  for (let i = 0; i < hills.length; i++) {
    const h = hills[i];
    const nx = (x - h.x) / h.radiusX;
    const ny = (y - h.y) / h.radiusY;
    const d2 = nx * nx + ny * ny;
    if (d2 < 3.6) {
      z += h.height * Math.exp(-d2 * 1.35);
    }
  }
  return Math.max(0, Math.min(62, z));
}

function getTerrainNormal(arena, x, y) {
  const eps = 12;
  const hx1 = getTerrainHeight(arena, x - eps, y);
  const hx2 = getTerrainHeight(arena, x + eps, y);
  const hy1 = getTerrainHeight(arena, x, y - eps);
  const hy2 = getTerrainHeight(arena, x, y + eps);
  const dzdx = (hx2 - hx1) / (2 * eps);
  const dzdy = (hy2 - hy1) / (2 * eps);
  const len = Math.hypot(-dzdx, -dzdy, 1) || 1;
  return { nx: -dzdx / len, ny: -dzdy / len, nz: 1 / len };
}

/**
 * Check if world (x, y) lies inside an elliptical slow/soft terrain zone
 * (Cryo-Slush, Sulfur Ash, or Concrete Rubble).
 */
function getTerrainZoneAt(arena, x, y) {
  const zones = arena.terrainZones;
  if (!zones || zones.length === 0) return null;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const dx = (x - z.x) / z.radiusX;
    const dy = (y - z.y) / z.radiusY;
    if (dx * dx + dy * dy <= 1.0) return z;
  }
  return null;
}

/**
 * Compute chassis-specific movement speed multiplier from soft/muddy terrain.
 * Hover glides almost unimpeded (0.94), Heavy treads grip well (0.80),
 * Quad moderately slows (0.72), while Bipeds sink heavily (0.52-0.58) unless jumping!
 */
function getTerrainSpeedMult(arena, chassisId, x, y) {
  const zone = getTerrainZoneAt(arena, x, y);
  if (!zone) return 1.0;
  return CHASSIS_TERRAIN_SLOW_MULT[chassisId] ?? 0.65;
}

function getAimPitchDeg(x1, y1, z1, x2, y2, z2) {
  const horiz = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  return (Math.atan2(z2 - z1, horiz) * 180) / Math.PI;
}

/** Liang-Barsky line-segment vs AABB intersection test. */
function segmentIntersectsRect(x1, y1, x2, y2, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks = [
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

function hasLineOfSight(x1, y1, x2, y2, obstacles) {
  for (const ob of obstacles) {
    if (ob.kind === 'skybridge') continue; // Mechs can see/shoot underneath elevated skybridges!
    if (segmentIntersectsRect(x1, y1, x2, y2, ob)) return false;
  }
  return true;
}

/**
 * True 3D Line-of-Sight check across undulating terrain, 3D obstacles, tall towers & skybridges.
 */
function hasLineOfSight3D(arena, x1, y1, z1, x2, y2, z2) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  if (d < 4) return true;
  const steps = Math.max(10, Math.min(56, Math.ceil(d / 20)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const pz = z1 + (z2 - z1) * t;
    const groundZ = getTerrainHeight(arena, px, py);
    if (pz < groundZ + 1.5) return false;
    for (const ob of arena.obstacles) {
      if (px >= ob.x && px <= ob.x + ob.w && py >= ob.y && py <= ob.y + ob.h) {
        if (ob.kind === 'skybridge') {
          const deckLow = groundZ + (ob.underpassZ ?? 52);
          const deckHigh = groundZ + getObstacleHeight(ob);
          if (pz >= deckLow && pz <= deckHigh) return false;
        } else {
          const obTop = groundZ + getObstacleHeight(ob);
          if (pz < obTop) return false;
        }
      }
    }
  }
  return true;
}

/**
 * Check if a high-arc mortar shell at (x, y, z) collides with any tall pillar,
 * ice spire, cooling stack, corporate skyscraper, or overhead skybridge!
 */
function checkMortarObstacleCollision(arena, x, y, z) {
  const groundZ = getTerrainHeight(arena, x, y);
  for (let i = 0; i < arena.obstacles.length; i++) {
    const ob = arena.obstacles[i];
    if (x < ob.x - 4 || x > ob.x + ob.w + 4 || y < ob.y - 4 || y > ob.y + ob.h + 4) continue;
    if (ob.kind === 'skybridge') {
      const deckLow = groundZ + (ob.underpassZ ?? 52);
      const deckHigh = groundZ + getObstacleHeight(ob) + 12;
      if (z >= deckLow && z <= deckHigh) return ob;
    } else if (ob.tall || ob.blocksMortar || getObstacleHeight(ob) >= 95) {
      const obTop = groundZ + getObstacleHeight(ob);
      if (z <= obTop) return ob;
    }
  }
  return null;
}

/**
 * Predictive check for AI SCAN_TERRAIN(mortar_blocked): samples the parabolic
 * mortar arc from (x1,y1,z1) to (x2,y2,z2) to test if tall structures intercept it.
 */
function isMortarArcBlocked(arena, x1, y1, z1, x2, y2, z2) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  if (d < 40) return false;
  const apexBoost = Math.max(115, Math.min(180, 105 + d * 0.1));
  const samples = 18;
  for (let i = 2; i < samples; i++) {
    const frac = i / samples;
    const px = x1 + (x2 - x1) * frac;
    const py = y1 + (y2 - y1) * frac;
    const pz = z1 + (z2 - z1) * frac + Math.sin(frac * Math.PI) * apexBoost;
    if (checkMortarObstacleCollision(arena, px, py, pz)) return true;
  }
  return false;
}

function rayHitsWallOrObstacle(x, y, angle, maxDist, arenaW, arenaH, obstacles) {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    const px = x + Math.cos(angle) * d;
    const py = y + Math.sin(angle) * d;
    if (px < 18 || px > arenaW - 18 || py < 18 || py > arenaH - 18) return true;
    for (const ob of obstacles) {
      if (ob.kind === 'skybridge') continue; // Walkable underpass!
      if (px >= ob.x - 6 && px <= ob.x + ob.w + 6 && py >= ob.y - 6 && py <= ob.y + ob.h + 6) {
        return true;
      }
    }
  }
  return false;
}
