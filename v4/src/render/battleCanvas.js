function readPaletteColors()                {
  const cs = getComputedStyle(document.documentElement);
  const get = (name        , fb        ) => (cs.getPropertyValue(name) || '').trim() || fb;
  const isLight = document.documentElement.classList.contains('light');
  return {
    isLight,
    bg: get('--content', isLight ? '#f4f6f9' : '#0f1620'),
    gridLine: isLight ? 'rgba(15, 23, 42, 0.065)' : 'rgba(226, 232, 240, 0.06)',
    gridMajor: isLight ? 'rgba(15, 23, 42, 0.13)' : 'rgba(226, 232, 240, 0.13)',
    highCoverFill: get('--card', isLight ? '#cbd5e1' : '#1f2937'),
    highCoverStroke: get('--border', isLight ? '#64748b' : '#475569'),
    lowCoverFill: isLight ? 'rgba(245, 158, 11, 0.12)' : 'rgba(245, 158, 11, 0.11)',
    lowCoverStroke: get('--warning', '#f59e0b'),
    fg: get('--foreground', isLight ? '#0f172a' : '#e6edf6'),
    muted: get('--muted-foreground', isLight ? '#64748b' : '#94a3b8'),
    player: get('--chart-1', '#38bdf8'),
    enemy: get('--error', '#ef4444'),
    success: get('--success', '#22c55e'),
    warning: get('--warning', '#f59e0b'),
    plasma: get('--chart-4', '#06b6d4'),
    accent: get('--primary', '#38bdf8')
  };
}

/**
 * Low-overhead Canvas 2D renderer tailored for integrated-GPU Windows laptops.
 * Static arena floor, measurement grid, and cover obstacles are cached onto an
 * offscreen canvas and only redrawn on arena or theme change.
 */
class BattleCanvasRenderer {
                   canvas                   ;
                   ctx                          ;
                   bgCache                   ;
          cachedArenaKey = '';
          colors               ;
          lastArenaW = 800;
          lastArenaH = 500;
          lastMechs                                                    = [];

  constructor(canvas                   ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.bgCache = document.createElement('canvas');
    this.colors = readPaletteColors();
  }

         invalidateTheme()       {
    this.colors = readPaletteColors();
    this.cachedArenaKey = '';
  }

         pickMechAtClientPoint(clientX        , clientY        )                {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const wx = ((clientX - rect.left) / rect.width) * this.lastArenaW;
    const wy = ((clientY - rect.top) / rect.height) * this.lastArenaH;
    let bestId                = null;
    let bestD = 34;
    for (const m of this.lastMechs) {
      const d = Math.hypot(wx - m.x, wy - m.y);
      if (d <= Math.max(m.r + 12, 24) && d < bestD) {
        bestD = d;
        bestId = m.id;
      }
    }
    return bestId;
  }

