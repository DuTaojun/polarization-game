// 引力场：拖住探测器往后拉，松手弹射。恒星把轨迹掰弯，把探测器送进目标环。
// 物理是真的：a = Σ GM·m·r̂ / r²，半隐式积分；预测线用同一套积分器跑一遍。
// 所以预测线和实际轨迹永远一致——玩家学到的是这个世界真正的规律。

const W = 1000;
const H = 620;
const GM = 1.15e7;        // 引力常数 × 单位质量
const SOFT = 1400;        // 软化半径²，避免中心奇点
const MAX_SPEED = 430;    // px/s
const MAX_PULL = 168;     // px，拖到这个距离就是满力
const DT_SUB = 1 / 240;   // 积分子步
const KEY = 'playlab.orbit.v1';

const LEVELS = [
  {
    name: '一颗星',
    hint: '恒星在正中间。直线一定打偏——试着从它上方绕过去。',
    bodies: [{ x: 500, y: 310, m: 1 }],
    start: { x: 200, y: 500 },
    goal: { x: 858, y: 176, r: 34 },
    rocks: [],
  },
  {
    name: '双星',
    hint: '两个引力源互相拉扯，轨迹没有解析解。先看预测线，再动手。',
    bodies: [
      { x: 360, y: 224, m: 0.72 },
      { x: 672, y: 420, m: 0.86 },
    ],
    start: { x: 190, y: 430 },
    goal: { x: 884, y: 250, r: 34 },
    rocks: [{ x: 520, y: 312, r: 26 }],
  },
  {
    name: '窄门',
    hint: '门在右下角，两块陨石挡在必经之路上。得贴着恒星擦过去。',
    bodies: [{ x: 470, y: 300, m: 1.05 }],
    start: { x: 196, y: 132 },
    goal: { x: 846, y: 512, r: 38 },
    rocks: [
      { x: 690, y: 330, r: 28 },
      { x: 640, y: 200, r: 22 },
      { x: 520, y: 486, r: 20 },
    ],
  },
];

function loadCleared() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const list = Array.isArray(raw?.cleared) ? raw.cleared : [];
    return new Set(list.filter((n) => Number.isInteger(n) && n >= 0 && n < LEVELS.length));
  } catch {
    return new Set();
  }
}

function saveCleared(set) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ cleared: [...set] }));
  } catch {
    // 隐私模式：本局有效即可
  }
}

// 固定种子的星点，避免每帧闪烁
function makeStars(count) {
  let seed = 20261203;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: rnd() * W,
    y: rnd() * H,
    r: rnd() * 1.1 + 0.35,
    a: rnd() * 0.4 + 0.12,
    p: rnd() * Math.PI * 2,
  }));
}

function accelAt(x, y, bodies) {
  let ax = 0;
  let ay = 0;
  for (const b of bodies) {
    const dx = b.x - x;
    const dy = b.y - y;
    const d2 = dx * dx + dy * dy + SOFT;
    const d = Math.sqrt(d2);
    const a = (GM * b.m) / d2;
    ax += (a * dx) / d;
    ay += (a * dy) / d;
  }
  return [ax, ay];
}

// 用同一套积分器推进，供预测线与实际飞行共用
function advance(state, dt, bodies) {
  const sub = Math.max(1, Math.ceil(dt / DT_SUB));
  const h = dt / sub;
  let { x, y, vx, vy } = state;
  for (let i = 0; i < sub; i += 1) {
    const [ax, ay] = accelAt(x, y, bodies);
    vx += ax * h;
    vy += ay * h;
    x += vx * h;
    y += vy * h;
  }
  return { x, y, vx, vy };
}

