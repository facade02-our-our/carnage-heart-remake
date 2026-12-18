/**
 * =========================================================================
 * Carnage Heart V4 — True Hardware WebGL 3D Tactical & Showcase Renderer
 * =========================================================================
 * - Zero external dependencies (100% offline single-file HTML compatible!)
 * - Real GPU Z-buffer (DEPTH_TEST), Phong + Rim + Emissive + Distance Fog GLSL shaders
 * - Static VBO caching for 4-5x large arenas (high-res terrain + slow zones + architecture)
 * - Biome-specific 3D architecture: Cryo-Spires, Cryo Silos, Cooling Stacks,
 *   Corporate Skyscrapers with glowing window grids, Quantum HQ Core, Walkable Skybridges
 * - Articulated multi-part 3D OKE mechs with mounted weapons & Garage turntable showcase
 * - Crisp 2D HUD overlay layer + Interactive Tactical Minimap + Orbit/Pan/Zoom/Follow camera
 */

// --- Compact Mat4 & Vec3 Helpers (Column-Major for WebGL) ---
function m4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function m4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function m4LookAt(ex, ey, ez, tx, ty, tz, ux, uy, uz) {
  let zx = ex - tx;
  let zy = ey - ty;
  let zz = ez - tz;
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;

  let xx = uy * zz - uz * zy;
  let xy = uz * zx - ux * zz;
  let xz = ux * zy - uy * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * ex + xy * ey + xz * ez),
    -(yx * ex + yy * ey + yz * ez),
    -(zx * ex + zy * ey + zz * ez),
    1
  ]);
}

function m4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4];
    const b1 = b[c * 4 + 1];
    const b2 = b[c * 4 + 2];
    const b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

// --- Dynamic Float32 Geometry Builder (10 floats/vert for Solid, 7 floats/vert for FX) ---
class MeshBuilder {
  constructor(stride, initialVerts = 4096) {
    this.stride = stride;
    this.data = new Float32Array(initialVerts * stride);
    this.count = 0;
  }

  reset() {
    this.count = 0;
  }

  ensure(addVerts) {
    const needed = (this.count + addVerts) * this.stride;
    if (needed <= this.data.length) return;
    let nextLen = this.data.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Float32Array(nextLen);
    next.set(this.data.subarray(0, this.count * this.stride));
    this.data = next;
  }

  pushSolidTri(p0, p1, p2, r, g, b, emissive = 0, customN = null) {
    this.ensure(3);
    let nx, ny, nz;
    if (customN) {
      nx = customN[0];
      ny = customN[1];
      nz = customN[2];
    } else {
      const ux = p1[0] - p0[0];
      const uy = p1[1] - p0[1];
      const uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0];
      const vy = p2[1] - p0[1];
      const vz = p2[2] - p0[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
    }
    let o = this.count * 10;
    const d = this.data;
    d[o] = p0[0]; d[o + 1] = p0[1]; d[o + 2] = p0[2]; d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz; d[o + 6] = r; d[o + 7] = g; d[o + 8] = b; d[o + 9] = emissive;
    o += 10;
    d[o] = p1[0]; d[o + 1] = p1[1]; d[o + 2] = p1[2]; d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz; d[o + 6] = r; d[o + 7] = g; d[o + 8] = b; d[o + 9] = emissive;
    o += 10;
    d[o] = p2[0]; d[o + 1] = p2[1]; d[o + 2] = p2[2]; d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz; d[o + 6] = r; d[o + 7] = g; d[o + 8] = b; d[o + 9] = emissive;
    this.count += 3;
  }

  pushSolidVert(x, y, z, nx, ny, nz, r, g, b, emissive = 0) {
    this.ensure(1);
    const o = this.count * 10;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz;
    d[o + 6] = r; d[o + 7] = g; d[o + 8] = b; d[o + 9] = emissive;
    this.count += 1;
  }

  pushSolidQuad(p0, p1, p2, p3, r, g, b, emissive = 0) {
    this.pushSolidTri(p0, p1, p2, r, g, b, emissive);
    this.pushSolidTri(p0, p2, p3, r, g, b, emissive);
  }

  pushBox(cx, cy, cz, sx, sy, sz, yaw, r, g, b, emissive = 0, pitch = 0) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cyaw = Math.cos(yaw);
    const syaw = Math.sin(yaw);
    const cp = pitch ? Math.cos(pitch) : 1;
    const sp = pitch ? Math.sin(pitch) : 0;

    const xf = (lx, ly, lz) => {
      // Pitch around Y then Yaw around Z
      const px = lx * cp + lz * sp;
      const pz = -lx * sp + lz * cp;
      return [cx + px * cyaw - ly * syaw, cy + px * syaw + ly * cyaw, cz + pz];
    };

    const v000 = xf(-hx, -hy, -hz);
    const v100 = xf(hx, -hy, -hz);
    const v110 = xf(hx, hy, -hz);
    const v010 = xf(-hx, hy, -hz);
    const v001 = xf(-hx, -hy, hz);
    const v101 = xf(hx, -hy, hz);
    const v111 = xf(hx, hy, hz);
    const v011 = xf(-hx, hy, hz);

    // Top (+Z) slightly brighter, Bottom (-Z) slightly darker for crisp readability
    this.pushSolidQuad(v001, v101, v111, v011, Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08), emissive);
    this.pushSolidQuad(v000, v010, v110, v100, r * 0.72, g * 0.72, b * 0.72, emissive);
    // +X (front)
    this.pushSolidQuad(v100, v110, v111, v101, r, g, b, emissive);
    // -X (back)
    this.pushSolidQuad(v010, v000, v001, v011, r * 0.88, g * 0.88, b * 0.88, emissive);
    // +Y (right)
    this.pushSolidQuad(v110, v010, v011, v111, r * 0.94, g * 0.94, b * 0.94, emissive);
    // -Y (left)
    this.pushSolidQuad(v000, v100, v101, v001, r * 0.94, g * 0.94, b * 0.94, emissive);
  }

  pushCylinder(cx, cy, z0, z1, rBot, rTop, segs, r, g, b, emissive = 0, rotOffset = 0) {
    for (let i = 0; i < segs; i++) {
      const a0 = rotOffset + (i / segs) * Math.PI * 2;
      const a1 = rotOffset + ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [cx + c0 * rBot, cy + s0 * rBot, z0];
      const b1 = [cx + c1 * rBot, cy + s1 * rBot, z0];
      const t1 = [cx + c1 * rTop, cy + s1 * rTop, z1];
      const t0 = [cx + c0 * rTop, cy + s0 * rTop, z1];
      this.pushSolidQuad(b0, b1, t1, t0, r, g, b, emissive);
      if (rTop > 0.2) {
        this.pushSolidTri([cx, cy, z1], t0, t1, Math.min(1, r * 1.12), Math.min(1, g * 1.12), Math.min(1, b * 1.12), emissive, [0, 0, 1]);
      }
    }
  }

  pushFxTri(p0, p1, p2, r, g, b, a) {
    this.ensure(3);
    let o = this.count * 7;
    const d = this.data;
    d[o] = p0[0]; d[o + 1] = p0[1]; d[o + 2] = p0[2]; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
    o += 7;
    d[o] = p1[0]; d[o + 1] = p1[1]; d[o + 2] = p1[2]; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
    o += 7;
    d[o] = p2[0]; d[o + 1] = p2[1]; d[o + 2] = p2[2]; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
    this.count += 3;
  }

  pushFxQuad(p0, p1, p2, p3, r, g, b, a) {
    this.pushFxTri(p0, p1, p2, r, g, b, a);
    this.pushFxTri(p0, p2, p3, r, g, b, a);
  }

  pushFxRing(cx, cy, cz, rIn, rOut, segs, r, g, b, a) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.pushFxQuad(
        [cx + c0 * rIn, cy + s0 * rIn, cz],
        [cx + c0 * rOut, cy + s0 * rOut, cz],
        [cx + c1 * rOut, cy + s1 * rOut, cz],
        [cx + c1 * rIn, cy + s1 * rIn, cz],
        r, g, b, a
      );
    }
  }

  pushFxDome(cx, cy, cz, radius, segsLon, segsLat, r, g, b, a) {
    for (let lat = 0; lat < segsLat; lat++) {
      const th0 = (lat / segsLat) * Math.PI * 0.52;
      const th1 = ((lat + 1) / segsLat) * Math.PI * 0.52;
      const r0 = Math.cos(th0) * radius;
      const z0 = cz + Math.sin(th0) * radius;
      const r1 = Math.cos(th1) * radius;
      const z1 = cz + Math.sin(th1) * radius;
      for (let lon = 0; lon < segsLon; lon++) {
        const ph0 = (lon / segsLon) * Math.PI * 2;
        const ph1 = ((lon + 1) / segsLon) * Math.PI * 2;
        const p00 = [cx + Math.cos(ph0) * r0, cy + Math.sin(ph0) * r0, z0];
        const p10 = [cx + Math.cos(ph1) * r0, cy + Math.sin(ph1) * r0, z0];
        const p11 = [cx + Math.cos(ph1) * r1, cy + Math.sin(ph1) * r1, z1];
        const p01 = [cx + Math.cos(ph0) * r1, cy + Math.sin(ph0) * r1, z1];
        this.pushFxQuad(p00, p10, p11, p01, r, g, b, a);
      }
    }
  }

  pushFxBeam(x1, y1, z1, x2, y2, z2, width, r, g, b, a) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2d = Math.hypot(dx, dy) || 1;
    const px = (-dy / len2d) * width;
    const py = (dx / len2d) * width;
    // Horizontal ribbon + Vertical ribbon (crossed X-beam looks thick from every angle!)
    this.pushFxQuad([x1 - px, y1 - py, z1], [x1 + px, y1 + py, z1], [x2 + px, y2 + py, z2], [x2 - px, y2 - py, z2], r, g, b, a);
    this.pushFxQuad([x1, y1, z1 - width], [x1, y1, z1 + width], [x2, y2, z2 + width], [x2, y2, z2 - width], r, g, b, a);
  }

  subarray() {
    return this.data.subarray(0, this.count * this.stride);
  }
}

// --- GLSL Shaders ---
const SOLID_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec3 aColor;
attribute float aEmissive;

uniform mat4 uViewProj;
uniform vec3 uCamPos;

varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec3 vColor;
varying float vEmissive;
varying float vCamDist;

