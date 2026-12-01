import {
  loadLevels, createGame, currentLevel, intensity, inTarget,
  tick, resetLevel, nextLevel,
} from './game.js';
import { draw, bindPointer } from './ui.js';

const canvas = document.querySelector('#stage');
const intensityEl = document.querySelector('#intensity');
const targetEl = document.querySelector('#target-label');
const barFill = document.querySelector('#bar-fill');
const barTarget = document.querySelector('#bar-target');
const hintEl = document.querySelector('#hint');
const statusEl = document.querySelector('#status');
const progressEl = document.querySelector('#progress');
const resetButton = document.querySelector('#reset');

async function boot() {
  let levels;
  try {
    levels = await loadLevels();
  } catch (error) {
    statusEl.textContent = `关卡数据没读到：${error.message}。请用本地服务器打开，不要直接双击 HTML。`;
    return;
  }

  const state = createGame(levels);
  bindPointer(canvas, state);

  let last = performance.now();
  let shownFor = -1;
  let advanceAt = 0;

  const restart = () => {
    resetLevel(state);
    advanceAt = 0;
    shownFor = -1;
  };
  resetButton.addEventListener('click', restart);
  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'r') restart();
  });

  function updateDom() {
    const level = currentLevel(state);
    const value = intensity(state);

    intensityEl.textContent = value.toFixed(3);
    targetEl.textContent = `目标 ${level.target.toFixed(3)} ± ${level.tolerance.toFixed(3)}`;
    hintEl.textContent = level.hint;
    progressEl.textContent = `${state.index + 1} / ${state.levels.length}`;

    barFill.style.width = `${Math.min(100, value * 100)}%`;
    const left = Math.max(0, (level.target - level.tolerance) * 100);
    const right = Math.min(100, (level.target + level.tolerance) * 100);
    barTarget.style.left = `${left}%`;
    barTarget.style.width = `${right - left}%`;

    if (state.allDone) {
      statusEl.textContent = '全部通关。';
      statusEl.classList.add('pass');
    } else if (state.completed) {
      statusEl.textContent = '过关！马上进入下一关…';
      statusEl.classList.add('pass');
    } else if (inTarget(state)) {
      const leftMs = Math.max(0, level.holdMs - state.holdElapsed);
      statusEl.textContent = `保持住… ${(leftMs / 1000).toFixed(1)} 秒`;
      statusEl.classList.remove('pass');
    } else {
      statusEl.textContent = '';
      statusEl.classList.remove('pass');
    }
  }

  function frame(now) {
    const delta = Math.min(now - last, 100);
    last = now;
    tick(state, delta);

    if (state.completed && shownFor !== state.index) {
      shownFor = state.index;
      advanceAt = now + 1300;
    }
    if (advanceAt && now >= advanceAt) {
      advanceAt = 0;
      nextLevel(state);
    }

    draw(canvas, state);
    updateDom();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
