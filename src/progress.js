// 进度存档：哪个模式通关到第几关、补考最高分与最好评级。
// 只读写 localStorage，任何异常都退回空状态——存档丢了不影响玩。

const KEY = 'polarization.progress.v1';
const LEGACY_EXAM_BEST = 'polarization.exam.best';
const GRADE_ORDER = ['D', 'C', 'B', 'A', 'S'];

export const MODE_IDS = ['training', 'paradox', 'detective', 'maze', 'exam', 'rogue', 'camera'];

function emptyState() {
  return {
    v: 1,
    cleared: { training: [], paradox: [], detective: [], maze: [] },
    exam: { best: 0, grade: null, plays: 0 },
    rogue: { best: 0, grade: null, runs: 0, bestHits: 0, daily: {} },
    camera: { shots: {}, taken: 0 },
  };
}

const asIndexList = (value) => (Array.isArray(value)
  ? [...new Set(value.filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b)
  : []);

export function readState() {
  const state = emptyState();
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    raw = null;
  }

  if (raw && typeof raw === 'object') {
    const cleared = raw.cleared && typeof raw.cleared === 'object' ? raw.cleared : {};
    for (const id of ['training', 'paradox', 'detective', 'maze']) {
      state.cleared[id] = asIndexList(cleared[id]);
    }
    if (raw.exam && typeof raw.exam === 'object') {
      const best = Number(raw.exam.best);
      state.exam.best = Number.isFinite(best) && best > 0 ? Math.round(best) : 0;
      state.exam.grade = GRADE_ORDER.includes(raw.exam.grade) ? raw.exam.grade : null;
      const plays = Number(raw.exam.plays);
      state.exam.plays = Number.isFinite(plays) && plays > 0 ? Math.round(plays) : 0;
    }
    if (raw.rogue && typeof raw.rogue === 'object') {
      const best = Number(raw.rogue.best);
      state.rogue.best = Number.isFinite(best) && best > 0 ? Math.round(best) : 0;
      state.rogue.grade = GRADE_ORDER.includes(raw.rogue.grade) ? raw.rogue.grade : null;
      const runs = Number(raw.rogue.runs);
      state.rogue.runs = Number.isFinite(runs) && runs > 0 ? Math.round(runs) : 0;
      const hits = Number(raw.rogue.bestHits);
      state.rogue.bestHits = Number.isFinite(hits) && hits > 0 ? Math.round(hits) : 0;
      if (raw.rogue.daily && typeof raw.rogue.daily === 'object') {
        for (const [date, score] of Object.entries(raw.rogue.daily)) {
          const n = Number(score);
          if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(n) && n > 0) {
            state.rogue.daily[date] = Math.round(n);
          }
        }
      }
    }
    if (raw.camera && typeof raw.camera === 'object') {
      const shots = raw.camera.shots && typeof raw.camera.shots === 'object' ? raw.camera.shots : {};
      for (const [id, v] of Object.entries(shots)) {
        const n = Number(v);
        if (/^[a-z-]{2,20}$/.test(id) && Number.isFinite(n) && n > 0) {
          state.camera.shots[id] = Math.min(100, Math.round(n * 10) / 10);
        }
      }
      const taken = Number(raw.camera.taken);
      state.camera.taken = Number.isFinite(taken) && taken > 0 ? Math.round(taken) : 0;
    }
  }

  // 老版本只存了一个总分，迁移过来，已有存档的人不用重新打
  if (!state.exam.best) {
    try {
      const legacy = Number(localStorage.getItem(LEGACY_EXAM_BEST) || 0);
      if (Number.isFinite(legacy) && legacy > 0) state.exam.best = Math.round(legacy);
    } catch {
      // 忽略
    }
  }

  return state;
}

function writeState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 隐私模式：只在本局生效
  }
}

export function markCleared(mode, levelIndex) {
  if (!Number.isInteger(levelIndex) || levelIndex < 0) return;
  if (!['training', 'paradox', 'detective', 'maze'].includes(mode)) return;
  const state = readState();
  if (state.cleared[mode].includes(levelIndex)) return;
  state.cleared[mode] = [...state.cleared[mode], levelIndex].sort((a, b) => a - b);
  writeState(state);
}

export function isCleared(mode, levelIndex) {
  return readState().cleared[mode]?.includes(levelIndex) ?? false;
}

export function clearedCount(mode) {
  return readState().cleared[mode]?.length ?? 0;
}

export function recordExam(score, gradeKey) {
  const state = readState();
  const next = Number(score) || 0;
  state.exam.plays += 1;
  if (next > state.exam.best) state.exam.best = Math.round(next);
  const rank = GRADE_ORDER.indexOf(gradeKey);
  if (rank >= 0 && (state.exam.grade === null || rank > GRADE_ORDER.indexOf(state.exam.grade))) {
    state.exam.grade = gradeKey;
  }
  writeState(state);
  return state.exam;
}

export function examBest() {
  return readState().exam.best;
}

// 「期末周」：记录最高分、最好评级、总局数，以及每天的挑战成绩。
export function recordRogueRun(score, gradeKey, {
  daily = false, dateKey = null, hits = 0,
} = {}) {
  const state = readState();
  const next = Math.max(0, Math.round(Number(score) || 0));
  state.rogue.runs += 1;
  if (next > state.rogue.best) state.rogue.best = next;
  if (Number(hits) > state.rogue.bestHits) state.rogue.bestHits = Math.round(Number(hits) || 0);

  const rank = GRADE_ORDER.indexOf(gradeKey);
  if (rank >= 0 && (state.rogue.grade === null || rank > GRADE_ORDER.indexOf(state.rogue.grade))) {
    state.rogue.grade = gradeKey;
  }

  if (daily && dateKey) {
    state.rogue.daily[dateKey] = Math.max(state.rogue.daily[dateKey] || 0, next);
    // 只留最近 30 天，避免存档无限增长
    const keys = Object.keys(state.rogue.daily).sort();
    while (keys.length > 30) {
      delete state.rogue.daily[keys.shift()];
    }
  }

  writeState(state);
  return state.rogue;
}

export function rogueRecord() {
  return readState().rogue;
}

// 「取景器」：每个场景只留最高完成度，外加总拍摄张数。
export function recordCameraShot(sceneId, rating) {
  const state = readState();
  const next = Math.max(0, Math.min(100, Number(rating) || 0));
  state.camera.taken += 1;
  const prev = state.camera.shots[sceneId] || 0;
  if (next > prev) state.camera.shots[sceneId] = Math.round(next * 10) / 10;
  writeState(state);
  return state.camera;
}

export function cameraRecord() {
  return readState().camera;
}

export function totalCleared() {
  const state = readState();
  return ['training', 'paradox', 'detective', 'maze']
    .reduce((sum, id) => sum + state.cleared[id].length, 0);
}