void main() {
  vWorldPos = aPos;
  vNorm = aNorm;
  vColor = aColor;
  vEmissive = aEmissive;
  vCamDist = distance(aPos, uCamPos);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const SOLID_FS = `
precision mediump float;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;

varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec3 vColor;
varying float vEmissive;
varying float vCamDist;

void main() {
  vec3 N = normalize(vNorm);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 H = normalize(L + V);

  float ndl = max(dot(N, L), 0.0);
  float hemi = clamp(N.z * 0.5 + 0.5, 0.0, 1.0);
  vec3 amb = mix(uGroundAmb, uSkyAmb, hemi);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.34;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8) * 0.24;

  vec3 lit = vColor * (amb + uSunColor * ndl * 0.85) + uSunColor * spec + uSkyAmb * rim;
  vec3 col = mix(lit, vColor * 1.25, clamp(vEmissive, 0.0, 1.0));

  float fogFactor = 1.0 - exp(-pow(vCamDist * uFogDensity, 1.55));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.78));
  gl_FragColor = vec4(col, 1.0);
}
`;

const FX_VS = `
attribute vec3 aPos;
attribute vec4 aColor;
uniform mat4 uViewProj;
varying vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const FX_FS = `
precision mediump float;
varying vec4 vColor;
void main() {
  gl_FragColor = vColor;
}
`;

function compileGlProgram(gl, vsSrc, fsSrc) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    console.warn('VS compile error:', gl.getShaderInfoLog(vs));
    return null;
  }
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    console.warn('FS compile error:', gl.getShaderInfoLog(fs));
    return null;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('Program link error:', gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

class BattleRenderer3D {
  constructor(overlayCanvas, enableControls = true) {
    this.canvas = overlayCanvas;
    this.enableControls = enableControls;
    this.ctx = overlayCanvas.getContext('2d');
    this.glCanvas = null;
    this.gl = null;
    this.webglReady = false;

    // Create dedicated WebGL canvas directly underneath the 2D HUD overlay canvas
    const parent = overlayCanvas.parentElement;
    if (parent) {
      if (getComputedStyle(parent).position === 'static') {
        parent.style.position = 'relative';
      }
      const glC = document.createElement('canvas');
      glC.className = 'ch-webgl-layer';
      glC.style.position = 'absolute';
      glC.style.inset = '0';
      glC.style.width = '100%';
      glC.style.height = '100%';
      glC.style.pointerEvents = 'none';
      glC.style.zIndex = '0';
      overlayCanvas.style.position = 'relative';
      overlayCanvas.style.zIndex = '1';
      overlayCanvas.style.background = 'transparent';
      parent.insertBefore(glC, overlayCanvas);
      this.glCanvas = glC;
      this.initWebGL(glC);
    }

    this.palette = this.readThemePalette();
    this.quality = 'high';
    this.cameraMode = 'tactical';

    // Camera state tuned for V4 4-5x large arenas (1680x1040 ~ 1840x1120)
    this.yaw = 0.0;
    this.pitch = 0.68;
    this.distance = 1080;
    this.panOffsetX = 0;
    this.panOffsetY = 0;
    this.targetX = 840;
    this.targetY = 520;
    this.targetZ = 18;
    this.camX = 840;
    this.camY = 1200;
    this.camZ = 700;
    this.viewProj = m4Identity();
    this.viewW = 900;
    this.viewH = 540;
    this.mechPickBounds = [];
    this.minimapRect = null;
    this.lastArena = null;

    // Reusable dynamic geometry builders
    this.dynSolid = new MeshBuilder(10, 14000);
    this.dynFxAlpha = new MeshBuilder(7, 8000);
    this.dynFxAdd = new MeshBuilder(7, 8000);

    // Static arena VBO cache
    this.arenaCacheKey = '';
    this.arenaSolidBuf = null;
    this.arenaSolidCount = 0;
    this.arenaFxBuf = null;
    this.arenaFxCount = 0;

    // Showcase turntable cache
    this.showcaseSolid = new MeshBuilder(10, 4000);
    this.showcaseFx = new MeshBuilder(7, 2000);

    if (this.enableControls) {
      this.setupPointerControls();
    }
  }

  initWebGL(glC) {
    try {
      const gl = glC.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
        || glC.getContext('experimental-webgl', { antialias: true, alpha: false });
      if (!gl) return;
      const solidProg = compileGlProgram(gl, SOLID_VS, SOLID_FS);
      const fxProg = compileGlProgram(gl, FX_VS, FX_FS);
      if (!solidProg || !fxProg) return;

      this.gl = gl;
      this.solidProg = solidProg;
      this.fxProg = fxProg;

      this.solidLocs = {
        aPos: gl.getAttribLocation(solidProg, 'aPos'),
        aNorm: gl.getAttribLocation(solidProg, 'aNorm'),
        aColor: gl.getAttribLocation(solidProg, 'aColor'),
        aEmissive: gl.getAttribLocation(solidProg, 'aEmissive'),
        uViewProj: gl.getUniformLocation(solidProg, 'uViewProj'),
        uCamPos: gl.getUniformLocation(solidProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(solidProg, 'uSunDir'),
        uSunColor: gl.getUniformLocation(solidProg, 'uSunColor'),
        uSkyAmb: gl.getUniformLocation(solidProg, 'uSkyAmb'),
        uGroundAmb: gl.getUniformLocation(solidProg, 'uGroundAmb'),
        uFogColor: gl.getUniformLocation(solidProg, 'uFogColor'),
        uFogDensity: gl.getUniformLocation(solidProg, 'uFogDensity')
      };

      this.fxLocs = {
        aPos: gl.getAttribLocation(fxProg, 'aPos'),
        aColor: gl.getAttribLocation(fxProg, 'aColor'),
        uViewProj: gl.getUniformLocation(fxProg, 'uViewProj')
      };

      this.dynSolidBuf = gl.createBuffer();
      this.dynFxAlphaBuf = gl.createBuffer();
      this.dynFxAddBuf = gl.createBuffer();
      this.arenaSolidBuf = gl.createBuffer();
      this.arenaFxBuf = gl.createBuffer();

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      this.webglReady = true;
    } catch (err) {
      console.warn('WebGL init failed, using 2D HUD fallback:', err);
      this.webglReady = false;
    }
  }

  setVisible(vis) {
    if (this.glCanvas) {
      this.glCanvas.style.display = vis ? 'block' : 'none';
    }
  }

  setupPointerControls() {
    let dragMode = null; // 'orbit' | 'pan'
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      // Check minimap click-to-pan first!
      if (e.button === 0 && this.tryMinimapClick(e.clientX, e.clientY)) {
        return;
      }
      if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
        dragMode = 'pan';
      } else if (e.button === 0) {
        dragMode = 'orbit';
      }
      lastX = e.clientX;
      lastY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragMode) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === 'orbit') {
        this.yaw += dx * 0.0075;
        this.pitch = Math.max(0.20, Math.min(1.42, this.pitch + dy * 0.0065));
      } else if (dragMode === 'pan') {
        const panScale = this.distance * 0.0014;
        const rightX = Math.cos(this.yaw);
        const rightY = Math.sin(this.yaw);
        const fwdX = Math.sin(this.yaw);
        const fwdY = -Math.cos(this.yaw);
        this.panOffsetX -= (dx * rightX - dy * fwdX) * panScale;
        this.panOffsetY -= (dx * rightY - dy * fwdY) * panScale;
        this.clampPan();
      }
    });

    window.addEventListener('mouseup', () => {
      dragMode = null;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.91;
        this.distance = Math.max(220, Math.min(2200, this.distance * factor));
      },
      { passive: false }
    );

    // --- Mobile Multi-Touch Camera Controls (1-finger orbit / minimap, 2-finger pinch zoom & pan) ---
    let touchMode = null; // 'orbit' | 'minimap' | 'pinch'
    let tLastX = 0;
    let tLastY = 0;
    let pinchDist = 0;
    let pinchMidX = 0;
    let pinchMidY = 0;

    const getPinchMetrics = (touches) => {
      const a = touches[0];
      const b = touches[1];
      return {
        dist: Math.max(10, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)),
        midX: (a.clientX + b.clientX) * 0.5,
        midY: (a.clientY + b.clientY) * 0.5
      };
    };

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          const t = e.touches[0];
          if (this.tryMinimapClick(t.clientX, t.clientY)) {
            touchMode = 'minimap';
            e.preventDefault();
            return;
          }
          touchMode = 'orbit';
          tLastX = t.clientX;
          tLastY = t.clientY;
          e.preventDefault();
        } else if (e.touches.length >= 2) {
          touchMode = 'pinch';
          const m = getPinchMetrics(e.touches);
          pinchDist = m.dist;
          pinchMidX = m.midX;
          pinchMidY = m.midY;
          e.preventDefault();
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!touchMode) return;
        e.preventDefault();
        if (touchMode === 'minimap' && e.touches.length === 1) {
          this.tryMinimapClick(e.touches[0].clientX, e.touches[0].clientY);
          return;
        }
        if (touchMode === 'orbit' && e.touches.length === 1) {
          const t = e.touches[0];
          const dx = t.clientX - tLastX;
          const dy = t.clientY - tLastY;
          tLastX = t.clientX;
          tLastY = t.clientY;
          this.yaw += dx * 0.0085;
          this.pitch = Math.max(0.20, Math.min(1.42, this.pitch + dy * 0.0072));
        } else if (e.touches.length >= 2) {
          if (touchMode !== 'pinch') {
            touchMode = 'pinch';
            const m0 = getPinchMetrics(e.touches);
            pinchDist = m0.dist;
            pinchMidX = m0.midX;
            pinchMidY = m0.midY;
            return;
          }
          const m = getPinchMetrics(e.touches);
          const zoomFactor = pinchDist / m.dist;
          this.distance = Math.max(220, Math.min(2200, this.distance * zoomFactor));
          const dx = m.midX - pinchMidX;
          const dy = m.midY - pinchMidY;
          const panScale = this.distance * 0.0016;
          const rightX = Math.cos(this.yaw);
          const rightY = Math.sin(this.yaw);
          const fwdX = Math.sin(this.yaw);
          const fwdY = -Math.cos(this.yaw);
          this.panOffsetX -= (dx * rightX - dy * fwdX) * panScale;
          this.panOffsetY -= (dx * rightY - dy * fwdY) * panScale;
          this.clampPan();
          pinchDist = m.dist;
          pinchMidX = m.midX;
          pinchMidY = m.midY;
        }
      },
      { passive: false }
    );

    const onTouchEnd = (e) => {
      if (e.touches.length === 1) {
        touchMode = 'orbit';
        tLastX = e.touches[0].clientX;
        tLastY = e.touches[0].clientY;
      } else if (e.touches.length === 0) {
        touchMode = null;
      }
    };
    this.canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
  }

  clampPan() {
    if (!this.lastArena) return;
    const maxX = this.lastArena.width * 0.48;
    const maxY = this.lastArena.height * 0.48;
    this.panOffsetX = Math.max(-maxX, Math.min(maxX, this.panOffsetX));
    this.panOffsetY = Math.max(-maxY, Math.min(maxY, this.panOffsetY));
  }

  tryMinimapClick(clientX, clientY) {
    if (!this.minimapRect || !this.lastArena) return false;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const m = this.minimapRect;
    if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) {
      const wx = ((x - m.x) / m.w) * this.lastArena.width;
      const wy = ((y - m.y) / m.h) * this.lastArena.height;
      this.cameraMode = 'tactical';
      this.panOffsetX = wx - this.lastArena.width * 0.5;
      this.panOffsetY = wy - this.lastArena.height * 0.5;
      this.clampPan();
      return true;
    }
    return false;
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode === 'tactical') {
      this.yaw = 0.0;
      this.pitch = 0.68;
      this.distance = 1120;
      this.panOffsetX = 0;
      this.panOffsetY = 0;
    } else if (mode === 'cinematic') {
      this.yaw = -0.42;
      this.pitch = 0.34;
      this.distance = 620;
      this.panOffsetX = 0;
      this.panOffsetY = 0;
    } else if (mode === 'follow') {
      this.pitch = 0.42;
      this.distance = 420;
    }
  }

  getCameraMode() {
    return this.cameraMode;
  }

  setQuality(q) {
    if (this.quality !== q) {
      this.quality = q;
      this.arenaCacheKey = '';
    }
  }

  getQuality() {
    return this.quality;
  }

  invalidateTheme() {
    this.palette = this.readThemePalette();
    this.arenaCacheKey = '';
  }

  readThemePalette() {
    const cs = getComputedStyle(document.documentElement);
    const get = (v, fb) => cs.getPropertyValue(v).trim() || fb;
    const themeKey = document.documentElement.dataset.theme || 'dark';
    return {
      themeKey,
      player: get('--player', '#38bdf8'),
      enemy: get('--enemy', '#f87171'),
      accent: get('--accent', '#60a5fa'),
      warning: get('--warning', '#f59e0b'),
      success: get('--success', '#22c55e'),
      danger: get('--danger', '#ef4444'),
      muted: get('--text-muted', '#94a3b8'),
      text: get('--text', '#f1f5f9')
    };
  }

  pickMechAtClientPoint(clientX, clientY, extraRadius = 0) {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let bestId = null;
    let bestD = Infinity;
    for (const b of this.mechPickBounds) {
      const d = Math.hypot(px - b.sx, py - b.sy);
      if (d <= b.r + extraRadius && d < bestD) {
        bestD = d;
        bestId = b.id;
      }
    }
    return bestId;
  }

  projectToScreen(wx, wy, wz) {
    const m = this.viewProj;
    const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
    const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (cw <= 0.1) return null;
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const ndcZ = cz / cw;
    return {
      sx: (ndcX * 0.5 + 0.5) * this.viewW,
      sy: (0.5 - ndcY * 0.5) * this.viewH,
      depth: cw,
      visible: ndcX >= -1.15 && ndcX <= 1.15 && ndcY >= -1.15 && ndcY <= 1.15 && ndcZ >= -1 && ndcZ <= 1
    };
  }

  getBiomeLighting(biome) {
    const theme = this.palette.themeKey;
    if (theme === 'retro') {
      return {
        clear: [0.02, 0.08, 0.04],
        fog: [0.02, 0.09, 0.05],
        fogDensity: 0.00034,
        sunDir: [0.45, -0.55, 0.72],
        sunCol: [0.45, 1.0, 0.55],
        skyAmb: [0.16, 0.42, 0.22],
        groundAmb: [0.05, 0.16, 0.08],
        lowCol: [0.04, 0.16, 0.08],
        highCol: [0.10, 0.36, 0.18],
        gridCol: [0.15, 0.65, 0.32, 0.28]
      };
    }
    if (theme === 'light') {
      return {
        clear: [0.80, 0.87, 0.94],
        fog: [0.82, 0.88, 0.95],
        fogDensity: 0.00026,
        sunDir: [0.5, -0.45, 0.78],
        sunCol: [1.0, 0.98, 0.94],
        skyAmb: [0.58, 0.66, 0.78],
        groundAmb: [0.32, 0.36, 0.42],
        lowCol: [0.68, 0.74, 0.81],
        highCol: [0.88, 0.92, 0.96],
        gridCol: [0.22, 0.35, 0.52, 0.22]
      };
    }
    if (biome === 'io') {
      return {
        clear: [0.11, 0.05, 0.05],
        fog: [0.14, 0.06, 0.05],
        fogDensity: 0.00032,
        sunDir: [0.55, -0.4, 0.72],
        sunCol: [1.0, 0.74, 0.46],
        skyAmb: [0.42, 0.24, 0.18],
        groundAmb: [0.18, 0.09, 0.07],
        lowCol: [0.18, 0.10, 0.09],
        highCol: [0.44, 0.23, 0.15],
        gridCol: [0.95, 0.48, 0.16, 0.18]
      };
    }
    if (biome === 'ganymede_core') {
      return {
        clear: [0.04, 0.07, 0.14],
        fog: [0.05, 0.09, 0.17],
        fogDensity: 0.00028,
        sunDir: [0.42, -0.52, 0.74],
        sunCol: [0.88, 0.94, 1.0],
        skyAmb: [0.26, 0.38, 0.58],
        groundAmb: [0.11, 0.15, 0.23],
        lowCol: [0.13, 0.17, 0.24],
        highCol: [0.24, 0.30, 0.40],
        gridCol: [0.28, 0.78, 0.98, 0.26]
      };
    }
    if (biome === 'ganymede') {
      return {
        clear: [0.05, 0.08, 0.14],
        fog: [0.07, 0.10, 0.18],
        fogDensity: 0.00030,
        sunDir: [0.48, -0.46, 0.75],
        sunCol: [0.90, 0.93, 1.0],
        skyAmb: [0.28, 0.36, 0.50],
        groundAmb: [0.12, 0.15, 0.20],
        lowCol: [0.15, 0.19, 0.26],
        highCol: [0.30, 0.37, 0.48],
        gridCol: [0.45, 0.72, 0.95, 0.20]
      };
    }
    // Europa icy glacial default
    return {
      clear: [0.05, 0.10, 0.18],
      fog: [0.07, 0.14, 0.24],
      fogDensity: 0.00030,
      sunDir: [0.45, -0.5, 0.74],
      sunCol: [0.92, 0.98, 1.0],
      skyAmb: [0.30, 0.46, 0.64],
      groundAmb: [0.12, 0.20, 0.30],
      lowCol: [0.15, 0.26, 0.38],
      highCol: [0.44, 0.64, 0.80],
      gridCol: [0.35, 0.82, 1.0, 0.20]
    };
  }

  ensureArenaStaticMesh(arena) {
    const key = `${arena.id}:${this.palette.themeKey}:${this.quality}:${this.webglReady ? 'gl' : 'sw'}`;
    if (this.arenaCacheKey === key) return;
    this.arenaCacheKey = key;

    const solid = new MeshBuilder(10, 18000);
    const fx = new MeshBuilder(7, 8000);
    const L = this.getBiomeLighting(arena.biome);

    // 1. High-resolution undulating terrain mesh with baked slow-terrain zones!
    const cols = !this.webglReady ? 18 : this.quality === 'light' ? 24 : 42;
    const rows = !this.webglReady ? 12 : this.quality === 'light' ? 15 : 26;
    const dx = arena.width / cols;
    const dy = arena.height / rows;

    const verts = [];
    for (let r = 0; r <= rows; r++) {
      const row = [];
      const wy = r * dy;
      for (let c = 0; c <= cols; c++) {
        const wx = c * dx;
        const wz = getTerrainHeight(arena, wx, wy);
        const n = getTerrainNormal(arena, wx, wy);
        const tElev = Math.max(0, Math.min(1, wz / 42));
        let cr = L.lowCol[0] + (L.highCol[0] - L.lowCol[0]) * tElev;
        let cg = L.lowCol[1] + (L.highCol[1] - L.lowCol[1]) * tElev;
        let cb = L.lowCol[2] + (L.highCol[2] - L.lowCol[2]) * tElev;
        let em = 0;

        // Subtle urban tile checker on Ganymede corporate plazas
        if (arena.biome === 'ganymede_core' || arena.biome === 'ganymede') {
          const checker = ((Math.floor(wx / 92) + Math.floor(wy / 92)) & 1) === 0 ? 1.06 : 0.93;
          cr *= checker;
          cg *= checker;
          cb *= checker;
        }

        // Blend slow terrain zones right into terrain surface color!
        const zone = getTerrainZoneAt(arena, wx, wy);
        if (zone) {
          const zdx = (wx - zone.x) / zone.radiusX;
          const zdy = (wy - zone.y) / zone.radiusY;
          const edge = Math.max(0, 1 - Math.hypot(zdx, zdy));
          const blend = Math.min(0.88, 0.35 + edge * 0.65);
          if (zone.kind === 'slush') {
            cr = cr * (1 - blend) + 0.12 * blend;
            cg = cg * (1 - blend) + 0.56 * blend;
            cb = cb * (1 - blend) + 0.82 * blend;
            em = 0.14 * blend;
          } else if (zone.kind === 'ash') {
            cr = cr * (1 - blend) + 0.68 * blend;
            cg = cg * (1 - blend) + 0.28 * blend;
            cb = cb * (1 - blend) + 0.08 * blend;
            em = 0.22 * blend;
          } else {
            cr = cr * (1 - blend) + 0.34 * blend;
            cg = cg * (1 - blend) + 0.32 * blend;
            cb = cb * (1 - blend) + 0.29 * blend;
          }
        }
        row.push({ x: wx, y: wy, z: wz, nx: n.nx, ny: n.ny, nz: n.nz, r: cr, g: cg, b: cb, em });
      }
      verts.push(row);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = verts[r][c];
        const b = verts[r][c + 1];
        const d = verts[r + 1][c + 1];
        const e = verts[r + 1][c];
        solid.pushSolidVert(a.x, a.y, a.z, a.nx, a.ny, a.nz, a.r, a.g, a.b, a.em);
        solid.pushSolidVert(b.x, b.y, b.z, b.nx, b.ny, b.nz, b.r, b.g, b.b, b.em);
        solid.pushSolidVert(d.x, d.y, d.z, d.nx, d.ny, d.nz, d.r, d.g, d.b, d.em);
        solid.pushSolidVert(a.x, a.y, a.z, a.nx, a.ny, a.nz, a.r, a.g, a.b, a.em);
        solid.pushSolidVert(d.x, d.y, d.z, d.nx, d.ny, d.nz, d.r, d.g, d.b, d.em);
        solid.pushSolidVert(e.x, e.y, e.z, e.nx, e.ny, e.nz, e.r, e.g, e.b, e.em);
      }
    }

    // 2. Terrain tactical grid lines & glowing perimeter deck border
    const gc = L.gridCol;
    const gridStep = arena.biome === 'ganymede_core' ? 160 : 200;
    for (let x = gridStep; x < arena.width; x += gridStep) {
      for (let y = 0; y < arena.height; y += 80) {
        const y2 = Math.min(arena.height, y + 80);
        const z1 = getTerrainHeight(arena, x, y) + 0.8;
        const z2 = getTerrainHeight(arena, x, y2) + 0.8;
        fx.pushFxQuad([x - 1.5, y, z1], [x + 1.5, y, z1], [x + 1.5, y2, z2], [x - 1.5, y2, z2], gc[0], gc[1], gc[2], gc[3]);
      }
    }
    for (let y = gridStep; y < arena.height; y += gridStep) {
      for (let x = 0; x < arena.width; x += 80) {
        const x2 = Math.min(arena.width, x + 80);
        const z1 = getTerrainHeight(arena, x, y) + 0.8;
        const z2 = getTerrainHeight(arena, x2, y) + 0.8;
        fx.pushFxQuad([x, y - 1.5, z1], [x, y + 1.5, z1], [x2, y + 1.5, z2], [x2, y - 1.5, z2], gc[0], gc[1], gc[2], gc[3]);
      }
    }

    // Perimeter low retaining walls + glowing boundary rails
    const wallCol = arena.biome === 'io' ? [0.32, 0.18, 0.14] : [0.22, 0.30, 0.42];
    solid.pushBox(arena.width * 0.5, -8, 12, arena.width + 16, 16, 24, 0, wallCol[0], wallCol[1], wallCol[2]);
    solid.pushBox(arena.width * 0.5, arena.height + 8, 12, arena.width + 16, 16, 24, 0, wallCol[0], wallCol[1], wallCol[2]);
    solid.pushBox(-8, arena.height * 0.5, 12, 16, arena.height + 16, 24, 0, wallCol[0], wallCol[1], wallCol[2]);
    solid.pushBox(arena.width + 8, arena.height * 0.5, 12, 16, arena.height + 16, 24, 0, wallCol[0], wallCol[1], wallCol[2]);

    // 3. Slow Terrain Zone visual rims & scattered 3D debris/ice chunks
    if (arena.terrainZones) {
      for (const z of arena.terrainZones) {
        const segs = 28;
        const col =
          z.kind === 'slush' ? [0.28, 0.82, 1.0, 0.48] : z.kind === 'ash' ? [1.0, 0.54, 0.15, 0.46] : [0.68, 0.64, 0.56, 0.44];
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          const x0 = z.x + Math.cos(a0) * z.radiusX;
          const y0 = z.y + Math.sin(a0) * z.radiusY;
          const x1 = z.x + Math.cos(a1) * z.radiusX;
          const y1 = z.y + Math.sin(a1) * z.radiusY;
          const ix0 = z.x + Math.cos(a0) * (z.radiusX - 8);
          const iy0 = z.y + Math.sin(a0) * (z.radiusY - 8);
          const ix1 = z.x + Math.cos(a1) * (z.radiusX - 8);
          const iy1 = z.y + Math.sin(a1) * (z.radiusY - 8);
          const gz0 = getTerrainHeight(arena, x0, y0) + 1.4;
          const gz1 = getTerrainHeight(arena, x1, y1) + 1.4;
          fx.pushFxQuad([ix0, iy0, gz0], [x0, y0, gz0], [x1, y1, gz1], [ix1, iy1, gz1], col[0], col[1], col[2], col[3]);
        }
        // Decorative low non-blocking pebbles/rubble/ice chunks inside slow zone
        const chunkCount = z.kind === 'rubble' ? 12 : 7;
        for (let k = 0; k < chunkCount; k++) {
          const ang = (k / chunkCount) * Math.PI * 2 + k * 0.7;
          const distF = 0.25 + ((k * 37) % 65) / 100;
          const rx = z.x + Math.cos(ang) * z.radiusX * distF;
          const ry = z.y + Math.sin(ang) * z.radiusY * distF;
          const rz = getTerrainHeight(arena, rx, ry);
          if (z.kind === 'rubble') {
            solid.pushBox(rx, ry, rz + 3, 14 + (k % 3) * 6, 10 + (k % 2) * 6, 6 + (k % 3) * 2, ang, 0.38, 0.36, 0.34);
          } else if (z.kind === 'slush') {
            solid.pushCylinder(rx, ry, rz, rz + 5, 9, 4, 5, 0.45, 0.82, 0.96, 0.15, ang);
          } else {
            solid.pushCylinder(rx, ry, rz, rz + 4, 11, 6, 5, 0.42, 0.20, 0.12, 0.18, ang);
          }
        }
      }
    }

    // 4. Corporate plaza illuminated runway / helipad rings on Ganymede Core
    if (arena.biome === 'ganymede_core' || arena.biome === 'ganymede') {
      const cx = arena.width * 0.5;
      const cy = arena.height * 0.5;
      const cz = getTerrainHeight(arena, cx, cy) + 1.4;
      fx.pushFxRing(cx, cy, cz, 148, 160, 36, 0.22, 0.82, 1.0, 0.42);
      fx.pushFxRing(cx, cy, cz, 260, 266, 40, 0.96, 0.68, 0.20, 0.28);
      // Spawn pad markings
      for (const sp of [...arena.playerSpawns, ...arena.enemySpawns]) {
        const sz = getTerrainHeight(arena, sp.x, sp.y) + 1.2;
        fx.pushFxRing(sp.x, sp.y, sz, 24, 30, 16, 0.35, 0.85, 1.0, 0.35);
      }
    }

    // 5. Biome-Accurate 3D Obstacles, Tall Pillars, Skyscrapers & Walkable Skybridges!
    for (const ob of arena.obstacles) {
      this.buildObstacleMesh(solid, fx, arena, ob);
    }

    this.arenaSolidData = solid.subarray().slice();
    this.arenaSolidCount = solid.count;
    this.arenaFxData = fx.subarray().slice();
    this.arenaFxCount = fx.count;

    if (this.webglReady && this.gl) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.arenaSolidBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.arenaSolidData, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.arenaFxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.arenaFxData, gl.STATIC_DRAW);
    }
  }

  buildObstacleMesh(solid, fx, arena, ob) {
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const gz = getTerrainHeight(arena, cx, cy) - 2;
    const h = getObstacleHeight(ob);
    const kind = ob.kind || (ob.low ? 'barrier' : 'rock');

    if (kind === 'ice_spire') {
      // Towering translucent hexagonal Cryo-Spire + flanking ice shards!
      const rad = Math.min(ob.w, ob.h) * 0.48;
      solid.pushCylinder(cx, cy, gz, gz + h * 0.72, rad, rad * 0.58, 6, 0.50, 0.84, 0.98, 0.16, 0.2);
      solid.pushCylinder(cx, cy, gz + h * 0.72, gz + h, rad * 0.58, 3.0, 6, 0.72, 0.94, 1.0, 0.38, 0.2);
      // 3 flanking crystalline shards at base
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.5;
        const sx = cx + Math.cos(a) * rad * 0.72;
        const sy = cy + Math.sin(a) * rad * 0.72;
        solid.pushCylinder(sx, sy, gz, gz + h * (0.38 + i * 0.08), rad * 0.46, 2.5, 5, 0.42, 0.78, 0.95, 0.22, a);
      }
      // Glowing outer crystal aura ring
      fx.pushFxRing(cx, cy, gz + 3, rad * 0.95, rad * 1.25, 6, 0.45, 0.92, 1.0, 0.36);
      return;
    }

    if (kind === 'silo') {
      // Industrial Cryo Fuel Silo Tower
      const rad = Math.min(ob.w, ob.h) * 0.46;
      solid.pushBox(cx, cy, gz + 12, ob.w * 0.96, ob.h * 0.96, 24, 0, 0.30, 0.38, 0.48);
      solid.pushCylinder(cx, cy, gz + 20, gz + h - 18, rad, rad * 0.96, 12, 0.68, 0.78, 0.86, 0.02);
      // Ribbed dark steel collar bands + glowing cyan gauge ring
      solid.pushCylinder(cx, cy, gz + h * 0.35, gz + h * 0.40, rad * 1.06, rad * 1.06, 12, 0.20, 0.28, 0.38);
      solid.pushCylinder(cx, cy, gz + h * 0.68, gz + h * 0.73, rad * 1.06, rad * 1.06, 12, 0.20, 0.28, 0.38);
      solid.pushCylinder(cx, cy, gz + h * 0.73, gz + h * 0.77, rad * 1.03, rad * 1.03, 12, 0.22, 0.84, 1.0, 0.85);
      // Domed cap + warning beacon
      solid.pushCylinder(cx, cy, gz + h - 18, gz + h, rad * 0.96, rad * 0.42, 12, 0.36, 0.46, 0.56);
      solid.pushBox(cx, cy, gz + h + 8, 8, 8, 16, 0, 1.0, 0.35, 0.22, 0.95);
      return;
    }

    if (kind === 'cooling_stack') {
      // Io Volcano Refinery Cooling Chimney with molten furnace vents & fiery top glow
      const rad = Math.min(ob.w, ob.h) * 0.48;
      solid.pushBox(cx, cy, gz + 18, ob.w * 0.96, ob.h * 0.96, 36, 0, 0.24, 0.16, 0.15);
      solid.pushCylinder(cx, cy, gz + 32, gz + h * 0.62, rad, rad * 0.68, 10, 0.34, 0.24, 0.21);
      solid.pushCylinder(cx, cy, gz + h * 0.62, gz + h, rad * 0.68, rad * 0.82, 10, 0.28, 0.20, 0.18);
      // Glowing magma rings at base and mouth
      solid.pushCylinder(cx, cy, gz + 34, gz + 44, rad * 1.02, rad * 1.0, 10, 1.0, 0.42, 0.10, 0.92);
      solid.pushCylinder(cx, cy, gz + h - 8, gz + h + 1, rad * 0.78, rad * 0.78, 10, 1.0, 0.48, 0.14, 0.95);
      return;
    }

    if (kind === 'skyscraper' || kind === 'building') {
      // Towering Illuminated Corporate Skyscraper / Facility Building!
      const isSky = kind === 'skyscraper';
      const bodyCol = isSky ? [0.16, 0.22, 0.32] : [0.22, 0.28, 0.38];
      const podiumH = isSky ? 34 : 24;
      // Armored ground lobby podium
      solid.pushBox(cx, cy, gz + podiumH * 0.5, ob.w, ob.h, podiumH, 0, 0.26, 0.32, 0.42);
      // Main tower shaft
      const shaftH = h - podiumH - (isSky ? 36 : 18);
      const sw = ob.w * 0.88;
      const sh = ob.h * 0.88;
      solid.pushBox(cx, cy, gz + podiumH + shaftH * 0.5, sw, sh, shaftH, 0, bodyCol[0], bodyCol[1], bodyCol[2]);
      // Illuminated horizontal glass window bands around all 4 facades!
      const floors = isSky ? 8 : 5;
      for (let f = 0; f < floors; f++) {
        const fz = gz + podiumH + 14 + (f / floors) * (shaftH - 18);
        const winCol = f % 3 === 0 ? [0.98, 0.78, 0.35] : [0.30, 0.84, 1.0];
        solid.pushBox(cx, cy, fz, sw + 2.2, sh * 0.82, 5.5, 0, winCol[0], winCol[1], winCol[2], 0.86);
        solid.pushBox(cx, cy, fz, sw * 0.82, sh + 2.2, 5.5, 0, winCol[0], winCol[1], winCol[2], 0.86);
      }
      // Upper architectural setback + glowing corporate crown & antenna
      const topZ = gz + podiumH + shaftH;
      const crownH = isSky ? 36 : 18;
      solid.pushBox(cx, cy, topZ + crownH * 0.5, sw * 0.68, sh * 0.68, crownH, 0, 0.22, 0.30, 0.42);
      solid.pushBox(cx, cy, topZ + crownH + 2, sw * 0.72, sh * 0.72, 4, 0, 0.28, 0.86, 1.0, 0.92);
      if (isSky) {
        solid.pushCylinder(cx, cy, topZ + crownH, topZ + crownH + 34, 4.5, 1.5, 6, 0.75, 0.84, 0.92);
        solid.pushBox(cx, cy, topZ + crownH + 36, 8, 8, 8, 0, 1.0, 0.28, 0.32, 1.0);
      }
      return;
    }

    if (kind === 'hq_core') {
      // Epic Central Corporate Quantum HQ Spire!
      const rad = Math.min(ob.w, ob.h) * 0.52;
      // Stepped octagonal base monument
      solid.pushCylinder(cx, cy, gz, gz + 34, rad * 1.12, rad * 0.98, 8, 0.22, 0.28, 0.38);
      solid.pushCylinder(cx, cy, gz + 34, gz + h - 55, rad * 0.82, rad * 0.62, 8, 0.14, 0.20, 0.32);
      // 4 glowing quantum energy conduit pillars
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) * 0.5 + Math.PI * 0.25;
        const px = cx + Math.cos(a) * rad * 0.74;
        const py = cy + Math.sin(a) * rad * 0.74;
        solid.pushBox(px, py, gz + h * 0.48, 12, 12, h * 0.78, a, 0.20, 0.86, 1.0, 0.92);
      }
      // Illuminated energy rings
      solid.pushCylinder(cx, cy, gz + 90, gz + 98, rad * 0.92, rad * 0.92, 16, 1.0, 0.72, 0.20, 0.95);
      solid.pushCylinder(cx, cy, gz + 165, gz + 173, rad * 0.82, rad * 0.82, 16, 0.25, 0.88, 1.0, 0.95);
      // Crown spire
      solid.pushCylinder(cx, cy, gz + h - 55, gz + h, rad * 0.62, 6, 8, 0.32, 0.42, 0.56);
      solid.pushCylinder(cx, cy, gz + h, gz + h + 32, 7, 1.5, 8, 0.35, 0.94, 1.0, 1.0);
      fx.pushFxRing(cx, cy, gz + 4, rad * 1.2, rad * 1.45, 24, 0.25, 0.88, 1.0, 0.45);
      return;
    }

    if (kind === 'pylon') {
      // Orbital Defense Antenna Pylon
      const rad = Math.min(ob.w, ob.h) * 0.42;
      solid.pushBox(cx, cy, gz + 14, ob.w * 0.9, ob.h * 0.9, 28, 0, 0.28, 0.34, 0.44);
      solid.pushCylinder(cx, cy, gz + 26, gz + h, rad * 0.65, rad * 0.18, 6, 0.42, 0.50, 0.62);
      for (const frac of [0.4, 0.65, 0.85]) {
        const rz = gz + h * frac;
        const rr = rad * (1.0 - frac * 0.42);
        solid.pushCylinder(cx, cy, rz, rz + 6, rr, rr, 10, 0.22, 0.92, 0.72, 0.92);
      }
      return;
    }

    if (kind === 'skybridge') {
      // Elevated Transit / Gantry Skybridge (Walkable Underpass, Solid Overhead Deck blocking mortars!)
      const underZ = ob.underpassZ ?? 58;
      const deckThick = Math.max(18, h - underZ);
      const colW = 14;
      const corners = [
        [ob.x + colW * 0.6, ob.y + colW * 0.6],
        [ob.x + ob.w - colW * 0.6, ob.y + colW * 0.6],
        [ob.x + colW * 0.6, ob.y + ob.h - colW * 0.6],
        [ob.x + ob.w - colW * 0.6, ob.y + ob.h - colW * 0.6]
      ];
      for (const [px, py] of corners) {
        const pgz = getTerrainHeight(arena, px, py) - 2;
        solid.pushBox(px, py, pgz + underZ * 0.52, colW, colW, underZ + 6, 0, 0.32, 0.38, 0.48);
      }
      // Overhead steel/glass bridge deck
      const deckMidZ = gz + underZ + deckThick * 0.42;
      solid.pushBox(cx, cy, deckMidZ, ob.w, ob.h, deckThick * 0.7, 0, 0.26, 0.34, 0.46);
      // Glowing safety side rails + underpass guidance strips
      solid.pushBox(cx, ob.y + 4, gz + underZ + deckThick * 0.82, ob.w + 2, 5, 6, 0, 0.96, 0.68, 0.20, 0.9);
      solid.pushBox(cx, ob.y + ob.h - 4, gz + underZ + deckThick * 0.82, ob.w + 2, 5, 6, 0, 0.96, 0.68, 0.20, 0.9);
      solid.pushBox(ob.x + 4, cy, gz + underZ + 3, 5, ob.h, 4, 0, 0.28, 0.86, 1.0, 0.85);
      solid.pushBox(ob.x + ob.w - 4, cy, gz + underZ + 3, 5, ob.h, 4, 0, 0.28, 0.86, 1.0, 0.85);
      return;
    }

    if (kind === 'container') {
      // Stacked Cargo Shipping Containers
      solid.pushBox(cx, cy, gz + h * 0.28, ob.w, ob.h, h * 0.56, 0, 0.24, 0.46, 0.66);
      solid.pushBox(cx, cy, gz + h * 0.78, ob.w * 0.92, ob.h * 0.88, h * 0.46, 0.04, 0.78, 0.46, 0.18);
      return;
    }

    if (kind === 'bunker') {
      // Heavy Armored Military Bunker
      solid.pushBox(cx, cy, gz + h * 0.45, ob.w, ob.h, h * 0.9, 0, 0.30, 0.28, 0.28);
      solid.pushBox(cx, cy, gz + h * 0.92, ob.w * 0.76, ob.h * 0.76, h * 0.24, 0, 0.40, 0.36, 0.34);
      solid.pushBox(cx, cy, gz + h * 0.66, ob.w + 2, ob.h * 0.5, 5, 0, 1.0, 0.45, 0.14, 0.9);
      return;
    }

    if (kind === 'barrier' || ob.low) {
      // Jumpable Tactical Low Wall with hazard stripe
      solid.pushBox(cx, cy, gz + h * 0.5, ob.w, ob.h, h, 0, 0.36, 0.42, 0.50);
      solid.pushBox(cx, cy, gz + h + 1.5, ob.w * 0.92, ob.h * 0.75, 3, 0, 0.96, 0.72, 0.18, 0.72);
      return;
    }

    // Default faceted natural rock/ice crag
    const rad = Math.min(ob.w, ob.h) * 0.52;
    const rockCol = arena.biome === 'io' ? [0.36, 0.22, 0.18] : [0.42, 0.56, 0.68];
    solid.pushCylinder(cx, cy, gz, gz + h * 0.72, rad, rad * 0.72, 7, rockCol[0], rockCol[1], rockCol[2], 0, 0.3);
    solid.pushCylinder(cx, cy, gz + h * 0.72, gz + h, rad * 0.72, rad * 0.28, 7, rockCol[0] * 1.15, rockCol[1] * 1.15, rockCol[2] * 1.15, 0, 0.6);
  }

  /**
   * Build high-detail articulated 3D OKE mech geometry (chassis + animated limbs + mounted weapons + aux!).
   */
  buildMechMesh(solid, fxAlpha, fxAdd, m, timeSec) {
    const isPlayer = m.team === 'player';
    const flash = m.hitFlashTimer > 0;
    const baseC = flash
      ? [1.0, 0.96, 0.85]
      : isPlayer
        ? [0.18, 0.62, 0.92]
        : [0.88, 0.24, 0.26];
    const trimC = flash
      ? [1.0, 1.0, 1.0]
      : isPlayer
        ? [0.76, 0.90, 1.0]
        : [1.0, 0.74, 0.54];
    const darkC = [0.16, 0.20, 0.26];
    const visorC = isPlayer ? [0.28, 0.96, 1.0] : [1.0, 0.34, 0.20];

    const x = m.x;
    const y = m.y;
    const z = m.z;
    const a = m.angle;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const localPt = (lx, ly, lz) => [x + lx * ca - ly * sa, y + lx * sa + ly * ca, z + lz];

    const walk = Math.sin(m.walkPhase || 0);
    const walkOpp = Math.sin((m.walkPhase || 0) + Math.PI);
    const chId = m.chassisId;

    // 1. Contact shadow disc projected onto terrain directly below mech
    const gz = m._showcase ? 0.5 : getTerrainHeight(this.lastArena, x, y) + 0.8;
    const altGap = Math.max(0, z - gz);
    const shRad = Math.max(8, (CHASSIS_CATALOG[chId]?.radius || 17) * (1.28 - altGap * 0.008));
    fxAlpha.pushFxRing(x, y, gz, 0.1, shRad, 14, 0.0, 0.0, 0.0, Math.max(0.14, 0.44 - altGap * 0.005));

    // 2. Chassis-specific Lower Body & Torso!
    let torsoZ = 20;
    let shoulderSpan = 13;

    if (chId === 'heavy') {
      // Bastion-T: Heavy Twin Caterpillar Tracked Tank + Angled Composite Hull + Massive Turret!
      torsoZ = 18;
      shoulderSpan = 16;
      const lt = localPt(0, -14, 6);
      const rt = localPt(0, 14, 6);
      solid.pushBox(lt[0], lt[1], lt[2], 36, 9, 11, a, 0.14, 0.16, 0.19);
      solid.pushBox(rt[0], rt[1], rt[2], 36, 9, 11, a, 0.14, 0.16, 0.19);
      // Track armor skirts
      const ls = localPt(0, -15, 9);
      const rs = localPt(0, 15, 9);
      solid.pushBox(ls[0], ls[1], ls[2], 32, 3, 6, a, baseC[0] * 0.85, baseC[1] * 0.85, baseC[2] * 0.85);
      solid.pushBox(rs[0], rs[1], rs[2], 32, 3, 6, a, baseC[0] * 0.85, baseC[1] * 0.85, baseC[2] * 0.85);
      // Armored lower hull & reactive front glacis
      const hull = localPt(0, 0, 10);
      solid.pushBox(hull[0], hull[1], hull[2], 30, 22, 10, a, baseC[0] * 0.9, baseC[1] * 0.9, baseC[2] * 0.9);
      // Heavy rotating turret
      const tur = localPt(-2, 0, 19);
      solid.pushBox(tur[0], tur[1], tur[2], 24, 20, 10, a, baseC[0], baseC[1], baseC[2]);
      const cap = localPt(-4, 0, 25);
      solid.pushBox(cap[0], cap[1], cap[2], 14, 14, 4, a, trimC[0], trimC[1], trimC[2]);
      const vis = localPt(10.5, 0, 20);
      solid.pushBox(vis[0], vis[1], vis[2], 3, 12, 3.5, a, visorC[0], visorC[1], visorC[2], 0.95);
    } else if (chId === 'quad') {
      // Arachnid-Q: 4 Articulated Spider Legs + Hex Core + Heavy Dorsal Turret!
      torsoZ = 21;
      shoulderSpan = 14;
      const legAngles = [0.65, 2.45, -0.65, -2.45];
      for (let i = 0; i < 4; i++) {
        const la = a + legAngles[i];
        const lift = (i % 2 === 0 ? walk : walkOpp) * 3.2;
        const hipX = x + Math.cos(la) * 10;
        const hipY = y + Math.sin(la) * 10;
        const kneeX = x + Math.cos(la) * 20;
        const kneeY = y + Math.sin(la) * 20;
        const footX = x + Math.cos(la) * 24;
        const footY = y + Math.sin(la) * 24;
        solid.pushBox((hipX + kneeX) * 0.5, (hipY + kneeY) * 0.5, z + 15 + lift * 0.4, 13, 4.5, 4.5, la, darkC[0], darkC[1], darkC[2], 0, -0.25);
        solid.pushBox((kneeX + footX) * 0.5, (kneeY + footY) * 0.5, z + 7 + Math.max(0, lift), 5, 4.5, 14, la, trimC[0] * 0.85, trimC[1] * 0.85, trimC[2] * 0.85, 0, 0.22);
      }
      // Hexagonal core chassis + heavy gun turret
      solid.pushCylinder(x, y, z + 12, z + 21, 13, 11, 6, baseC[0] * 0.9, baseC[1] * 0.9, baseC[2] * 0.9, 0, a);
      const tur = localPt(0, 0, 24);
      solid.pushBox(tur[0], tur[1], tur[2], 18, 16, 9, a, baseC[0], baseC[1], baseC[2]);
      const vis = localPt(9.5, 0, 24.5);
      solid.pushBox(vis[0], vis[1], vis[2], 3, 10, 3.5, a, visorC[0], visorC[1], visorC[2], 0.95);
    } else if (chId === 'hover') {
      // Strider-H: Low Aero Hover Hull + Glowing Thruster Skirt Rings + Sleek Turret!
      torsoZ = 16;
      shoulderSpan = 14;
      const hoverBob = Math.sin(timeSec * 6 + (m.slotIndex || 0)) * 1.4;
      // Glowing cyan hover thrust ring underneath!
      fxAdd.pushFxRing(x, y, z + 1 + hoverBob, 11, 19, 16, 0.22, 0.88, 1.0, 0.55);
      const skirt = localPt(0, 0, 7 + hoverBob);
      solid.pushBox(skirt[0], skirt[1], skirt[2], 30, 24, 7, a, darkC[0], darkC[1], darkC[2]);
      const hull = localPt(2, 0, 12 + hoverBob);
      solid.pushBox(hull[0], hull[1], hull[2], 26, 20, 6, a, baseC[0], baseC[1], baseC[2]);
      const nose = localPt(15, 0, 11 + hoverBob);
      solid.pushBox(nose[0], nose[1], nose[2], 8, 12, 4, a, trimC[0], trimC[1], trimC[2]);
      const tur = localPt(-2, 0, 19 + hoverBob);
      solid.pushBox(tur[0], tur[1], tur[2], 16, 14, 8, a, baseC[0] * 1.06, baseC[1] * 1.06, baseC[2] * 1.06);
      const vis = localPt(6.5, 0, 19.5 + hoverBob);
      solid.pushBox(vis[0], vis[1], vis[2], 3, 9, 3, a, visorC[0], visorC[1], visorC[2], 0.95);
      // Twin rear glowing vector thrusters
      for (const sy of [-6, 6]) {
        const th = localPt(-15, sy, 10 + hoverBob);
        solid.pushBox(th[0], th[1], th[2], 5, 4.5, 4.5, a, 0.25, 0.88, 1.0, 0.95);
      }
    } else {
      // Bipedal Mechs: light (Valkyrie-L sleek aero) & balanced (Vanguard-M armored OKE)
      const isLight = chId === 'light';
      torsoZ = isLight ? 21 : 22;
      shoulderSpan = isLight ? 11.5 : 14;
      const legStride = isLight ? 6.5 : 5.0;
      const hipW = isLight ? 6.5 : 7.5;
      // Left & Right animated articulated legs
      for (const side of [-1, 1]) {
        const phase = side < 0 ? walk : walkOpp;
        const foot = localPt(phase * legStride, side * hipW, 3);
        const shin = localPt(phase * legStride * 0.55, side * hipW, 9.5);
        const thigh = localPt(phase * legStride * 0.2, side * hipW, 15.5);
        solid.pushBox(foot[0], foot[1], foot[2], isLight ? 10 : 12, 5.5, 4, a, darkC[0], darkC[1], darkC[2]);
        solid.pushBox(shin[0], shin[1], shin[2], isLight ? 5.5 : 7, 5, 11, a, trimC[0] * 0.9, trimC[1] * 0.9, trimC[2] * 0.9);
        solid.pushBox(thigh[0], thigh[1], thigh[2], isLight ? 6 : 7.5, 5.5, 8, a, baseC[0] * 0.85, baseC[1] * 0.85, baseC[2] * 0.85);
      }
      // Pelvis & Armored Torso
      const pelv = localPt(0, 0, 17);
      solid.pushBox(pelv[0], pelv[1], pelv[2], 11, 14, 5, a, darkC[0], darkC[1], darkC[2]);
      const chest = localPt(1, 0, torsoZ + 2);
      solid.pushBox(chest[0], chest[1], chest[2], isLight ? 13 : 16, isLight ? 15 : 19, 11, a, baseC[0], baseC[1], baseC[2]);
      // Armored Pauldron Shoulders
      for (const side of [-1, 1]) {
        const sh = localPt(0, side * shoulderSpan, torsoZ + 5);
        solid.pushBox(sh[0], sh[1], sh[2], isLight ? 9 : 11, isLight ? 6 : 8, isLight ? 6 : 8, a, trimC[0], trimC[1], trimC[2]);
      }
      // Sensor Head + Glowing Visor
      const head = localPt(2, 0, torsoZ + 10.5);
      solid.pushBox(head[0], head[1], head[2], 9, 9, 6.5, a, trimC[0], trimC[1], trimC[2]);
      const vis = localPt(6.5, 0, torsoZ + 10.5);
      solid.pushBox(vis[0], vis[1], vis[2], 2.2, 7.5, 2.8, a, visorC[0], visorC[1], visorC[2], 0.98);
      // Light Valkyrie swept aero booster wings!
      if (isLight) {
        for (const side of [-1, 1]) {
          const wg = localPt(-8, side * 12, torsoZ + 4);
          solid.pushBox(wg[0], wg[1], wg[2], 6, 13, 2.2, a + side * 0.35, baseC[0] * 1.1, baseC[1] * 1.1, baseC[2] * 1.1);
        }
      }
      // Back thruster pack
      const pack = localPt(-8, 0, torsoZ + 2);
      solid.pushBox(pack[0], pack[1], pack[2], 6, 11, 9, a, darkC[0], darkC[1], darkC[2]);
      if (m.dashTimer > 0 || m.jumpTimer > 0) {
        const flame = localPt(-14, 0, torsoZ + 1);
        solid.pushBox(flame[0], flame[1], flame[2], 10, 6, 5, a, 0.35, 0.92, 1.0, 1.0);
      }
    }

    // 3. Dynamically Mounted Primary Weapon (Right Arm / Mount)
    const rWep = localPt(12, shoulderSpan, torsoZ + 1);
    if (m.primaryWeapon === 'laser') {
      solid.pushBox(rWep[0] + ca * 8, rWep[1] + sa * 8, rWep[2], 28, 4, 4.5, a, 0.72, 0.80, 0.88);
      solid.pushBox(rWep[0] + ca * 14, rWep[1] + sa * 14, rWep[2] + 1, 16, 2.2, 2.2, a, 0.25, 0.95, 1.0, 0.95);
    } else if (m.primaryWeapon === 'plasma') {
      solid.pushBox(rWep[0] + ca * 4, rWep[1] + sa * 4, rWep[2], 20, 6.5, 6.5, a, 0.28, 0.34, 0.44);
      solid.pushBox(rWep[0] + ca * 12, rWep[1] + sa * 12, rWep[2], 7, 5, 5, a, 1.0, 0.58, 0.16, 0.95);
    } else if (m.primaryWeapon === 'blade') {
      solid.pushBox(rWep[0], rWep[1], rWep[2], 10, 4, 4, a, darkC[0], darkC[1], darkC[2]);
      solid.pushBox(rWep[0] + ca * 14, rWep[1] + sa * 14, rWep[2], 22, 2.2, 4.2, a, isPlayer ? 0.30 : 1.0, isPlayer ? 0.95 : 0.32, isPlayer ? 1.0 : 0.75, 1.0);
    } else if (m.primaryWeapon === 'shotgun') {
      solid.pushBox(rWep[0] + ca * 3, rWep[1] + sa * 3, rWep[2], 16, 7.5, 5.5, a, 0.36, 0.40, 0.46);
    } else {
      // Pulse MG
      solid.pushBox(rWep[0] + ca * 5, rWep[1] + sa * 5, rWep[2], 20, 4.5, 4.5, a, 0.45, 0.50, 0.58);
    }

    // 4. Dynamically Mounted Secondary Weapon (Left Shoulder / Pod)
    if (m.secondaryWeapon && m.secondaryWeapon !== 'none') {
      const lPod = localPt(-1, -shoulderSpan, torsoZ + 9);
      if (m.secondaryWeapon === 'mortar') {
        // Angled Mortar Tube pointing upward!
        solid.pushBox(lPod[0], lPod[1], lPod[2] + 4, 15, 7, 7, a, 0.42, 0.46, 0.52, 0, -0.78);
        solid.pushBox(lPod[0] + ca * 5, lPod[1] + sa * 5, lPod[2] + 9, 4, 5, 5, a, 1.0, 0.65, 0.18, 0.85, -0.78);
      } else if (m.secondaryWeapon === 'emp') {
        solid.pushBox(lPod[0], lPod[1], lPod[2], 12, 8, 7, a, 0.30, 0.24, 0.48);
        solid.pushBox(lPod[0] + ca * 6, lPod[1] + sa * 6, lPod[2], 4, 6, 5, a, 0.72, 0.45, 1.0, 0.95);
      } else {
        // Missile / Heavy Missile pod
        const podW = m.secondaryWeapon === 'heavy_missile' ? 11 : 7.5;
        solid.pushBox(lPod[0], lPod[1], lPod[2], 12, podW, 8, a, 0.34, 0.38, 0.46);
        solid.pushBox(lPod[0] + ca * 6.2, lPod[1] + sa * 6.2, lPod[2], 2, podW - 2, 5, a, 0.95, 0.32, 0.25, 0.8);
      }
    }

    // 5. Aux Module Visual Accent (ECM Dish / Cooler Fins / Shield Emitter)
    if (m.auxModule === 'ecm') {
      const dish = localPt(-5, shoulderSpan * 0.6, torsoZ + 12);
      solid.pushCylinder(dish[0], dish[1], dish[2], dish[2] + 6, 2, 6, 8, 0.68, 0.45, 1.0, 0.7);
    } else if (m.auxModule === 'shield') {
      const em = localPt(2, -shoulderSpan - 2, torsoZ + 2);
      solid.pushBox(em[0], em[1], em[2], 12, 3.5, 12, a, 0.28, 0.84, 1.0, 0.65);
    }

    // 6. Active Aegis Shield Dome & ECM Pulse Rings!
    if (m.shieldActive && m.shield > 0) {
      const sRad = (CHASSIS_CATALOG[chId]?.radius || 17) + 13;
      fxAdd.pushFxDome(x, y, z + 4, sRad, 14, 6, 0.22, 0.85, 1.0, 0.26);
      fxAdd.pushFxRing(x, y, z + 5, sRad - 2, sRad + 1, 18, 0.45, 0.95, 1.0, 0.55);
    }
    if (m.ecmTimer > 0) {
      const pulse = 24 + ((timeSec * 65) % 42);
      fxAdd.pushFxRing(x, y, z + 16, pulse - 3, pulse, 20, 0.72, 0.42, 1.0, Math.max(0.1, 0.62 - pulse * 0.008));
    }
    if (m.muzzleFlashTimer > 0) {
      const mf = localPt(24, shoulderSpan * 0.6, torsoZ + 1);
      const fc = m.muzzleFlashKind === 'laser' ? [0.35, 0.96, 1.0] : [1.0, 0.82, 0.30];
      fxAdd.pushFxDome(mf[0], mf[1], mf[2] - 4, 8, 8, 4, fc[0], fc[1], fc[2], 0.75);
    }
  }

  render(state, overlays) {
    this.setVisible(true);
    this.lastArena = state.arena;

    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'light' ? 1.25 : 2);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(200, Math.round(rect.width || this.canvas.clientWidth || 800));
    const cssH = Math.max(150, Math.round(rect.height || this.canvas.clientHeight || 500));
    this.viewW = cssW;
    this.viewH = cssH;

    if (this.canvas.width !== Math.round(cssW * dpr) || this.canvas.height !== Math.round(cssH * dpr)) {
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
    }
    if (this.glCanvas) {
      const glW = Math.round(cssW * dpr);
      const glH = Math.round(cssH * dpr);
      if (this.glCanvas.width !== glW || this.glCanvas.height !== glH) {
        this.glCanvas.width = glW;
        this.glCanvas.height = glH;
      }
    }

    // Update 3D Camera Focus
    const focus =
      state.mechs.find((m) => m.id === overlays.focusedMechId && m.alive) ||
      state.mechs.find((m) => m.team === 'player' && m.alive) ||
      state.mechs[0];

    let goalX = state.arena.width * 0.5 + this.panOffsetX;
    let goalY = state.arena.height * 0.5 + this.panOffsetY;
    let goalZ = 22;

    if (this.cameraMode === 'follow' && focus) {
      goalX = focus.x;
      goalY = focus.y;
      goalZ = focus.z + 20;
      const desiredYaw = focus.angle + Math.PI * 0.5;
      this.yaw = normAngle(this.yaw + normAngle(desiredYaw - this.yaw) * 0.08);
    } else if (this.cameraMode === 'cinematic') {
      const alive = state.mechs.filter((m) => m.alive);
      if (alive.length > 0) {
        goalX = alive.reduce((s, m) => s + m.x, 0) / alive.length;
        goalY = alive.reduce((s, m) => s + m.y, 0) / alive.length;
        goalZ = alive.reduce((s, m) => s + m.z, 0) / alive.length + 18;
      }
      this.yaw += 0.0028;
    }

    this.targetX += (goalX - this.targetX) * 0.16;
    this.targetY += (goalY - this.targetY) * 0.16;
    this.targetZ += (goalZ - this.targetZ) * 0.16;

    const horiz = Math.cos(this.pitch) * this.distance;
    this.camX = this.targetX - Math.sin(this.yaw) * horiz;
    this.camY = this.targetY + Math.cos(this.yaw) * horiz;
    this.camZ = this.targetZ + Math.sin(this.pitch) * this.distance;

    const proj = m4Perspective((44 * Math.PI) / 180, cssW / cssH, 12, 5800);
    const view = m4LookAt(this.camX, this.camY, this.camZ, this.targetX, this.targetY, this.targetZ, 0, 0, 1);
    this.viewProj = m4Multiply(proj, view);

    // --- Pass 1: Build Arena + Dynamic 3D Meshes, then render via WebGL GPU (or Software 3D fallback!) ---
    this.ensureArenaStaticMesh(state.arena);
    this.buildDynamicScene(state, overlays);
    if (this.webglReady && this.gl) {
      this.renderWebGLScene(state);
    }

    // --- Pass 2: Crisp 2D Tactical HUD Overlay + Interactive Minimap (and Software 3D if no WebGL) ---
    this.renderHudOverlay(state, overlays, dpr, cssW, cssH);
  }

  buildDynamicScene(state, overlays) {
    this.dynSolid.reset();
    this.dynFxAlpha.reset();
    this.dynFxAdd.reset();

    // Build all alive mechs
    for (const m of state.mechs) {
      if (!m.alive) continue;
      this.buildMechMesh(this.dynSolid, this.dynFxAlpha, this.dynFxAdd, m, state.time);
      if (m.id === overlays.focusedMechId) {
        const gz = getTerrainHeight(state.arena, m.x, m.y) + 1.4;
        const r = (CHASSIS_CATALOG[m.chassisId]?.radius || 17) + 10;
        this.dynFxAdd.pushFxRing(m.x, m.y, gz, r, r + 3.5, 22, 0.98, 0.85, 0.25, 0.85);
      }
    }

    // Build 3D Projectiles & Mortar Parabolic Arcs!
    for (const p of state.projectiles) {
      const col =
        p.kind === 'mortar'
          ? [1.0, 0.62, 0.14]
          : p.kind === 'emp'
            ? [0.76, 0.44, 1.0]
            : p.kind === 'plasma'
              ? [1.0, 0.45, 0.18]
              : p.kind === 'missile'
                ? [1.0, 0.78, 0.26]
                : p.team === 'player'
                  ? [0.42, 0.94, 1.0]
                  : [1.0, 0.40, 0.36];
      const sz = p.kind === 'plasma' ? 6.5 : p.kind === 'mortar' ? 7 : p.kind === 'missile' || p.kind === 'emp' ? 5.5 : 3.5;
      this.dynSolid.pushBox(p.x, p.y, p.z, sz * 1.8, sz, sz, p.angle || 0, col[0], col[1], col[2], 0.96);

      if (p.trail && p.trail.length > 1) {
        for (let k = 1; k < p.trail.length; k++) {
          const a = p.trail[k - 1];
          const b = p.trail[k];
          const frac = k / p.trail.length;
          this.dynFxAdd.pushFxBeam(a.x, a.y, a.z, b.x, b.y, b.z, p.kind === 'mortar' ? 3.5 : 2.2, col[0], col[1], col[2], frac * 0.75);
        }
      }
      if (p.kind === 'mortar' && typeof p.targetX === 'number') {
        const tz = getTerrainHeight(state.arena, p.targetX, p.targetY) + 1.5;
        const br = p.blastRadius || 76;
        this.dynFxAdd.pushFxRing(p.targetX, p.targetY, tz, br - 4, br, 22, 1.0, 0.55, 0.12, 0.52);
      }
    }

    // Build 3D Sniper Laser Beams
    for (const b of state.beams) {
      const alpha = Math.max(0, b.life / (b.maxLife || 0.24));
      const c = b.team === 'player' ? [0.28, 0.95, 1.0] : [1.0, 0.30, 0.38];
      this.dynFxAdd.pushFxBeam(b.x1, b.y1, b.z1, b.x2, b.y2, b.z2, 5.5 * alpha + 1.5, c[0], c[1], c[2], alpha * 0.85);
      this.dynFxAdd.pushFxBeam(b.x1, b.y1, b.z1, b.x2, b.y2, b.z2, 2.0, 1.0, 1.0, 1.0, alpha);
    }

    // Build 3D Beam Blade Slash Arcs
    for (const sl of state.slashes) {
      const alpha = Math.max(0, sl.life / (sl.maxLife || 0.22));
      const c = sl.team === 'player' ? [0.25, 0.96, 1.0] : [1.0, 0.35, 0.72];
      const segs = 10;
      const a0 = sl.angle - sl.arc * 0.5;
      const sz = sl.z || 18;
      for (let i = 0; i < segs; i++) {
        const t0 = a0 + (i / segs) * sl.arc;
        const t1 = a0 + ((i + 1) / segs) * sl.arc;
        this.dynFxAdd.pushFxQuad(
          [sl.x + Math.cos(t0) * (sl.radius * 0.35), sl.y + Math.sin(t0) * (sl.radius * 0.35), sz],
          [sl.x + Math.cos(t0) * sl.radius, sl.y + Math.sin(t0) * sl.radius, sz + 4],
          [sl.x + Math.cos(t1) * sl.radius, sl.y + Math.sin(t1) * sl.radius, sz + 4],
          [sl.x + Math.cos(t1) * (sl.radius * 0.35), sl.y + Math.sin(t1) * (sl.radius * 0.35), sz],
          c[0], c[1], c[2], alpha * 0.72
        );
      }
    }

    // Build 3D Shockwaves
    for (const sw of state.shockwaves) {
      const frac = 1 - sw.life / (sw.maxLife || 0.36);
      const rad = Math.max(4, sw.maxRadius * frac);
      const alpha = Math.max(0, (1 - frac) * 0.85);
      const c = sw.colorKey === 'emp' ? [0.72, 0.45, 1.0] : sw.colorKey === 'muted' ? [0.85, 0.92, 1.0] : [1.0, 0.62, 0.18];
      this.dynFxAdd.pushFxRing(sw.x, sw.y, (sw.z || 10) + 1, Math.max(1, rad - 9), rad, 20, c[0], c[1], c[2], alpha);
    }

    // Build 3D Explosion / Debris / Mud Particles
    for (const pt of state.particles) {
      const alpha = Math.max(0, pt.life / (pt.maxLife || 0.4));
      const sz = (pt.size || 4) * (0.6 + alpha * 0.8);
      const c =
        pt.colorKey === 'player'
          ? [0.32, 0.88, 1.0]
          : pt.colorKey === 'enemy' || pt.colorKey === 'danger'
            ? [1.0, 0.36, 0.24]
            : pt.colorKey === 'emp'
              ? [0.76, 0.44, 1.0]
              : pt.colorKey === 'warning'
                ? [1.0, 0.72, 0.22]
                : [0.78, 0.84, 0.90];
      this.dynFxAdd.pushFxQuad(
        [pt.x - sz, pt.y, pt.z - sz],
        [pt.x + sz, pt.y, pt.z - sz],
        [pt.x + sz, pt.y, pt.z + sz],
        [pt.x - sz, pt.y, pt.z + sz],
        c[0], c[1], c[2], alpha * 0.85
      );
      this.dynFxAdd.pushFxQuad(
        [pt.x, pt.y - sz, pt.z - sz],
        [pt.x, pt.y + sz, pt.z - sz],
        [pt.x, pt.y + sz, pt.z + sz],
        [pt.x, pt.y - sz, pt.z + sz],
        c[0], c[1], c[2], alpha * 0.85
      );
    }
  }

  renderWebGLScene(state) {
    const gl = this.gl;
    const L = this.getBiomeLighting(state.arena.biome);
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    gl.clearColor(L.clear[0], L.clear[1], L.clear[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // --- Draw Solid Pass (Arena Static VBO + Dynamic Solid VBO) ---
    gl.useProgram(this.solidProg);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniformMatrix4fv(this.solidLocs.uViewProj, false, this.viewProj);
    gl.uniform3f(this.solidLocs.uCamPos, this.camX, this.camY, this.camZ);
    gl.uniform3f(this.solidLocs.uSunDir, L.sunDir[0], L.sunDir[1], L.sunDir[2]);
    gl.uniform3f(this.solidLocs.uSunColor, L.sunCol[0], L.sunCol[1], L.sunCol[2]);
    gl.uniform3f(this.solidLocs.uSkyAmb, L.skyAmb[0], L.skyAmb[1], L.skyAmb[2]);
    gl.uniform3f(this.solidLocs.uGroundAmb, L.groundAmb[0], L.groundAmb[1], L.groundAmb[2]);
    gl.uniform3f(this.solidLocs.uFogColor, L.fog[0], L.fog[1], L.fog[2]);
    gl.uniform1f(this.solidLocs.uFogDensity, L.fogDensity);

    this.drawSolidBuffer(this.arenaSolidBuf, this.arenaSolidCount);

    if (this.dynSolid.count > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynSolidBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.dynSolid.subarray(), gl.DYNAMIC_DRAW);
      this.drawSolidBuffer(this.dynSolidBuf, this.dynSolid.count);
    }

    // --- Draw Translucent Alpha Pass (Arena Grid/Zones + Ground Shadows) ---
    gl.useProgram(this.fxProg);
    gl.uniformMatrix4fv(this.fxLocs.uViewProj, false, this.viewProj);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.drawFxBuffer(this.arenaFxBuf, this.arenaFxCount);
    if (this.dynFxAlpha.count > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFxAlphaBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.dynFxAlpha.subarray(), gl.DYNAMIC_DRAW);
      this.drawFxBuffer(this.dynFxAlphaBuf, this.dynFxAlpha.count);
    }

    // --- Draw Additive Glow VFX Pass (Shields, Lasers, Blades, Trails, Explosions) ---
    if (this.dynFxAdd.count > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFxAddBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.dynFxAdd.subarray(), gl.DYNAMIC_DRAW);
      this.drawFxBuffer(this.dynFxAddBuf, this.dynFxAdd.count);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /**
   * Automatic Full-3D Software Triangle Rasterizer Fallback!
   * When hardware WebGL is disabled (e.g. headless browser or older GPU driver),
   * renders the EXACT same 3D skyscrapers, ice spires, articulated mechs, beams,
   * and Garage turntable directly onto the 2D canvas with depth sorting & lighting!
   */
  rasterizeSoftware3D(ctx, cssW, cssH, L, solidLists, fxLists) {
    const grad = ctx.createLinearGradient(0, 0, 0, cssH);
    const r0 = Math.round(L.clear[0] * 255), g0 = Math.round(L.clear[1] * 255), b0 = Math.round(L.clear[2] * 255);
    const r1 = Math.round(L.fog[0] * 255), g1 = Math.round(L.fog[1] * 255), b1 = Math.round(L.fog[2] * 255);
    grad.addColorStop(0, `rgb(${r0},${g0},${b0})`);
    grad.addColorStop(1, `rgb(${Math.min(255, r1 + 12)},${Math.min(255, g1 + 16)},${Math.min(255, b1 + 22)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cssW, cssH);

    const m = this.viewProj;
    const sunLen = Math.hypot(L.sunDir[0], L.sunDir[1], L.sunDir[2]) || 1;
    const lx = L.sunDir[0] / sunLen, ly = L.sunDir[1] / sunLen, lz = L.sunDir[2] / sunLen;
    const hw = cssW * 0.5, hh = cssH * 0.5;
    const tris = [];

    for (const arr of solidLists) {
      if (!arr || arr.length < 30) continue;
      for (let i = 0; i < arr.length; i += 30) {
        const x0 = arr[i], y0 = arr[i + 1], z0 = arr[i + 2];
        const x1 = arr[i + 10], y1 = arr[i + 11], z1 = arr[i + 12];
        const x2 = arr[i + 20], y2 = arr[i + 21], z2 = arr[i + 22];

        const w0 = m[3] * x0 + m[7] * y0 + m[11] * z0 + m[15];
        const w1 = m[3] * x1 + m[7] * y1 + m[11] * z1 + m[15];
        const w2 = m[3] * x2 + m[7] * y2 + m[11] * z2 + m[15];
        if (w0 <= 4 || w1 <= 4 || w2 <= 4) continue;

        const sx0 = ((m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]) / w0 + 1) * hw;
        const sy0 = (1 - (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]) / w0) * hh;
        const sx1 = ((m[0] * x1 + m[4] * y1 + m[8] * z1 + m[12]) / w1 + 1) * hw;
        const sy1 = (1 - (m[1] * x1 + m[5] * y1 + m[9] * z1 + m[13]) / w1) * hh;
        const sx2 = ((m[0] * x2 + m[4] * y2 + m[8] * z2 + m[12]) / w2 + 1) * hw;
        const sy2 = (1 - (m[1] * x2 + m[5] * y2 + m[9] * z2 + m[13]) / w2) * hh;

        // Fast viewport frustum reject
        if ((sx0 < -80 && sx1 < -80 && sx2 < -80) || (sx0 > cssW + 80 && sx1 > cssW + 80 && sx2 > cssW + 80)) continue;
        if ((sy0 < -80 && sy1 < -80 && sy2 < -80) || (sy0 > cssH + 80 && sy1 > cssH + 80 && sy2 > cssH + 80)) continue;

        const nx = arr[i + 3], ny = arr[i + 4], nz = arr[i + 5];
        const r = arr[i + 6], g = arr[i + 7], b = arr[i + 8], em = arr[i + 9];
        const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const hemi = Math.max(0, Math.min(1, nz * 0.5 + 0.5));
        const ar = L.groundAmb[0] + (L.skyAmb[0] - L.groundAmb[0]) * hemi + L.sunCol[0] * ndl * 0.82;
        const ag = L.groundAmb[1] + (L.skyAmb[1] - L.groundAmb[1]) * hemi + L.sunCol[1] * ndl * 0.82;
        const ab = L.groundAmb[2] + (L.skyAmb[2] - L.groundAmb[2]) * hemi + L.sunCol[2] * ndl * 0.82;
        const cr = Math.min(255, Math.round((r * ar * (1 - em) + r * 1.2 * em) * 255));
        const cg = Math.min(255, Math.round((g * ag * (1 - em) + g * 1.2 * em) * 255));
        const cb = Math.min(255, Math.round((b * ab * (1 - em) + b * 1.2 * em) * 255));

        const depth = (w0 + w1 + w2) * 0.3333;
        tris.push({ sx0, sy0, sx1, sy1, sx2, sy2, depth, fill: `rgb(${cr},${cg},${cb})` });
      }
    }

    tris.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      ctx.fillStyle = t.fill;
      ctx.beginPath();
      ctx.moveTo(t.sx0, t.sy0);
      ctx.lineTo(t.sx1, t.sy1);
      ctx.lineTo(t.sx2, t.sy2);
      ctx.closePath();
      ctx.fill();
    }

    // Draw FX triangles (beams, shields, explosions, ground rings)
    for (const arr of fxLists) {
      if (!arr || arr.length < 21) continue;
      for (let i = 0; i < arr.length; i += 21) {
        const x0 = arr[i], y0 = arr[i + 1], z0 = arr[i + 2];
        const x1 = arr[i + 7], y1 = arr[i + 8], z1 = arr[i + 9];
        const x2 = arr[i + 14], y2 = arr[i + 15], z2 = arr[i + 16];
        const w0 = m[3] * x0 + m[7] * y0 + m[11] * z0 + m[15];
        const w1 = m[3] * x1 + m[7] * y1 + m[11] * z1 + m[15];
        const w2 = m[3] * x2 + m[7] * y2 + m[11] * z2 + m[15];
        if (w0 <= 4 || w1 <= 4 || w2 <= 4) continue;
        const sx0 = ((m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]) / w0 + 1) * hw;
        const sy0 = (1 - (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]) / w0) * hh;
        const sx1 = ((m[0] * x1 + m[4] * y1 + m[8] * z1 + m[12]) / w1 + 1) * hw;
        const sy1 = (1 - (m[1] * x1 + m[5] * y1 + m[9] * z1 + m[13]) / w1) * hh;
        const sx2 = ((m[0] * x2 + m[4] * y2 + m[8] * z2 + m[12]) / w2 + 1) * hw;
        const sy2 = (1 - (m[1] * x2 + m[5] * y2 + m[9] * z2 + m[13]) / w2) * hh;
        const r = Math.round(arr[i + 3] * 255);
        const g = Math.round(arr[i + 4] * 255);
        const b = Math.round(arr[i + 5] * 255);
        const a = Math.max(0.05, Math.min(0.95, arr[i + 6]));
        ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawSolidBuffer(buf, count) {
    if (!buf || count <= 0) return;
    const gl = this.gl;
    const loc = this.solidLocs;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 10 * 4;
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.aNorm);
    gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(loc.aColor);
    gl.vertexAttribPointer(loc.aColor, 3, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(loc.aEmissive);
    gl.vertexAttribPointer(loc.aEmissive, 1, gl.FLOAT, false, stride, 9 * 4);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  drawFxBuffer(buf, count) {
    if (!buf || count <= 0) return;
    const gl = this.gl;
    const loc = this.fxLocs;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 7 * 4;
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.aColor);
    gl.vertexAttribPointer(loc.aColor, 4, gl.FLOAT, false, stride, 3 * 4);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  /**
   * Render crisp 2D HUD overlays on top of the WebGL 3D world:
   * - Mech nameplates, HP/Shield/Heat bars, slow-terrain status badges
   * - Target lock lines, mortar-blocked kill feed, arena biome badge
   * - Interactive bottom-right Tactical Minimap (click to pan camera!)
   */
  renderHudOverlay(state, overlays, dpr, cssW, cssH) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // If hardware WebGL is unavailable, automatically rasterize the full 3D scene in software!
    if (!this.webglReady) {
      const L = this.getBiomeLighting(state.arena.biome);
      this.rasterizeSoftware3D(
        ctx,
        cssW,
        cssH,
        L,
        [this.arenaSolidData, this.dynSolid.subarray()],
        [this.arenaFxData, this.dynFxAlpha.subarray(), this.dynFxAdd.subarray()]
      );
    }

    this.mechPickBounds = [];

    // Tactical Vector / Target Lock Lines
    if (overlays.showVectors) {
      for (const m of state.mechs) {
        if (!m.alive || !m.lockedTargetId) continue;
        const tgt = state.mechs.find((e) => e.id === m.lockedTargetId && e.alive);
        if (!tgt) continue;
        const p1 = this.projectToScreen(m.x, m.y, m.z + 18);
        const p2 = this.projectToScreen(tgt.x, tgt.y, tgt.z + 18);
        if (!p1 || !p2) continue;
        ctx.save();
        ctx.strokeStyle = m.team === 'player' ? 'rgba(56,189,248,0.28)' : 'rgba(248,113,113,0.22)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = m.id === overlays.focusedMechId ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Floating Mech Nameplates, HP/Shield/Heat Bars & Slow-Terrain Alerts
    for (const m of state.mechs) {
      if (!m.alive) continue;
      const bodyP = this.projectToScreen(m.x, m.y, m.z + 18);
      const topP = this.projectToScreen(m.x, m.y, m.z + 44);
      if (!bodyP || !topP || !bodyP.visible) continue;

      const pickR = Math.max(18, Math.min(44, 24000 / Math.max(250, bodyP.depth)));
      this.mechPickBounds.push({ id: m.id, sx: bodyP.sx, sy: bodyP.sy, r: pickR });

      const isFocus = m.id === overlays.focusedMechId;
      const barW = isFocus ? 64 : 52;
      const bx = Math.round(topP.sx - barW * 0.5);
      const by = Math.round(topP.sy - 14);

      // Name label
      ctx.font = `${isFocus ? '700 11px' : '600 10px'} "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      ctx.fillText(m.name, topP.sx + 1, by - 3);
      ctx.fillStyle = isFocus ? '#fde047' : m.team === 'player' ? '#7dd3fc' : '#fca5a5';
      ctx.fillText(m.name, topP.sx, by - 4);

      // HP Bar
      ctx.fillStyle = 'rgba(10,16,28,0.82)';
      ctx.fillRect(bx - 1, by, barW + 2, 6);
      const hpRatio = Math.max(0, m.hp / m.maxHp);
      ctx.fillStyle = m.team === 'player' ? '#22c55e' : '#ef4444';
      ctx.fillRect(bx, by + 1, Math.round(barW * hpRatio), 4);

      // Shield Bar (if equipped)
      if (m.shieldMax > 0) {
        const shRatio = Math.max(0, m.shield / m.shieldMax);
        ctx.fillStyle = 'rgba(10,16,28,0.8)';
        ctx.fillRect(bx, by + 6, barW, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx, by + 6, Math.round(barW * shRatio), 2.5);
      }

      // Heat Bar
      const heatRatio = Math.max(0, Math.min(1, m.heat / 100));
      ctx.fillStyle = m.overheated ? '#ef4444' : '#f59e0b';
      ctx.fillRect(bx, by + (m.shieldMax > 0 ? 9 : 6), Math.round(barW * heatRatio), 2.2);

      // Status Pills (Mud slowdown / Overheat / ECM)
      const tags = [];
      if (m.inTerrainZone && m.terrainSpeedMult < 0.9) {
        const pct = Math.round((1 - m.terrainSpeedMult) * 100);
        const zName = TERRAIN_ZONE_SPECS[m.inTerrainZone]?.shortName || '泥沼';
        tags.push(`${zName}-${pct}%`);
      }
      if (m.overheated) tags.push('過熱!');
      if (m.ecmTimer > 0) tags.push('ECM');
      if (tags.length > 0) {
        ctx.font = '700 9px monospace';
        ctx.fillStyle = m.overheated ? '#fca5a5' : '#fde68a';
        ctx.fillText(tags.join(' · '), topP.sx, by + 21);
      }
    }

    // Top-Left Arena & WebGL Badge
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
    ctx.fillRect(10, 10, 295, 42);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, 295, 42);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 12px "Noto Sans TC", sans-serif';
    ctx.fillText(`🌐 ${state.arena.name}`, 18, 28);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '10px monospace';
    const engineTag = this.webglReady ? 'WebGL 3D (GPU)' : '3D 軟體引擎';
    ctx.fillText(
      `${engineTag} · ${state.arena.width}×${state.arena.height}m (${state.arena.areaTag || '大戰場'})${state.mortarBlockedCount > 0 ? ` · 擋迫砲:${state.mortarBlockedCount}` : ''}`,
      18,
      44
    );

    // Top-Right Kill Feed & Tactical Event Callouts
    if (state.killFeed && state.killFeed.length > 0) {
      ctx.textAlign = 'right';
      ctx.font = '600 11px "Noto Sans TC", sans-serif';
      const maxShow = Math.min(4, state.killFeed.length);
      for (let i = 0; i < maxShow; i++) {
        const ev = state.killFeed[i];
        const age = state.time - ev.time;
        if (age > 9) continue;
        const alpha = Math.max(0.25, Math.min(1, 1 - (age - 5) / 4));
        ctx.fillStyle = `rgba(10, 16, 30, ${0.68 * alpha})`;
        const tw = Math.min(310, ctx.measureText(ev.text).width + 16);
        ctx.fillRect(cssW - tw - 10, 10 + i * 22, tw, 19);
        ctx.fillStyle = ev.text.includes('曲射受阻')
          ? `rgba(253, 224, 71, ${alpha})`
          : `rgba(226, 232, 240, ${alpha})`;
        ctx.fillText(ev.text, cssW - 18, 23 + i * 22);
      }
    }

    // Bottom-Right Interactive Tactical Minimap!
    this.renderMinimap(ctx, state, overlays, cssW, cssH);

    // Winner Banner
    if (state.winner) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
      ctx.fillRect(cssW * 0.5 - 150, cssH * 0.5 - 32, 300, 64);
      ctx.strokeStyle = state.winner === 'player' ? '#22c55e' : state.winner === 'enemy' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(cssW * 0.5 - 150, cssH * 0.5 - 32, 300, 64);
      ctx.font = '700 22px "Noto Sans TC", sans-serif';
      ctx.fillStyle = state.winner === 'player' ? '#4ade80' : state.winner === 'enemy' ? '#f87171' : '#fbbf24';
      const txt = state.winner === 'player' ? '我方小隊勝利！' : state.winner === 'enemy' ? '敵軍壓制獲勝' : '戰況平手';
      ctx.fillText(txt, cssW * 0.5, cssH * 0.5 + 8);
    }

    ctx.restore();
  }

  renderMinimap(ctx, state, overlays, cssW, cssH) {
    const mapW = Math.min(188, Math.round(cssW * 0.24));
    const mapH = Math.round((mapW * state.arena.height) / state.arena.width);
    const mx = cssW - mapW - 10;
    const my = cssH - mapH - 10;
    this.minimapRect = { x: mx, y: my, w: mapW, h: mapH };

    const sx = mapW / state.arena.width;
    const sy = mapH / state.arena.height;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 13, 24, 0.84)';
    ctx.fillRect(mx, my, mapW, mapH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(mx, my, mapW, mapH);

    // Slow terrain zones on minimap
    if (state.arena.terrainZones) {
      for (const z of state.arena.terrainZones) {
        ctx.fillStyle =
          z.kind === 'slush' ? 'rgba(56,189,248,0.28)' : z.kind === 'ash' ? 'rgba(245,158,11,0.30)' : 'rgba(148,163,184,0.28)';
        ctx.beginPath();
        ctx.ellipse(mx + z.x * sx, my + z.y * sy, z.radiusX * sx, z.radiusY * sy, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Obstacles (Tall mortar-blockers highlighted in bright cyan/amber!)
    for (const ob of state.arena.obstacles) {
      if (ob.kind === 'skybridge') {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(mx + ob.x * sx, my + ob.y * sy, Math.max(2, ob.w * sx), Math.max(2, ob.h * sy));
      } else {
        ctx.fillStyle = ob.blocksMortar || ob.tall ? 'rgba(125, 211, 252, 0.72)' : 'rgba(148, 163, 184, 0.45)';
        ctx.fillRect(mx + ob.x * sx, my + ob.y * sy, Math.max(2, ob.w * sx), Math.max(2, ob.h * sy));
      }
    }

    // Projectiles
    for (const p of state.projectiles) {
      ctx.fillStyle = p.kind === 'mortar' ? '#fbbf24' : p.team === 'player' ? '#7dd3fc' : '#fca5a5';
      ctx.fillRect(mx + p.x * sx - 1, my + p.y * sy - 1, 2.2, 2.2);
    }

    // Mechs
    for (const m of state.mechs) {
      if (!m.alive) continue;
      const px = mx + m.x * sx;
      const py = my + m.y * sy;
      ctx.fillStyle = m.team === 'player' ? '#38bdf8' : '#f87171';
      ctx.beginPath();
      ctx.arc(px, py, m.id === overlays.focusedMechId ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (m.id === overlays.focusedMechId) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Camera target crosshair on minimap
    const tx = mx + this.targetX * sx;
    const ty = my + this.targetY * sy;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx - 10, ty - 7, 20, 14);

    ctx.textAlign = 'left';
    ctx.font = '700 9px monospace';
    ctx.fillStyle = 'rgba(226,232,240,0.85)';
    ctx.fillText('MINIMAP (點擊定位鏡頭)', mx + 5, my + 11);
    ctx.restore();
  }

  /**
   * High-Detail WebGL 3D Garage Hangar Turntable Showcase!
   */
  renderShowcase(cfg, spinAngle) {
    this.setVisible(true);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(220, Math.round(rect.width || this.canvas.clientWidth || 320));
    const cssH = Math.max(170, Math.round(rect.height || this.canvas.clientHeight || 220));
    this.viewW = cssW;
    this.viewH = cssH;

    if (this.canvas.width !== Math.round(cssW * dpr) || this.canvas.height !== Math.round(cssH * dpr)) {
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
    }
    if (this.glCanvas) {
      const glW = Math.round(cssW * dpr);
      const glH = Math.round(cssH * dpr);
      if (this.glCanvas.width !== glW || this.glCanvas.height !== glH) {
        this.glCanvas.width = glW;
        this.glCanvas.height = glH;
      }
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const camDist = 92;
    this.camX = Math.cos(spinAngle) * camDist;
    this.camY = Math.sin(spinAngle) * camDist;
    this.camZ = 44;
    const proj = m4Perspective((40 * Math.PI) / 180, cssW / cssH, 4, 800);
    const view = m4LookAt(this.camX, this.camY, this.camZ, 0, 0, 17, 0, 0, 1);
    this.viewProj = m4Multiply(proj, view);

    this.showcaseSolid.reset();
    this.showcaseFx.reset();
    const fxAlpha = this.dynFxAlpha;
    fxAlpha.reset();

    // Illuminated Sci-Fi Hangar Turntable Pedestal
    this.showcaseSolid.pushCylinder(0, 0, -6, 0, 42, 38, 24, 0.16, 0.22, 0.32);
    this.showcaseSolid.pushCylinder(0, 0, -1, 0.6, 36, 36, 24, 0.22, 0.80, 1.0, 0.72);
    this.showcaseFx.pushFxRing(0, 0, 1.0, 26, 32, 24, 0.28, 0.90, 1.0, 0.45);

    const mockMech = {
      _showcase: true,
      id: 'preview',
      team: 'player',
      slotIndex: 0,
      chassisId: cfg.chassisId || 'balanced',
      primaryWeapon: cfg.primaryWeapon || 'mg',
      secondaryWeapon: cfg.secondaryWeapon || 'none',
      auxModule: cfg.auxModule || 'none',
      armorType: cfg.armorType || 'standard',
      x: 0,
      y: 0,
      z: cfg.chassisId === 'hover' ? 5 : 0.6,
      angle: 0.35,
      walkPhase: spinAngle * 2.2,
      shieldActive: cfg.auxModule === 'shield',
      shield: cfg.auxModule === 'shield' ? 100 : 0,
      ecmTimer: cfg.auxModule === 'ecm' ? 1 : 0,
      hitFlashTimer: 0,
      muzzleFlashTimer: 0,
      dashTimer: 0,
      jumpTimer: 0
    };
    this.buildMechMesh(this.showcaseSolid, fxAlpha, this.showcaseFx, mockMech, spinAngle * 1.5);

    if (this.webglReady && this.gl) {
      const gl = this.gl;
      gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      gl.clearColor(0.05, 0.09, 0.16, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.useProgram(this.solidProg);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.uniformMatrix4fv(this.solidLocs.uViewProj, false, this.viewProj);
      gl.uniform3f(this.solidLocs.uCamPos, this.camX, this.camY, this.camZ);
      gl.uniform3f(this.solidLocs.uSunDir, 0.55, -0.45, 0.72);
      gl.uniform3f(this.solidLocs.uSunColor, 0.96, 0.98, 1.0);
      gl.uniform3f(this.solidLocs.uSkyAmb, 0.34, 0.48, 0.68);
      gl.uniform3f(this.solidLocs.uGroundAmb, 0.14, 0.20, 0.30);
      gl.uniform3f(this.solidLocs.uFogColor, 0.05, 0.09, 0.16);
      gl.uniform1f(this.solidLocs.uFogDensity, 0.0008);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynSolidBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.showcaseSolid.subarray(), gl.DYNAMIC_DRAW);
      this.drawSolidBuffer(this.dynSolidBuf, this.showcaseSolid.count);

      gl.useProgram(this.fxProg);
      gl.uniformMatrix4fv(this.fxLocs.uViewProj, false, this.viewProj);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFxAddBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.showcaseFx.subarray(), gl.DYNAMIC_DRAW);
      this.drawFxBuffer(this.dynFxAddBuf, this.showcaseFx.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    } else {
      const hangarLight = {
        clear: [0.05, 0.09, 0.16],
        fog: [0.08, 0.14, 0.24],
        sunDir: [0.55, -0.45, 0.72],
        sunCol: [0.96, 0.98, 1.0],
        skyAmb: [0.34, 0.48, 0.68],
        groundAmb: [0.14, 0.20, 0.30]
      };
      this.rasterizeSoftware3D(
        ctx,
        cssW,
        cssH,
        hangarLight,
        [this.showcaseSolid.subarray()],
        [fxAlpha.subarray(), this.showcaseFx.subarray()]
      );
    }

    // Crisp showcase caption
    const ch = CHASSIS_CATALOG[cfg.chassisId] || CHASSIS_CATALOG.balanced;
    ctx.fillStyle = 'rgba(125,211,252,0.92)';
    ctx.font = '700 11px "Noto Sans TC", sans-serif';
    ctx.fillText(`3D 機庫展示台 · ${ch.shortName}`, 10, 18);
    ctx.fillStyle = 'rgba(148,163,184,0.85)';
    ctx.font = '10px monospace';
    ctx.fillText(`拖曳旋轉檢視裝甲與武裝`, 10, cssH - 10);
    ctx.restore();
  }
}
