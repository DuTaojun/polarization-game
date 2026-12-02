// 进度存档：哪个模式通关到第几关、补考最高分与最好评级。
// 只读写 localStorage，任何异常都退回空状态——存档丢了不影响玩。

const KEY = 'polarization.progress.v1';
const LEGACY_EXAM_BEST = 'polarization.exam.best';
const GRADE_ORDER = ['D', 'C', 'B', 'A', 'S'];

export const MODE_IDS = ['training', 'paradox', 'detective', 'maze', 'exam'];

function emptyState() {
  return {
    v: 1,
    cleared: { training: [], paradox: [], detective: [], maze: [] },
    exam: { best: 0, grade: null, plays: 0 },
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

export function totalCleared() {
  const state = readState();
  return ['training', 'paradox', 'detective', 'maze']
    .reduce((sum, id) => sum + state.cleared[id].length, 0);
}