          ensureBackgroundCache(arena          )       {
    const key = `${arena.id}:${arena.width}x${arena.height}:${this.colors.isLight ? 'L' : 'D'}:${this.colors.bg}`;
    if (this.cachedArenaKey === key) return;
    this.cachedArenaKey = key;

    this.bgCache.width = arena.width;
    this.bgCache.height = arena.height;
    const bctx = this.bgCache.getContext('2d') ;
    const c = this.colors;

    bctx.fillStyle = c.bg;
    bctx.fillRect(0, 0, arena.width, arena.height);

    // Tactical measurement grid (40m minor, 120m major)
    bctx.lineWidth = 1;
    for (let x = 40; x < arena.width; x += 40) {
      bctx.strokeStyle = x % 120 === 0 ? c.gridMajor : c.gridLine;
      bctx.beginPath();
      bctx.moveTo(x, 0);
      bctx.lineTo(x, arena.height);
      bctx.stroke();
    }
    for (let y = 40; y < arena.height; y += 40) {
      bctx.strokeStyle = y % 120 === 0 ? c.gridMajor : c.gridLine;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(arena.width, y);
      bctx.stroke();
    }

    // Topographic elevation contour bands (shows hills & valleys in 2D top-down view!)
    if (arena.hills && arena.hills.length > 0) {
      bctx.save();
      for (const h of arena.hills) {
        const isHill = h.height > 0;
        const levels = [0.92, 0.64, 0.36];
        levels.forEach((sc, idx) => {
          bctx.beginPath();
          bctx.ellipse(h.x, h.y, h.radiusX * sc, h.radiusY * sc, 0, 0, Math.PI * 2);
          bctx.fillStyle = isHill
            ? c.isLight
              ? `rgba(56, 189, 248, ${(0.04 + idx * 0.025).toFixed(3)})`
              : `rgba(125, 211, 252, ${(0.035 + idx * 0.025).toFixed(3)})`
            : c.isLight
              ? `rgba(15, 23, 42, ${(0.03 + idx * 0.015).toFixed(3)})`
              : `rgba(0, 0, 0, ${(0.12 + idx * 0.05).toFixed(3)})`;
          bctx.fill();
          bctx.strokeStyle = isHill
            ? c.isLight
              ? 'rgba(37, 99, 235, 0.16)'
              : 'rgba(125, 211, 252, 0.16)'
            : 'rgba(148, 163, 184, 0.12)';
          bctx.lineWidth = 1;
          bctx.setLineDash(isHill ? [] : [4, 4]);
          bctx.stroke();
        });
        bctx.setLineDash([]);
        bctx.font = '600 10px ui-monospace, Consolas, monospace';
        bctx.fillStyle = c.muted;
        bctx.globalAlpha = 0.72;
        bctx.textAlign = 'center';
        bctx.fillText(isHill ? `高地 +${h.height}m` : `低谷 ${h.height}m`, h.x, h.y + 3);
        bctx.globalAlpha = 1;
      }
      bctx.restore();
    }

    // V4 Slow / Soft Terrain Zones (Cryo-Slush, Sulfur Ash, Concrete Rubble)
    if (arena.terrainZones && arena.terrainZones.length > 0) {
      bctx.save();
      for (const z of arena.terrainZones) {
        const spec = TERRAIN_ZONE_SPECS[z.kind] || TERRAIN_ZONE_SPECS.rubble;
        bctx.beginPath();
        bctx.ellipse(z.x, z.y, z.radiusX, z.radiusY, 0, 0, Math.PI * 2);
        bctx.fillStyle =
          z.kind === 'slush'
            ? 'rgba(56, 189, 248, 0.22)'
            : z.kind === 'ash'
              ? 'rgba(245, 158, 11, 0.24)'
              : 'rgba(148, 163, 184, 0.22)';
        bctx.fill();
        bctx.strokeStyle = spec.colorHex;
        bctx.lineWidth = 2.5;
        bctx.setLineDash([10, 6]);
        bctx.stroke();
        bctx.setLineDash([]);
        bctx.font = '700 18px "Noto Sans TC", sans-serif';
        bctx.fillStyle = spec.colorHex;
        bctx.textAlign = 'center';
        bctx.fillText(`⚠ ${z.label || spec.name} (減速)`, z.x, z.y + 6);
      }
      bctx.restore();
    }

    // Outer frame
    bctx.strokeStyle = c.highCoverStroke;
    bctx.lineWidth = 6;
    bctx.strokeRect(4, 4, arena.width - 8, arena.height - 8);

    // V4 Typed Obstacles (Ice Spires, Silos, Cooling Stacks, Skyscrapers, Skybridges, Barriers)
    const kindLabels = {
      ice_spire: '冰柱(擋迫砲)',
      silo: '儲槽塔(擋迫砲)',
      cooling_stack: '冷卻塔(擋迫砲)',
      building: '企業大樓(擋迫砲)',
      skyscraper: '摩天大樓(擋迫砲)',
      hq_core: '總部量子塔',
      pylon: '防空塔(擋迫砲)',
      skybridge: '高架空橋(可通行/擋迫砲)',
      container: '貨櫃',
      bunker: '裝甲碉堡',
      barrier: '矮牆(可跳)'
    };
    for (const ob of arena.obstacles) {
      const cx = ob.x + ob.w * 0.5;
      const cy = ob.y + ob.h * 0.5;
      const kind = ob.kind || (ob.low ? 'barrier' : 'rock');
      bctx.save();
      if (kind === 'skybridge') {
        bctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
        bctx.strokeStyle = '#fbbf24';
        bctx.lineWidth = 3;
        bctx.setLineDash([8, 5]);
        bctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        bctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
        bctx.setLineDash([]);
      } else if (kind === 'ice_spire' || kind === 'silo' || kind === 'cooling_stack' || kind === 'hq_core' || kind === 'pylon') {
        bctx.beginPath();
        bctx.ellipse(cx, cy, ob.w * 0.5, ob.h * 0.5, 0, 0, Math.PI * 2);
        bctx.fillStyle = kind === 'ice_spire' ? 'rgba(56, 189, 248, 0.42)' : kind === 'cooling_stack' ? 'rgba(234, 88, 12, 0.36)' : 'rgba(99, 102, 241, 0.38)';
        bctx.strokeStyle = kind === 'ice_spire' ? '#7dd3fc' : kind === 'cooling_stack' ? '#fb923c' : '#38bdf8';
        bctx.lineWidth = 3;
        bctx.fill();
        bctx.stroke();
      } else {
        bctx.fillStyle = ob.low ? c.lowCoverFill : ob.tall ? 'rgba(30, 58, 95, 0.85)' : c.highCoverFill;
        bctx.strokeStyle = ob.low ? c.lowCoverStroke : ob.tall ? '#38bdf8' : c.highCoverStroke;
        bctx.lineWidth = ob.tall ? 3.5 : 2.2;
        if (ob.low) bctx.setLineDash([6, 4]);
        bctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        bctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
        bctx.setLineDash([]);
      }
      bctx.font = '700 15px "Noto Sans TC", sans-serif';
      bctx.fillStyle = ob.tall || kind === 'skybridge' ? '#fde68a' : c.text || '#e2e8f0';
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillText(kindLabels[kind] || '岩體', cx, cy);
      bctx.restore();
    }
  }

