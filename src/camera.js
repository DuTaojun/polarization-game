// 「取景器」：偏振摄影。
//
// 玩法动词是「拍照」而不是「把数值挪进绿框」：
//   1. 取景器里是一个真实场景，反光按马吕斯定律随偏振镜角度衰减，转的时候画面真的在变；
//   2. 你在画面上左右拖动就是转偏振镜，有刻度声和齿感；
//   3. 按快门才知道成绩——瞄准时不显示分数，靠眼睛判断，这才是摄影。
//
// 有些场景反光和主体的偏振方向不一致，转到底反而更差（比如液晶屏），
// 所以"该不该转"本身也是题。
import { CW, CH, buildScene } from './camera-scene.js';
import { measure, sweep, gradeOf } from './camera-core.js';
import { sfx } from './audio.js';
import { cameraRecord, recordCameraShot } from './progress.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const NOTE = {
  S: '这一张可以直接交。',
  A: '已经干净了，再收半度就完美。',
  B: '方向对了，反光还留着一层。',
  C: '差得有点远，反光还在抢戏。',
  D: '这一张基本等于没装偏振镜。',
};

function verdict(m) {
  if (m.keep < 0.5) return '反光压下去了，可画面也跟着黑了一大块。';
  if (m.residual > 0.6) return '画面保住了，但反光几乎没动。';
  if (m.residual < 0.1 && m.keep > 0.92) return '反光几乎不见了，画面也完整。';
  if (m.residual < 0.2) return '只剩一层薄雾，再收两度会更干净。';
  if (m.keep < 0.8) return '为了压反光牺牲了不少画面亮度，这是个取舍。';
  return '有进步，反光还留着一层。';
}

