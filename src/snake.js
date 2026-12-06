// 噬光：极简贪吃蛇。吃光点变长，越长越快，撞墙或咬到自己就结束。
// 纯娱乐向：没有关卡，只有一条越来越长的光和一局比一局长。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const CELL = 40;
const COLS = 22;
const ROWS = 13;
const W = COLS * CELL + 80;
const H = ROWS * CELL + 100;
const X0 = 40;
const Y0 = 60;
const KEY = 'playlab.snake.v1';

function loadBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const n = Number(raw?.best);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function saveBest(n) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ best: n }));
  } catch {
    // 隐私模式：本局有效即可
  }
}

function rrect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function mountSnake(root) {
  let best = loadBest();
  let bestAtStart = best;

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 08 · Devour</div>
        <h1>噬光</h1>
        <p>一条光在格子里爬。吃光点变长，<b>越长越快</b>。撞墙、或者咬到自己，这一局就结束。方向键 / WASD，手机上直接滑。</p>
      </div>
      <div class="play-stat">
        <b id="snake-best">${best || '—'}</b>
        <span>最高分</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="snake-legend">
        <span><i class="dot orb"></i>光点 +10</span>
        <span><i class="dot perfect"></i>紫核 +60</span>
        <span><i class="dot life"></i>越长越快</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="snake-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage snake-stage" id="snake-stage">
      <canvas id="snake-canvas" aria-label="噬光：方向键控制光蛇吃光点"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>方向键或 WASD 转向，手机在画面上滑动。吃到光点长长一节，撞到墙或自己的身体就结束。不能原地掉头。</p></div>
      <div class="note-cell"><b>为什么停不下来</b><p>每吃四个普通光点会多出一个紫核，只亮七秒，值六倍分。它总是刷在空地最远的地方——你会为了它冒险。</p></div>
      <div class="note-cell"><b>小技巧</b><p>贴着边走最省空间，但一紧张就容易转弯过头。宁可绕大圈，也别在自己尾巴旁边做小半径转弯。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#snake-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#snake-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;

  let snake = [];
  let dir = { x: 1, y: 0 };
  let pending = [];
  let orb = { x: 0, y: 0 };
  let gold = null;
  let eaten = 0;
  let score = 0;
  let state = 'run';
  let overT = 0;
  let tickT = 0;
  let interval = 0.145;
  let flash = 0;
  let shake = 0;
  let rings = [];
  let sparks = [];
  let floats = [];
  let touch = null;

  function occupied(x, y, extra = []) {
    return snake.some((s) => s.x === x && s.y === y) ||
      extra.some((s) => s.x === x && s.y === y) ||
      (orb.x === x && orb.y === y) ||
      (gold && gold.x === x && gold.y === y);
  }

  function freeCell(extra = []) {
    for (let i = 0; i < 400; i += 1) {
      const x = Math.floor(Math.random() * COLS);
      const y = Math.floor(Math.random() * ROWS);
      if (!occupied(x, y, extra)) return { x, y };
    }
    return { x: 0, y: 0 };
  }

  function reset() {
    snake = [];
    for (let i = 0; i < 4; i += 1) snake.push({ x: 7 - i, y: 6, px: 7 - i, py: 6 });
    dir = { x: 1, y: 0 };
    pending = [];
    eaten = 0;
    score = 0;
    state = 'run';
    overT = 0;
    tickT = 0;
    interval = 0.145;
    flash = 0;
    shake = 0;
    rings = [];
    sparks = [];
    floats = [];
    gold = null;
    bestAtStart = best;
    orb = freeCell();
  }

  function setDir(nx, ny) {
    if (state !== 'run' || paused) return;
    const base = pending.length ? pending[pending.length - 1] : dir;
    if (nx === -base.x && ny === -base.y) return;
    if (nx === base.x && ny === base.y) return;
    if (pending.length < 2) pending.push({ x: nx, y: ny });
  }

  function speedStep() {
    interval = Math.max(0.062, 0.145 - eaten * 0.0024);
  }

  function step() {
    if (pending.length) dir = pending.shift();
    const head = snake[0];
    const nx = head.x + dir.x;
    const ny = head.y + dir.y;

    // 会吃到东西的那一步，尾巴不动，所以可以撞"正在离开的尾格"
    const willEat = (nx === orb.x && ny === orb.y) ||
      (gold && nx === gold.x && ny === gold.y);
    const body = snake.slice(0, willEat ? snake.length : snake.length - 1);

    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || body.some((s) => s.x === nx && s.y === ny)) {
      state = 'over';
      overT = 0;
      flash = 1;
      shake = 1;
      sfx.miss();
      sfx.grade(score > 700 ? 'A' : 'B');
      return;
    }

    const old = snake;
    const next = [{ x: nx, y: ny }, ...old.slice(0, willEat ? old.length : old.length - 1)];
    next.forEach((c, i) => {
      const p = old[i];
      c.px = p ? p.x : c.x;
      c.py = p ? p.y : c.y;
    });
    snake = next;

    const headX = X0 + nx * CELL + CELL / 2;
    const headY = Y0 + ny * CELL + CELL / 2;

    if (nx === orb.x && ny === orb.y) {
      eaten += 1;
      const gain = 10 + eaten * 2;
      score += gain;
      rings.push({ x: headX, y: headY, r: 8, life: 1, hue: 44 });
      floats.push({ x: headX, y: headY - 10, text: `+${gain}`, life: 1, hue: 44 });
      for (let i = 0; i < 8; i += 1) {
        const a = Math.random() * Math.PI * 2;
        sparks.push({ x: headX, y: headY, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 1, hue: 44 });
      }
      sfx.hit(Math.min(9, 1 + Math.floor(eaten / 3)));
      if (eaten % 4 === 0 && !gold) {
        gold = { ...freeCell(), ttl: 7, max: 7 };
      }
      orb = freeCell();
      speedStep();
    }

    if (gold && nx === gold.x && ny === gold.y) {
      score += 60;
      rings.push({ x: headX, y: headY, r: 10, life: 1, hue: 268 });
      floats.push({ x: headX, y: headY - 10, text: '+60', life: 1, hue: 268 });
      for (let i = 0; i < 16; i += 1) {
        const a = Math.random() * Math.PI * 2;
        sparks.push({ x: headX, y: headY, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, life: 1, hue: 268 });
      }
      flash = 0.5;
      gold = null;
      eaten += 1;
      sfx.hit(8);
      sfx.clear();
      speedStep();
    }

    if (score > best) {
      best = score;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 2.8);
    if (shake > 0) shake = Math.max(0, shake - dt * 2.6);

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.1, dt);
      s.vy *= Math.pow(0.1, dt);
      s.life -= dt * 2;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      rings[i].r += dt * 70;
      rings[i].life -= dt * 2.2;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].y -= dt * 34;
      floats[i].life -= dt * 1.3;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }

    if (state === 'over') {
      overT += dt;
      return;
    }

    if (gold) {
      gold.ttl -= dt;
      if (gold.ttl <= 0) gold = null;
    }

    tickT += dt;
    // 一帧最多补一步：卡顿时宁可慢一点，也不要一步跨过半个棋盘
    if (tickT >= interval) {
      tickT -= interval;
      step();
    }
  }

  function cellCenter(x, y) {
    return [X0 + x * CELL + CELL / 2, Y0 + y * CELL + CELL / 2];
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#071018');
    g.addColorStop(0.6, '#050a11');
    g.addColorStop(1, '#080714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 430);
    glow.addColorStop(0, 'rgba(46, 230, 168, .05)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 棋盘
    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 26, .7)';
    rrect(ctx, X0, Y0, COLS * CELL, ROWS * CELL, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 225, 255, .1)';
    ctx.lineWidth = 1;
    rrect(ctx, X0 + 0.5, Y0 + 0.5, COLS * CELL - 1, ROWS * CELL - 1, 12);
    ctx.stroke();

    ctx.fillStyle = 'rgba(120, 200, 220, .09)';
    for (let x = 0; x < COLS; x += 1) {
      for (let y = 0; y < ROWS; y += 1) {
        ctx.beginPath();
        ctx.arc(X0 + x * CELL + CELL / 2, Y0 + y * CELL + CELL / 2, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawOrbs() {
    const [ox, oy] = cellCenter(orb.x, orb.y);
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save();
    const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, 17);
    g.addColorStop(0, 'rgba(255, 246, 214, 1)');
    g.addColorStop(0.4, 'rgba(255, 194, 96, .9)');
    g.addColorStop(1, 'rgba(255, 179, 64, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 205, 120, ${0.3 + pulse * 0.4})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox, oy, 13 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (gold) {
      const [gx, gy] = cellCenter(gold.x, gold.y);
      const k = Math.max(0, gold.ttl / gold.max);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(t * 0.9);
      ctx.shadowColor = 'rgba(177, 140, 255, .9)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(196, 168, 255, .95)';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(220, 200, 255, ${0.25 + k * 0.7})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSnake() {
    const p = state === 'over' ? 1 : Math.min(1, tickT / interval);
    const pts = snake.map((s) => {
      const x = X0 + (s.px + (s.x - s.px) * p) * CELL + CELL / 2;
      const y = Y0 + (s.py + (s.y - s.py) * p) * CELL + CELL / 2;
      return [x, y];
    });

    // 从尾往头画：头压在最上面，转向处的圆角才干净
    for (let i = pts.length - 1; i >= 0; i -= 1) {
      const k = i / Math.max(1, pts.length - 1);
      const hue = 168 + k * 104;
      const [x, y] = pts[i];
      const size = CELL * (0.78 - k * 0.12);
      ctx.save();
      if (i === 0) {
        ctx.shadowColor = 'rgba(92, 225, 255, .75)';
        ctx.shadowBlur = 18;
      }
      ctx.fillStyle = `hsl(${hue} 82% ${68 - k * 18}%)`;
      rrect(ctx, x - size / 2, y - size / 2, size, size, size * 0.3);
      ctx.fill();
      if (i === 0) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, .85)';
        rrect(ctx, x - size * 0.16, y - size * 0.16, size * 0.32, size * 0.32, size * 0.12);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFx() {
    for (const r of rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = `hsl(${r.hue} 90% 72%)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = `hsl(${s.hue} 92% 76%)`;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      ctx.restore();
    }
    for (const f of floats) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.textAlign = 'center';
      ctx.fillStyle = `hsl(${f.hue} 92% 76%)`;
      ctx.font = '700 14px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', X0, 30);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '600 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), X0 + 58, 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 180, 210, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`LENGTH ${String(snake.length).padStart(2, '0')} · SPEED ${(0.145 / interval).toFixed(1)}×`, X0 + COLS * CELL, 30);
    ctx.restore();
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.4);
    ctx.save();
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(4, 8, 14, .5)');
    g.addColorStop(0.5, 'rgba(4, 8, 14, .84)');
    g.addColorStop(1, 'rgba(4, 8, 14, .5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const isBest = score > bestAtStart && score > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'LIGHT OUT', W / 2, H / 2 - 84);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 62px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 - 8);

    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`长度 ${snake.length} · 吃掉 ${eaten} 个 · 最佳 ${Math.max(bestAtStart, best)}`, W / 2, H / 2 + 26);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, H / 2 + 88);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawOrbs();
    drawSnake();
    drawFx();
    drawHud();
    drawOverlay();

    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = flash * 0.3;
      ctx.fillStyle = '#ff5c7a';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function fit() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.width * (H / W) * dpr);
    scale = canvas.width / W;
  }

  function onKey(e) {
    const map = {
      ArrowUp: [0, -1], KeyW: [0, -1],
      ArrowDown: [0, 1], KeyS: [0, 1],
      ArrowLeft: [-1, 0], KeyA: [-1, 0],
      ArrowRight: [1, 0], KeyD: [1, 0],
    };
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (overT > 0.5) reset();
      }
      return;
    }
    const d = map[e.code];
    if (!d) return;
    e.preventDefault();
    setDir(d[0], d[1]);
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    touch = {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!touch) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const dx = x - touch.x;
    const dy = y - touch.y;
    touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    if (Math.abs(dx) > Math.abs(dy)) setDir(Math.sign(dx), 0);
    else setDir(0, Math.sign(dy));
  });

  window.addEventListener('keydown', onKey);
  root.querySelector('#snake-reset').addEventListener('click', () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(root.querySelector('#snake-stage'), {
    index: 'ROOM 08',
    name: '噬光',
    en: 'DEVOUR',
    tip: '方向键 / WASD · 手机滑动转向',
    accent: 'teal',
    hold: 1500,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
  };
}
