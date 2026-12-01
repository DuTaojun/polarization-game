import { transmittedIntensity } from './physics.js';

// 关卡数据只从 json 读，这里不再写死任何数值。
export async function loadLevels(url = './data/levels.json') {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`关卡数据加载失败：HTTP ${response.status}`);
  }
  return response.json();
}

export function createGame(levels) {
  if (!levels.length) throw new Error('关卡数据为空');
  return {
    levels,
    index: 0,
    firstAngle: levels[0].firstAngle,
    secondAngle: 90,
    holdElapsed: 0,
    completed: false,
    allDone: false,
  };
}

export function currentLevel(state) {
  return state.levels[state.index];
}

export function intensity(state) {
  return transmittedIntensity(state.firstAngle, state.secondAngle);
}

export function inTarget(state) {
  const level = currentLevel(state);
  return Math.abs(intensity(state) - level.target) <= level.tolerance;
}

// 偏振片的透振轴每 180° 重复一次。指针角度来自 atan2，范围是 -180~180，
// 归一化到 0~180 后，界面不会出现负角度，跨过左边界时也不会从 -179 跳到 179。
function normalizeAngle(degrees) {
  return ((degrees % 180) + 180) % 180;
}

export function setSecondAngle(state, degrees) {
  state.secondAngle = normalizeAngle(degrees);
}

export function setFirstAngle(state, degrees) {
  state.firstAngle = normalizeAngle(degrees);
}

export function tick(state, deltaMs) {
  if (state.completed || state.allDone) return state;
  if (inTarget(state)) {
    state.holdElapsed += deltaMs;
    if (state.holdElapsed >= currentLevel(state).holdMs) {
      state.completed = true;
    }
  } else {
    state.holdElapsed = 0;
  }
  return state;
}

export function resetLevel(state) {
  const level = currentLevel(state);
  state.firstAngle = level.firstAngle;
  state.secondAngle = 90;
  state.holdElapsed = 0;
  state.completed = false;
  return state;
}

export function nextLevel(state) {
  if (state.index + 1 >= state.levels.length) {
    state.allDone = true;
    return false;
  }
  state.index += 1;
  return resetLevel(state), true;
}
