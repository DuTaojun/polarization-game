// 基础训练：旧版三关，改用 Jones 内核计算亮度。
// 保留原玩法（拖偏振片、落进目标区间、保持过关），证明马吕斯定律是 Jones 内核的特例。
import { loadLevels } from './game.js';
import { propagate, intensity } from './jones.js';
import { markCleared } from './progress.js';
import { sfx } from './audio.js';
import {
  CW, CH, BEAM_Y, clear, drawBeam, drawElement, drawDetector, drawSource,
  drawHandle, handlePosition, C,
} from './render.js';

const FIRST_X = 260;
const SECOND_X = 560;
const DETECTOR_X = 820;
const SOURCE_X = 70;
const RADIUS = 38;
const HANDLE_R = 66;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const norm = (d) => ((d % 180) + 180) % 180;

export async function mountTraining(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">基础训练 · 标量公式的特例</div>
      <h1>基础训练</h1>
      <p>最朴素的偏振游戏：转动第二片偏振片，让探测器读数落进绿色区间并保持 1 秒。这里的亮度由 Jones 内核算出，和旧的马吕斯定律公式逐组一致。</p>
    </div>
    <div class="stage">
      <div class="puzzle">
        <h3 id="lv-name">载入中…</h3>
        <p id="lv-hint"></p>
        <div class="goal" id="lv-goal"></div>
      </div>
      <div class="canvas-scroll"><canvas id="t-canvas" width="${CW}" height="${CH}" aria-label="偏振片光路"></canvas></div>
      <div class="readout">
        <span class="label">当前亮度</span>
        <strong id="t-value">—</strong>
        <span class="target" id="t-target"></span>
      </div>
      <div class="bar" aria-hidden="true">
        <div class="bar-fill" id="t-fill"></div>
        <div class="bar-target" id="t-band"></div>
      </div>
      <p class="status" id="t-status" role="status"></p>
      <div class="controls">
        <button type="button" id="t-reset">重开本关（R）</button>
        <span class="progress" id="t-progress"></span>
        <span class="pill">亮度 = 0.5 · cos²(两片夹角)</span>
      </div>
      <p class="note">第一片固定，第二片可转。偏振片的透振轴每 180° 重复，所以角度只在 0~180° 之间变化。</p>
    </div>
  `;

  const canvas = root.querySelector('#t-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);

  let levels;
  try {
    levels = await loadLevels();
  } catch (error) {
    $('#t-status').textContent = `关卡数据没读到：${error.message}。请用本地服务器打开。`;
    return;
  }

  let index = 0;
  let first = levels[0].firstAngle;
  let second = 90;
  let hold = 0;
  let completed = false;
  let advanceAt = 0;
  let dragging = null;
  let last = performance.now();
  let raf = 0;

  const level = () => levels[index];

  function brightness() {
    return intensity(propagate([
      { type: 'polarizer', angle: first },
      { type: 'polarizer', angle: second },
    ]));
  }

  function reset() {
    // 三关都过了还在按 R：从头再来一遍，而不是去读一个不存在的关卡
    if (index >= levels.length) index = 0;
    first = level().firstAngle;
    second = 90;
    hold = 0;
    completed = false;
    advanceAt = 0;
  }

  function pointerAngle(event, cx) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    return (Math.atan2(-(y - BEAM_Y), x - cx) * 180) / Math.PI;
  }

  function onDown(event) {
    const lv = level();
    if (!lv) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    if (Math.hypot(x - SECOND_X, y - BEAM_Y) < 86) {
      dragging = 'second';
    } else if (lv.rotateFirst && Math.hypot(x - FIRST_X, y - BEAM_Y) < 86) {
      dragging = 'first';
    } else {
      return;
    }
    canvas.classList.add('grabbing');
    canvas.setPointerCapture(event.pointerId);
    applyPointer(event);
  }

  function applyPointer(event) {
    if (!dragging) return;
    const angle = norm(pointerAngle(event, dragging === 'first' ? FIRST_X : SECOND_X));
    if (dragging === 'first') first = angle;
    else second = angle;
  }

  function onMove(event) { applyPointer(event); }
  function onUp() { dragging = null; canvas.classList.remove('grabbing'); }

  $('#t-reset').addEventListener('click', reset);
  const keyHandler = (event) => { if (event.key.toLowerCase() === 'r') reset(); };
  window.addEventListener('keydown', keyHandler);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  function draw() {
    const lv = level();
    // 三关都过了以后 level() 是 undefined，画布继续停在最后一关的光路上
    const shown = lv || levels[levels.length - 1];
    const value = brightness();
    clear(ctx);
    drawBeam(ctx, SOURCE_X + 26, FIRST_X, 1);
    drawBeam(ctx, FIRST_X, SECOND_X, 0.5);
    drawBeam(ctx, SECOND_X, DETECTOR_X, value);
    drawSource(ctx, SOURCE_X, BEAM_Y);
    drawElement(ctx, FIRST_X, BEAM_Y, 'polarizer', first, { locked: !shown.rotateFirst, showAngle: shown.rotateFirst, handle: shown.rotateFirst });
    drawElement(ctx, SECOND_X, BEAM_Y, 'polarizer', second, { showAngle: true, active: dragging === 'second', handle: true });
    drawHandle(ctx, SECOND_X, BEAM_Y, second, HANDLE_R);
    if (shown.rotateFirst) drawHandle(ctx, FIRST_X, BEAM_Y, first, HANDLE_R);
    drawDetector(ctx, DETECTOR_X, BEAM_Y, value, { showValue: true });

    if (!lv) {
      $('#lv-name').textContent = '三关都过了';
      $('#lv-hint').textContent = '亮度只由两片的夹角决定——这条规律你已经亲手验证过三遍。';
      $('#lv-goal').textContent = '';
      $('#t-value').textContent = value.toFixed(3);
      $('#t-target').textContent = '';
      $('#t-progress').textContent = `${levels.length} / ${levels.length}`;
      const doneStatus = $('#t-status');
      doneStatus.textContent = '全部通关。';
      doneStatus.classList.add('pass');
      return;
    }

    $('#lv-name').textContent = `第 ${index + 1} 关 · ${lv.name}`;
    $('#lv-hint').textContent = lv.hint;
    $('#lv-goal').textContent = `目标 ${lv.target.toFixed(3)} ± ${lv.tolerance.toFixed(3)}，保持 ${(lv.holdMs / 1000).toFixed(0)} 秒`;
    $('#t-value').textContent = value.toFixed(3);
    $('#t-target').textContent = `目标 ${lv.target.toFixed(3)} ± ${lv.tolerance.toFixed(3)}`;
    $('#t-progress').textContent = `${index + 1} / ${levels.length}`;
    $('#t-fill').style.width = `${clamp(value * 100, 0, 100)}%`;
    $('#t-band').style.left = `${clamp((lv.target - lv.tolerance) * 100, 0, 100)}%`;
    $('#t-band').style.width = `${clamp((lv.target + lv.tolerance) * 100, 0, 100) - clamp((lv.target - lv.tolerance) * 100, 0, 100)}%`;

    const status = $('#t-status');
    status.classList.remove('pass');
    if (index >= levels.length) {
      status.textContent = '全部通关。';
      status.classList.add('pass');
    } else if (completed) {
      status.textContent = '过关！正在进入下一关…';
      status.classList.add('pass');
    } else if (Math.abs(value - lv.target) <= lv.tolerance) {
      status.textContent = `保持住… ${Math.max(0, (lv.holdMs - hold) / 1000).toFixed(1)} 秒`;
    } else {
      status.textContent = '';
    }
  }

  function frame(now) {
    const dt = Math.min(now - last, 100);
    last = now;
    const lv = level();
    if (lv && !completed) {
      if (Math.abs(brightness() - lv.target) <= lv.tolerance) {
        hold += dt;
        if (hold >= lv.holdMs) {
          completed = true;
          advanceAt = now + 1300;
          markCleared('training', index);
          sfx.clear();
        }
      } else {
        hold = 0;
      }
    }
    if (advanceAt && now >= advanceAt) {
      advanceAt = 0;
      if (index + 1 < levels.length) {
        index += 1;
        reset();
      } else {
        index = levels.length;
      }
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyHandler);
  };
}
