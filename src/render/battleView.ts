import type { BattleState } from '../core/types.ts';
import { BattleCanvasRenderer, type RenderOverlays } from './battleCanvas.ts';
import { BattleRenderer3D, type RenderQuality3D } from './renderer3d.ts';

export type ViewMode = '3d-tactical' | '3d-follow' | '3d-cinematic' | '2d';

/**
 * Unified 3D/2D viewport renderer that defaults to low-poly 3D tactical view
 * and supports instant live switching between 3D Tactical, 3D Follow-Cam,
 * 3D Cinematic, and classic 2D Top-Down, plus click-to-focus & 60FPS quality mode.
 */
export class BattleViewportRenderer {
  private readonly r2d: BattleCanvasRenderer;
  private readonly r3d: BattleRenderer3D;
  private mode: ViewMode = '3d-tactical';
  private lastState: BattleState | null = null;
  private lastOverlays: RenderOverlays | null = null;
  private onPickMech?: (mechId: string) => void;

  constructor(canvas: HTMLCanvasElement, options?: { onPickMech?: (mechId: string) => void }) {
    this.r2d = new BattleCanvasRenderer(canvas);
    this.r3d = new BattleRenderer3D(canvas);
    this.onPickMech = options?.onPickMech;

    // Allow smooth 3D orbit/zoom redraw even when paused + short-click mech selection!
    let dragging = false;
    let downX = 0;
    let downY = 0;
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      downX = e.clientX;
      downY = e.clientY;
    });
    window.addEventListener('mouseup', (e) => {
      if (!dragging) return;
      dragging = false;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved < 6 && this.onPickMech) {
        const picked =
          this.mode === '2d'
            ? this.r2d.pickMechAtClientPoint(e.clientX, e.clientY)
            : this.r3d.pickMechAtClientPoint(e.clientX, e.clientY);
        if (picked) this.onPickMech(picked);
      }
    });
    window.addEventListener('mousemove', () => {
      if (dragging && this.mode !== '2d') this.redrawLast();
    });
    canvas.addEventListener('wheel', () => {
      if (this.mode !== '2d') this.redrawLast();
    });
  }

  public setMode(mode: ViewMode): void {
    this.mode = mode;
    if (mode === '3d-tactical') this.r3d.setCameraMode('tactical');
    else if (mode === '3d-follow') this.r3d.setCameraMode('follow');
    else if (mode === '3d-cinematic') this.r3d.setCameraMode('cinematic');
    this.redrawLast();
  }

  public getMode(): ViewMode {
    return this.mode;
  }

  public setQuality(q: RenderQuality3D): void {
    this.r3d.setQuality(q);
    this.redrawLast();
  }

  public getQuality(): RenderQuality3D {
    return this.r3d.getQuality();
  }

  public invalidateTheme(): void {
    this.r2d.invalidateTheme();
    this.r3d.invalidateTheme();
    this.redrawLast();
  }

  public render(state: BattleState, overlays: RenderOverlays): void {
    this.lastState = state;
    this.lastOverlays = overlays;
    if (this.mode === '2d') {
      this.r2d.render(state, overlays);
    } else {
      this.r3d.render(state, overlays);
    }
  }

  private redrawLast(): void {
    if (this.lastState && this.lastOverlays) {
      this.render(this.lastState, this.lastOverlays);
    }
  }
}