function predict(start, vel, bodies, seconds = 3.4) {
  const pts = [];
  const state = { x: start.x, y: start.y, vx: vel.x, vy: vel.y };
  const step = 1 / 90;
  for (let t = 0; t < seconds; t += step) {
    const next = advance(state, step, bodies);
    state.x = next.x; state.y = next.y; state.vx = next.vx; state.vy = next.vy;
    if (state.x < -120 || state.x > W + 120 || state.y < -120 || state.y > H + 120) break;
    pts.push([state.x, state.y]);
  }
  return pts;
}

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export function mountOrbit(root) {
  const cleared = loadCleared();
  const stars = makeStars(150);

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 02 · Gravity Well</div>
        <h1>引力场</h1>
        <p>拖住探测器往后拉，松手它就飞出去。这里没有直线——恒星会把轨迹一点点掰弯。<b>虚线是它真正会走的路</b>，看准了再放。</p>
      </div>
      <div class="play-stat">
        <b id="orbit-count">0/3</b>
        <span>通关</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="chips" id="orbit-levels"></div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="orbit-reset">重来这一关 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage" id="orbit-stage">
      <canvas id="orbit-canvas" aria-label="引力场：拖拽弹射探测器"></canvas>
      <div class="play-toast" id="orbit-toast" aria-live="polite"></div>
      <div class="stage-corner"><span>a = Σ GM·m/r²</span><span id="orbit-hint">按住并拖动</span></div>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>在画面上按住任意位置往<b>反方向</b>拖，拖得越远力度越大，松手发射。虚线预测 3.4 秒内的轨迹。</p></div>
      <div class="note-cell"><b>为什么有意思</b><p>同样的角度、不同的力度，落点会差很远——因为引力会把速度放大或吃掉。这是轨道力学真正的脾气。</p></div>
      <div class="note-cell"><b>小技巧</b><p>想让它"贴着"恒星拐弯，不要瞄准目标，瞄准目标<b>前方</b>一段距离。速度越快，拐得越少。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#orbit-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#orbit-stage');
  const toast = root.querySelector('#orbit-toast');
  const hintEl = root.querySelector('#orbit-hint');
  const countEl = root.querySelector('#orbit-count');
  const levelsEl = root.querySelector('#orbit-levels');

  let level = 0;
  let bodies = [];
  let rocks = [];
  let startPt = { x: 0, y: 0 };
  let goal = { x: 0, y: 0, r: 30 };
  let probe = { x: 0, y: 0, vx: 0, vy: 0 };
  let trail = [];
  let mode = 'aim';       // aim | fly | win | fail
  let aimPoint = null;    // 世界坐标：拉拽落点
  let dragOrigin = null;  // 按下点（相对位移的基准）
  let dragging = false;
  let t = 0;
  let hudTick = 0;
  let lockTimer = 0;
  let scale = 1;

  function loadLevel(i) {
    level = Math.max(0, Math.min(LEVELS.length - 1, i));
    const def = LEVELS[level];
    bodies = def.bodies.map((b) => ({ ...b }));
    rocks = def.rocks.map((r) => ({ ...r }));
    startPt = { ...def.start };
    goal = { ...def.goal };
    probe = { x: startPt.x, y: startPt.y, vx: 0, vy: 0 };
    trail = [];
    aimPoint = null;
    dragOrigin = null;
    dragging = false;
    mode = 'aim';
    lockTimer = 0;
    hintEl.textContent = def.hint;
    toast.className = 'play-toast';
    toast.textContent = '';
    renderChips();
    updateCount();
  }

  function renderChips() {
    levelsEl.innerHTML = LEVELS.map((lv, i) => `
      <button type="button" class="chip${i === level ? ' on' : ''}${cleared.has(i) ? ' done' : ''}" data-lv="${i}">
        <i>${String(i + 1).padStart(2, '0')}</i>${lv.name}
      </button>`).join('');
  }

  function updateCount() {
    countEl.textContent = `${cleared.size}/${LEVELS.length}`;
  }

  function fit() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    scale = canvas.width / W;
  }

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }

  // 拉拽位移 → 发射速度（弹弓：往哪拖，就往反方向飞）
  // 用相对位移而不是「起点 → 指针」的绝对位置，玩家可以在画面任意处按下再拖，
  // 起点贴着画布边缘时也不会把指针拖出画面。
  function pullVector() {
    if (!aimPoint || !dragOrigin) return null;
    const dx = dragOrigin.x - aimPoint.x;
    const dy = dragOrigin.y - aimPoint.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return { dx: 0, dy: 0, len: 0, power: 0 };
    const power = Math.min(1, len / MAX_PULL);
    const k = (power * MAX_SPEED) / len;
    return { dx: dx * k, dy: dy * k, len, power };
  }

  function launch() {
    const pv = pullVector();
    if (!pv || pv.power < 0.04 || mode !== 'aim') {
      aimPoint = null;
      return;
    }
    probe = { x: startPt.x, y: startPt.y, vx: pv.dx, vy: pv.dy };
    trail = [[probe.x, probe.y]];
    mode = 'fly';
    aimPoint = null;
    toast.className = 'play-toast';
    toast.textContent = '';
  }

  function fail(reason) {
    if (mode !== 'fly') return;
    mode = 'fail';
    lockTimer = 0.75;
    toast.className = 'play-toast show bad';
    toast.textContent = reason;
    hintEl.textContent = '再来一次 · 拖得越远力度越大';
  }

  function win() {
    if (mode !== 'fly') return;
    mode = 'win';
    lockTimer = 1.05;
    if (!cleared.has(level)) {
      cleared.add(level);
      saveCleared(cleared);
      updateCount();
      renderChips();
    }
    toast.className = 'play-toast show good';
    toast.textContent = level < LEVELS.length - 1 ? '入轨 · 下一关' : '全部通关';
    hintEl.textContent = level < LEVELS.length - 1 ? '下一关马上开始' : '三关都过了';
  }

  function step(dt) {
    const sub = Math.max(1, Math.ceil(dt / DT_SUB));
    const h = dt / sub;
    for (let i = 0; i < sub; i += 1) {
      const [ax, ay] = accelAt(probe.x, probe.y, bodies);
      probe.vx += ax * h;
      probe.vy += ay * h;
      probe.x += probe.vx * h;
      probe.y += probe.vy * h;
      for (const b of bodies) {
        if (dist(probe.x, probe.y, b.x, b.y) < 24 + 6) {
          fail('坠入恒星');
          return;
        }
      }
      for (const r of rocks) {
        if (dist(probe.x, probe.y, r.x, r.y) < r.r + 6) {
          fail('撞上陨石');
          return;
        }
      }
      if (dist(probe.x, probe.y, goal.x, goal.y) < goal.r) {
        trail.push([probe.x, probe.y]);
        win();
        return;
      }
      if (probe.x < -140 || probe.x > W + 140 || probe.y < -140 || probe.y > H + 140) {
        fail('飞出去了');
        return;
      }
    }
    trail.push([probe.x, probe.y]);
    if (trail.length > 900) trail.shift();
  }

  function drawBackground() {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, W * 0.78);
    g.addColorStop(0, '#0b1526');
    g.addColorStop(0.55, '#070d18');
    g.addColorStop(1, '#04060c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      const tw = 0.6 + 0.4 * Math.sin(t * 1.1 + s.p);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#cfe6ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawWells() {
    for (const b of bodies) {
      for (let i = 4; i >= 1; i -= 1) {
        const r = 52 + i * 46;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 179, 64, ${0.1 - i * 0.014})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const halo = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 96);
      halo.addColorStop(0, 'rgba(255, 214, 140, .95)');
      halo.addColorStop(0.28, 'rgba(255, 170, 60, .55)');
      halo.addColorStop(0.62, 'rgba(255, 130, 40, .12)');
      halo.addColorStop(1, 'rgba(255, 120, 30, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3d4';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 13 + b.m * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRocks() {
    for (const r of rocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const rad = r.r * (0.82 + 0.24 * Math.sin(i * 2.7 + r.x));
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(48, 56, 82, .92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 150, 190, .34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGoal() {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    ctx.save();
    ctx.translate(goal.x, goal.y);
    ctx.strokeStyle = `rgba(46, 230, 168, ${0.32 + pulse * 0.28})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, goal.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = 'rgba(46, 230, 168, .28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, goal.r + 9 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(46, 230, 168, .5)';
    ctx.beginPath();
    ctx.moveTo(-goal.r - 12, 0); ctx.lineTo(-goal.r + 2, 0);
    ctx.moveTo(goal.r - 2, 0); ctx.lineTo(goal.r + 12, 0);
    ctx.moveTo(0, -goal.r - 12); ctx.lineTo(0, -goal.r + 2);
    ctx.moveTo(0, goal.r - 2); ctx.lineTo(0, goal.r + 12);
    ctx.stroke();

    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, goal.r);
    g.addColorStop(0, `rgba(46, 230, 168, ${0.16 + pulse * 0.08})`);
    g.addColorStop(1, 'rgba(46, 230, 168, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, goal.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTrail() {
    if (trail.length < 2) return;
    for (let i = 1; i < trail.length; i += 1) {
      const age = i / trail.length;
      ctx.strokeStyle = `rgba(${Math.round(120 + 60 * age)}, ${Math.round(200 + 20 * age)}, 255, ${0.06 + age * 0.5})`;
      ctx.lineWidth = 1 + age * 1.6;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1][0], trail[i - 1][1]);
      ctx.lineTo(trail[i][0], trail[i][1]);
      ctx.stroke();
    }
  }

  function drawPredict() {
    const pv = pullVector();
    if (!pv || pv.power < 0.04) return;
    const pts = predict(startPt, { x: pv.dx, y: pv.dy }, bodies);
    if (pts.length < 2) return;

    ctx.save();
    ctx.setLineDash([2, 9]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(150, 210, 255, .48)';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 预测终点打一个小叉，告诉玩家「按这个力度会落在这」
    const last = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(150, 210, 255, .7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(last[0] - 5, last[1] - 5); ctx.lineTo(last[0] + 5, last[1] + 5);
    ctx.moveTo(last[0] + 5, last[1] - 5); ctx.lineTo(last[0] - 5, last[1] + 5);
    ctx.stroke();
    ctx.restore();
  }

  function drawSlingshot() {
    const pv = pullVector();
    if (!pv || !pv.len) return;
    const power = Math.min(1, pv.power);
    // 从探测器出发，沿「拖拽方向」画一条等长的虚线：那就是要往这边拉
    const ux = (aimPoint.x - dragOrigin.x) / pv.len;
    const uy = (aimPoint.y - dragOrigin.y) / pv.len;
    const ex = startPt.x + ux * pv.len;
    const ey = startPt.y + uy * pv.len;

    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = 'rgba(255, 255, 255, .34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(startPt.x, startPt.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    // 力度弧
    ctx.strokeStyle = `rgba(${Math.round(120 + power * 135)}, ${Math.round(230 - power * 90)}, ${Math.round(200 - power * 120)}, .85)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(startPt.x, startPt.y, 26, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(power * 100)}%`, startPt.x, startPt.y - 34);
    ctx.restore();
  }

  function drawProbe() {
    if (mode === 'aim') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 + pulse * 0.2})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(startPt.x, startPt.y, 16 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e8f4ff';
      ctx.beginPath();
      ctx.arc(startPt.x, startPt.y, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const g = ctx.createRadialGradient(probe.x, probe.y, 0, probe.x, probe.y, 22);
    g.addColorStop(0, 'rgba(220, 245, 255, .95)');
    g.addColorStop(0.4, 'rgba(120, 210, 255, .5)');
    g.addColorStop(1, 'rgba(120, 210, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(probe.x, probe.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(probe.x, probe.y, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    drawBackground();
    drawWells();
    drawGoal();
    drawRocks();
    drawTrail();
    if (mode === 'aim') drawPredict();
    drawProbe();
    if (mode === 'aim' && dragging) drawSlingshot();
  }

  let raf = 0;
  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    t += dt;

    if (mode === 'fly') step(dt);
    else if (lockTimer > 0) {
      lockTimer -= dt;
      if (lockTimer <= 0) {
        if (mode === 'win' && level < LEVELS.length - 1) loadLevel(level + 1);
        else if (mode === 'win') loadLevel(level);
        else loadLevel(level);
      }
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  function onDown(e) {
    if (mode !== 'aim') return;
    dragging = true;
    dragOrigin = toWorld(e);
    aimPoint = { ...dragOrigin };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.classList.add('grabbing');
    e.preventDefault();
  }

  function onMove(e) {
    if (!dragging || !dragOrigin) return;
    const p = toWorld(e);
    let dx = p.x - dragOrigin.x;
    let dy = p.y - dragOrigin.y;
    const len = Math.hypot(dx, dy);
    if (len > MAX_PULL) {
      dx = (dx / len) * MAX_PULL;
      dy = (dy / len) * MAX_PULL;
    }
    aimPoint = { x: dragOrigin.x + dx, y: dragOrigin.y + dy };
  }

  function onUp() {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('grabbing');
    launch();
    dragOrigin = null;
  }

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') {
      loadLevel(level);
    } else if (e.key === 'ArrowRight' || e.key === ']') {
      if (level < LEVELS.length - 1) loadLevel(level + 1);
    } else if (e.key === 'ArrowLeft' || e.key === '[') {
      if (level > 0) loadLevel(level - 1);
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey);
  levelsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lv]');
    if (btn) loadLevel(Number(btn.dataset.lv));
  });
  root.querySelector('#orbit-reset').addEventListener('click', () => loadLevel(level));

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  loadLevel(0);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
  };
}