export async function mountCamera(root) {
  // 数据是异步取的，取回来之前用户可能已经切走了。这时 root 里装的是别的
  // 页面，再往里写就会把那页顶掉——真踩到过：快速进出取景器，首页变成橱窗。
  const left = () => document.body.dataset.route !== 'camera';
  let config;
  try {
    const res = await fetch('./data/camera.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    config = await res.json();
  } catch {
    if (left()) return () => {};
    root.innerHTML = `<div class="card"><h2 style="margin-top:0">取景器没加载出来</h2>
      <p style="color:var(--muted);font-size:13px">关卡数据 <code>./data/camera.json</code> 没读到，刷新一次试试。</p></div>`;
    return () => {};
  }
  if (left()) return () => {};

  const scenes = config.scenes || [];
  if (!scenes.length) return () => {};

  const cache = new Map();
  function cacheFor(scene) {
    if (!cache.has(scene.id)) {
      const built = buildScene(scene.id);
      const { best } = sweep(scene, 0.25);
      cache.set(scene.id, { ...built, best });
    }
    return cache.get(scene.id);
  }

  const player = cameraRecord();
  const ticks = Array.from({ length: 37 }, (_, i) => {
    const deg = i * 5;
    const major = deg % 30 === 0;
    return `<span class="dial-tick${major ? ' major' : ''}" style="transform:rotate(${deg - 90}deg)">
      <i style="height:${major ? 10 : 5}px"></i></span>`;
  }).join('');

  root.innerHTML = `
    <div class="cam">
      <div class="cam-main">
        <div class="cam-stage" id="cam-stage">
          <canvas id="cam-canvas" width="${CW}" height="${CH}" aria-label="取景器画面，可左右拖动转动偏振镜"></canvas>
          <div class="vf" aria-hidden="true">
            <div class="vf-top">
              <span class="vf-rec"><i></i>REC</span>
              <span class="vf-spec">f/1.8 · 1/125 · ISO 200</span>
              <span class="vf-idx" id="cam-idx">01 / 05</span>
            </div>
            <span class="vf-corner tl"></span>
            <span class="vf-corner tr"></span>
            <span class="vf-corner bl"></span>
            <span class="vf-corner br"></span>
            <span class="vf-rule h1"></span>
            <span class="vf-rule h2"></span>
            <span class="vf-rule v1"></span>
            <span class="vf-rule v2"></span>
            <span class="vf-focus" id="cam-focus"><i></i></span>
            <div class="vf-foot">
              <span id="cam-name">橱窗</span>
              <span id="cam-place">19:40</span>
            </div>
            <div class="vf-grip">← 拖动画面转动偏振镜 →</div>
          </div>
          <div class="cam-flash" id="cam-flash"></div>
        </div>
        <div class="cam-dots" id="cam-dots"></div>
      </div>

      <aside class="cam-side">
        <div class="cam-head">
          <span class="eyebrow" id="cam-eyebrow">取景器</span>
          <h2 id="cam-title">橱窗</h2>
          <p id="cam-brief"></p>
        </div>

        <div class="cam-dial">
          <div class="dial">
            <span class="dial-ticks">${ticks}</span>
            <span class="dial-needle" id="cam-needle"></span>
            <span class="dial-hub"></span>
            <b class="dial-value" id="cam-angle">0.0°</b>
            <span class="dial-cap">偏振镜</span>
          </div>
          <div class="dial-btns">
            <button type="button" id="cam-left" aria-label="角度减小">−</button>
            <button type="button" id="cam-right" aria-label="角度增大">+</button>
          </div>
        </div>

        <div class="cam-meter">
          <div class="meter-row">
            <span class="meter-label" id="cam-res-label">反光残留</span>
            <span class="meter-bar"><i id="cam-res"></i></span>
            <b id="cam-res-txt">100%</b>
          </div>
          <div class="meter-row">
            <span class="meter-label" id="cam-keep-label">主体保留</span>
            <span class="meter-bar keep"><i id="cam-keep"></i></span>
            <b id="cam-keep-txt">100%</b>
          </div>
        </div>

        <button class="cam-shutter" id="cam-shutter" type="button">
          <span class="shutter-ring"></span>
          <span class="shutter-label">拍摄</span>
        </button>

        <p class="cam-hint" id="cam-hint"></p>
        <p class="cam-keys">拖动画面 / ← → 转动 · 滚轮微调 · 空格快门 · R 重拍</p>
      </aside>
    </div>

    <div class="cam-overlay" id="cam-result" hidden></div>
    <div class="cam-overlay" id="cam-final" hidden></div>
  `;

  const canvas = root.querySelector('#cam-canvas');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => root.querySelector(selector);
  const stage = $('#cam-stage');
  const resultEl = $('#cam-result');
  const finalEl = $('#cam-final');
  const flashEl = $('#cam-flash');
  const needle = $('#cam-needle');
  const focusEl = $('#cam-focus');

  let index = 0;
  let angle = scenes[0].start || 0;
  let phase = 'aim'; // aim | shot
  let raf = 0;
  let drift = 0;
  let dragging = false;
  let lastX = 0;
  let lastTickStep = 0;
  const taken = new Map();
  let disposed = false;

  if (player.shots) {
    for (const [id, v] of Object.entries(player.shots)) taken.set(id, v);
  }

  const curScene = () => scenes[index];
  const curCache = () => cacheFor(curScene());

  function syncHud() {
    const scene = curScene();
    const m = measure(scene, angle);
    const labels = scene.labels || { suppress: '反光残留', keep: '主体保留' };

    $('#cam-angle').textContent = `${angle.toFixed(1)}°`;
    needle.style.transform = `rotate(${angle - 90}deg)`;

    $('#cam-res-label').textContent = labels.suppress;
    $('#cam-keep-label').textContent = labels.keep;

    const resPct = Math.round(m.residual * 100);
    const keepPct = Math.round(m.keep * 100);
    $('#cam-res').style.width = `${clamp(m.residual * 100, 0, 100)}%`;
    $('#cam-keep').style.width = `${clamp(m.keep * 100, 0, 100)}%`;
    $('#cam-res-txt').textContent = `${resPct}%`;
    $('#cam-keep-txt').textContent = `${keepPct}%`;
  }

  function renderDots() {
    $('#cam-dots').innerHTML = scenes.map((s, i) => {
      const done = taken.has(s.id);
      return `<button type="button" class="cam-dot${i === index ? ' on' : ''}${done ? ' done' : ''}"
        data-i="${i}" aria-label="${s.name}"><i></i><span>${s.name}</span></button>`;
    }).join('');
  }

  function goScene(i) {
    index = clamp(i, 0, scenes.length - 1);
    const scene = curScene();
    angle = Number.isFinite(scene.start) ? scene.start : 0;
    phase = 'aim';
    resultEl.hidden = true;
    finalEl.hidden = true;
    drift = 0;
    lastTickStep = Math.round(angle / 2);

    $('#cam-name').textContent = scene.name;
    $('#cam-place').textContent = scene.place || '';
    $('#cam-idx').textContent = `${String(index + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
    $('#cam-eyebrow').textContent = `第 ${index + 1} 张 · ${scene.place || ''}`;
    $('#cam-title').textContent = scene.name;
    $('#cam-brief').textContent = scene.brief || '';
    $('#cam-hint').textContent = scene.hint || '';

    syncHud();
    renderDots();
  }

  function setAngle(next) {
    const value = clamp(next, 0, 180);
    if (Math.abs(value - angle) < 1e-4) return;
    angle = value;

    const step = Math.round(angle / 2);
    if (step !== lastTickStep) {
      lastTickStep = step;
      sfx.tick(1.15 - angle / 420);
    }
    syncHud();
  }

  function draw() {
    const scene = curScene();
    const built = curCache();
    const m = measure(scene, angle);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, CW, CH);

    ctx.save();
    ctx.translate(drift, drift * 0.4);
    ctx.drawImage(built.base, 0, 0);

    // 反光层：残留多少就叠多少，转到垂直时它真的会退干净
    ctx.globalAlpha = clamp(m.residual, 0, 1);
    ctx.drawImage(built.glare, 0, 0);
    ctx.globalAlpha = 1;

    // 压暗层：主体丢了多少就黑多少（液晶屏会被转黑就是这一层）
    if (built.dim) {
      ctx.globalAlpha = clamp(1 - m.keep, 0, 1);
      ctx.drawImage(built.dim, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function frame(t) {
    if (disposed) return;
    // 手持的轻微晃动：让画面像"举着相机"，而不是一张静态图
    drift = phase === 'aim' ? Math.sin(t * 0.00062) * 1.4 : 0;
    draw();
    raf = requestAnimationFrame(frame);
  }

  function shoot() {
    if (phase !== 'aim') return;
    phase = 'shot';

    sfx.shutter();
    flashEl.classList.remove('on');
    void flashEl.offsetWidth;
    flashEl.classList.add('on');
    focusEl.classList.add('lock');

    const scene = curScene();
    const built = curCache();
    const m = measure(scene, angle);
    const rating = Math.round((m.score / built.best.score) * 1000) / 10;
    const grade = gradeOf(rating);
    const snap = canvas.toDataURL('image/png');

    recordCameraShot(scene.id, rating);
    taken.set(scene.id, Math.max(taken.get(scene.id) || 0, rating));

    window.setTimeout(() => {
      if (disposed || phase !== 'shot') return;
      showResult({ scene, m, rating, grade, snap, best: built.best });
    }, 430);
  }

  function showResult({ scene, m, rating, grade, snap, best }) {
    const isLast = index === scenes.length - 1;
    // 这一场能做到的极限本身就压不干净时，把话说明白，别让人觉得是自己没拍好
    const capped = m.residual > 0.3 && rating >= 90;

    resultEl.innerHTML = `
      <div class="shot" role="dialog" aria-label="这一张的成绩">
        <div class="shot-photo"><img src="${snap}" alt="${scene.name}"></div>
        <div class="shot-body">
          <div class="shot-top">
            <span class="shot-grade g-${grade.key.toLowerCase()}">${grade.key}</span>
            <div class="shot-num">
              <b>${rating.toFixed(1)}</b><span>/ 100</span>
            </div>
            <span class="shot-tag">${grade.title}</span>
          </div>
          <p class="shot-note">${verdict(m)}${capped ? ' 这一场物理上就压不干净，你已经把它做到头了。' : (grade.key === 'S' || grade.key === 'A') ? '' : ` ${NOTE[grade.key] || ''}`}</p>
          <div class="shot-stats">
            <div><span>${(scene.labels || {}).suppress || '反光残留'}</span><b>${Math.round(m.residual * 100)}%</b></div>
            <div><span>${(scene.labels || {}).keep || '主体保留'}</span><b>${Math.round(m.keep * 100)}%</b></div>
            <div><span>偏振镜</span><b>${angle.toFixed(1)}°</b></div>
          </div>
          <p class="shot-physics">这一场的最优角度是 ${best.angle.toFixed(0)}°，你拍到了理论上限的 ${rating.toFixed(0)}%。</p>
          <div class="shot-actions">
            <button type="button" id="shot-retake">重拍</button>
            <button type="button" class="primary" id="shot-next">${isLast ? '看这一组' : '下一张'}</button>
          </div>
        </div>
      </div>
    `;
    resultEl.hidden = false;
    renderDots();

    $('#shot-retake').addEventListener('click', () => {
      resultEl.hidden = true;
      phase = 'aim';
      focusEl.classList.remove('lock');
      sfx.click();
    });

    $('#shot-next').addEventListener('click', () => {
      sfx.click();
      if (isLast) showFinal();
      else goScene(index + 1);
    });
  }

  function showFinal() {
    const rows = scenes.map((s) => ({
      scene: s,
      rating: taken.get(s.id) ?? null,
    }));
    const done = rows.filter((r) => r.rating != null);
    const avg = done.length ? done.reduce((sum, r) => sum + r.rating, 0) / done.length : 0;
    const bestRow = done.slice().sort((a, b) => b.rating - a.rating)[0];

    finalEl.innerHTML = `
      <div class="final">
        <span class="eyebrow">这一组 · ${done.length} / ${scenes.length} 张</span>
        <h2>${avg >= 92 ? '一辑可以直接发出去的照片' : avg >= 80 ? '基本可用的一辑' : '还能再拍一遍'}</h2>
        <p class="final-sub">平均完成度 <b>${avg.toFixed(1)}</b>${bestRow ? ` · 最好的一张是「${bestRow.scene.name}」${bestRow.rating.toFixed(0)}` : ''}</p>
        <div class="final-grid">
          ${rows.map((r) => `
            <div class="final-cell${r.rating == null ? ' empty' : ''}">
              <span class="final-name">${r.scene.name}</span>
              <b>${r.rating == null ? '—' : r.rating.toFixed(0)}</b>
              <i style="width:${r.rating == null ? 0 : r.rating}%"></i>
            </div>`).join('')}
        </div>
        <p class="final-note">五个场景共用同一套马吕斯定律：反光强度按 cos²(Δθ) 衰减。你转的不是一个数字，是一块真实的偏振片。</p>
        <div class="final-actions">
          <button type="button" id="final-again" class="primary">再拍一轮</button>
        </div>
      </div>
    `;
    finalEl.hidden = false;

    $('#final-again').addEventListener('click', () => {
      taken.clear();
      const saved = cameraRecord().shots || {};
      for (const [id, v] of Object.entries(saved)) taken.set(id, v);
      goScene(0);
      sfx.click();
    });
    sfx.grade(avg >= 92 ? 'S' : avg >= 80 ? 'A' : avg >= 68 ? 'B' : 'C');
  }

  function onPointerDown(event) {
    if (phase !== 'aim') return;
    dragging = true;
    lastX = event.clientX;
    stage.classList.add('grab');
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // 某些浏览器不支持，忽略
    }
  }

  function onPointerMove(event) {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    setAngle(angle + dx * 0.38);
  }

  function onPointerUp() {
    dragging = false;
    stage.classList.remove('grab');
  }

  function onWheel(event) {
    if (phase !== 'aim') return;
    event.preventDefault();
    setAngle(angle + (event.deltaY > 0 ? 1 : -1) * 0.5);
  }

  function onKey(event) {
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key;
    if (key === ' ' || key === 'Spacebar') {
      event.preventDefault();
      shoot();
      return;
    }
    if (key === 'r' || key === 'R') {
      if (phase === 'shot') {
        resultEl.hidden = true;
        phase = 'aim';
        focusEl.classList.remove('lock');
      }
      return;
    }
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    if (phase !== 'aim') return;
    event.preventDefault();
    const step = event.shiftKey ? 0.2 : 1;
    setAngle(angle + (key === 'ArrowRight' ? step : -step));
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  root.querySelector('#cam-shutter').addEventListener('click', shoot);
  root.querySelector('#cam-left').addEventListener('click', () => setAngle(angle - 1));
  root.querySelector('#cam-right').addEventListener('click', () => setAngle(angle + 1));
  $('#cam-dots').addEventListener('click', (event) => {
    const btn = event.target.closest('.cam-dot');
    if (!btn) return;
    sfx.click();
    goScene(Number(btn.dataset.i));
  });
  window.addEventListener('keydown', onKey);

  goScene(0);
  raf = requestAnimationFrame(frame);

  // 给自动化测试留一个只读入口
  window.__camera = {
    scene: () => curScene().id,
    angle: () => angle,
    best: () => curCache().best.angle,
    reading: () => {
      const m = measure(curScene(), angle);
      return { residual: m.residual, keep: m.keep, score: m.score };
    },
    next: () => goScene(index + 1),
    set: (a) => setAngle(a),
    scenes: () => scenes.map((s) => s.id),
  };

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    delete window.__camera;
  };
}
