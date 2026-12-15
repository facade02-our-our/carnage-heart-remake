import { createNewCampaign, type CampaignState } from '../core/campaign/campaignEngine.ts';
import { createEmptyGrid } from '../core/chips/presets.ts';
import { CPU_SPECS, type ChipGrid, type ChipProgram, type CpuTier } from '../core/types.ts';

const PROGRAMS_KEY = 'ch_remake_programs_v1';
const CAMPAIGN_KEY = 'ch_remake_campaign_v1';

export function cloneProgram(p: ChipProgram): ChipProgram {
  return JSON.parse(JSON.stringify(p)) as ChipProgram;
}

export function resizeGridPreserve(oldGrid: ChipGrid | undefined, w: number, h: number): ChipGrid {
  const next = createEmptyGrid(w, h);
  if (!oldGrid) return next;
  for (let y = 0; y < Math.min(h, oldGrid.length); y++) {
    for (let x = 0; x < Math.min(w, oldGrid[y].length); x++) {
      if (x === 0 && y === 0) {
        next[0][0] = oldGrid[0][0]?.type === 'START' ? oldGrid[0][0] : { type: 'START', outDir: 'R', params: {} };
      } else {
        next[y][x] = oldGrid[y][x];
      }
    }
  }
  return next;
}

export function convertProgramCpuTier(prog: ChipProgram, nextTier: CpuTier): ChipProgram {
  const spec = CPU_SPECS[nextTier];
  const copy = cloneProgram(prog);
  copy.cpuTier = nextTier;
  copy.mainGrid = resizeGridPreserve(copy.mainGrid, spec.width, spec.height);
  copy.subA = spec.subCount >= 1 ? resizeGridPreserve(copy.subA, spec.subWidth, spec.subHeight) : undefined;
  copy.subB = spec.subCount >= 2 ? resizeGridPreserve(copy.subB, spec.subWidth, spec.subHeight) : undefined;
  copy.updatedAt = Date.now();
  return copy;
}

export function loadSavedPrograms(): Record<string, ChipProgram> {
  try {
    const raw = window.localStorage.getItem(PROGRAMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgramToLibrary(prog: ChipProgram): Record<string, ChipProgram> {
  const all = loadSavedPrograms();
  all[prog.id] = { ...cloneProgram(prog), updatedAt: Date.now() };
  try {
    window.localStorage.setItem(PROGRAMS_KEY, JSON.stringify(all));
  } catch {
    // Graceful fallback inside restricted sandboxes
  }
  return all;
}

export function deleteProgramFromLibrary(id: string): Record<string, ChipProgram> {
  const all = loadSavedPrograms();
  delete all[id];
  try {
    window.localStorage.setItem(PROGRAMS_KEY, JSON.stringify(all));
  } catch {
    // Graceful fallback
  }
  return all;
}

export function loadCampaignState(): CampaignState {
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CampaignState;
      if (parsed && parsed.version === 1 && parsed.nodes && parsed.models && parsed.programs) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh campaign
  }
  return createNewCampaign();
}

export function saveCampaignState(state: CampaignState): void {
  try {
    window.localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(state));
  } catch {
    // Graceful fallback
  }
}
