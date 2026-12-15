import { CHASSIS_CATALOG } from '../core/battle/chassis.ts';
import { getTerrainHeight } from '../core/battle/geometry.ts';
import { selectTargetForMech } from '../core/chips/vm.ts';
import type {
  ArenaBiome,
  ArenaDef,
  ArmorTypeId,
  AuxModuleId,
  BattleState,
  ChassisId,
  MechRuntimeState,
  ObstacleRect,
  PrimaryWeaponId,
  SecondaryWeaponId
} from '../core/types.ts';
import type { RenderOverlays } from './battleCanvas.ts';

export type CameraMode3D = 'tactical' | 'follow' | 'cinematic';
export type RenderQuality3D = 'high' | 'light';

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

interface MechPickTarget3D {
  id: string;
  sx: number;
  sy: number;
  r: number;
}

interface Theme3DPalette {
  themeKey: 'dark' | 'retro' | 'light';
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
  laserHex: string;
  bladeHex: string;
  empHex: string;
  accentHex: string;
}

export interface ShowcaseMechConfig3D {
  chassisId: ChassisId;
  primaryWeapon: PrimaryWeaponId;
  secondaryWeapon: SecondaryWeaponId;
  auxModule: AuxModuleId;
  armorType: ArmorTypeId;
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

function blendRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

function readTheme3DPalette(): Theme3DPalette {
  const theme = document.documentElement.dataset.theme || 'dark';
  const isLight = theme === 'light' || document.documentElement.classList.contains('light');
  const isRetro = theme === 'retro';

  if (isRetro) {
    return {
      themeKey: 'retro',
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
      laserHex: '#5eead4',
      bladeHex: '#4ade80',
      empHex: '#c084fc',
      accentHex: '#4ade80'
    };
  }

  if (isLight) {
    return {
      themeKey: 'light',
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
      laserHex: '#0d9488',
      bladeHex: '#059669',
      empHex: '#9333ea',
      accentHex: '#2563eb'
    };
  }

  // Default modern tactical dark
  return {
    themeKey: 'dark',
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
    laserHex: '#2dd4bf',
    bladeHex: '#34d399',
    empHex: '#a855f7',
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

// Deterministic starfield coords in normalized viewport space [0..1]
const BIOME_STARS_3D: [number, number, number][] = Array.from({ length: 34 }, (_, i) => [
  ((i * 73 + 19) % 97) / 97,
  ((i * 41 + 7) % 43) / 100,
  0.8 + (i % 3) * 0.45
]);

/**
 * Zero-dependency 3D Low-Poly Perspective Renderer on HTML5 Canvas 2D (v3.0).
 * Features:
 * - Articulated 3D OKE mechs (all 5 chassis) with LIVE 3D weapon, secondary,
 *   aux module (Aegis shield dome, ECM masts, cryo fins, overdrive cores) & armor visuals!
 * - Jupiter satellite biome backdrops (Europa icefield, Io volcanic foundry, Ganymede fortress + Jupiter crescent).
 * - Sniper Laser beams, Beam Blade 3D crescent slashes, high-arc Mortar trajectories + blast reticles,
 *   EMP shockwaves, muzzle flashes, hit flashes, thruster plumes, wreck smoke, and Kill Feed HUD.
 * - Click-to-focus 3D mech selection, High / Light 60FPS quality mode toggle, and reusable Garage 3D Turntable.
 */
export class BattleRenderer3D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private palette: Theme3DPalette;
  private quality: RenderQuality3D = 'high';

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
  private lastKnownShockCount = 0;

  // Mouse orbit interaction
  private dragging = false;
  private dragX = 0;
  private dragY = 0;

  // Per-frame camera basis vectors & pick bounds
  private camPos: Vec3 = { x: 400, y: 700, z: 450 };
  private rightVec: Vec3 = { x: 1, y: 0, z: 0 };
  private upVec: Vec3 = { x: 0, y: 0, z: 1 };
  private fwdVec: Vec3 = { x: 0, y: -1, z: 0 };
  private focalLen = 680;
  private halfW = 400;
  private halfH = 250;
  private lastArenaW = 800;
  private lastArenaH = 500;
  private pickTargets: MechPickTarget3D[] = [];

  constructor(canvas: HTMLCanvasElement, enableOrbitControls = true) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.palette = readTheme3DPalette();
    if (enableOrbitControls) this.attachCameraControls();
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

  public setQuality(q: RenderQuality3D): void {
    this.quality = q;
  }

  public getQuality(): RenderQuality3D {
    return this.quality;
  }

  public resetCamera(): void {
    this.setCameraMode(this.mode);
  }

  public invalidateTheme(): void {
    this.palette = readTheme3DPalette();
  }

  public pickMechAtClientPoint(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const sx = ((clientX - rect.left) / rect.width) * this.lastArenaW;
    const sy = ((clientY - rect.top) / rect.height) * this.lastArenaH;
    let bestId: string | null = null;
    let bestDist = 42;
    for (const pt of this.pickTargets) {
      const d = Math.hypot(sx - pt.sx, sy - pt.sy);
      if (d <= Math.max(pt.r * 1.4, 26) && d < bestDist) {
        bestDist = d;
        bestId = pt.id;
      }
    }
    return bestId;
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

  private computeCameraBasis(shakeX = 0, shakeY = 0): void {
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

    const fx = this.targetX - this.camPos.x;
    const fy = this.targetY - this.camPos.y;
    const fz = this.targetZ - this.camPos.z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    this.fwdVec = { x: fx / fl, y: fy / fl, z: fz / fl };

    const rx = this.fwdVec.y;
    const ry = -this.fwdVec.x;
    const rl = Math.hypot(rx, ry) || 1;
    this.rightVec = { x: rx / rl, y: ry / rl, z: 0 };

    this.upVec = {
      x: this.rightVec.y * this.fwdVec.z - this.rightVec.z * this.fwdVec.y,
      y: this.rightVec.z * this.fwdVec.x - this.rightVec.x * this.fwdVec.z,
      z: this.rightVec.x * this.fwdVec.y - this.rightVec.y * this.fwdVec.x
    };
  }

  private updateCamera(state: BattleState, focused: MechRuntimeState | null): void {
    const cx = state.arena.width * 0.5;
    const cy = state.arena.height * 0.5;

    if (this.mode === 'follow' && focused && focused.alive) {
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

    // Screen shake decay on explosions / mortar / laser impacts
    const aliveNow = state.mechs.filter((m) => m.alive).length;
    if (this.lastKnownAlive >= 0 && aliveNow < this.lastKnownAlive) {
      this.shakeAmp = Math.min(13, this.shakeAmp + 9.5);
    } else if (state.shockwaves.length > this.lastKnownShockCount) {
      this.shakeAmp = Math.min(8, this.shakeAmp + 4.2);
    } else if (state.projectiles.length < this.lastKnownProjCount) {
      this.shakeAmp = Math.min(5, this.shakeAmp + 1.4);
    }
    this.lastKnownAlive = aliveNow;
    this.lastKnownProjCount = state.projectiles.length;
    this.lastKnownShockCount = state.shockwaves.length;
    this.shakeAmp *= 0.84;
    if (this.shakeAmp < 0.15) this.shakeAmp = 0;

    const shakeScale = this.quality === 'light' ? 0.5 : 1;
    const shakeX = this.shakeAmp > 0 ? Math.sin(state.time * 73) * this.shakeAmp * shakeScale : 0;
    const shakeY = this.shakeAmp > 0 ? Math.cos(state.time * 61) * this.shakeAmp * shakeScale : 0;

    this.computeCameraBasis(shakeX, shakeY);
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

    const faces: { idx: [number, number, number, number]; n: [number, number, number] }[] = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1] },
      { idx: [0, 3, 2, 1], n: [0, 0, -1] },
      { idx: [1, 2, 6, 5], n: [1, 0, 0] },
      { idx: [0, 4, 7, 3], n: [-1, 0, 0] },
      { idx: [2, 3, 7, 6], n: [0, 1, 0] },
      { idx: [0, 1, 5, 4], n: [0, -1, 0] }
    ];

    for (const f of faces) {
      const [i0, i1, i2, i3] = f.idx;
      const nx = f.n[0] * cosA - f.n[1] * sinA;
      const ny = f.n[0] * sinA + f.n[1] * cosA;
      const nz = f.n[2];

      const fcx = (world[i0].x + world[i1].x + world[i2].x + world[i3].x) * 0.25;
      const fcy = (world[i0].y + world[i1].y + world[i2].y + world[i3].y) * 0.25;
      const fcz = (world[i0].z + world[i1].z + world[i2].z + world[i3].z) * 0.25;

      const toCamX = this.camPos.x - fcx;
      const toCamY = this.camPos.y - fcy;
      const toCamZ = this.camPos.z - fcz;
      if (nx * toCamX + ny * toCamY + nz * toCamZ <= 0) continue;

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

  /**
   * Builds 3D chassis + LIVE equipped primary weapon, secondary weapon, aux module & armor visuals!
   * Shared by both live 3D combat rendering and the interactive Garage 3D preview turntable.
   */
  private pushMechModelGeometry(
    queue: DrawItem[],
    opts: {
      x: number;
      y: number;
      zBase: number;
      angle: number;
      stride: number;
      chassisId: ChassisId;
      primaryWeapon: PrimaryWeaponId;
      secondaryWeapon: SecondaryWeaponId;
      auxModule: AuxModuleId;
      armorType: ArmorTypeId;
      baseRgb: [number, number, number];
      darkRgb: [number, number, number];
      visorRgb: [number, number, number];
      time: number;
      muzzleFlash: boolean;
      muzzleKind: string | null;
      thrusterActive: boolean;
      shieldActive: boolean;
      ecmActive: boolean;
    }
  ): void {
    const {
      x,
      y,
      zBase,
      angle: a,
      stride,
      chassisId,
      primaryWeapon,
      secondaryWeapon,
      auxModule,
      armorType,
      baseRgb,
      darkRgb,
      visorRgb,
      time
    } = opts;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const worldAt = (lx: number, ly: number, lz: number): Vec3 => ({
      x: x + lx * cosA - ly * sinA,
      y: y + lx * sinA + ly * cosA,
      z: zBase + lz
    });

    // Subtle armor visual tint (composite = brighter sleek alloy, reactive = heavier dark slate plates)
    const bodyRgb: [number, number, number] =
      armorType === 'composite'
        ? blendRgb(baseRgb, [235, 248, 255], 0.16)
        : armorType === 'reactive'
          ? blendRgb(baseRgb, [55, 65, 82], 0.24)
          : baseRgb;
    const trimRgb: [number, number, number] =
      armorType === 'reactive' ? [92, 108, 128] : armorType === 'composite' ? [180, 210, 232] : darkRgb;

    // Anchor coordinates for modular attachments (vary cleanly per chassis!)
    let gunAnchor: [number, number, number] = [13.5, 7, 17];
    let secAnchor: [number, number, number] = [-2, -9.5, 24];
    let auxAnchor: [number, number, number] = [-8.5, 0, 18.5];
    let headZ = 25;

    if (chassisId === 'light') {
      const legL = worldAt(stride, -5.5, 6);
      const legR = worldAt(-stride, 5.5, 6);
      this.pushBox(queue, legL.x, legL.y, legL.z, 3.2, 2.4, 6, a, darkRgb);
      this.pushBox(queue, legR.x, legR.y, legR.z, 3.2, 2.4, 6, a, darkRgb);

      const torso = worldAt(1, 0, 16);
      this.pushBox(queue, torso.x, torso.y, torso.z, 8.5, 6.5, 5.5, a, bodyRgb);

      const wingL = worldAt(-7, -9, 18);
      const wingR = worldAt(-7, 9, 18);
      this.pushBox(queue, wingL.x, wingL.y, wingL.z, 6, 2.2, 2.5, a + 0.35, bodyRgb);
      this.pushBox(queue, wingR.x, wingR.y, wingR.z, 6, 2.2, 2.5, a - 0.35, bodyRgb);

      const visor = worldAt(7.5, 0, 17.5);
      this.pushBox(queue, visor.x, visor.y, visor.z, 2.5, 4, 2.2, a, visorRgb);

      gunAnchor = [13, 6.2, 15.5];
      secAnchor = [-2, -7.8, 22.5];
      auxAnchor = [-8.5, 0, 17.5];
      headZ = 24;
    } else if (chassisId === 'hover') {
      const skirt = worldAt(0, 0, 4.5);
      this.pushBox(queue, skirt.x, skirt.y, skirt.z, 13, 10.5, 4.2, a, trimRgb);

      const hull = worldAt(1, 0, 10.5);
      this.pushBox(queue, hull.x, hull.y, hull.z, 11, 7.5, 4, a, bodyRgb);

      const podL = worldAt(-4, -10.5, 9);
      const podR = worldAt(-4, 10.5, 9);
      this.pushBox(queue, podL.x, podL.y, podL.z, 7.5, 2.6, 3.2, a, bodyRgb);
      this.pushBox(queue, podR.x, podR.y, podR.z, 7.5, 2.6, 3.2, a, bodyRgb);

      const turret = worldAt(1.5, 0, 16);
      this.pushBox(queue, turret.x, turret.y, turret.z, 6.5, 5.2, 3.2, a, visorRgb);

      gunAnchor = [13, 2, 15];
      secAnchor = [-3, -8, 17];
      auxAnchor = [-10, 0, 13];
      headZ = 22;
    } else if (chassisId === 'quad') {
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
      this.pushBox(queue, core.x, core.y, core.z, 10.5, 10.5, 5.2, a, bodyRgb);
      const head = worldAt(2, 0, 20);
      this.pushBox(queue, head.x, head.y, head.z, 6.5, 6.5, 3.5, a, visorRgb);

      gunAnchor = [14, 6, 15.5];
      secAnchor = [-3, -9.5, 20.5];
      auxAnchor = [-10.5, 0, 15.5];
      headZ = 25;
    } else if (chassisId === 'heavy') {
      const treadL = worldAt(0, -12, 5.5);
      const treadR = worldAt(0, 12, 5.5);
      this.pushBox(queue, treadL.x, treadL.y, treadL.z, 17, 4.2, 5.5, a, darkRgb);
      this.pushBox(queue, treadR.x, treadR.y, treadR.z, 17, 4.2, 5.5, a, darkRgb);

      const hull = worldAt(0, 0, 10);
      this.pushBox(queue, hull.x, hull.y, hull.z, 14.5, 10, 5.5, a, bodyRgb);

      const turret = worldAt(-1, 0, 18.5);
      this.pushBox(queue, turret.x, turret.y, turret.z, 10.5, 8.8, 5, a, bodyRgb);

      gunAnchor = [15.5, 0, 18.5];
      secAnchor = [-7.5, -8.5, 25];
      auxAnchor = [-12, 0, 20];
      headZ = 27;
    } else {
      // Vanguard-M (balanced)
      const legL = worldAt(stride, -6.5, 6.5);
      const legR = worldAt(-stride, 6.5, 6.5);
      this.pushBox(queue, legL.x, legL.y, legL.z, 4, 3, 6.5, a, darkRgb);
      this.pushBox(queue, legR.x, legR.y, legR.z, 4, 3, 6.5, a, darkRgb);

      const torso = worldAt(0, 0, 17.5);
      this.pushBox(queue, torso.x, torso.y, torso.z, 9.5, 8.5, 6.5, a, bodyRgb);

      const head = worldAt(3.5, 0, 25.5);
      this.pushBox(queue, head.x, head.y, head.z, 4.8, 4.8, 3.2, a, visorRgb);

      gunAnchor = [13.5, 7.5, 17];
      secAnchor = [-2, -9.8, 24.5];
      auxAnchor = [-10, 0, 19];
      headZ = 29;
    }

    // Reactive Armor visual shoulder / front ERA plates!
    if (armorType === 'reactive') {
      const shL = worldAt(1, -10.5, headZ - 7);
      const shR = worldAt(1, 10.5, headZ - 7);
      this.pushBox(queue, shL.x, shL.y, shL.z, 5.5, 2.2, 4.5, a, [110, 128, 152]);
      this.pushBox(queue, shR.x, shR.y, shR.z, 5.5, 2.2, 4.5, a, [110, 128, 152]);
    }

    // =========================================================================
    // 1. Live 3D Primary Weapon Visuals
    // =========================================================================
    const [gx, gy, gz] = gunAnchor;
    if (primaryWeapon === 'shotgun') {
      const b1 = worldAt(gx - 2, gy - 1.5, gz);
      const b2 = worldAt(gx - 2, gy + 1.5, gz);
      this.pushBox(queue, b1.x, b1.y, b1.z, 7.5, 1.6, 2.4, a, darkRgb);
      this.pushBox(queue, b2.x, b2.y, b2.z, 7.5, 1.6, 2.4, a, [215, 145, 42]);
    } else if (primaryWeapon === 'plasma') {
      const body = worldAt(gx, gy, gz);
      const coil = worldAt(gx + 3, gy, gz + 1.8);
      this.pushBox(queue, body.x, body.y, body.z, 10.5, 3.0, 3.0, a, darkRgb);
      this.pushBox(queue, coil.x, coil.y, coil.z, 6.2, 2.0, 1.4, a, [24, 215, 235]);
    } else if (primaryWeapon === 'laser') {
      // Extra-long Sniper Railgun with glowing teal accelerator fins!
      const rail = worldAt(gx + 5.5, gy, gz);
      const core = worldAt(gx + 6, gy, gz + 1.5);
      this.pushBox(queue, rail.x, rail.y, rail.z, 15.5, 2.1, 2.2, a, darkRgb);
      this.pushBox(queue, core.x, core.y, core.z, 12.5, 1.2, 1.1, a, [45, 235, 205]);
    } else if (primaryWeapon === 'blade') {
      // Forearm plasma hilt + glowing emerald energy sword!
      const hilt = worldAt(gx - 3, gy, gz);
      const edge = worldAt(gx + 8.5, gy, gz);
      const pulse = 0.85 + Math.sin(time * 14) * 0.15;
      const bladeCol: [number, number, number] = [
        Math.round(52 * pulse),
        Math.round(240 * pulse),
        Math.round(165 * pulse)
      ];
      this.pushBox(queue, hilt.x, hilt.y, hilt.z, 4.5, 2.2, 2.2, a, darkRgb);
      this.pushBox(queue, edge.x, edge.y, edge.z, 11.5, 0.9, 2.2, a, bladeCol, 0.12);
    } else {
      // Standard Pulse MG (twin barrels on quad)
      const g1 = worldAt(gx, gy, gz);
      this.pushBox(queue, g1.x, g1.y, g1.z, 9.8, 2.0, 2.0, a, darkRgb);
      if (chassisId === 'quad') {
        const g2 = worldAt(gx, -gy, gz);
        this.pushBox(queue, g2.x, g2.y, g2.z, 9.8, 2.0, 2.0, a, darkRgb);
      }
    }

    // =========================================================================
    // 2. Live 3D Secondary Weapon Visuals
    // =========================================================================
    const [sx, sy, sz] = secAnchor;
    if (secondaryWeapon === 'missile') {
      const pod = worldAt(sx, sy, sz);
      this.pushBox(queue, pod.x, pod.y, pod.z, 5.2, 3.6, 3.2, a, [215, 145, 42]);
    } else if (secondaryWeapon === 'heavy_missile') {
      const podL = worldAt(sx, sy, sz);
      const podR = worldAt(sx, -sy, sz);
      this.pushBox(queue, podL.x, podL.y, podL.z, 5.6, 4.0, 3.6, a, [225, 130, 36]);
      this.pushBox(queue, podR.x, podR.y, podR.z, 5.6, 4.0, 3.6, a, [225, 130, 36]);
    } else if (secondaryWeapon === 'emp') {
      const empBase = worldAt(sx, sy, sz);
      const empCoil = worldAt(sx + 2, sy, sz + 3.2);
      this.pushBox(queue, empBase.x, empBase.y, empBase.z, 4.8, 3.4, 3.0, a, darkRgb);
      this.pushBox(queue, empCoil.x, empCoil.y, empCoil.z, 3.0, 2.6, 2.0, a, [175, 95, 255]);
    } else if (secondaryWeapon === 'mortar') {
      const tube = worldAt(sx - 2, sy * 0.6, sz + 2.5);
      this.pushBox(queue, tube.x, tube.y, tube.z, 4.2, 3.6, 6.2, a, [210, 110, 48]);
    }

    // =========================================================================
    // 3. Live 3D Auxiliary Module Visuals
    // =========================================================================
    const [ax, ay, az] = auxAnchor;
    if (auxModule === 'shield') {
      const gen = worldAt(ax, ay, az + 2);
      this.pushBox(queue, gen.x, gen.y, gen.z, 3.2, 5.5, 4.0, a, [40, 200, 240]);
    } else if (auxModule === 'ecm') {
      const mastL = worldAt(ax, -4.5, az + 5);
      const mastR = worldAt(ax, 4.5, az + 5);
      this.pushBox(queue, mastL.x, mastL.y, mastL.z, 1.3, 1.3, 7.5, a, [178, 102, 255]);
      this.pushBox(queue, mastR.x, mastR.y, mastR.z, 1.3, 1.3, 6.5, a, [178, 102, 255]);
    } else if (auxModule === 'cooler') {
      const finL = worldAt(ax - 1.5, -5, az + 1);
      const finR = worldAt(ax - 1.5, 5, az + 1);
      this.pushBox(queue, finL.x, finL.y, finL.z, 4.5, 1.6, 5.2, a, [140, 225, 250]);
      this.pushBox(queue, finR.x, finR.y, finR.z, 4.5, 1.6, 5.2, a, [140, 225, 250]);
    } else if (auxModule === 'overdrive') {
      const coreL = worldAt(ax - 2, -4.5, az);
      const coreR = worldAt(ax - 2, 4.5, az);
      this.pushBox(queue, coreL.x, coreL.y, coreL.z, 4.5, 2.5, 3.2, a, [250, 158, 35]);
      this.pushBox(queue, coreR.x, coreR.y, coreR.z, 4.5, 2.5, 3.2, a, [250, 158, 35]);
    }

    // =========================================================================
    // 4. Thruster Plume & Muzzle Flash 3D Sprites
    // =========================================================================
    if (opts.thrusterActive) {
      const thrustPt = worldAt(-14, 0, 10);
      const tp = this.project(thrustPt.x, thrustPt.y, thrustPt.z);
      if (tp.visible) {
        const rad = Math.max(4, (9.5 * this.focalLen) / tp.depth);
        queue.push({
          depth: tp.depth + 2,
          draw: (ctx) => {
            ctx.save();
            ctx.fillStyle = auxModule === 'overdrive' ? '#fb923c' : '#38bdf8';
            ctx.globalAlpha = 0.65;
            ctx.beginPath();
            ctx.arc(tp.sx, tp.sy, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(tp.sx, tp.sy, rad * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });
      }
    }

    if (opts.muzzleFlash) {
      const tipX = primaryWeapon === 'laser' ? gx + 21 : gx + 11;
      const tip = worldAt(tipX, gy, gz);
      const mp = this.project(tip.x, tip.y, tip.z);
      if (mp.visible) {
        const rM = Math.max(4, (10 * this.focalLen) / mp.depth);
        const col =
          opts.muzzleKind === 'laser'
            ? this.palette.laserHex
            : opts.muzzleKind === 'plasma'
              ? this.palette.plasmaHex
              : opts.muzzleKind === 'emp'
                ? this.palette.empHex
                : opts.muzzleKind === 'blade'
                  ? this.palette.bladeHex
                  : this.palette.warningHex;
        queue.push({
          depth: mp.depth - 8,
          draw: (ctx) => {
            ctx.save();
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.arc(mp.sx, mp.sy, rM, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.arc(mp.sx, mp.sy, rM * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });
      }
    }

    // 5. Active 3D Aegis Shield Dome & ECM Field Rings
    if (opts.shieldActive) {
      const center = this.project(x, y, zBase + 16);
      if (center.visible) {
        const sr = Math.max(12, ((CHASSIS_CATALOG[chassisId].radius + 11) * this.focalLen) / center.depth);
        queue.push({
          depth: center.depth - 22,
          draw: (ctx) => {
            ctx.save();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.strokeStyle = this.palette.plasmaHex;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(center.sx, center.sy, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (this.quality === 'high') {
              ctx.globalAlpha = 0.45;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.ellipse(center.sx, center.sy, sr * 0.92, sr * 0.42, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
        });
      }
    }

    if (opts.ecmActive) {
      const center = this.project(x, y, zBase + 14);
      if (center.visible) {
        const pulse = (time * 1.4) % 1;
        const er = Math.max(10, ((20 + pulse * 38) * this.focalLen) / center.depth);
        queue.push({
          depth: center.depth - 18,
          draw: (ctx) => {
            ctx.save();
            ctx.strokeStyle = this.palette.empHex;
            ctx.globalAlpha = (1 - pulse) * 0.72;
            ctx.setLineDash([6, 4]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy, er, er * 0.62, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        });
      }
    }
  }

  /**
   * Helper: pushes a faceted 3D polygon face into the Z-sorted draw list with back-face culling
   * and directional Lambertian lighting.
   */
  private pushPolyFace(
    queue: DrawItem[],
    verts: Vec3[],
    rgb: [number, number, number],
    edgeAlpha = 0.28
  ): void {
    if (verts.length < 3) return;
    const proj = verts.map((v) => this.project(v.x, v.y, v.z));
    if (proj.some((p) => !p.visible)) return;

    // Outward normal from (v1 - v0) x (v2 - v0)
    const e1x = verts[1].x - verts[0].x;
    const e1y = verts[1].y - verts[0].y;
    const e1z = verts[1].z - verts[0].z;
    const e2x = verts[2].x - verts[0].x;
    const e2y = verts[2].y - verts[0].y;
    const e2z = verts[2].z - verts[0].z;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nlen = Math.hypot(nx, ny, nz);
    if (nlen < 1e-6) return;
    nx /= nlen;
    ny /= nlen;
    nz /= nlen;

    let fcx = 0;
    let fcy = 0;
    let fcz = 0;
    let depthSum = 0;
    for (let i = 0; i < verts.length; i++) {
      fcx += verts[i].x;
      fcy += verts[i].y;
      fcz += verts[i].z;
      depthSum += proj[i].depth;
    }
    fcx /= verts.length;
    fcy /= verts.length;
    fcz /= verts.length;

    const toCamX = this.camPos.x - fcx;
    const toCamY = this.camPos.y - fcy;
    const toCamZ = this.camPos.z - fcz;
    if (nx * toCamX + ny * toCamY + nz * toCamZ <= 0) return;

    const ndl = Math.max(0, nx * LIGHT_DIR.x + ny * LIGHT_DIR.y + nz * LIGHT_DIR.z);
    const light = 0.44 + ndl * 0.68;
    const fill = shadeRgb(rgb, light);
    const stroke = edgeAlpha > 0 ? shadeRgb(rgb, light * 0.48, edgeAlpha) : '';
    const depth = depthSum / verts.length;

    queue.push({
      depth,
      draw: (ctx) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(proj[0].sx, proj[0].sy);
        for (let i = 1; i < proj.length; i++) ctx.lineTo(proj[i].sx, proj[i].sy);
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

  /**
   * Renders a deterministic, irregular low-poly alien rock formation (7-sided tapered crag +
   * faceted peak + optional side boulder) seated firmly into the undulating terrain!
   */
  private pushRockFormation3D(
    queue: DrawItem[],
    arena: ArenaDef,
    ob: ObstacleRect,
    biome: ArenaBiome,
    baseRgb: [number, number, number]
  ): void {
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const rx = ob.w * 0.5;
    const ry = ob.h * 0.5;
    const groundZ = getTerrainHeight(arena, cx, cy);
    const baseZ = groundZ - 3; // Sink base slightly into slope so rock never floats
    const rockH = ob.low ? 15.5 : 44;

    // Deterministic hash seeded by obstacle position
    const hash = (k: number): number => {
      const v = Math.sin(ob.x * 12.9898 + ob.y * 78.233 + k * 37.719) * 43758.5453;
      return v - Math.floor(v);
    };

    const sides = 7;
    const basePts: Vec3[] = [];
    const topPts: Vec3[] = [];
    const shiftX = (hash(99) - 0.5) * rx * 0.24;
    const shiftY = (hash(101) - 0.5) * ry * 0.24;

    for (let i = 0; i < sides; i++) {
      // Clockwise in X/Y (Y-down screen-world, Z-up) => outward side normals!
      const baseAng = (i / sides) * Math.PI * 2 + (hash(i + 1) - 0.5) * 0.24;
      const radMult = 0.8 + hash(i + 17) * 0.28;
      const topScale = ob.low ? 0.62 + hash(i + 33) * 0.18 : 0.46 + hash(i + 33) * 0.22;
      const hJitter = rockH * (0.86 + hash(i + 51) * 0.22);

      const bx = cx + Math.cos(baseAng) * rx * radMult;
      const by = cy + Math.sin(baseAng) * ry * radMult;
      const tx = cx + shiftX + Math.cos(baseAng) * rx * radMult * topScale;
      const ty = cy + shiftY + Math.sin(baseAng) * ry * radMult * topScale;

      basePts.push({ x: bx, y: by, z: baseZ });
      topPts.push({ x: tx, y: ty, z: groundZ + hJitter });
    }

    const peak: Vec3 = {
      x: cx + shiftX * 1.15,
      y: cy + shiftY * 1.15,
      z: groundZ + rockH + (ob.low ? 3.2 : 8.5)
    };

    // Biome-specific crystalline/volcanic top highlight tint
    const capRgb: [number, number, number] =
      ob.low
        ? blendRgb(baseRgb, [255, 224, 130], 0.16)
        : biome === 'europa'
          ? blendRgb(baseRgb, [210, 244, 255], 0.28)
          : biome === 'io'
            ? blendRgb(baseRgb, [185, 86, 44], 0.22)
            : blendRgb(baseRgb, [195, 212, 232], 0.18);

    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      // Side rock facet (outward winding for Z-up coordinate system)
      this.pushPolyFace(queue, [basePts[next], basePts[i], topPts[i], topPts[next]], baseRgb, 0.34);
      // Faceted peak roof triangle
      this.pushPolyFace(queue, [topPts[next], topPts[i], peak], capRgb, 0.26);
    }

    // Secondary side rock boulder on tall crags in high quality for organic geological silhouette!
    if (!ob.low && this.quality === 'high') {
      const subAng = hash(77) * Math.PI * 2;
      const subCx = cx + Math.cos(subAng) * rx * 0.58;
      const subCy = cy + Math.sin(subAng) * ry * 0.58;
      const subG = getTerrainHeight(arena, subCx, subCy);
      const subRgb =
        biome === 'io' ? blendRgb(baseRgb, [180, 74, 34], 0.38) : blendRgb(baseRgb, [30, 42, 56], 0.25);
      this.pushBox(queue, subCx, subCy, subG + 7, rx * 0.34, ry * 0.32, 9, subAng * 0.7, subRgb, 0.32);
    }

    if (ob.low) {
      const lbl = this.project(peak.x, peak.y, peak.z + 5);
      if (lbl.visible) {
        queue.push({
          depth: lbl.depth - 5,
          draw: (c) => {
            c.font = '700 12px ui-sans-serif, system-ui, sans-serif';
            c.fillStyle = this.palette.warningHex;
            c.textAlign = 'center';
            c.fillText('矮岩', lbl.sx, lbl.sy);
          }
        });
      }
    }
  }

  /**
   * Draws the 3D undulating alien terrain heightfield mesh with slope-based Lambertian lighting,
   * elevation color ramps, and sculpted diorama edge skirts.
   */
  private drawTerrainMesh3D(
    ctx: CanvasRenderingContext2D,
    arena: ArenaDef,
    biome: ArenaBiome,
    floorEdge: string
  ): void {
    const p = this.palette;
    const cols = this.quality === 'light' ? 10 : 18;
    const rows = this.quality === 'light' ? 6 : 11;
    const dx = arena.width / cols;
    const dy = arena.height / rows;

    // Precompute projected grid vertices
    const worldGrid: Vec3[][] = [];
    const projGrid: ProjectedPt[][] = [];
    for (let r = 0; r <= rows; r++) {
      const wy = r * dy;
      const wRow: Vec3[] = [];
      const pRow: ProjectedPt[] = [];
      for (let c = 0; c <= cols; c++) {
        const wx = c * dx;
        const wz = getTerrainHeight(arena, wx, wy);
        wRow.push({ x: wx, y: wy, z: wz });
        pRow.push(this.project(wx, wy, wz));
      }
      worldGrid.push(wRow);
      projGrid.push(pRow);
    }

    // Biome valley -> ridge color palettes
    let lowRgb: [number, number, number] = [18, 29, 44];
    let highRgb: [number, number, number] = [56, 86, 118];
    let edgeStroke = p.gridMinor;

    if (p.themeKey === 'retro') {
      lowRgb = [6, 26, 14];
      highRgb = [22, 82, 44];
      edgeStroke = p.gridMinor;
    } else if (p.themeKey === 'light') {
      lowRgb = [212, 222, 234];
      highRgb = [242, 247, 252];
      edgeStroke = p.gridMinor;
    } else if (biome === 'io') {
      lowRgb = [28, 17, 20];
      highRgb = [104, 54, 38];
      edgeStroke = 'rgba(251, 146, 60, 0.13)';
    } else if (biome === 'ganymede') {
      lowRgb = [18, 28, 44];
      highRgb = [64, 84, 114];
      edgeStroke = 'rgba(148, 163, 184, 0.13)';
    } else {
      // Europa glacial ridges
      lowRgb = [13, 30, 48];
      highRgb = [54, 98, 136];
      edgeStroke = 'rgba(125, 211, 252, 0.13)';
    }

    // Sculpted diorama edge skirts (drawn underneath terrain surface)
    const skirtRgb = blendRgb(lowRgb, [4, 7, 12], 0.55);
    const skirtFill = shadeRgb(skirtRgb, 0.72);
    const drawSkirtStrip = (ptsTop: Vec3[]) => {
      for (let i = 0; i < ptsTop.length - 1; i++) {
        const a = this.project(ptsTop[i].x, ptsTop[i].y, ptsTop[i].z);
        const b = this.project(ptsTop[i + 1].x, ptsTop[i + 1].y, ptsTop[i + 1].z);
        const c = this.project(ptsTop[i + 1].x, ptsTop[i + 1].y, -10);
        const d = this.project(ptsTop[i].x, ptsTop[i].y, -10);
        if (!a.visible || !b.visible || !c.visible || !d.visible) continue;
        ctx.fillStyle = skirtFill;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
        ctx.fill();
      }
    };
    // Front/south & side skirts
    drawSkirtStrip(worldGrid[rows]);
    drawSkirtStrip(worldGrid[0]);
    drawSkirtStrip(worldGrid.map((row) => row[0]));
    drawSkirtStrip(worldGrid.map((row) => row[cols]));

    // Build depth-sorted terrain tiles so tall hills cleanly occlude lower basins behind them!
    const tiles: { depth: number; pts: [ProjectedPt, ProjectedPt, ProjectedPt, ProjectedPt]; fill: string }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const w0 = worldGrid[r][c];
        const w1 = worldGrid[r][c + 1];
        const w2 = worldGrid[r + 1][c + 1];
        const w3 = worldGrid[r + 1][c];
        const p0 = projGrid[r][c];
        const p1 = projGrid[r][c + 1];
        const p2 = projGrid[r + 1][c + 1];
        const p3 = projGrid[r + 1][c];
        if (!p0.visible || !p1.visible || !p2.visible || !p3.visible) continue;

        // Cross product of diagonals (pointing upward +Z)
        const d1x = w2.x - w0.x;
        const d1y = w2.y - w0.y;
        const d1z = w2.z - w0.z;
        const d2x = w3.x - w1.x;
        const d2y = w3.y - w1.y;
        const d2z = w3.z - w1.z;
        let nx = d2y * d1z - d2z * d1y;
        let ny = d2z * d1x - d2x * d1z;
        let nz = d2x * d1y - d2y * d1x;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }

        const avgZ = (w0.z + w1.z + w2.z + w3.z) * 0.25;
        const elevT = Math.max(0, Math.min(1, avgZ / 30));
        const tileBase = blendRgb(lowRgb, highRgb, elevT);
        const ndl = Math.max(0, nx * LIGHT_DIR.x + ny * LIGHT_DIR.y + nz * LIGHT_DIR.z);
        const shade = 0.62 + ndl * 0.52;

        tiles.push({
          depth: (p0.depth + p1.depth + p2.depth + p3.depth) * 0.25,
          pts: [p0, p1, p2, p3],
          fill: shadeRgb(tileBase, shade)
        });
      }
    }

    tiles.sort((a, b) => b.depth - a.depth);
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = edgeStroke;
    for (const tile of tiles) {
      const [p0, p1, p2, p3] = tile.pts;
      ctx.fillStyle = tile.fill;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing arena perimeter border hugging terrain elevation
    ctx.save();
    ctx.strokeStyle = floorEdge;
    ctx.lineWidth = 2.2;
    const strokeBorder = (pts: ProjectedPt[]) => {
      ctx.beginPath();
      let started = false;
      for (const pt of pts) {
        if (!pt.visible) continue;
        if (!started) {
          ctx.moveTo(pt.sx, pt.sy);
          started = true;
        } else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
    };
    strokeBorder(projGrid[0]);
    strokeBorder(projGrid[rows]);
    strokeBorder(projGrid.map((row) => row[0]));
    strokeBorder(projGrid.map((row) => row[cols]));
    ctx.restore();
  }

  private pushMech3D(
    queue: DrawItem[],
    arena: ArenaDef,
    m: MechRuntimeState,
    stateTime: number,
    isFocused: boolean
  ): void {
    const p = this.palette;
    const rawBase = m.team === 'player' ? p.playerBase : p.enemyBase;
    const baseRgb = m.hitFlashTimer > 0 ? blendRgb(rawBase, [255, 255, 255], 0.72) : rawBase;
    const darkRgb = m.hitFlashTimer > 0 ? blendRgb(p.metalDark, [255, 255, 255], 0.5) : p.metalDark;
    const visorRgb: [number, number, number] = m.overheated
      ? [245, 158, 11]
      : m.empDebuffTimer > 0
        ? [192, 132, 252]
        : [220, 245, 255];

    const groundZ = getTerrainHeight(arena, m.x, m.y);
    const hoverBob = m.chassisId === 'hover' && m.jumpTimer <= 0 ? Math.sin(stateTime * 7 + m.slotIndex) * 1.6 : 0;
    const zBase = m.z + hoverBob;
    const heightAboveGround = Math.max(0, zBase - groundZ);

    const moving = Math.hypot(m.vx, m.vy) > 12 && m.jumpTimer <= 0;
    const stride = moving ? Math.sin(stateTime * 15 + m.slotIndex * 1.7) * 5.5 : 0;

    // Ground shadow + Focus ring draped at exact terrain elevation
    const groundProj = this.project(m.x, m.y, groundZ + 0.6);
    const torsoProj = this.project(m.x, m.y, zBase + 16);
    if (torsoProj.visible) {
      const rPick = Math.max(14, (CHASSIS_CATALOG[m.chassisId].radius * this.focalLen) / torsoProj.depth);
      this.pickTargets.push({ id: m.id, sx: torsoProj.sx, sy: torsoProj.sy, r: rPick });
    }

    if (groundProj.visible) {
      const rScreen = Math.max(6, (CHASSIS_CATALOG[m.chassisId].radius * this.focalLen) / groundProj.depth);
      const shadowScale = Math.max(0.45, 1 - heightAboveGround / 95);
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
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(groundProj.sx, groundProj.sy, rScreen * 1.38, rScreen * 0.88, 0, 0, Math.PI * 2);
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

    this.pushMechModelGeometry(queue, {
      x: m.x,
      y: m.y,
      zBase,
      angle: m.angle,
      stride,
      chassisId: m.chassisId,
      primaryWeapon: m.primaryWeapon,
      secondaryWeapon: m.secondaryWeapon,
      auxModule: m.auxModule,
      armorType: m.armorType,
      baseRgb,
      darkRgb,
      visorRgb,
      time: stateTime,
      muzzleFlash: m.muzzleFlashTimer > 0,
      muzzleKind: m.muzzleFlashKind,
      thrusterActive: m.dashTimer > 0 || m.jumpTimer > 0 || (m.chassisId === 'hover' && moving),
      shieldActive: m.shieldActive && m.shield > 0,
      ecmActive: m.ecmTimer > 0
    });

    // Overhead floating HP + Shield + Heat + Name HUD projected above mech head
    const headProj = this.project(m.x, m.y, zBase + 38);
    if (headProj.visible) {
      queue.push({
        depth: headProj.depth - 35,
        draw: (ctx) => {
          const bw = 46;
          const bx = headProj.sx - bw / 2;
          const by = headProj.sy - 12;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(bx, by, bw, 5);
          ctx.fillStyle = m.team === 'player' ? p.successHex : p.enemyHex;
          ctx.fillRect(bx, by, bw * Math.max(0, m.hp / m.maxHp), 5);
          let nextY = by + 6;
          if (m.shieldMax > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(bx, nextY, bw, 2.5);
            ctx.fillStyle = p.plasmaHex;
            ctx.fillRect(bx, nextY, bw * Math.max(0, m.shield / m.shieldMax), 2.5);
            nextY += 3;
          }
          ctx.fillStyle = m.overheated ? p.enemyHex : p.warningHex;
          ctx.fillRect(bx, nextY, bw * Math.min(1, m.heat / 100), 2.5);

          ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = p.fg;
          ctx.textAlign = 'center';
          const statusIcon =
            m.jumpTimer > 0 ? ' ▲' : m.ecmTimer > 0 ? ' 📡' : m.empDebuffTimer > 0 ? ' ⚡' : '';
          ctx.fillText(`${m.name}${statusIcon}`, headProj.sx, by - 4);
        }
      });
    }
  }

  private drawBiomeBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    biome: ArenaBiome,
    stateTime: number
  ): { floorBase: string; floorEdge: string; highWall: [number, number, number] } {
    const p = this.palette;

    if (p.themeKey !== 'dark') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, p.skyTop);
      grad.addColorStop(1, p.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return { floorBase: p.floorBase, floorEdge: p.floorEdge, highWall: p.highWallBase };
    }

    if (biome === 'io') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#110608');
      grad.addColorStop(0.58, '#261012');
      grad.addColorStop(1, '#1a0c0e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (this.quality === 'high') {
        const glow = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.42);
        glow.addColorStop(0, 'rgba(249, 115, 22, 0)');
        glow.addColorStop(0.5, 'rgba(234, 88, 12, 0.16)');
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, h * 0.14, w, h * 0.28);
      }
      return { floorBase: '#1b1315', floorEdge: '#c2410c', highWall: [92, 66, 66] };
    }

    if (biome === 'ganymede') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#050914');
      grad.addColorStop(0.65, '#0e1a2e');
      grad.addColorStop(1, '#132036');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (this.quality === 'high') {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        for (const [sx, sy, sr] of BIOME_STARS_3D) {
          ctx.fillRect(sx * w, sy * h, sr, sr);
        }
        const jx = w * 0.78;
        const jy = h * 0.2;
        const jr = 78;
        const jGrad = ctx.createRadialGradient(jx - 22, jy - 20, 8, jx, jy, jr);
        jGrad.addColorStop(0, 'rgba(251, 191, 136, 0.34)');
        jGrad.addColorStop(0.65, 'rgba(194, 120, 80, 0.22)');
        jGrad.addColorStop(1, 'rgba(30, 41, 59, 0.03)');
        ctx.fillStyle = jGrad;
        ctx.beginPath();
        ctx.arc(jx, jy, jr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 186, 116, 0.14)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(jx, jy + 6, jr * 1.32, jr * 0.18, -0.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return { floorBase: '#121b2b', floorEdge: '#64748b', highWall: [84, 102, 126] };
    }

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#050d1a');
    grad.addColorStop(0.6, '#0d2038');
    grad.addColorStop(1, '#10243a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (this.quality === 'high') {
      ctx.save();
      for (let i = 0; i < BIOME_STARS_3D.length; i++) {
        const [sx, sy, sr] = BIOME_STARS_3D[i];
        const tw = 0.35 + 0.45 * Math.abs(Math.sin(stateTime * 1.4 + i));
        ctx.fillStyle = `rgba(186, 230, 253, ${tw.toFixed(2)})`;
        ctx.fillRect(sx * w, sy * h, sr, sr);
      }
      ctx.restore();
    }
    return { floorBase: '#112233', floorEdge: '#38bdf8', highWall: [88, 136, 174] };
  }

  public render(state: BattleState, overlays: RenderOverlays): void {
    const arena = state.arena;
    this.lastArenaW = arena.width;
    this.lastArenaH = arena.height;
    this.pickTargets = [];

    const maxDpr = this.quality === 'light' ? 1.25 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
    const biome: ArenaBiome =
      arena.biome ?? (arena.id.startsWith('io') ? 'io' : arena.id.startsWith('gany') ? 'ganymede' : 'europa');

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

    // 1. Satellite Biome Backdrop
    const biomeLook = this.drawBiomeBackdrop(ctx, arena.width, arena.height, biome, state.time);

    // 2. Sculpted 3D Undulating Alien Terrain Heightfield Mesh!
    this.drawTerrainMesh3D(ctx, arena, biome, biomeLook.floorEdge);

    // 3. Terrain-draped Sensor Cones, Threat Rings, Mortar Target Zones & Aim Vectors
    if (focusedMech && overlays.showRadar) {
      this.drawFloorSensors(ctx, arena, focusedMech, overlays);
    }

    for (const proj of state.projectiles) {
      if (proj.kind === 'mortar' && proj.targetX !== undefined && proj.targetY !== undefined) {
        this.drawTerrainCircle(
          ctx,
          arena,
          proj.targetX,
          proj.targetY,
          proj.blastRadius ?? 66,
          proj.team === 'player' ? p.warningHex : p.enemyHex,
          0.58,
          true
        );
      }
    }

    if (overlays.showVectors && focusedMech) {
      const { enemy, dist } = selectTargetForMech(focusedMech, state.mechs);
      if (enemy) {
        const p1 = this.project(focusedMech.x, focusedMech.y, focusedMech.z + 15);
        const p2 = this.project(enemy.x, enemy.y, enemy.z + 15);
        if (p1.visible && p2.visible) {
          ctx.save();
          ctx.strokeStyle = p.warningHex;
          ctx.globalAlpha = 0.42;
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.92;
          ctx.font = '600 12px ui-monospace, Consolas, monospace';
          ctx.fillStyle = p.warningHex;
          ctx.textAlign = 'center';
          const dz = Math.round(enemy.z - focusedMech.z);
          const elevTag = Math.abs(dz) >= 4 ? ` (${dz > 0 ? '+' : ''}${dz}m)` : '';
          ctx.fillText(`${Math.round(dist)}m${elevTag}`, (p1.sx + p2.sx) / 2, (p1.sy + p2.sy) / 2 - 6);
          ctx.restore();
        }
      }
    }

    // 4. Build Z-Sorted 3D Draw Queue
    const queue: DrawItem[] = [];

    // 4a. Irregular Low-Poly Alien Rock Formations seated on the heightfield!
    for (const ob of arena.obstacles) {
      const rgb = ob.low ? p.lowWallBase : biomeLook.highWall;
      this.pushRockFormation3D(queue, arena, ob, biome, rgb);
    }

    // 4b. Destroyed Mech Wrecks & Alive 3D Articulated Mechs
    for (const m of state.mechs) {
      if (!m.alive) {
        const gZ = getTerrainHeight(arena, m.x, m.y);
        this.pushBox(queue, m.x, m.y, gZ + 4, 11, 9, 4, m.angle + 0.4, p.metalDark, 0.45);
        this.pushBox(queue, m.x + 5, m.y - 4, gZ + 3, 5, 4, 2.5, m.angle - 0.7, [90, 55, 48], 0.3);
      } else {
        this.pushMech3D(queue, arena, m, state.time, focusedMech?.id === m.id);
      }
    }

    const colorByKey = (k: string) => {
      if (k === 'player') return p.playerHex;
      if (k === 'enemy') return p.enemyHex;
      if (k === 'success') return p.successHex;
      if (k === 'plasma') return p.plasmaHex;
      if (k === 'laser') return p.laserHex;
      if (k === 'blade') return p.bladeHex;
      if (k === 'emp') return p.empHex;
      if (k === 'smoke') return 'rgba(148, 163, 184, 0.42)';
      if (k === 'accent') return p.accentHex;
      if (k === 'muted') return p.muted;
      return p.warningHex;
    };

    // 4c. True 3D Projectiles (using real simulated proj.z!)
    for (const proj of state.projectiles) {
      const z = proj.z;
      const head = this.project(proj.x, proj.y, z);
      if (!head.visible) continue;

      if (proj.kind === 'mortar') {
        const trailPts = (proj.trail || []).map((t) => this.project(t.x, t.y, t.z ?? z));
        queue.push({
          depth: head.depth,
          draw: (c) => {
            if (trailPts.length > 1) {
              c.save();
              c.strokeStyle = '#fb923c';
              c.globalAlpha = 0.48;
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
            const rad = Math.max(3.6, (6.5 * this.focalLen) / head.depth);
            c.fillStyle = '#fb923c';
            c.beginPath();
            c.arc(head.sx, head.sy, rad, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#fef3c7';
            c.beginPath();
            c.arc(head.sx, head.sy, rad * 0.42, 0, Math.PI * 2);
            c.fill();
          }
        });
      } else if (proj.kind === 'emp') {
        const trailPts = (proj.trail || []).map((t) => this.project(t.x, t.y, t.z ?? z));
        const rad = Math.max(4, (7 * this.focalLen) / head.depth);
        queue.push({
          depth: head.depth,
          draw: (c) => {
            if (trailPts.length > 1) {
              c.save();
              c.strokeStyle = p.empHex;
              c.globalAlpha = 0.55;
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
            c.save();
            c.fillStyle = p.empHex;
            c.globalAlpha = 0.35;
            c.beginPath();
            c.arc(head.sx, head.sy, rad * 1.65, 0, Math.PI * 2);
            c.fill();
            c.globalAlpha = 1;
            c.beginPath();
            c.arc(head.sx, head.sy, rad, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#f5f3ff';
            c.beginPath();
            c.arc(head.sx, head.sy, rad * 0.42, 0, Math.PI * 2);
            c.fill();
            c.restore();
          }
        });
      } else if (proj.kind === 'missile') {
        const trailPts = (proj.trail || []).map((t) => this.project(t.x, t.y, t.z ?? z));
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
        const tail = this.project(
          proj.x - (proj.vx / Math.max(1, proj.speed)) * 14,
          proj.y - (proj.vy / Math.max(1, proj.speed)) * 14,
          z - (proj.vz / Math.max(1, proj.speed)) * 14
        );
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

    // 4d. 3D Sniper Laser Beams (slanted z1 -> z2!), Beam Blade Slashes & Shockwaves
    for (const b of state.beams) {
      const a = this.project(b.x1, b.y1, b.z1 ?? b.z);
      const e = this.project(b.x2, b.y2, b.z2 ?? b.z);
      if (!a.visible || !e.visible) continue;
      const alpha = Math.max(0, b.life / b.maxLife);
      const col = colorByKey(b.colorKey);
      queue.push({
        depth: (a.depth + e.depth) * 0.5 - 12,
        draw: (c) => {
          c.save();
          if (this.quality === 'high') {
            c.strokeStyle = col;
            c.globalAlpha = alpha * 0.45;
            c.lineWidth = b.width * 2.5;
            c.lineCap = 'round';
            c.beginPath();
            c.moveTo(a.sx, a.sy);
            c.lineTo(e.sx, e.sy);
            c.stroke();
          }
          c.strokeStyle = col;
          c.globalAlpha = alpha * 0.92;
          c.lineWidth = b.width;
          c.beginPath();
          c.moveTo(a.sx, a.sy);
          c.lineTo(e.sx, e.sy);
          c.stroke();
          c.strokeStyle = '#ffffff';
          c.globalAlpha = alpha;
          c.lineWidth = Math.max(1.2, b.width * 0.42);
          c.stroke();
          c.restore();
        }
      });
    }

    for (const sl of state.slashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      const sz = sl.z ?? getTerrainHeight(arena, sl.x, sl.y) + 16;
      const segs = 12;
      const pts: ProjectedPt[] = [];
      for (let i = 0; i <= segs; i++) {
        const ang = sl.angle - sl.arc * 0.5 + (i / segs) * sl.arc;
        const pt = this.project(sl.x + Math.cos(ang) * sl.radius * 0.85, sl.y + Math.sin(ang) * sl.radius * 0.85, sz);
        if (pt.visible) pts.push(pt);
      }
      if (pts.length > 1) {
        const midDepth = pts[Math.floor(pts.length / 2)].depth;
        const col = colorByKey(sl.colorKey);
        queue.push({
          depth: midDepth - 14,
          draw: (c) => {
            c.save();
            c.strokeStyle = col;
            c.globalAlpha = alpha * 0.88;
            c.lineWidth = 7 * alpha + 2.5;
            c.lineCap = 'round';
            c.beginPath();
            c.moveTo(pts[0].sx, pts[0].sy);
            for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].sx, pts[i].sy);
            c.stroke();
            c.strokeStyle = '#ecfdf5';
            c.globalAlpha = alpha;
            c.lineWidth = 2.2;
            c.stroke();
            c.restore();
          }
        });
      }
    }

    for (const sw of state.shockwaves) {
      const u = 1 - sw.life / sw.maxLife;
      const rad = Math.max(5, sw.maxRadius * u);
      const center = this.project(sw.x, sw.y, sw.z);
      if (!center.visible) continue;
      const col = colorByKey(sw.colorKey);
      queue.push({
        depth: center.depth - 8,
        draw: (c) => {
          this.drawGroundCircle(c, sw.x, sw.y, rad, sw.z, col, Math.max(0, 1 - u) * 0.82, false);
        }
      });
    }

    // 4e. 3D Particles & Floating Damage Popups
    for (const pt of state.particles) {
      if (this.quality === 'light' && pt.colorKey === 'smoke') continue;
      const pz = pt.z ?? getTerrainHeight(arena, pt.x, pt.y) + 14 + (1 - pt.life / pt.maxLife) * 24;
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
      const pz = (pop.z ?? getTerrainHeight(arena, pop.x, pop.y) + 38) + (1 - pop.life / pop.maxLife) * 24;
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

    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) item.draw(ctx);

    // 5. Compact Tactical Kill Feed Overlay (top-right)
    const recentFeed = state.killFeed.filter((k) => state.time - k.time < 7.0).slice(0, 4);
    if (recentFeed.length > 0) {
      ctx.save();
      ctx.font = '600 11.5px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'right';
      recentFeed.forEach((kf, idx) => {
        const age = state.time - kf.time;
        const alpha = age > 5.5 ? Math.max(0, (7 - age) / 1.5) : 0.92;
        const yPos = 22 + idx * 19;
        const textW = ctx.measureText(kf.text).width + 14;
        ctx.globalAlpha = alpha * 0.72;
        ctx.fillStyle = 'rgba(8, 13, 22, 0.85)';
        ctx.fillRect(arena.width - textW - 10, yPos - 12, textW, 16);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colorByKey(kf.colorKey);
        ctx.fillText(kf.text, arena.width - 17, yPos);
      });
      ctx.restore();
    }

    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'left';
    ctx.fillText('3D 視角：拖曳旋轉 · 滾輪縮放 · 點擊機甲切換追尾', 12, arena.height - 10);

    ctx.restore();
  }

  /**
   * Renders an interactive standalone 3D rotating turntable showcase of a single customized OKE!
   */
  public renderShowcase(cfg: ShowcaseMechConfig3D, spinAngle: number): void {
    const w = 360;
    const h = 230;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    const p = this.palette;

    this.halfW = w * 0.5;
    this.halfH = h * 0.56;
    this.focalLen = 460;
    this.targetX = 0;
    this.targetY = 0;
    this.targetZ = 14;
    this.yaw = spinAngle;
    this.pitch = 0.42;
    this.distance = 128;
    this.computeCameraBasis(0, 0);

    ctx.save();
    ctx.scale(targetW / w, targetH / h);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(1, p.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    this.drawGroundCircle(ctx, 0, 0, 32, 0, p.playerHex, 0.55, false);
    this.drawGroundCircle(ctx, 0, 0, 22, 0, p.accentHex, 0.3, true);

    const queue: DrawItem[] = [];
    this.pushMechModelGeometry(queue, {
      x: 0,
      y: 0,
      zBase: cfg.chassisId === 'hover' ? 5 : 0,
      angle: 0.35,
      stride: 0,
      chassisId: cfg.chassisId,
      primaryWeapon: cfg.primaryWeapon,
      secondaryWeapon: cfg.secondaryWeapon,
      auxModule: cfg.auxModule,
      armorType: cfg.armorType,
      baseRgb: p.playerBase,
      darkRgb: p.metalDark,
      visorRgb: [220, 245, 255],
      time: spinAngle * 2,
      muzzleFlash: false,
      muzzleKind: null,
      thrusterActive: cfg.auxModule === 'overdrive' || cfg.chassisId === 'hover',
      shieldActive: cfg.auxModule === 'shield',
      ecmActive: cfg.auxModule === 'ecm'
    });

    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) item.draw(ctx);

    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'left';
    ctx.fillText('3D 實裝展示台（可拖曳旋轉檢視武裝與模組）', 10, h - 8);
    ctx.restore();
  }

  private drawGroundCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    z: number,
    stroke: string,
    alpha: number,
    dashed: boolean
  ): void {
    const segs = 26;
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.6;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const pt = this.project(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius, z);
      if (!pt.visible) continue;
      if (!started) {
        ctx.moveTo(pt.sx, pt.sy);
        started = true;
      } else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawTerrainCircle(
    ctx: CanvasRenderingContext2D,
    arena: ArenaDef,
    cx: number,
    cy: number,
    radius: number,
    stroke: string,
    alpha: number,
    dashed: boolean
  ): void {
    const segs = 26;
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.6;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const vx = cx + Math.cos(ang) * radius;
      const vy = cy + Math.sin(ang) * radius;
      const vz = getTerrainHeight(arena, vx, vy) + 1.4;
      const pt = this.project(vx, vy, vz);
      if (!pt.visible) continue;
      if (!started) {
        ctx.moveTo(pt.sx, pt.sy);
        started = true;
      } else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawFloorSensors(
    ctx: CanvasRenderingContext2D,
    arena: ArenaDef,
    mech: MechRuntimeState,
    overlays: RenderOverlays
  ): void {
    const p = this.palette;

    const drawRing3D = (radius: number, stroke: string, alpha: number, dashed = true) => {
      this.drawTerrainCircle(ctx, arena, mech.x, mech.y, radius, stroke, alpha, dashed);
    };

    const drawCone3D = (dir: string, fov: number, range: number, isHit: boolean, isPreview: boolean) => {
      const offsets: Record<string, number> = { front: 0, right: Math.PI / 2, rear: Math.PI, left: -Math.PI / 2, all: 0 };
      const base = mech.angle + (offsets[dir] ?? 0);
      const half = dir === 'all' ? Math.PI : ((fov * Math.PI) / 180) / 2;
      const origin = this.project(mech.x, mech.y, getTerrainHeight(arena, mech.x, mech.y) + 1.8);
      if (!origin.visible) return;

      const segs = 14;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(origin.sx, origin.sy);
      for (let i = 0; i <= segs; i++) {
        const ang = base - half + (i / segs) * (half * 2);
        const vx = mech.x + Math.cos(ang) * range;
        const vy = mech.y + Math.sin(ang) * range;
        const pt = this.project(vx, vy, getTerrainHeight(arena, vx, vy) + 1.8);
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
      } else if (sel.type === 'SCAN_COVER') {
        drawRing3D(Number(prm.range) || 120, p.warningHex, 0.55, true);
      } else if (sel.type === 'SCAN_THREAT' && overlays.showThreat) {
        drawRing3D(Number(prm.range) || 135, p.warningHex, 0.65, true);
      }
    }

    for (const sens of mech.lastActiveSensors) {
      if (sens.kind === 'cone') drawCone3D(sens.dir, sens.fov, sens.range, sens.hit, false);
      else if (sens.kind === 'cover') {
        drawRing3D(sens.range, sens.hit ? p.warningHex : p.muted, sens.hit ? 0.55 : 0.2, true);
      } else if (sens.kind === 'threat' && overlays.showThreat) {
        drawRing3D(sens.range, sens.hit ? p.enemyHex : p.warningHex, sens.hit ? 0.72 : 0.25, false);
      } else if (sens.kind === 'wall') {
        const ex = mech.x + Math.cos(sens.angle) * sens.range;
        const ey = mech.y + Math.sin(sens.angle) * sens.range;
        const a = this.project(mech.x, mech.y, mech.z + 6);
        const b = this.project(ex, ey, getTerrainHeight(arena, ex, ey) + 6);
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
