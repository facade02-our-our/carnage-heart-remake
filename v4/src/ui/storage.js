const PROGRAMS_KEY = 'ch_remake_programs_v4';
const CAMPAIGN_KEY = 'ch_remake_campaign_v4';

function cloneProgram(p) {
  return JSON.parse(JSON.stringify(p));
}

function resizeGridPreserve(oldGrid, w, h) {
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

function convertProgramCpuTier(prog, nextTier) {
  const spec = CPU_SPECS[nextTier];
  const copy = cloneProgram(prog);
  copy.cpuTier = nextTier;
  copy.mainGrid = resizeGridPreserve(copy.mainGrid, spec.width, spec.height);
  copy.subA = spec.subCount >= 1 ? resizeGridPreserve(copy.subA, spec.subWidth, spec.subHeight) : undefined;
  copy.subB = spec.subCount >= 2 ? resizeGridPreserve(copy.subB, spec.subWidth, spec.subHeight) : undefined;
  copy.updatedAt = Date.now();
  return copy;
}

function loadSavedPrograms() {
  try {
    const raw = window.localStorage.getItem(PROGRAMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgramToLibrary(prog) {
  const all = loadSavedPrograms();
  all[prog.id] = { ...cloneProgram(prog), updatedAt: Date.now() };
  try {
    window.localStorage.setItem(PROGRAMS_KEY, JSON.stringify(all));
  } catch {
    // Graceful fallback inside restricted sandboxes
  }
  return all;
}

function deleteProgramFromLibrary(id) {
  const all = loadSavedPrograms();
  delete all[id];
  try {
    window.localStorage.setItem(PROGRAMS_KEY, JSON.stringify(all));
  } catch {
    // Graceful fallback
  }
  return all;
}

function loadCampaignState() {
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 4 && parsed.nodes && parsed.models && parsed.programs) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh V4 campaign
  }
  return createNewCampaign();
}

function saveCampaignState(state) {
  try {
    window.localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(state));
  } catch {
    // Graceful fallback
  }
}
