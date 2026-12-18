/**
 * Unified WebGL 3D / 2D viewport renderer supporting instant switching between
 * WebGL 3D Tactical, 3D Follow-Cam, 3D Low Cinematic, and 2D Top-Down Tactical Map,
 * plus click-to-focus mech, minimap click-to-pan, right-drag pan, and wheel zoom.
 */
class BattleViewportRenderer {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.r2d = new BattleCanvasRenderer(canvas);
    this.r3d = new BattleRenderer3D(canvas);
    this.mode = '3d-tactical';
    this.lastState = null;
    this.lastOverlays = null;
    this.onPickMech = options?.onPickMech;

    let dragging = false;
    let downX = 0;
    let downY = 0;
    let downBtn = 0;
    canvas.addEventListener('mousedown', (e) => {
      dragging = true;
      downBtn = e.button;
      downX = e.clientX;
      downY = e.clientY;
      if (this.mode !== '2d') {
        requestAnimationFrame(() => this.redrawLast());
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (!dragging) return;
      dragging = false;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (downBtn === 0 && moved < 6 && this.onPickMech) {
        const picked =
          this.mode === '2d'
            ? this.r2d.pickMechAtClientPoint(e.clientX, e.clientY)
            : this.r3d.pickMechAtClientPoint(e.clientX, e.clientY);
        if (picked) this.onPickMech(picked);
      }
      if (this.mode !== '2d') this.redrawLast();
    });
    window.addEventListener('mousemove', () => {
      if (dragging && this.mode !== '2d') this.redrawLast();
    });
    canvas.addEventListener('wheel', () => {
      if (this.mode !== '2d') this.redrawLast();
    });

    // Touch tap-to-pick & real-time redraw while orbiting/pinching on paused battles
    let tDownX = 0;
    let tDownY = 0;
    let tMoved = false;
    let tMulti = false;
    let tRafPending = false;
    const scheduleRedraw = () => {
      if (this.mode === '2d' || tRafPending) return;
      tRafPending = true;
      requestAnimationFrame(() => {
        tRafPending = false;
        this.redrawLast();
      });
    };
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        tDownX = e.touches[0].clientX;
        tDownY = e.touches[0].clientY;
        tMoved = false;
        tMulti = false;
      } else {
        tMulti = true;
      }
      scheduleRedraw();
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) {
        tMulti = true;
      } else if (e.touches.length === 1) {
        if (Math.hypot(e.touches[0].clientX - tDownX, e.touches[0].clientY - tDownY) > 10) {
          tMoved = true;
        }
      }
      scheduleRedraw();
    }, { passive: true });
    canvas.addEventListener('touchend', (e) => {
      if (!tMulti && !tMoved && e.changedTouches.length === 1 && this.onPickMech) {
        const t = e.changedTouches[0];
        const picked =
          this.mode === '2d'
            ? this.r2d.pickMechAtClientPoint(t.clientX, t.clientY)
            : this.r3d.pickMechAtClientPoint(t.clientX, t.clientY, 16);
        if (picked) this.onPickMech(picked);
      }
      scheduleRedraw();
    }, { passive: true });
  }

  resetCamera() {
    if (this.mode !== '2d') {
      this.r3d.setCameraMode(this.r3d.getCameraMode());
      this.redrawLast();
    }
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === '2d') {
      this.r3d.setVisible(false);
    } else {
      this.r3d.setVisible(true);
      if (mode === '3d-tactical') this.r3d.setCameraMode('tactical');
      else if (mode === '3d-follow') this.r3d.setCameraMode('follow');
      else if (mode === '3d-cinematic') this.r3d.setCameraMode('cinematic');
    }
    this.redrawLast();
  }

  getMode() {
    return this.mode;
  }

  setQuality(q) {
    this.r3d.setQuality(q);
    this.redrawLast();
  }

  getQuality() {
    return this.r3d.getQuality();
  }

  invalidateTheme() {
    this.r2d.invalidateTheme();
    this.r3d.invalidateTheme();
    this.redrawLast();
  }

  render(state, overlays) {
    this.lastState = state;
    this.lastOverlays = overlays;
    if (this.mode === '2d') {
      this.r3d.setVisible(false);
      this.r2d.render(state, overlays);
    } else {
      this.r3d.setVisible(true);
      this.r3d.render(state, overlays);
    }
  }

  redrawLast() {
    if (this.lastState && this.lastOverlays) {
      this.render(this.lastState, this.lastOverlays);
    }
  }
}