         render(state             , overlays                )       {
    const arena = state.arena;
    this.lastArenaW = arena.width;
    this.lastArenaH = arena.height;
    this.lastMechs = state.mechs
      .filter((m) => m.alive)
      .map((m) => ({ id: m.id, x: m.x, y: m.y, r: CHASSIS_CATALOG[m.chassisId].radius }));
    this.ensureBackgroundCache(arena);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const displayW = Math.max(320, Math.floor(rect.width || arena.width));
    const displayH = Math.round((displayW * arena.height) / arena.width);
    const targetW = Math.round(displayW * dpr);
    const targetH = Math.round(displayH * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    const c = this.colors;

    ctx.save();
    ctx.scale(targetW / arena.width, targetH / arena.height);

    // 1. Blit cached static arena background in one draw call
    ctx.drawImage(this.bgCache, 0, 0);

    // 2. Sensor overlays & selected chip preview for focused player mech
    const focusedMech =
      state.mechs.find((m) => m.id === overlays.focusedMechId && m.alive) ||
      state.mechs.find((m) => m.team === 'player' && m.alive) ||
      null;

    if (focusedMech && overlays.showRadar) {
      this.drawSensorOverlays(ctx, focusedMech, overlays);
    }

    // 3. Aim vectors & target lock indicator
    if (overlays.showVectors) {
      for (const m of state.mechs) {
        if (!m.alive) continue;
        ctx.save();
        ctx.strokeStyle = m.team === 'player' ? c.player : c.enemy;
        ctx.globalAlpha = 0.28;
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + Math.cos(m.angle) * 145, m.y + Math.sin(m.angle) * 145);
        ctx.stroke();
        ctx.restore();
      }

      if (focusedMech) {
        const { enemy, dist } = selectTargetForMech(focusedMech, state.mechs);
        if (enemy) {
          ctx.save();
          ctx.strokeStyle = c.muted;
          ctx.globalAlpha = 0.3;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(focusedMech.x, focusedMech.y);
          ctx.lineTo(enemy.x, enemy.y);
          ctx.stroke();
          // Target reticle on locked enemy
          const r = CHASSIS_CATALOG[enemy.chassisId].radius + 7;
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = c.warning;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = '600 12px ui-monospace, Consolas, monospace';
          ctx.fillStyle = c.muted;
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(dist)}m`, (focusedMech.x + enemy.x) / 2, (focusedMech.y + enemy.y) / 2 - 5);
          ctx.restore();
        }
      }
    }

    // 4. Projectiles (including EMP & high-arc Mortar with target zone reticle)
    for (const p of state.projectiles) {
      if (p.kind === 'mortar') {
        if (p.targetX !== undefined && p.targetY !== undefined) {
          ctx.save();
          ctx.strokeStyle = c.warning;
          ctx.globalAlpha = 0.5;
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.targetX, p.targetY, p.blastRadius ?? 60, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (p.trail && p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = c.warning;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.stroke();
          ctx.restore();
        }
        const frac = p.maxLife ? Math.max(0, Math.min(1, 1 - p.life / p.maxLife)) : 0.5;
        const arcScale = 1 + Math.sin(frac * Math.PI) * 0.9;
        ctx.save();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5 * arcScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'emp') {
        if (p.trail && p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = '#a855f7';
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f3e8ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'missile') {
        if (p.trail && p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = p.team === 'player' ? c.warning : c.enemy;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = c.warning;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -3.5);
        ctx.lineTo(-5, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'plasma') {
        ctx.save();
        ctx.fillStyle = c.plasma;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = c.fg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'shotgun') {
        ctx.save();
        ctx.fillStyle = p.team === 'player' ? c.warning : c.enemy;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = p.team === 'player' ? c.player : c.warning;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(p.angle) * 11, p.y - Math.sin(p.angle) * 11);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4b. Sniper Laser Beams, Beam Blade Slashes & Shockwave Rings
    const colorByKey = (k        ) => {
      if (k === 'player') return c.player;
      if (k === 'enemy') return c.enemy;
      if (k === 'plasma') return c.plasma;
      if (k === 'laser') return '#2dd4bf';
      if (k === 'blade') return '#34d399';
      if (k === 'emp') return '#a855f7';
      if (k === 'smoke') return c.isLight ? 'rgba(71,85,105,0.45)' : 'rgba(148,163,184,0.38)';
      if (k === 'accent') return c.accent;
      if (k === 'muted') return c.muted;
      return c.warning;
    };

    for (const sw of state.shockwaves) {
      const u = 1 - sw.life / sw.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u) * 0.72;
      ctx.strokeStyle = colorByKey(sw.colorKey);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(4, sw.maxRadius * u), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const b of state.beams) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = colorByKey(b.colorKey);
      ctx.lineWidth = b.width * 2.2;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, b.width * 0.55);
      ctx.stroke();
      ctx.restore();
    }

    for (const sl of state.slashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = colorByKey(sl.colorKey);
      ctx.lineWidth = 6 * alpha + 2;
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, sl.radius * 0.82, sl.angle - sl.arc * 0.5, sl.angle + sl.arc * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Mechs (destroyed markers first, then ground mechs, then airborne jumpers on top)
    for (const m of state.mechs) {
      if (!m.alive) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = c.muted;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.x - 10, m.y - 10);
        ctx.lineTo(m.x + 10, m.y + 10);
        ctx.moveTo(m.x + 10, m.y - 10);
        ctx.lineTo(m.x - 10, m.y + 10);
        ctx.stroke();
        ctx.restore();
      }
    }
    for (const m of state.mechs) {
      if (m.alive && m.jumpTimer <= 0) this.drawMech(ctx, m, focusedMech?.id === m.id);
    }
    for (const m of state.mechs) {
      if (m.alive && m.jumpTimer > 0) this.drawMech(ctx, m, focusedMech?.id === m.id);
    }

    // 6. Particles & Damage Popups
    for (const pt of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = colorByKey(pt.colorKey);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.font = '700 12px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = colorByKey(pop.colorKey);
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

          drawSensorOverlays(ctx                          , mech                  , overlays                )       {
    const c = this.colors;
    const drawCone = (dir        , fov        , range        , isHit         , isPreview         ) => {
      const offsets                         = { front: 0, right: Math.PI / 2, rear: Math.PI, left: -Math.PI / 2, all: 0 };
      const base = mech.angle + (offsets[dir] ?? 0);
      const half = dir === 'all' ? Math.PI : ((fov * Math.PI) / 180) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mech.x, mech.y);
      ctx.arc(mech.x, mech.y, range, base - half, base + half);
      ctx.closePath();
      ctx.fillStyle = isHit
        ? 'rgba(34, 197, 94, 0.14)'
        : isPreview
          ? 'rgba(56, 189, 248, 0.12)'
          : 'rgba(56, 189, 248, 0.08)';
      ctx.fill();
      ctx.strokeStyle = isHit ? c.success : c.player;
      ctx.globalAlpha = isPreview ? 0.78 : 0.45;
      ctx.setLineDash(isPreview ? [5, 4] : []);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    const sel = overlays.selectedCell;
    if (sel) {
      const p = sel.params || {};
      if (sel.type === 'SCAN_CONE') {
        drawCone(String(p.dir || 'front'), Number(p.fov) || 60, Number(p.range) || 280, false, true);
      } else if (sel.type === 'SCAN_DIST' || sel.type === 'SCAN_ALLY') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mech.x, mech.y, Number(p.dist) || 150, 0, Math.PI * 2);
        ctx.strokeStyle = sel.type === 'SCAN_ALLY' ? c.success : c.player;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      } else if (sel.type === 'SCAN_WALL') {
        const offsets                         = { front: 0, right: Math.PI / 2, rear: Math.PI, left: -Math.PI / 2 };
        const ang = mech.angle + (offsets[String(p.dir || 'front')] ?? 0);
        const range = Number(p.range) || 68;
        ctx.save();
        ctx.strokeStyle = c.warning;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 3]);
        for (const dA of [-0.35, 0, 0.35]) {
          const r = dA === 0 ? range : range * 0.88;
          ctx.beginPath();
          ctx.moveTo(mech.x, mech.y);
          ctx.lineTo(mech.x + Math.cos(ang + dA) * r, mech.y + Math.sin(ang + dA) * r);
          ctx.stroke();
        }
        ctx.restore();
      } else if (sel.type === 'SCAN_THREAT' && overlays.showThreat) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mech.x, mech.y, Number(p.range) || 135, 0, Math.PI * 2);
        ctx.strokeStyle = c.warning;
        ctx.globalAlpha = 0.65;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const sens of mech.lastActiveSensors) {
      if (sens.kind === 'cone') {
        drawCone(sens.dir, sens.fov, sens.range, sens.hit, false);
      } else if (sens.kind === 'wall') {
        ctx.save();
        ctx.strokeStyle = sens.hit ? c.enemy : c.muted;
        ctx.globalAlpha = sens.hit ? 0.85 : 0.35;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mech.x, mech.y);
        ctx.lineTo(mech.x + Math.cos(sens.angle) * sens.range, mech.y + Math.sin(sens.angle) * sens.range);
        ctx.stroke();
        ctx.restore();
      } else if (sens.kind === 'threat' && overlays.showThreat) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mech.x, mech.y, sens.range, 0, Math.PI * 2);
        ctx.strokeStyle = sens.hit ? c.enemy : c.warning;
        ctx.globalAlpha = sens.hit ? 0.72 : 0.22;
        ctx.lineWidth = sens.hit ? 2 : 1;
        ctx.stroke();
        ctx.restore();
      } else if (sens.kind === 'ally') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mech.x, mech.y, sens.range, 0, Math.PI * 2);
        ctx.strokeStyle = sens.hit ? c.success : c.muted;
        ctx.globalAlpha = sens.hit ? 0.45 : 0.16;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

          drawMech(ctx                          , m                  , isFocused         )       {
    const c = this.colors;
    const ch = CHASSIS_CATALOG[m.chassisId];
    const r = ch.radius;
    const mainColor = m.team === 'player' ? c.player : c.enemy;
    const isAirborne = m.jumpTimer > 0;
    const jumpScale = isAirborne ? 1.24 : 1.0;

    // Focus ring
    if (isFocused) {
      ctx.save();
      ctx.strokeStyle = c.warning;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Cool Vent cyan aura
    if (m.intent.coolVent && !m.overheated) {
      ctx.save();
      ctx.strokeStyle = c.plasma;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(m.x, m.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Aegis Shield aura
    if (m.shieldActive && m.shield > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = c.plasma;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Active ECM Jammer pulse ring
    if (m.ecmTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#a855f7';
      ctx.globalAlpha = 0.55;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(m.x, m.y);

    // Shadow (projected further down when airborne)
    ctx.fillStyle = c.isLight ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.arc(isAirborne ? 7 : 2, isAirborne ? 10 : 3, r + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(jumpScale, jumpScale);
    ctx.rotate(m.angle);

    ctx.fillStyle = m.hitFlashTimer > 0 ? '#ffffff' : mainColor;
    ctx.strokeStyle = c.fg;
    ctx.lineWidth = 1.5;

    if (m.chassisId === 'light') {
      // Swept-wing light bipedal
      ctx.beginPath();
      ctx.moveTo(r + 3, 0);
      ctx.lineTo(-r * 0.7, -r * 0.95);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.7, r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (m.chassisId === 'hover') {
      // Sleek diamond hovercraft with side thruster pods
      ctx.beginPath();
      ctx.moveTo(r + 3, 0);
      ctx.lineTo(0, -r * 0.95);
      ctx.lineTo(-r, -r * 0.45);
      ctx.lineTo(-r * 0.75, 0);
      ctx.lineTo(-r, r * 0.45);
      ctx.lineTo(0, r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (m.chassisId === 'quad') {
      // Spider-legged 4-pod stable chassis
      ctx.strokeStyle = c.fg;
      ctx.lineWidth = 2.6;
      for (const ang of [0.65, 2.45, -0.65, -2.45]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * (r + 3), Math.sin(ang) * (r + 3));
        ctx.stroke();
      }
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (m.chassisId === 'heavy') {
      // Heavy treaded tank-hull
      ctx.fillStyle = c.highCoverStroke;
      ctx.fillRect(-r * 0.95, -r * 0.95, r * 1.9, r * 0.4);
      ctx.fillRect(-r * 0.95, r * 0.55, r * 1.9, r * 0.4);
      ctx.fillStyle = m.hitFlashTimer > 0 ? '#ffffff' : mainColor;
      ctx.beginPath();
      ctx.rect(-r * 0.85, -r * 0.65, r * 1.7, r * 1.3);
      ctx.fill();
      ctx.stroke();
    } else {
      // Balanced hexagonal bipedal
      ctx.beginPath();
      ctx.moveTo(r + 1, -r * 0.36);
      ctx.lineTo(r + 1, r * 0.36);
      ctx.lineTo(0, r * 0.95);
      ctx.lineTo(-r * 0.85, r * 0.65);
      ctx.lineTo(-r * 0.85, -r * 0.65);
      ctx.lineTo(0, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Main barrel & visor core
    ctx.fillStyle = m.primaryWeapon === 'blade' ? '#34d399' : m.primaryWeapon === 'laser' ? '#2dd4bf' : c.fg;
    ctx.fillRect(r * 0.25, -2.5, m.primaryWeapon === 'laser' ? r * 1.25 : r * 0.88, 5);
    ctx.fillStyle = m.overheated ? c.warning : c.bg;
    ctx.beginPath();
    ctx.arc(r * 0.12, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Overhead mini HP + Shield + Heat bars & name
    const bw = 42;
    const bx = m.x - bw / 2;
    const by = m.y - r - 17;
    ctx.fillStyle = c.isLight ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = m.team === 'player' ? c.success : c.enemy;
    ctx.fillRect(bx, by, bw * Math.max(0, m.hp / m.maxHp), 5);
    let nextY = by + 6;
    if (m.shieldMax > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(bx, nextY, bw, 2.5);
      ctx.fillStyle = c.plasma;
      ctx.fillRect(bx, nextY, bw * Math.max(0, m.shield / m.shieldMax), 2.5);
      nextY += 3;
    }
    ctx.fillStyle = m.overheated ? c.enemy : c.warning;
    ctx.fillRect(bx, nextY, bw * Math.min(1, m.heat / 100), 2.5);

    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = c.fg;
    ctx.textAlign = 'center';
    const tag = isAirborne ? ' ▲' : m.ecmTimer > 0 ? ' 📡' : m.empDebuffTimer > 0 ? ' ⚡' : '';
    ctx.fillText(`${m.name}${tag}`, m.x, by - 4);
  }
}
