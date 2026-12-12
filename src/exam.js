// 补考现场：街机手感模式。
// 每题限时，玩家只做一件事——转检偏器，把读数停进目标区间并保持住。
// 不需要懂公式，读数偏低/偏高会直接提示；连对加倍，超时断连击。
import {
  createSession, currentQuestion, tick, setAngle, takeEvent, readingOf,
  inBand, multiplier, solveAngle, summary, clamp, normalizeAxis,
  firstAngleAt, isDrifting,
} from './exam-core.js';
import { recordExam, examBest } from './progress.js';
import { sfx } from './audio.js';
import {
  CW, CH, BEAM_Y, clear, drawBeam, drawElement, drawDetector, drawSource, drawHandle,
  drawTargetLine, drawHoldRing, tintBeam,
} from './render.js';
import { spawnBurst, stepBurst, drawBurst } from './particles.js';

const CONFIG_URL = './data/exam.json';
const SOURCE_X = 70;
const FIRST_X = 260;
const SECOND_X = 560;
const DETECTOR_X = 820;
const HANDLE_R = 66;
const DET_H = 84;

export async function mountExam(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">补考现场 · 手感模式</div>
      <h1>补考现场</h1>
      <p>
        物理期末补考。你只记得一件事：转偏振片，读数会变。
        每题给你一个目标亮度，在倒计时归零前把读数停进绿框、保持一下，就算答对。
        不用算公式，也不用知道两片差多少度——看读数就够了。
      </p>
    </div>

    <div class="stage">
      <div class="puzzle">
        <h3>本题</h3>
        <p id="e-hint">载入中…</p>
        <div class="goal" id="e-goal"></div>
        <div class="drift-slot"><span class="drift-chip" id="e-drift" hidden></span></div>
      </div>

      <div class="exam-hud">
        <div class="hud-cell">
          <span class="hud-label">题目</span>
          <strong><span id="e-no">1</span><small> / <span id="e-total">10</span></small></strong>
        </div>
        <div class="hud-timer" title="本题剩余时间">
          <div class="hud-timer-fill" id="e-timer"></div>
        </div>
        <div class="hud-cell">
          <span class="hud-label">得分</span>
          <strong id="e-score">0</strong>
        </div>
        <div class="hud-cell">
          <span class="hud-label">连击</span>
          <strong id="e-combo" class="combo-value">×1</strong>
        </div>
      </div>

      <div class="exam-board">
        <div class="canvas-scroll"><canvas id="e-canvas" width="${CW}" height="${CH}" aria-label="补考光路"></canvas></div>
        <div class="exam-flash" id="e-flash" aria-hidden="true"></div>
        <div class="exam-toast" id="e-toast" aria-hidden="true"></div>
        <div class="exam-result" id="e-result" hidden>
          <div class="result-card">
            <div class="grade-key" id="r-key">A</div>
            <h2 id="r-title">稳过</h2>
            <p id="r-text"></p>
            <div class="result-stats">
              <div><b id="r-score">0</b><span>得分</span></div>
              <div><b id="r-correct">0/10</b><span>答对</span></div>
              <div><b id="r-combo">×1</b><span>最高连击</span></div>
              <div><b id="r-best">0</b><span>历史最高</span></div>
            </div>
            <div class="result-wrong" id="r-wrong"></div>
            <div class="controls" style="justify-content:center">
              <button type="button" class="primary" id="e-again">再来一局</button>
            </div>
          </div>
        </div>
      </div>

      <div class="readout">
        <span class="label">当前亮度</span>
        <strong id="e-value">—</strong>
        <span class="angle" id="e-angle">90.0°</span>
        <span class="target" id="e-target"></span>
      </div>
      <div class="bar" aria-hidden="true">
        <div class="bar-fill" id="e-fill"></div>
        <div class="bar-target" id="e-band"></div>
      </div>
      <label class="angle-slider">
        <span class="slider-label">检偏角</span>
        <input type="range" id="e-slider" min="0" max="180" step="0.1" value="90" aria-label="检偏器角度">
        <output id="e-slider-out" for="e-slider">90.0°</output>
      </label>
      <p class="status" id="e-status" role="status"></p>

      <div class="controls">
        <button type="button" id="e-restart">重开一局（R）</button>
        <span class="progress" id="e-best">历史最高 0</span>
        <span class="pill">拖动旋转</span>
        <span class="pill">← → 微调 1°</span>
        <span class="pill">Shift + ← → 微调 0.2°</span>
      </div>
      <p class="note">
        第一片偏振片的方向每局随机，所以背角度没用，只能看读数试。
        读数仍由 Jones 内核算出：I = 0.5 · cos²(两片夹角)。
      </p>
    </div>
  `;

  const canvas = root.querySelector('#e-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);
  const flashEl = $('#e-flash');
  const toastEl = $('#e-toast');
  const resultEl = $('#e-result');
  const slider = $('#e-slider');

  let config;
  try {
    const response = await fetch(CONFIG_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    config = await response.json();
  } catch (error) {
    $('#e-hint').textContent = `题目数据没读到：${error.message}。请用本地服务器打开。`;
    return;
  }

  // 等数据期间用户可能已经切走：画布已经被换下去了，
  // 这时再往上写会写到别的页面上（或者在 null 上抛错），直接放手。
  if (!canvas.isConnected) return;

  let session = createSession(config);
  let dragging = false;
  let finished = false;
  let last = performance.now();
  let raf = 0;
  let flashTimer = 0;
  let toastTimer = 0;
  let best = examBest();
  let lastIndex = 0;
  let lastTick = 0;
  let shake = 0;
  const particles = [];

  $('#e-total').textContent = String(config.questions.length);
  $('#e-best').textContent = `历史最高 ${best}`;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CW,
      y: ((event.clientY - rect.top) / rect.height) * CH,
    };
  }

  function pointerAngle(event) {
    const { x, y } = toCanvas(event);
    return (Math.atan2(-(y - BEAM_Y), x - SECOND_X) * 180) / Math.PI;
  }

  function onDown(event) {
    if (session.status === 'done') return;
    const { x, y } = toCanvas(event);
    if (Math.hypot(x - SECOND_X, y - BEAM_Y) > 92) return;
    dragging = true;
    canvas.classList.add('grabbing');
    canvas.setPointerCapture(event.pointerId);
    setAngle(session, pointerAngle(event));
    sfx.tick(1 + session.angle / 360);
  }

  function onMove(event) {
    if (!dragging) return;
    setAngle(session, pointerAngle(event));
    // 拖动时每秒几十次事件，限频成"咔哒"的刻度声，否则糊成噪音
    const now = performance.now();
    if (now - lastTick > 55) {
      lastTick = now;
      sfx.tick(1 + session.angle / 360);
    }
  }

  function onUp() {
    dragging = false;
    canvas.classList.remove('grabbing');
  }

  function reset() {
    session = createSession(config);
    dragging = false;
    finished = false;
    resultEl.hidden = true;
    flashEl.className = 'exam-flash';
    toastEl.className = 'exam-toast';
    particles.length = 0;
    shake = 0;
    last = performance.now();
    lastIndex = 0;
    renderQuestion();
  }

  const onKey = (event) => {
    const key = event.key;
    if (key === 'r' || key === 'R') {
      reset();
      return;
    }
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    if (session.status === 'done') return;
    event.preventDefault();
    const step = event.shiftKey ? 0.2 : 1;
    setAngle(session, session.angle + (key === 'ArrowRight' ? step : -step));
    sfx.tick(1 + session.angle / 360);
  };

  $('#e-restart').addEventListener('click', reset);
  $('#e-again').addEventListener('click', reset);
  slider.addEventListener('input', () => {
    if (session.status === 'done') return;
    setAngle(session, Number(slider.value));
    const now = performance.now();
    if (now - lastTick > 55) {
      lastTick = now;
      sfx.tick(1 + session.angle / 360);
    }
  });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey);

  function renderQuestion() {
    const question = currentQuestion(session);
    if (!question) {
      $('#e-hint').textContent = '考试结束。';
      $('#e-goal').textContent = '';
      $('#e-drift').hidden = true;
      return;
    }
    // 第一片方向写在 dataset 上，自动化验收可以读它算目标角度；玩法本身不需要它。
    canvas.dataset.firstAngle = String(question.firstAngle);
    $('#e-hint').textContent = question.hint;
    $('#e-goal').textContent =
      `目标 ${question.target.toFixed(3)} ± ${question.tolerance.toFixed(3)}，保持 ${(question.holdMs / 1000).toFixed(2)} 秒`;

    const chip = $('#e-drift');
    if (isDrifting(question)) {
      chip.hidden = false;
      chip.textContent = `第一片在转 ${question.drift > 0 ? '↻' : '↺'} ${Math.abs(question.drift).toFixed(1)}°/s`;
      chip.classList.toggle('reverse', question.drift < 0);
    } else {
      chip.hidden = true;
    }
  }

  function flash(kind) {
    flashEl.className = `exam-flash on ${kind}`;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => { flashEl.className = 'exam-flash'; }, 520);
  }

  function toast(text, kind = 'hit') {
    toastEl.textContent = text;
    toastEl.className = `exam-toast on ${kind}`;
    // 强制回流，让同一个元素连续命中时动画能重新播放
    void toastEl.offsetWidth;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.className = 'exam-toast'; }, 720);
  }

  function drawCanvas() {
    const question = currentQuestion(session);
    if (!question) return;
    const elapsed = session.questionMs;
    const value = readingOf(question, session.angle, elapsed);
    const firstNow = firstAngleAt(question, elapsed);

    clear(ctx, performance.now() / 1000);
    ctx.save();
    if (shake > 0.4) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    // 先画光路再画元件，元件压在光束上，圆环边缘不会被光束切断
    drawBeam(ctx, SOURCE_X + 26, FIRST_X, 1);
    drawBeam(ctx, FIRST_X, SECOND_X, 0.5);
    drawBeam(ctx, SECOND_X, DETECTOR_X, value);

    drawSource(ctx, SOURCE_X, BEAM_Y);
    // 漂移题里第一片每帧都在转，玩家能直接看见"题在动"
    drawElement(ctx, FIRST_X, BEAM_Y, 'polarizer', firstNow, {
      locked: true,
      showAngle: true,
    });
    drawElement(ctx, SECOND_X, BEAM_Y, 'polarizer', session.angle, {
      showAngle: true,
      active: dragging,
      handle: true,
    });
    drawHandle(ctx, SECOND_X, BEAM_Y, session.angle, HANDLE_R);
    drawTargetLine(ctx, DETECTOR_X, question.target, DET_H);
    drawDetector(ctx, DETECTOR_X, BEAM_Y, value, { showValue: true });

    const locked = session.status === 'playing' && session.moved
      && inBand(question, session.angle, elapsed);
    if (locked) {
      tintBeam(ctx, SECOND_X, DETECTOR_X, '46, 230, 168', 0.3);
      drawHoldRing(ctx, SECOND_X, BEAM_Y, session.hold / question.holdMs);
    }

    drawBurst(ctx, particles);
    ctx.restore();
  }

  function updateHud() {
    const question = currentQuestion(session);

    // 得分和连击与当前题目无关，先更新；否则最后一题答完后会停在上一帧的旧值。
    $('#e-score').textContent = String(session.score);
    $('#e-combo').textContent = `×${multiplier(session.combo, config.maxMultiplier)}`;
    $('#e-combo').classList.toggle('hot', session.combo >= 4);

    const status = $('#e-status');
    status.classList.remove('pass');
    status.classList.remove('done');

    if (!question) {
      $('#e-no').textContent = String(config.questions.length);
      $('#e-timer').style.width = '0%';
      $('#e-timer').classList.remove('danger');
      status.textContent = '考试结束。';
      status.classList.add('done');
      return;
    }

    const value = readingOf(question, session.angle, session.questionMs);
    const ratio = question.limitMs > 0 ? clamp(session.timeLeftMs / question.limitMs, 0, 1) : 0;

    $('#e-no').textContent = String(Math.min(session.index + 1, config.questions.length));
    $('#e-value').textContent = value.toFixed(3);
    $('#e-angle').textContent = `${normalizeAxis(session.angle).toFixed(1)}°`;
    $('#e-target').textContent = `目标 ${question.target.toFixed(3)} ± ${question.tolerance.toFixed(3)}`;
    slider.value = normalizeAxis(session.angle).toFixed(1);
    $('#e-slider-out').textContent = `${normalizeAxis(session.angle).toFixed(1)}°`;

    const timer = $('#e-timer');
    timer.style.width = `${ratio * 100}%`;
    timer.classList.toggle('danger', ratio < 0.3);

    const bandLo = clamp((question.target - question.tolerance) * 100, 0, 100);
    const bandHi = clamp((question.target + question.tolerance) * 100, 0, 100);
    $('#e-fill').style.width = `${clamp(value * 100, 0, 100)}%`;
    $('#e-band').style.left = `${bandLo}%`;
    $('#e-band').style.width = `${bandHi - bandLo}%`;

    const drifting = isDrifting(question);
    if (inBand(question, session.angle, session.questionMs)) {
      status.textContent = session.moved
        ? `保持住… ${Math.max(0, (question.holdMs - session.hold) / 1000).toFixed(1)} 秒`
        : '读数已经进区间了，转一下旋钮确认。';
      status.classList.add('pass');
    } else if (value < question.target - question.tolerance) {
      status.textContent = drifting ? '读数偏低，而且还在漂——往上追。' : '读数偏低，再转一点让它更亮。';
    } else {
      status.textContent = drifting ? '读数偏高，反向追回去。' : '读数偏高，往回转让它更暗。';
    }
  }

  function showResult() {
    const data = summary(session);
    const isNewBest = data.score > best;
    const saved = recordExam(data.score, data.grade.key);
    best = saved.best;
    $('#e-best').textContent = `历史最高 ${best}`;
    sfx.grade(data.grade.key);

    $('#r-key').textContent = data.grade.key;
    $('#r-key').dataset.grade = data.grade.key;
    $('#r-title').textContent = data.grade.title;
    $('#r-text').textContent = data.grade.text;
    $('#r-score').textContent = String(data.score);
    $('#r-correct').textContent = `${data.correct}/${data.total}`;
    $('#r-combo').textContent = `×${multiplier(data.maxCombo, config.maxMultiplier)}`;
    $('#r-best').textContent = String(best);

    const wrongEl = $('#r-wrong');
    if (!data.wrong.length) {
      wrongEl.innerHTML = '<p class="wrong-ok">没有错题。每一题都停住了。</p>';
    } else {
      wrongEl.innerHTML = data.wrong.map((item) => {
        const question = session.questions[item.index];
        if (isDrifting(question)) {
          return `<p class="wrong-line">
            第 ${item.index + 1} 题 · 目标 ${item.target.toFixed(3)} ·
            你停在 ${item.reading.toFixed(3)} ·
            第一片在转 ${question.drift > 0 ? '+' : ''}${question.drift.toFixed(1)}°/s，得一直跟着
          </p>`;
        }
        const solved = solveAngle(question);
        return `<p class="wrong-line">
          第 ${item.index + 1} 题 · 目标 ${item.target.toFixed(3)} ·
          你停在 ${item.reading.toFixed(3)} ·
          参考角度 ${solved.angle.toFixed(1)}°
        </p>`;
      }).join('');
    }

    if (isNewBest) {
      wrongEl.innerHTML = '<p class="wrong-ok">新纪录。</p>' + wrongEl.innerHTML;
    }
    resultEl.hidden = false;
  }

  function frame(now) {
    const dt = Math.min(now - last, 100);
    last = now;

    tick(session, dt, config);

    // 进入下一题时刷新题干和提示，否则第 1 题的说明会一直挂着。
    if (session.index !== lastIndex) {
      lastIndex = session.index;
      renderQuestion();
    }

    const event = takeEvent(session);
    if (event === 'hit') {
      flash('hit');
      toast(`+${session.lastGain}`);
      sfx.hit(session.combo);
      spawnBurst(particles, DETECTOR_X, BEAM_Y, { count: 26, color: '46, 230, 168', speed: 220 });
      const comboEl = $('#e-combo');
      comboEl.classList.remove('bump');
      void comboEl.offsetWidth;
      comboEl.classList.add('bump');
    } else if (event === 'miss') {
      flash('miss');
      toast('超时', 'miss');
      sfx.miss();
      shake = 11;
      spawnBurst(particles, SECOND_X, BEAM_Y, { count: 16, color: '255, 70, 100', speed: 130 });
    }

    stepBurst(particles, dt);
    shake *= Math.pow(0.86, dt / 16.67);
    drawCanvas();
    updateHud();

    if (session.status === 'done' && !finished) {
      finished = true;
      showResult();
    }

    raf = requestAnimationFrame(frame);
  }

  renderQuestion();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    clearTimeout(flashTimer);
    clearTimeout(toastTimer);
  };
}
