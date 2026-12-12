// 模式：偏振侦探 —— 黑盒推理
// 黑盒元件藏在光路里，玩家转检偏器、记录读数、看数值模式，判断它是什么。
// 三种元件的读数曲线：偏振片=cos²有零有峰，λ/4=恒定，λ/2=cos²但峰值偏移。
import { propagate, intensity } from './jones.js';
import { markCleared } from './progress.js';
import { sfx } from './audio.js';
import {
  CW, CH, BEAM_Y, clear, drawBeam, drawElement, drawDetector, drawSource,
  drawHandle, C,
} from './render.js';

const SOURCE_X = 60;
const POL_X = 260;
const BOX_X = 470;
const ANALYZER_X = 690;
const DETECTOR_X = 840;
const HANDLE_R = 54;

const TYPE_LABEL = { polarizer: '偏振片', quarter: 'λ/4 波片', half: 'λ/2 波片' };
const norm = (d) => ((d % 180) + 180) % 180;

function fetchLevels() {
  return fetch('./data/detective.json').then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

export async function mountDetective(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">模式二 · 黑盒推理</div>
      <h1>偏振侦探</h1>
      <p>一个元件藏在黑盒里，看不见。你唯一能做的是转动检偏器、读探测器、记录数据，然后像侦探一样从数值模式里判断它是谁。</p>
    </div>
    <div class="stage">
      <div class="puzzle">
        <h3 id="d-name">载入中…</h3>
        <p id="d-story"></p>
        <div class="goal" id="d-task"></div>
      </div>
      <div class="canvas-scroll"><canvas id="d-canvas" width="${CW}" height="${CH}" aria-label="黑盒光路"></canvas></div>
      <div class="readout">
        <span class="label">当前读数</span>
        <strong id="d-value">—</strong>
        <span class="target" id="d-angle"></span>
      </div>
      <div class="controls">
        <button type="button" class="primary" id="d-record">记录此角度</button>
        <button type="button" id="d-clear">清空记录</button>
        <span class="progress" id="d-count"></span>
      </div>
      <div class="samples" id="d-samples"></div>
      <p class="note" id="d-hint" style="display:none"></p>
      <div class="choices" id="d-choices"></div>
      <div class="controls">
        <button type="button" id="d-next" disabled>下一案 →</button>
      </div>
    </div>
  `;

  const canvas = root.querySelector('#d-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);

  let levels;
  try {
    levels = await fetchLevels();
  } catch (error) {
    $('#d-name').textContent = '加载失败';
    return;
  }

  // 等数据期间用户可能已经切走：画布已经被换下去了，
  // 这时再往上写会写到别的页面上（或者在 null 上抛错），直接放手。
  if (!canvas.isConnected) return;

  let index = 0;
  let analyzerAngle = 0;
  let samples = [];
  let solved = false;
  let dragging = false;
  let raf = 0;

  const level = () => levels[index];

  function valueAt(analyzerDeg) {
    const hidden = level().hidden;
    return intensity(propagate([
      { type: 'polarizer', angle: 0 },
      { type: hidden.type, angle: hidden.angle },
      { type: 'polarizer', angle: analyzerDeg },
    ]));
  }

  function draw() {
    const value = valueAt(analyzerAngle);
    clear(ctx);
    drawBeam(ctx, SOURCE_X + 26, POL_X, 1);
    // 黑盒前后亮度不同：算出中间值
    const hidden = level().hidden;
    const mid = intensity(propagate([
      { type: 'polarizer', angle: 0 },
      { type: hidden.type, angle: hidden.angle },
    ]));
    drawBeam(ctx, POL_X, BOX_X, mid);
    drawBeam(ctx, BOX_X, ANALYZER_X, mid);
    drawBeam(ctx, ANALYZER_X, DETECTOR_X, value);

    drawSource(ctx, SOURCE_X, BEAM_Y);
    drawElement(ctx, POL_X, BEAM_Y, 'polarizer', 0, { locked: true });
    drawElement(ctx, BOX_X, BEAM_Y, 'unknown', hidden.angle, { label: '黑盒' });
    drawElement(ctx, ANALYZER_X, BEAM_Y, 'polarizer', analyzerAngle, { showAngle: true, active: dragging, handle: true });
    drawHandle(ctx, ANALYZER_X, BEAM_Y, analyzerAngle, HANDLE_R);
    drawDetector(ctx, DETECTOR_X, BEAM_Y, value, { showValue: true });

    $('#d-value').textContent = value.toFixed(3);
    $('#d-angle').textContent = `检偏器 ${Math.round(analyzerAngle)}°`;
    $('#d-count').textContent = `已记录 ${samples.length} 个读数`;
  }

  function pointerAngle(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    return norm((Math.atan2(-(y - BEAM_Y), x - ANALYZER_X) * 180) / Math.PI);
  }

  function onDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    if (Math.hypot(x - ANALYZER_X, y - BEAM_Y) < 90) {
      dragging = true;
      canvas.classList.add('grabbing');
      canvas.setPointerCapture(event.pointerId);
      analyzerAngle = pointerAngle(event);
    }
  }

  function onMove(event) { if (dragging) analyzerAngle = pointerAngle(event); }
  function onUp() { dragging = false; canvas.classList.remove('grabbing'); }

  function renderSamples() {
    $('#d-samples').innerHTML = samples.map((s) =>
      `<span>${String(s.angle).padStart(3)}° → ${s.value.toFixed(3)}</span>`
    ).join('');
  }

  function record() {
    if (samples.length < 24) {
      samples.push({ angle: Math.round(analyzerAngle), value: valueAt(analyzerAngle) });
      renderSamples();
    }
  }

  function renderChoices() {
    const lv = level();
    $('#d-choices').innerHTML = lv.choices.map((ch) =>
      `<button type="button" data-type="${ch.type}">${ch.label}</button>`
    ).join('');
    $('#d-choices').querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => answer(btn.dataset.type));
    });
  }

  function answer(type) {
    if (solved) return;
    const lv = level();
    const correct = type === lv.answer;
    const choice = lv.choices.find((c) => c.type === type);
    const buttons = $('#d-choices').querySelectorAll('button');
    buttons.forEach((btn) => {
      if (btn.dataset.type === lv.answer) btn.classList.add('correct');
      else if (btn.dataset.type === type) btn.classList.add('wrong');
      btn.disabled = true;
    });
    $('#d-hint').style.display = 'block';
    const hint = $('#d-hint');
    if (correct) {
      solved = true;
      hint.textContent = `判断正确：黑盒是${TYPE_LABEL[lv.answer]}。${choice.why}`;
      hint.style.color = 'var(--teal)';
      $('#d-next').disabled = false;
      markCleared('detective', index);
      sfx.hit(6);
    } else {
      hint.textContent = `不对。${TYPE_LABEL[lv.answer]}才符合这些读数。再想想，或者继续记录几个角度。`;
      hint.style.color = '#ffb340';
      // 允许重试
      buttons.forEach((btn) => { btn.disabled = false; btn.classList.remove('wrong'); });
    }
  }

  function reset() {
    index = 0;
    loadLevel();
  }

  function loadLevel() {
    const lv = level();
    samples = [];
    solved = false;
    analyzerAngle = 0;
    $('#d-name').textContent = `第 ${index + 1} 案 · ${lv.name}`;
    $('#d-story').textContent = lv.story;
    $('#d-task').textContent = lv.task;
    $('#d-hint').style.display = 'none';
    $('#d-next').disabled = true;
    renderSamples();
    renderChoices();
  }

  $('#d-record').addEventListener('click', record);
  $('#d-clear').addEventListener('click', () => { samples = []; renderSamples(); });
  $('#d-next').addEventListener('click', () => {
    if (index + 1 < levels.length) { index += 1; loadLevel(); }
  });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  loadLevel();

  function loop() { draw(); raf = requestAnimationFrame(loop); }
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
  };
}
