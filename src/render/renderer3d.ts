import { CHASSIS_CATALOG } from '../core/battle/chassis.ts';
import { selectTargetForMech } from '../core/chips/vm.ts';
import type { BattleState, MechRuntimeState } from '../core/types.ts';
import type { RenderOverlays } from './battleCanvas.ts';

export type CameraMode3D = 'tactical' | 'follow' | 'cinematic';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedPt {
  sx: number;
  sy: number;
  depth: number;
  visible: boolean;
}

interface DrawItem {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

interface Theme3DPalette {
  skyTop: string;
  skyBottom: string;
  floorBase: string;
  floorEdge: string;
  gridMinor: string;
  gridMajor: string;
  highWallBase: [number, number, number];
  lowWallBase: [number, number, number];
  playerBase: [number, number, number];
  enemyBase: [number, number, number];
  metalDark: [number, number, number];
  fg: string;
  muted: string;
  playerHex: string;
  enemyHex: string;
  successHex: string;
  warningHex: string;
  plasmaHex: string;
  accentHex: string;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function shadeRgb(rgb: [number, number, number], factor: number, alpha = 1): string {
  const r = clampByte(rgb[0] * factor);
  const g = clampByte(rgb[1] * factor);
  const b = clampByte(rgb[2] * factor);
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

function readTheme3DPalette(): Theme3DPalette {
  const theme = document.documentElement.dataset.theme || 'dark';
  const isLight = theme === 'light' || document.documentElement.classList.contains('light');
  const isRetro = theme === 'retro';

  if (isRetro) {
    return {
      skyTop: '#030c06',
      skyBottom: '#071b0e',
      floorBase: '#071c10',
      floorEdge: '#15803d',
      gridMinor: 'rgba(34, 197, 94, 0.14)',
      gridMajor: 'rgba(74, 222, 128, 0.28)',
      highWallBase: [30, 88, 52],
      lowWallBase: [160, 150, 36],
      playerBase: [56, 232, 130],
      enemyBase: [248, 113, 113],
      metalDark: [20, 48, 32],
      fg: '#bbf7d0',
      muted: '#4ade80',
      playerHex: '#4ade80',
      enemyHex: '#f87171',
      successHex: '#22c55e',
      warningHex: '#facc15',
      plasmaHex: '#2dd4bf',
      accentHex: '#4ade80'
    };
  }

  if (isLight) {
    return {
      skyTop: '#dbe4f0',
      skyBottom: '#eef3f9',
      floorBase: '#e4ebf4',
      floorEdge: '#64748b',
      gridMinor: 'rgba(30, 41, 59, 0.08)',
      gridMajor: 'rgba(30, 41, 59, 0.16)',
      highWallBase: [130, 148, 170],
      lowWallBase: [224, 158, 42],
      playerBase: [37, 118, 225],
      enemyBase: [220, 62, 62],
      metalDark: [72, 85, 104],
      fg: '#0f172a',
      muted: '#475569',
      playerHex: '#2563eb',
      enemyHex: '#dc2626',
      successHex: '#16a34a',
      warningHex: '#d97706',
      plasmaHex: '#0891b2',
      accentHex: '#2563eb'
    };
  }

  // Default modern tactical dark
  return {
    skyTop: '#070b12',
    skyBottom: '#111b2a',
    floorBase: '#121b28',
    floorEdge: '#3b4e68',
    gridMinor: 'rgba(148, 163, 184, 0.085)',
    gridMajor: 'rgba(148, 163, 184, 0.18)',
    highWallBase: [68, 86, 110],
    lowWallBase: [215, 146, 36],
    playerBase: [56, 182, 245],
    enemyBase: [236, 76, 76],
    metalDark: [44, 56, 74],
    fg: '#e6edf6',
    muted: '#94a3b8',
    playerHex: '#38bdf8',
    enemyHex: '#ef4444',
    successHex: '#22c55e',
    warningHex: '#f59e0b',
    plasmaHex: '#06b6d4',
    accentHex: '#38bdf8'
  };
}

// Normalized directional sunlight vector (top-front-left)
const LIGHT_DIR: Vec3 = (() => {
  const x = -0.42;
  const y = -0.52;
  const z = 0.74;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
})();

/**
 * Zero-dependency 3D Low-Poly Perspective Renderer on HTML5 Canvas 2D.
 * Renders articulated 3D OKE mechs (all 5 chassis), extruded high/low cover,
 * true Z-axis jumping arcs, 3D curving missiles, directional Lambertian lighting,
 * screen-shake impact polish, and interactive drag-orbit / follow camera modes
 * at 60 FPS on integrated-GPU Windows PCs with zero WebGL driver overhead.
 */
export class BattleRenderer3D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private palette: Theme3DPalette;

  // Interactive camera parameters (world Z is up, X/Y match 2D arena plane)
  private mode: CameraMode3D = 'tactical';
  private yaw = 0; // Radians around Z (0 = viewing from south looking north)
  private pitch = 0.74; // Radians elevation above ground
  private distance = 670;
  private targetX = 400;
  private targetY = 250;
  private targetZ = 10;

  // Impact polish state
  private shakeAmp = 0;
  private lastKnownAlive = -1;
  private lastKnownProjCount = 0;

  // Mouse orbit interaction
  private dragging = false;
  private dragX = 0;
  private dragY = 0;

  // Per-frame camera basis vectors
  private camPos: Vec3 = { x: 400, y: 700, z: 450 };
  private rightVec: Vec3 = { x: 1, y: 0, z: 0 };
  private upVec: Vec3 = { x: 0, y: 0, z: 1 };
  private fwdVec: Vec3 = { x: 0, y: -1, z: 0 };
  private focalLen = 680;
  private halfW = 400;
  private halfH = 250;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.palette = readTheme3DPalette();
    this.attachCameraControls();
  }

