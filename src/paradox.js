// 模式：不可能的光 —— 反直觉解谜
// 玩家从元件库选元件，插进空槽，旋转它，让读数满足目标。
// 所有读数来自 Jones 内核，三个悖论都是真的物理现象。
import { propagate, intensity, analyzerSweep } from './jones.js';
import { markCleared } from './progress.js';
import { sfx } from './audio.js';
import {
  CW, CH, BEAM_Y, clear, drawBeam, drawElement, drawDetector, drawSource,
  drawHandle, C,
} from './render.js';

const SOURCE_X = 60;
const SLOT_X = [250, 400, 550, 700];
const DETECTOR_X = 840;
const RADIUS = 34;
const HANDLE_R = 54;

const TYPE_LABEL = { polarizer: '偏振片', quarter: 'λ/4 波片', half: 'λ/2 波片' };
const norm = (d) => ((d % 180) + 180) % 180;

function fetchLevels() {
  return fetch('./data/paradox.json').then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

export async function mountParadox(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">模式一 · 反直觉解谜</div>
      <h1>不可能的光</h1>
      <p>这里没有"转到目标值"这种事。每关是一个物理悖论：看起来做不到，但插对元件就能破解。读数由 Jones 向量实时计算。</p>
    </div>
    <div class="stage">
      <div class="puzzle">
        <h3 id="p-name">载入中…</h3>
        <p id="p-story"></p>
        <div class="goal" id="p-goal"></div>
      </div>
      <div class="canvas-scroll"><canvas id="p-canvas" width="${CW}" height="${CH}" aria-label="解谜光路"></canvas></div>
      <div class="readout">
        <span class="label">当前读数</span>
        <strong id="p-value">—</strong>
        <span class="target" id="p-target"></span>
      </div>
      <p class="status" id="p-status" role="status"></p>

      <div class="palette" id="p-palette"></div>
      <div class="slots" id="p-slots"></div>

      <div class="controls">
        <button type="button" class="primary" id="p-check">验证答案</button>
        <button type="button" id="p-reset">重开本关（R）</button>
        <button type="button" id="p-next" disabled>下一关 →</button>
        <span class="progress" id="p-progress"></span>
      </div>
      <p class="note">先从元件库选一个元件，再点空槽放下；拖动元件上的手柄旋转它。标着"固定"的元件不能动。</p>
    </div>
  `;

  const canvas = root.querySelector('#p-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);

  let levels;
  try {
    levels = await fetchLevels();
  } catch (error) {
    $('#p-status').textContent = `关卡数据没读到：${error.message}。请用本地服务器打开。`;
    return;
  }

  // 等数据期间用户可能已经切走：画布已经被换下去了，
  // 这时再往上写会写到别的页面上（或者在 null 上抛错），直接放手。
  if (!canvas.isConnected) return;

  let index = 0;
  let placed = {};
  let selectedType = null;
  let dragging = null;
  let solved = false;
  let raf = 0;

  const level = () => levels[index];

  function elementsInOrder() {
    const lv = level();
    const all = [...(lv.fixed || []), ...Object.entries(placed).map(([slot, el]) => ({ slot: Number(slot), ...el }))];
    return all.sort((a, b) => a.slot - b.slot);
  }

  function currentValue() {
    const chain = elementsInOrder().map((el) => ({ type: el.type, angle: el.angle }));
    return intensity(propagate(chain));
  }

  function slotAt(x, y) {
    for (let i = 0; i < SLOT_X.length; i += 1) {
      if (Math.hypot(x - SLOT_X[i], y - BEAM_Y) < 56) return i;
    }
    return -1;
  }

  function pointerAngle(event, cx) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    return (Math.atan2(-(y - BEAM_Y), x - cx) * 180) / Math.PI;
  }

  function renderPalette() {
    const lv = level();
    $('#p-palette').innerHTML = lv.allowed.map((type) =>
      `<button type="button" data-type="${type}" class="${selectedType === type ? 'selected' : ''}">${TYPE_LABEL[type]}</button>`
    ).join('');
    $('#p-palette').querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedType = btn.dataset.type;
        renderPalette();
      });
    });
  }

  function renderSlots() {
    const lv = level();
    const fixedSlots = new Map((lv.fixed || []).map((el) => [el.slot, el]));
    const parts = [];
    for (let i = 0; i < SLOT_X.length; i += 1) {
      if (fixedSlots.has(i)) {
        const el = fixedSlots.get(i);
        parts.push(`<div class="slot locked">${TYPE_LABEL[el.type]}${el.analyzer ? ' · 可转' : ' · 固定'}<small>${el.angle}°</small></div>`);
      } else if (placed[i]) {
        parts.push(`<div class="slot filled">${TYPE_LABEL[placed[i].type]}<small>${Math.round(placed[i].angle)}° · 可拖</small></div>`);
      } else if (lv.slots.includes(i)) {
        parts.push(`<div class="slot">空位 ${i}<small>选中元件后点击</small></div>`);
      }
    }
    $('#p-slots').innerHTML = parts.join('');
  }

  // 空槽画成虚线圈，让玩家一眼看出"这里能插元件"
  function drawEmptySlot(ctx, x, y) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(92, 225, 255, .55)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(92, 225, 255, .55)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#5ce1ff';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(92, 225, 255, .9)';
    ctx.shadowBlur = 16;
    ctx.fillText('+', x, y);
    ctx.restore();
  }

  // 每个元件之后的光强，用于在元件之间的光束上画出递减的亮度
  function segmentIntensities(all) {
    const result = [];
    const chain = [];
    all.forEach((el, i) => {
      if (i === 0) {
        // 第一段：入射自然光， intensity 用 1 表示满亮
        result.push(1);
      }
      chain.push({ type: el.type, angle: el.angle });
      result.push(intensity(propagate(chain)));
    });
    return result;
  }

  function draw() {
    const lv = level();
    const all = elementsInOrder();
    const chain = all.map((el) => ({ type: el.type, angle: el.angle }));
    const value = intensity(propagate(chain));
    const segments = segmentIntensities(all);

    clear(ctx);
    let cursor = SOURCE_X + 26;
    drawSource(ctx, SOURCE_X, BEAM_Y);

    // 先画出所有空槽（没被元件占用的可插位置）
    const occupied = new Set(all.map((el) => el.slot));
    lv.slots.forEach((s) => { if (!occupied.has(s)) drawEmptySlot(ctx, SLOT_X[s], BEAM_Y); });

    // 先铺光束，再画元件，避免光束把元件的发光圆环切断
    for (let i = 0; i < all.length; i += 1) {
      const x = SLOT_X[all[i].slot];
      drawBeam(ctx, cursor, x, segments[i], BEAM_Y);
      cursor = x;
    }
    drawBeam(ctx, cursor, DETECTOR_X, value);

    all.forEach((el) => {
      const x = SLOT_X[el.slot];
      drawElement(ctx, x, BEAM_Y, el.type, el.angle, {
        locked: !el.analyzer && !(lv.slots.includes(el.slot) && placed[el.slot]),
        active: dragging === el.slot,
        showAngle: true,
        handle: !!(el.analyzer || placed[el.slot]),
      });
      if (el.analyzer || placed[el.slot]) {
        drawHandle(ctx, x, BEAM_Y, el.angle, HANDLE_R);
      }
    });

    drawDetector(ctx, DETECTOR_X, BEAM_Y, value, { showValue: true });

    $('#p-name').textContent = `第 ${index + 1} 关 · ${lv.name}`;
    $('#p-story').textContent = lv.story;
    $('#p-goal').textContent = lv.goal;
    $('#p-value').textContent = value.toFixed(3);
    $('#p-target').textContent = lv.compare === 'gte'
      ? `目标 ≥ ${lv.target.toFixed(2)}`
      : `目标 ≤ ${lv.target.toFixed(2)}`;
    $('#p-progress').textContent = `${index + 1} / ${levels.length}`;
  }

  function onDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CW;
    const y = ((event.clientY - rect.top) / rect.height) * CH;
    const slot = slotAt(x, y);
    if (slot < 0) return;
    const lv = level();
    const fixedEl = (lv.fixed || []).find((el) => el.slot === slot);

    if (fixedEl && fixedEl.analyzer) {
      dragging = slot;
    } else if (lv.slots.includes(slot)) {
      if (placed[slot]) {
        dragging = slot;
      } else if (selectedType) {
        // 给一个非零初始角：插在正交的两片之间，0° 不会有任何效果，玩家会以为没插上
        // 35° 时读数约 0.11，刚好能看出效果，又留了调整空间
        placed[slot] = { type: selectedType, angle: 35 };
        selectedType = null;
        renderPalette();
      } else {
        $('#p-status').textContent = '先从上面选一个元件，再点空位放下。';
        return;
      }
    } else {
      return;
    }
    canvas.classList.add('grabbing');
    canvas.setPointerCapture(event.pointerId);
    applyPointer(event);
    renderSlots();
  }

  function applyPointer(event) {
    if (dragging === null) return;
    let angle = norm(pointerAngle(event, SLOT_X[dragging]));
    const lv = level();
    const fixedEl = (lv.fixed || []).find((el) => el.slot === dragging);
    if (fixedEl && fixedEl.analyzer) {
      fixedEl.angle = angle;
    } else if (placed[dragging]) {
      placed[dragging].angle = angle;
    }
  }

  function onMove(event) { applyPointer(event); }
  function onUp() { dragging = null; canvas.classList.remove('grabbing'); }

  function check() {
    const lv = level();
    const value = currentValue();
    const ok = lv.compare === 'gte' ? value >= lv.target : value <= lv.target;
    const status = $('#p-status');
    if (ok) {
      solved = true;
      status.textContent = `破解成功：读数 ${value.toFixed(3)} 满足 ${lv.compare === 'gte' ? '≥' : '≤'} ${lv.target}。`;
      status.classList.add('pass');
      $('#p-check').disabled = true;
      $('#p-next').disabled = false;
      markCleared('paradox', index);
      sfx.clear();
    } else {
      status.textContent = `还没成功：当前 ${value.toFixed(3)}，需要 ${lv.compare === 'gte' ? '≥' : '≤'} ${lv.target}。${lv.hint}`;
      status.classList.remove('pass');
    }
  }

  function reset() {
    const lv = level();
    placed = {};
    (lv.fixed || []).forEach((el) => {
      if (el.analyzer) el.angle = el.baseAngle ?? el.angle;
    });
    solved = false;
    $('#p-check').disabled = false;
    $('#p-next').disabled = true;
    $('#p-status').textContent = '';
    $('#p-status').classList.remove('pass');
    renderPalette();
    renderSlots();
  }

  function next() {
    if (index + 1 < levels.length) {
      index += 1;
      reset();
    }
  }

  $('#p-check').addEventListener('click', check);
  $('#p-next').addEventListener('click', next);
  $('#p-reset').addEventListener('click', reset);
  const keyHandler = (event) => { if (event.key.toLowerCase() === 'r') reset(); };
  window.addEventListener('keydown', keyHandler);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  // 记录每个固定元件的初始角度，供重开使用
  levels.forEach((lv) => (lv.fixed || []).forEach((el) => { el.baseAngle = el.angle; }));
  renderPalette();
  renderSlots();

  function loop() {
    draw();
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyHandler);
  };
}
