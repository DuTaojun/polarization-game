// 模式：光路迷宫 —— 偏振分束
// PBS 把光劈成两路：反射（垂直偏振）向上，透射（水平偏振）向右。
// 玩家在入射段放元件，改变偏振状态，让上下两个探测器都达标。
import {
  apply, intensity, polarizer, halfWavePlate, quarterWavePlate,
  unpolarizedThrough, polarizingBeamSplitter,
} from './jones.js';
import {
  CW, CH, clear, drawBeam, drawBeamVertical, drawElement, drawDetector, drawSource,
  drawHandle, C,
} from './render.js';
import { markCleared } from './progress.js';
import { sfx } from './audio.js';

const SOURCE_X = 55;
const PREP_X = 205;
const PBS_X = 430;
const UPPER_Y = 90;
const PBS_Y = 210;
const LOWER_Y = PBS_Y; // 透射光沿原方向直行，不偏折
const UPPER_DET_X = 800;
const LOWER_DET_X = 800;
const HANDLE_R = 52;

const TYPE_LABEL = { polarizer: '偏振片', quarter: 'λ/4 波片', half: 'λ/2 波片' };
const norm = (d) => ((d % 180) + 180) % 180;
const pbs = polarizingBeamSplitter();

function fetchLevels() {
  return fetch('./data/maze.json').then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

export async function mountMaze(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">模式三 · 空间分束</div>
      <h1>光路迷宫</h1>
      <p>偏振分束器把一束光劈成两路：垂直偏振被反射向上，水平偏振透射向右。请在入射段摆元件、改变偏振，让两个探测器同时达标。</p>
    </div>
    <div class="stage">
      <div class="puzzle">
        <h3 id="m-name">载入中…</h3>
        <p id="m-story"></p>
        <div class="goal" id="m-goal"></div>
      </div>
      <div class="canvas-scroll"><canvas id="m-canvas" width="${CW}" height="${CH}" aria-label="分束光路"></canvas></div>
      <div class="readout">
        <span class="label">上路读数</span><strong id="m-upper">—</strong>
        <span class="label" style="margin-left:24px">下路读数</span><strong id="m-lower">—</strong>
        <span class="target" id="m-target"></span>
      </div>
      <p class="status" id="m-status" role="status"></p>

      <div class="palette" id="m-palette"></div>
      <div class="slots" id="m-slots"></div>
      <div class="controls">
        <button type="button" class="primary" id="m-check">验证答案</button>
        <button type="button" id="m-reset">重开本关（R）</button>
        <button type="button" id="m-next" disabled>下一关 →</button>
        <span class="progress" id="m-progress"></span>
      </div>
      <p class="note">先选元件，再点"入射段"的槽放下；拖动元件手柄旋转。实验：把半波片转到不同角度，看两路读数怎么此消彼长。</p>
    </div>
  `;

  const canvas = root.querySelector('#m-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);

  let levels;
  try {
    levels = await fetchLevels();
  } catch (error) {
    $('#m-name').textContent = '加载失败';
    return;
  }

  // 等数据期间用户可能已经切走：画布已经被换下去了，
  // 这时再往上写会写到别的页面上（或者在 null 上抛错），直接放手。
  if (!canvas.isConnected) return;

  let index = 0;
  let prep = null;
  let selectedType = null;
  let dragging = false;
  let solved = false;
  let raf = 0;

  const level = () => levels[index];

  function matrixFor(el) {
    if (el.type === 'half') return halfWavePlate(el.angle);
    if (el.type === 'quarter') return quarterWavePlate(el.angle);
    return polarizer(el.angle);
  }

  function compute() {
    const lv = level();
    let v = unpolarizedThrough(lv.firstAngle);
    if (prep) v = apply(matrixFor(prep), v);
    let upper = apply(pbs.reflect, v);
    let lower = apply(pbs.transmit, v);
    if (lv.upperAnalyzer !== null && lv.upperAnalyzer !== undefined) {
      upper = apply(polarizer(lv.upperAnalyzer), upper);
    }
    if (lv.lowerAnalyzer !== null && lv.lowerAnalyzer !== undefined) {
      lower = apply(polarizer(lv.lowerAnalyzer), lower);
    }
    return { upper: intensity(upper), lower: intensity(lower), before: intensity(v) };
  }

  function pointerAngle(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    return norm((Math.atan2(-(y - PBS_Y), x - PREP_X) * 180) / Math.PI);
  }

  function draw() {
    const lv = level();
    const { upper, lower, before } = compute();

    clear(ctx);
    drawSource(ctx, SOURCE_X, PBS_Y);

    // 先铺完整光路，再画元件，避免光束切断元件的发光圆环
    drawBeam(ctx, SOURCE_X + 26, PREP_X, 1);
    drawBeam(ctx, PREP_X, PBS_X, before);
    drawBeamVertical(ctx, PBS_X, UPPER_Y, PBS_Y - 42, before * 0.5);
    drawBeam(ctx, PBS_X, UPPER_DET_X, upper, UPPER_Y);
    drawBeam(ctx, PBS_X + 42, LOWER_DET_X, lower, LOWER_Y);

    // 第二关入射段可放元件，空着时画虚线圈提示
    if (lv.id !== 1 && !prep) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(92, 225, 255, .55)';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(92, 225, 255, .55)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(PREP_X, PBS_Y, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#5ce1ff';
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(92, 225, 255, .9)';
      ctx.shadowBlur = 16;
      ctx.fillText('+', PREP_X, PBS_Y);
      ctx.restore();
    }

    drawElement(ctx, PREP_X, PBS_Y, prep ? prep.type : 'polarizer', prep ? prep.angle : lv.firstAngle, {
      locked: !prep,
      showAngle: true,
      handle: !!prep,
      active: dragging,
      label: prep ? undefined : '起偏',
    });
    if (prep) drawHandle(ctx, PREP_X, PBS_Y, prep.angle, HANDLE_R);

    drawElement(ctx, PBS_X, PBS_Y, 'pbs');

    if (lv.upperAnalyzer !== null && lv.upperAnalyzer !== undefined) {
      drawElement(ctx, UPPER_DET_X - 110, UPPER_Y, 'polarizer', lv.upperAnalyzer, {
        locked: true, showAngle: true,
      });
    }
    if (lv.lowerAnalyzer !== null && lv.lowerAnalyzer !== undefined) {
      drawElement(ctx, LOWER_DET_X - 110, LOWER_Y, 'polarizer', lv.lowerAnalyzer, {
        locked: true, showAngle: true,
      });
    }

    // 两个探测器在竖直方向挨得近，标签放到右侧，避免和另一路的读数撞在一起
    drawDetector(ctx, UPPER_DET_X, UPPER_Y, upper, { showValue: true, label: '上路', labelRight: true });
    drawDetector(ctx, LOWER_DET_X, LOWER_Y, lower, { showValue: true, label: '下路', labelRight: true });

    $('#m-name').textContent = `第 ${index + 1} 关 · ${lv.name}`;
    $('#m-story').textContent = lv.story;
    $('#m-goal').textContent = lv.goal;
    $('#m-upper').textContent = upper.toFixed(3);
    $('#m-lower').textContent = lower.toFixed(3);
    $('#m-target').textContent = `目标都 ≥ ${lv.target.toFixed(2)}`;
    $('#m-progress').textContent = `${index + 1} / ${levels.length}`;
  }

  function renderPalette() {
    const lv = level();
    const types = lv.id === 1 ? [] : ['half', 'quarter', 'polarizer'];
    if (types.length === 0) {
      $('#m-palette').innerHTML = '<span class="note" style="margin:0">本关不需要元件——先看看 PBS 把光劈成两路会怎样。</span>';
      return;
    }
    $('#m-palette').innerHTML = types.map((t) =>
      `<button type="button" data-type="${t}" class="${selectedType === t ? 'selected' : ''}">${TYPE_LABEL[t]}</button>`
    ).join('');
    $('#m-palette').querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedType = btn.dataset.type;
        renderPalette();
      });
    });
  }

  function renderSlots() {
    const lv = level();
    if (lv.id === 1) {
      $('#m-slots').innerHTML = '<div class="slot locked">入射段 · 本关无需摆放</div>';
      return;
    }
    $('#m-slots').innerHTML = prep
      ? `<div class="slot filled">${TYPE_LABEL[prep.type]}<small>${Math.round(prep.angle)}° · 可拖手柄</small></div>
         <button type="button" id="m-remove">移除元件</button>`
      : `<div class="slot">入射段空位<small>${selectedType ? '点击放下元件' : '先选元件'}</small></div>`;
    const remove = root.querySelector('#m-remove');
    if (remove) remove.addEventListener('click', () => { prep = null; renderSlots(); });
  }

  function placeAt(x, y) {
    const lv = level();
    if (lv.id === 1) return;
    if (Math.hypot(x - PREP_X, y - PBS_Y) < 90) {
      if (prep) {
        dragging = true;
        canvas.classList.add('grabbing');
        return;
      }
      if (selectedType) {
        prep = { type: selectedType, angle: 0 };
        selectedType = null;
        renderPalette();
        renderSlots();
        // 放下即进入拖动，一次手势就能摆好并旋转
        dragging = true;
        canvas.classList.add('grabbing');
      }
    }
  }

  function onDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    placeAt(x, y);
    if (dragging) {
      canvas.setPointerCapture(event.pointerId);
      prep.angle = pointerAngle(event);
    }
  }

  function onMove(event) { if (dragging && prep) prep.angle = pointerAngle(event); }
  function onUp() { dragging = false; canvas.classList.remove('grabbing'); }

  function check() {
    const lv = level();
    const { upper, lower } = compute();
    const ok = upper >= lv.target && lower >= lv.target;
    const status = $('#m-status');
    if (ok) {
      solved = true;
      status.textContent = `两路都点亮：上 ${upper.toFixed(3)} / 下 ${lower.toFixed(3)}。破解成功。`;
      status.classList.add('pass');
      $('#m-check').disabled = true;
      $('#m-next').disabled = false;
      markCleared('maze', index);
      sfx.clear();
    } else {
      status.textContent = `还不行：上 ${upper.toFixed(3)} / 下 ${lower.toFixed(3)}，需要都 ≥ ${lv.target}。${lv.hint}`;
      status.classList.remove('pass');
    }
  }

  function loadLevel() {
    const lv = level();
    prep = null;
    selectedType = null;
    solved = false;
    $('#m-check').disabled = false;
    $('#m-next').disabled = true;
    $('#m-status').textContent = '';
    $('#m-status').classList.remove('pass');
    renderPalette();
    renderSlots();
  }

  $('#m-check').addEventListener('click', check);
  $('#m-reset').addEventListener('click', loadLevel);
  $('#m-next').addEventListener('click', () => {
    if (index + 1 < levels.length) { index += 1; loadLevel(); }
  });
  const keyHandler = (event) => { if (event.key.toLowerCase() === 'r') loadLevel(); };
  window.addEventListener('keydown', keyHandler);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  loadLevel();

  function loop() { draw(); raf = requestAnimationFrame(loop); }
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyHandler);
  };
}