  public setCameraMode(mode: CameraMode3D): void {
    this.mode = mode;
    if (mode === 'tactical') {
      this.yaw = 0;
      this.pitch = 0.74;
      this.distance = 670;
    } else if (mode === 'cinematic') {
      this.yaw = -0.32;
      this.pitch = 0.42;
      this.distance = 520;
    } else if (mode === 'follow') {
      this.pitch = 0.48;
      this.distance = 360;
    }
  }

  public getCameraMode(): CameraMode3D {
    return this.mode;
  }

  public resetCamera(): void {
    this.setCameraMode(this.mode);
  }

  public invalidateTheme(): void {
    this.palette = readTheme3DPalette();
  }

  private attachCameraControls(): void {
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
    };
    const onMove = (e: MouseEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragX;
      const dy = e.clientY - this.dragY;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.yaw += dx * 0.008;
      this.pitch = Math.max(0.24, Math.min(1.42, this.pitch + dy * 0.007));
    };
    const onUp = () => {
      this.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.distance = Math.max(240, Math.min(1080, this.distance + e.deltaY * 0.55));
    };
    this.canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    this.canvas.addEventListener('wheel', onWheel, { passive: false });
  }

  private updateCamera(state: BattleState, focused: MechRuntimeState | null): void {
    const cx = state.arena.width * 0.5;
    const cy = state.arena.height * 0.5;

    if (this.mode === 'follow' && focused && focused.alive) {
      // Smoothly track focused mech and gently follow behind its heading if not dragging
      this.targetX += (focused.x - this.targetX) * 0.16;
      this.targetY += (focused.y - this.targetY) * 0.16;
      this.targetZ = 18;
      if (!this.dragging) {
        const desiredYaw = focused.angle - Math.PI / 2;
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * 0.05;
      }
    } else {
      this.targetX += (cx - this.targetX) * 0.14;
      this.targetY += (cy - this.targetY) * 0.14;
      this.targetZ = 10;
    }

    // Screen shake decay on explosions / plasma impacts
    const aliveNow = state.mechs.filter((m) => m.alive).length;
    if (this.lastKnownAlive >= 0 && aliveNow < this.lastKnownAlive) {
      this.shakeAmp = Math.min(12, this.shakeAmp + 9);
    } else if (state.projectiles.length < this.lastKnownProjCount) {
      this.shakeAmp = Math.min(5, this.shakeAmp + 1.4);
    }
    this.lastKnownAlive = aliveNow;
    this.lastKnownProjCount = state.projectiles.length;
    this.shakeAmp *= 0.84;
    if (this.shakeAmp < 0.15) this.shakeAmp = 0;

    const shakeX = this.shakeAmp > 0 ? (Math.sin(state.time * 73) * this.shakeAmp) : 0;
    const shakeY = this.shakeAmp > 0 ? (Math.cos(state.time * 61) * this.shakeAmp) : 0;

    // Spherical camera placement around target (Z-up)
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    const camOffsetX = Math.sin(this.yaw) * cosP * this.distance;
    const camOffsetY = Math.cos(this.yaw) * cosP * this.distance;
    const camOffsetZ = sinP * this.distance;

    this.camPos = {
      x: this.targetX + camOffsetX + shakeX,
      y: this.targetY + camOffsetY + shakeY,
      z: this.targetZ + camOffsetZ
    };

    // Orthonormal camera basis (forward, right, up)
    const fx = this.targetX - this.camPos.x;
    const fy = this.targetY - this.camPos.y;
    const fz = this.targetZ - this.camPos.z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    this.fwdVec = { x: fx / fl, y: fy / fl, z: fz / fl };

    // Right = normalize(fwd x worldUp(0,0,1)) = (fy, -fx, 0)
    const rx = this.fwdVec.y;
    const ry = -this.fwdVec.x;
    const rl = Math.hypot(rx, ry) || 1;
    this.rightVec = { x: rx / rl, y: ry / rl, z: 0 };

    // Up = right x fwd
    this.upVec = {
      x: this.rightVec.y * this.fwdVec.z - this.rightVec.z * this.fwdVec.y,
      y: this.rightVec.z * this.fwdVec.x - this.rightVec.x * this.fwdVec.z,
      z: this.rightVec.x * this.fwdVec.y - this.rightVec.y * this.fwdVec.x
    };
  }

  private project(x: number, y: number, z: number): ProjectedPt {
    const dx = x - this.camPos.x;
    const dy = y - this.camPos.y;
    const dz = z - this.camPos.z;

    const depth = dx * this.fwdVec.x + dy * this.fwdVec.y + dz * this.fwdVec.z;
    if (depth <= 18) return { sx: 0, sy: 0, depth, visible: false };

    const camX = dx * this.rightVec.x + dy * this.rightVec.y + dz * this.rightVec.z;
    const camY = dx * this.upVec.x + dy * this.upVec.y + dz * this.upVec.z;

    const scale = this.focalLen / depth;
    return {
      sx: this.halfW + camX * scale,
      sy: this.halfH - camY * scale,
      depth,
      visible: true
    };
  }

  /** Helper: pushes a 3D oriented box (prism) into the Z-sorted draw list with directional lighting. */
  private pushBox(
    queue: DrawItem[],
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    yawAngle: number,
    rgb: [number, number, number],
    edgeAlpha = 0.28
  ): void {
    const cosA = Math.cos(yawAngle);
    const sinA = Math.sin(yawAngle);

    // 8 local corners -> world space
    const local: [number, number, number][] = [
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [hx, hy, -hz],
      [-hx, hy, -hz],
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [hx, hy, hz],
      [-hx, hy, hz]
    ];

    const world: Vec3[] = local.map(([lx, ly, lz]) => ({
      x: cx + lx * cosA - ly * sinA,
      y: cy + lx * sinA + ly * cosA,
      z: cz + lz
    }));
    const proj = world.map((v) => this.project(v.x, v.y, v.z));
    if (proj.some((p) => !p.visible)) return;

    // 6 faces with outward normals in local space
    const faces: { idx: [number, number, number, number]; n: [number, number, number] }[] = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1] }, // Top
      { idx: [0, 3, 2, 1], n: [0, 0, -1] }, // Bottom
      { idx: [1, 2, 6, 5], n: [1, 0, 0] }, // Front (+X)
      { idx: [0, 4, 7, 3], n: [-1, 0, 0] }, // Back (-X)
      { idx: [2, 3, 7, 6], n: [0, 1, 0] }, // Right (+Y)
      { idx: [0, 1, 5, 4], n: [0, -1, 0] } // Left (-Y)
    ];

    for (const f of faces) {
      const [i0, i1, i2, i3] = f.idx;
      // Rotate normal to world space
      const nx = f.n[0] * cosA - f.n[1] * sinA;
      const ny = f.n[0] * sinA + f.n[1] * cosA;
      const nz = f.n[2];

      // Face center for back-face culling against camera
      const fcx = (world[i0].x + world[i1].x + world[i2].x + world[i3].x) * 0.25;
      const fcy = (world[i0].y + world[i1].y + world[i2].y + world[i3].y) * 0.25;
      const fcz = (world[i0].z + world[i1].z + world[i2].z + world[i3].z) * 0.25;

      const toCamX = this.camPos.x - fcx;
      const toCamY = this.camPos.y - fcy;
      const toCamZ = this.camPos.z - fcz;
      if (nx * toCamX + ny * toCamY + nz * toCamZ <= 0) continue; // Culled!

      const ndl = Math.max(0, nx * LIGHT_DIR.x + ny * LIGHT_DIR.y + nz * LIGHT_DIR.z);
      const light = 0.46 + ndl * 0.64;
      const fill = shadeRgb(rgb, light);
      const stroke = edgeAlpha > 0 ? shadeRgb(rgb, light * 0.48, edgeAlpha) : '';
      const depth = (proj[i0].depth + proj[i1].depth + proj[i2].depth + proj[i3].depth) * 0.25;
      const pts = [proj[i0], proj[i1], proj[i2], proj[i3]];

      queue.push({
        depth,
        draw: (ctx) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(pts[0].sx, pts[0].sy);
          ctx.lineTo(pts[1].sx, pts[1].sy);
          ctx.lineTo(pts[2].sx, pts[2].sy);
          ctx.lineTo(pts[3].sx, pts[3].sy);
          ctx.closePath();
          ctx.fill();
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      });
    }
  }

  private pushMech3D(queue: DrawItem[], m: MechRuntimeState, stateTime: number, isFocused: boolean): void {
    const p = this.palette;
    const baseRgb = m.team === 'player' ? p.playerBase : p.enemyBase;
    const darkRgb = p.metalDark;
    const visorRgb: [number, number, number] = m.overheated ? [245, 158, 11] : [220, 245, 255];

    // Parabolic jump Z height when JUMP_JET is active!
    let zBase = 0;
    if (m.jumpTimer > 0) {
      const u = 1 - m.jumpTimer / 0.44;
      zBase = Math.max(0, 4 * 46 * u * (1 - u));
    } else if (m.chassisId === 'hover') {
      zBase = 5 + Math.sin(stateTime * 7 + m.slotIndex) * 1.8;
    }

    const moving = Math.hypot(m.vx, m.vy) > 12 && m.jumpTimer <= 0;
    const stride = moving ? Math.sin(stateTime * 15 + m.slotIndex * 1.7) * 5.5 : 0;
    const a = m.angle;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);

    const worldAt = (lx: number, ly: number, lz: number): Vec3 => ({
      x: m.x + lx * cosA - ly * sinA,
      y: m.y + lx * sinA + ly * cosA,
      z: zBase + lz
    });

    // Ground shadow + Focus ring on floor (drawn near floor depth)
    const groundProj = this.project(m.x, m.y, 0.5);
    if (groundProj.visible) {
      const rScreen = Math.max(6, (CHASSIS_CATALOG[m.chassisId].radius * this.focalLen) / groundProj.depth);
      const shadowScale = Math.max(0.45, 1 - zBase / 95);
      queue.push({
        depth: groundProj.depth + 28,
        draw: (ctx) => {
          ctx.save();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
          ctx.beginPath();
          ctx.ellipse(groundProj.sx, groundProj.sy, rScreen * shadowScale, rScreen * 0.62 * shadowScale, 0, 0, Math.PI * 2);
          ctx.fill();
          if (isFocused) {
            ctx.strokeStyle = p.warningHex;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.ellipse(groundProj.sx, groundProj.sy, rScreen * 1.35, rScreen * 0.85, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (m.intent.coolVent && !m.overheated) {
            ctx.strokeStyle = p.plasmaHex;
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(groundProj.sx, groundProj.sy, rScreen * 1.25, rScreen * 0.78, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }
      });
    }

    // Build distinct 3D low-poly geometry for each of the 5 OKE chassis!
    if (m.chassisId === 'light') {
      // Valkyrie-L: Agile bipedal with animated legs, swept rear thruster wings, long rifle
      const legL = worldAt(stride, -5.5, 6);
      const legR = worldAt(-stride, 5.5, 6);
      this.pushBox(queue, legL.x, legL.y, legL.z, 3.2, 2.4, 6, a, darkRgb);
      this.pushBox(queue, legR.x, legR.y, legR.z, 3.2, 2.4, 6, a, darkRgb);

      const torso = worldAt(1, 0, 16);
      this.pushBox(queue, torso.x, torso.y, torso.z, 8.5, 6.5, 5.5, a, baseRgb);

      // Swept thruster wings
      const wingL = worldAt(-7, -9, 18);
      const wingR = worldAt(-7, 9, 18);
      this.pushBox(queue, wingL.x, wingL.y, wingL.z, 6, 2.2, 2.5, a + 0.35, baseRgb);
      this.pushBox(queue, wingR.x, wingR.y, wingR.z, 6, 2.2, 2.5, a - 0.35, baseRgb);

      const visor = worldAt(7.5, 0, 17.5);
      this.pushBox(queue, visor.x, visor.y, visor.z, 2.5, 4, 2.2, a, visorRgb);

      const gun = worldAt(13, 5.5, 15.5);
      this.pushBox(queue, gun.x, gun.y, gun.z, 9.5, 1.8, 1.8, a, darkRgb);
    } else if (m.chassisId === 'hover') {
      // Strider-H: Floating diamond hover skirt + twin side pods + sleek turret
      const skirt = worldAt(0, 0, 4.5);
      this.pushBox(queue, skirt.x, skirt.y, skirt.z, 13, 10.5, 4.2, a, darkRgb);

      const hull = worldAt(1, 0, 10.5);
      this.pushBox(queue, hull.x, hull.y, hull.z, 11, 7.5, 4, a, baseRgb);

      const podL = worldAt(-4, -10.5, 9);
      const podR = worldAt(-4, 10.5, 9);
      this.pushBox(queue, podL.x, podL.y, podL.z, 7.5, 2.6, 3.2, a, baseRgb);
      this.pushBox(queue, podR.x, podR.y, podR.z, 7.5, 2.6, 3.2, a, baseRgb);

      const turret = worldAt(1.5, 0, 16);
      this.pushBox(queue, turret.x, turret.y, turret.z, 6.5, 5.2, 3.2, a, visorRgb);

      const gun = worldAt(13, 0, 15);
      this.pushBox(queue, gun.x, gun.y, gun.z, 9, 2, 2, a, darkRgb);
    } else if (m.chassisId === 'quad') {
      // Arachnid-Q: 4 articulated spider legs + wide stable gun turret + twin barrels
      const legs: [number, number, number][] = [
        [10 + stride * 0.6, -11, 5.5],
        [10 - stride * 0.6, 11, 5.5],
        [-10 - stride * 0.6, -11, 5.5],
        [-10 + stride * 0.6, 11, 5.5]
      ];
      for (const [lx, ly, lz] of legs) {
        const w = worldAt(lx, ly, lz);
        this.pushBox(queue, w.x, w.y, w.z, 4.5, 3, 5.5, a, darkRgb);
      }
      const core = worldAt(0, 0, 13);
      this.pushBox(queue, core.x, core.y, core.z, 10.5, 10.5, 5.2, a, baseRgb);
      const head = worldAt(2, 0, 20);
      this.pushBox(queue, head.x, head.y, head.z, 6.5, 6.5, 3.5, a, visorRgb);

      const gunL = worldAt(13.5, -5.5, 15.5);
      const gunR = worldAt(13.5, 5.5, 15.5);
      this.pushBox(queue, gunL.x, gunL.y, gunL.z, 9.5, 2, 2, a, darkRgb);
      this.pushBox(queue, gunR.x, gunR.y, gunR.z, 9.5, 2, 2, a, darkRgb);
    } else if (m.chassisId === 'heavy') {
      // Bastion-T: Armored dual tank treads + massive turret + heavy plasma cannon + missile rack
      const treadL = worldAt(0, -12, 5.5);
      const treadR = worldAt(0, 12, 5.5);
      this.pushBox(queue, treadL.x, treadL.y, treadL.z, 17, 4.2, 5.5, a, darkRgb);
      this.pushBox(queue, treadR.x, treadR.y, treadR.z, 17, 4.2, 5.5, a, darkRgb);

      const hull = worldAt(0, 0, 10);
      this.pushBox(queue, hull.x, hull.y, hull.z, 14.5, 10, 5.5, a, baseRgb);

      const turret = worldAt(-1, 0, 18.5);
      this.pushBox(queue, turret.x, turret.y, turret.z, 10.5, 8.8, 5, a, baseRgb);

      const rack = worldAt(-8, -7, 25);
      this.pushBox(queue, rack.x, rack.y, rack.z, 4.5, 4.5, 3.5, a, [215, 145, 42]);

      const cannon = worldAt(15, 0, 18.5);
      this.pushBox(queue, cannon.x, cannon.y, cannon.z, 12.5, 2.8, 2.8, a, darkRgb);
    } else {
      // Vanguard-M (balanced): Classic Carnage Heart bipedal OKE with shoulders + missile pod
      const legL = worldAt(stride, -6.5, 6.5);
      const legR = worldAt(-stride, 6.5, 6.5);
      this.pushBox(queue, legL.x, legL.y, legL.z, 4, 3, 6.5, a, darkRgb);
      this.pushBox(queue, legR.x, legR.y, legR.z, 4, 3, 6.5, a, darkRgb);

      const torso = worldAt(0, 0, 17.5);
      this.pushBox(queue, torso.x, torso.y, torso.z, 9.5, 8.5, 6.5, a, baseRgb);

      const pod = worldAt(-2, -9.5, 24);
      this.pushBox(queue, pod.x, pod.y, pod.z, 5.2, 3.6, 3.2, a, [215, 145, 42]);

      const head = worldAt(3.5, 0, 25.5);
      this.pushBox(queue, head.x, head.y, head.z, 4.8, 4.8, 3.2, a, visorRgb);

      const gun = worldAt(13.5, 7, 17);
      this.pushBox(queue, gun.x, gun.y, gun.z, 10, 2.2, 2.2, a, darkRgb);
    }

    // Overhead floating HP + Heat + Name HUD projected above mech head
    const headProj = this.project(m.x, m.y, zBase + 36);
    if (headProj.visible) {
      queue.push({
        depth: headProj.depth - 35,
        draw: (ctx) => {
          const bw = 44;
          const bx = headProj.sx - bw / 2;
          const by = headProj.sy - 10;
          ctx.fillStyle = 'rgba(0,0,0,0.58)';
          ctx.fillRect(bx, by, bw, 5);
          ctx.fillStyle = m.team === 'player' ? p.successHex : p.enemyHex;
          ctx.fillRect(bx, by, bw * Math.max(0, m.hp / m.maxHp), 5);
          ctx.fillStyle = m.overheated ? p.enemyHex : p.warningHex;
          ctx.fillRect(bx, by + 6, bw * Math.min(1, m.heat / 100), 2.5);

          ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = p.fg;
          ctx.textAlign = 'center';
          ctx.fillText(m.jumpTimer > 0 ? `${m.name} ▲` : m.name, headProj.sx, by - 4);
        }
      });
    }
  }

  public render(state: BattleState, overlays: RenderOverlays): void {
    const arena = state.arena;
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
    const p = this.palette;

    this.halfW = arena.width * 0.5;
    this.halfH = arena.height * 0.5;
    this.focalLen = 680;

    const focusedMech =
      state.mechs.find((m) => m.id === overlays.focusedMechId && m.alive) ||
      state.mechs.find((m) => m.team === 'player' && m.alive) ||
      null;

    this.updateCamera(state, focusedMech);

    ctx.save();
    ctx.scale(targetW / arena.width, targetH / arena.height);

    // 1. Tactical Sky Backdrop Gradient
    const grad = ctx.createLinearGradient(0, 0, 0, arena.height);
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(1, p.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, arena.width, arena.height);

    // 2. Projected 3D Arena Floor Quad & Measurement Grid
    const floorCorners = [
      this.project(0, 0, 0),
      this.project(arena.width, 0, 0),
      this.project(arena.width, arena.height, 0),
      this.project(0, arena.height, 0)
    ];
    if (floorCorners.every((c) => c.visible)) {
      ctx.fillStyle = p.floorBase;
      ctx.beginPath();
      ctx.moveTo(floorCorners[0].sx, floorCorners[0].sy);
      ctx.lineTo(floorCorners[1].sx, floorCorners[1].sy);
      ctx.lineTo(floorCorners[2].sx, floorCorners[2].sy);
      ctx.lineTo(floorCorners[3].sx, floorCorners[3].sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.floorEdge;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // 3D Floor Grid Lines
    ctx.lineWidth = 1;
    for (let x = 40; x < arena.width; x += 40) {
      const a = this.project(x, 0, 0);
      const b = this.project(x, arena.height, 0);
      if (a.visible && b.visible) {
        ctx.strokeStyle = x % 120 === 0 ? p.gridMajor : p.gridMinor;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }
    for (let y = 40; y < arena.height; y += 40) {
      const a = this.project(0, y, 0);
      const b = this.project(arena.width, y, 0);
      if (a.visible && b.visible) {
        ctx.strokeStyle = y % 120 === 0 ? p.gridMajor : p.gridMinor;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    // 3. Floor-projected Sensor Cones, Threat Rings & Aim Vectors
    if (focusedMech && overlays.showRadar) {
      this.drawFloorSensors(ctx, focusedMech, overlays);
    }
    if (overlays.showVectors && focusedMech) {
      const { enemy, dist } = selectTargetForMech(focusedMech, state.mechs);
      if (enemy) {
        const p1 = this.project(focusedMech.x, focusedMech.y, 14);
        const p2 = this.project(enemy.x, enemy.y, 14);
        if (p1.visible && p2.visible) {
          ctx.save();
          ctx.strokeStyle = p.warningHex;
          ctx.globalAlpha = 0.4;
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.9;
          ctx.font = '600 12px ui-monospace, Consolas, monospace';
          ctx.fillStyle = p.warningHex;
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(dist)}m`, (p1.sx + p2.sx) / 2, (p1.sy + p2.sy) / 2 - 6);
          ctx.restore();
        }
      }
    }

    // 4. Build Z-Sorted 3D Draw Queue (Obstacles, Mechs, Projectiles, Particles, Popups)
    const queue: DrawItem[] = [];

    // 4a. 3D Extruded Obstacles (High walls = 46m tall, Low jumpable cover = 16m tall)
    for (const ob of arena.obstacles) {
      const h = ob.low ? 16 : 46;
      const rgb = ob.low ? p.lowWallBase : p.highWallBase;
      this.pushBox(queue, ob.x + ob.w * 0.5, ob.y + ob.h * 0.5, h * 0.5, ob.w * 0.5, ob.h * 0.5, h * 0.5, 0, rgb, 0.38);
      if (ob.low) {
        const lbl = this.project(ob.x + ob.w * 0.5, ob.y + ob.h * 0.5, h + 3);
        if (lbl.visible) {
          queue.push({
            depth: lbl.depth - 5,
            draw: (c) => {
              c.font = '700 12px ui-sans-serif, system-ui, sans-serif';
              c.fillStyle = p.warningHex;
              c.textAlign = 'center';
              c.fillText('矮牆', lbl.sx, lbl.sy);
            }
          });
        }
      }
    }

    // 4b. Destroyed Mech Wrecks & Alive 3D Articulated Mechs
    for (const m of state.mechs) {
      if (!m.alive) {
        this.pushBox(queue, m.x, m.y, 4, 11, 9, 4, m.angle + 0.4, p.metalDark, 0.45);
      } else {
        this.pushMech3D(queue, m, state.time, focusedMech?.id === m.id);
      }
    }

    // 4c. 3D Projectiles (with true altitude Z — homing missiles climb and dive!)
    for (const proj of state.projectiles) {
      const z =
        proj.kind === 'missile'
          ? 18 + Math.sin(Math.min(1, (3.1 - proj.life) * 1.1) * Math.PI) * 24
          : 16;
      const head = this.project(proj.x, proj.y, z);
      if (!head.visible) continue;

      if (proj.kind === 'missile') {
        const trailPts = (proj.trail || []).map((t, idx, arr) => {
          const tz = 18 + Math.sin((idx / Math.max(1, arr.length)) * Math.PI) * 20;
          return this.project(t.x, t.y, tz);
        });
        queue.push({
          depth: head.depth,
          draw: (c) => {
            if (trailPts.length > 1) {
              c.save();
              c.strokeStyle = proj.team === 'player' ? p.warningHex : p.enemyHex;
              c.globalAlpha = 0.52;
              c.lineWidth = 2.4;
              c.beginPath();
              let started = false;
              for (const tp of trailPts) {
                if (!tp.visible) continue;
                if (!started) {
                  c.moveTo(tp.sx, tp.sy);
                  started = true;
                } else c.lineTo(tp.sx, tp.sy);
              }
              c.stroke();
              c.restore();
            }
            c.fillStyle = p.warningHex;
            c.beginPath();
            c.arc(head.sx, head.sy, 4.2, 0, Math.PI * 2);
            c.fill();
          }
        });
      } else if (proj.kind === 'plasma') {
        const rad = Math.max(4, (7.5 * this.focalLen) / head.depth);
        queue.push({
          depth: head.depth,
          draw: (c) => {
            c.save();
            c.fillStyle = p.plasmaHex;
            c.globalAlpha = 0.35;
            c.beginPath();
            c.arc(head.sx, head.sy, rad * 1.7, 0, Math.PI * 2);
            c.fill();
            c.globalAlpha = 1;
            c.beginPath();
            c.arc(head.sx, head.sy, rad, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#ffffff';
            c.beginPath();
            c.arc(head.sx, head.sy, rad * 0.42, 0, Math.PI * 2);
            c.fill();
            c.restore();
          }
        });
      } else {
        const tail = this.project(proj.x - Math.cos(proj.angle) * 14, proj.y - Math.sin(proj.angle) * 14, z);
        queue.push({
          depth: head.depth,
          draw: (c) => {
            c.strokeStyle = proj.team === 'player' ? p.playerHex : p.warningHex;
            c.lineWidth = proj.kind === 'shotgun' ? 2 : 2.6;
            c.beginPath();
            c.moveTo(head.sx, head.sy);
            c.lineTo(tail.visible ? tail.sx : head.sx, tail.visible ? tail.sy : head.sy);
            c.stroke();
          }
        });
      }
    }

    // 4d. 3D Particles & Floating Damage Popups
    const colorByKey = (k: string) => {
      if (k === 'player') return p.playerHex;
      if (k === 'enemy') return p.enemyHex;
      if (k === 'plasma') return p.plasmaHex;
      if (k === 'accent') return p.accentHex;
      if (k === 'muted') return p.muted;
      return p.warningHex;
    };

    for (const pt of state.particles) {
      const pz = 14 + (1 - pt.life / pt.maxLife) * 24;
      const pr = this.project(pt.x, pt.y, pz);
      if (!pr.visible) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const sz = Math.max(1.5, (pt.size * this.focalLen) / pr.depth);
      const col = colorByKey(pt.colorKey);
      queue.push({
        depth: pr.depth,
        draw: (c) => {
          c.save();
          c.globalAlpha = alpha;
          c.fillStyle = col;
          c.beginPath();
          c.arc(pr.sx, pr.sy, sz, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      });
    }

    for (const pop of state.popups) {
      const pz = 38 + (1 - pop.life / pop.maxLife) * 26;
      const pr = this.project(pop.x, pop.y, pz);
      if (!pr.visible) continue;
      const alpha = Math.max(0, pop.life / pop.maxLife);
      const col = colorByKey(pop.colorKey);
      queue.push({
        depth: pr.depth - 60,
        draw: (c) => {
          c.save();
          c.globalAlpha = alpha;
          c.font = '700 13px ui-monospace, Consolas, monospace';
          c.fillStyle = col;
          c.textAlign = 'center';
          c.fillText(pop.text, pr.sx, pr.sy);
          c.restore();
        }
      });
    }

    // Painter's Algorithm: draw farthest depth first
    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) item.draw(ctx);

    // Subtle 3D camera control hint in bottom-left
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'left';
    ctx.fillText('3D 視角：滑鼠左鍵拖曳旋轉 · 滾輪縮放', 12, arena.height - 10);

    ctx.restore();
  }

  private drawFloorSensors(ctx: CanvasRenderingContext2D, mech: MechRuntimeState, overlays: RenderOverlays): void {
    const p = this.palette;

    const drawRing3D = (radius: number, stroke: string, alpha: number, dashed = true) => {
      const segs = 28;
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.5;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const pt = this.project(mech.x + Math.cos(ang) * radius, mech.y + Math.sin(ang) * radius, 1);
        if (!pt.visible) continue;
        if (!started) {
          ctx.moveTo(pt.sx, pt.sy);
          started = true;
        } else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawCone3D = (dir: string, fov: number, range: number, isHit: boolean, isPreview: boolean) => {
      const offsets: Record<string, number> = { front: 0, right: Math.PI / 2, rear: Math.PI, left: -Math.PI / 2, all: 0 };
      const base = mech.angle + (offsets[dir] ?? 0);
      const half = dir === 'all' ? Math.PI : ((fov * Math.PI) / 180) / 2;
      const origin = this.project(mech.x, mech.y, 1.5);
      if (!origin.visible) return;

      const segs = 14;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(origin.sx, origin.sy);
      for (let i = 0; i <= segs; i++) {
        const ang = base - half + (i / segs) * (half * 2);
        const pt = this.project(mech.x + Math.cos(ang) * range, mech.y + Math.sin(ang) * range, 1.5);
        if (pt.visible) ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.closePath();
      ctx.fillStyle = isHit
        ? 'rgba(34, 197, 94, 0.16)'
        : isPreview
          ? 'rgba(56, 189, 248, 0.14)'
          : 'rgba(56, 189, 248, 0.09)';
      ctx.fill();
      ctx.strokeStyle = isHit ? p.successHex : p.playerHex;
      ctx.globalAlpha = isPreview ? 0.78 : 0.48;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    const sel = overlays.selectedCell;
    if (sel) {
      const prm = sel.params || {};
      if (sel.type === 'SCAN_CONE') {
        drawCone3D(String(prm.dir || 'front'), Number(prm.fov) || 60, Number(prm.range) || 280, false, true);
      } else if (sel.type === 'SCAN_DIST' || sel.type === 'SCAN_ALLY') {
        drawRing3D(Number(prm.dist) || 150, sel.type === 'SCAN_ALLY' ? p.successHex : p.playerHex, 0.55, true);
      } else if (sel.type === 'SCAN_THREAT' && overlays.showThreat) {
        drawRing3D(Number(prm.range) || 135, p.warningHex, 0.65, true);
      }
    }

    for (const sens of mech.lastActiveSensors) {
      if (sens.kind === 'cone') drawCone3D(sens.dir, sens.fov, sens.range, sens.hit, false);
      else if (sens.kind === 'threat' && overlays.showThreat) {
        drawRing3D(sens.range, sens.hit ? p.enemyHex : p.warningHex, sens.hit ? 0.72 : 0.25, false);
      } else if (sens.kind === 'wall') {
        const a = this.project(mech.x, mech.y, 6);
        const b = this.project(mech.x + Math.cos(sens.angle) * sens.range, mech.y + Math.sin(sens.angle) * sens.range, 6);
        if (a.visible && b.visible) {
          ctx.save();
          ctx.strokeStyle = sens.hit ? p.enemyHex : p.muted;
          ctx.globalAlpha = sens.hit ? 0.85 : 0.35;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }
}
