// 回声：全黑的房间，看不见墙。发一次声，一圈波扫过去，墙面亮一下就暗回去。
// 靠这几次闪光记住房间的形状，找到钥匙和门。
// 迷宫用固定种子生成，每关形状固定但都不一样；BFS 保证钥匙和出口一定可达。

const COLS = 15;
const ROWS = 11;
const CELL = 36;
const W = COLS * CELL;
const H = ROWS * CELL;
const SPEED = 3.5;          // 格/秒
const SONAR_SPEED = 6.2;    // 格/秒
const SONAR_MAX = 5.6;      // 格
const KEY = 'playlab.echo.v1';

const LEVELS = [
  { name: '储藏室', seed: 4471, hint: '先发一声，记住墙的形状，再迈步。' },
  { name: '回廊', seed: 1207, hint: '声音走的是直线，但路会拐弯。慢一点。' },
  { name: '地下室', seed: 3308, hint: '钥匙在深处。别急着跑，先听。' },
];

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genMaze(cols, rows, seed) {
  const g = new Uint8Array(cols * rows).fill(1);
  const rnd = mulberry32(seed);
  const stack = [[1, 1]];
  g[1 * cols + 1] = 0;

  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
    for (let i = dirs.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    let moved = false;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && g[ny * cols + nx] === 1) {
        g[(cy + dy / 2) * cols + (cx + dx / 2)] = 0;
        g[ny * cols + nx] = 0;
        stack.push([nx, ny]);
        moved = true;
        break;
      }
    }
    if (!moved) stack.pop();
  }

  // 敲掉几堵墙做环路：纯树状迷宫在全黑里太折磨，有环路才有「走错了能绕回来」
  const holes = Math.round(cols * rows * 0.06);
  for (let i = 0; i < holes; i += 1) {
    const x = 1 + Math.floor(rnd() * (cols - 2));
    const y = 1 + Math.floor(rnd() * (rows - 2));
    if (g[y * cols + x] === 1 && (x % 2 === 0) !== (y % 2 === 0)) g[y * cols + x] = 0;
  }
  return g;
}

function bfs(grid, cols, rows, sx, sy) {
  const dist = new Int16Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const x = cur % cols;
    const y = (cur - x) / cols;
    const d = dist[cur];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const idx = ny * cols + nx;
      if (grid[idx] === 1 || dist[idx] !== -1) continue;
      dist[idx] = d + 1;
      queue.push(idx);
    }
  }
  return dist;
}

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
    // 忽略
  }
}

export function mountEcho(root) {
  const cleared = loadCleared();

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 03 · Echo Chamber</div>
        <h1>回声</h1>
        <p>房间是全黑的，你什么都看不见。<b>按一下，发一声</b>——一圈波扫过去，墙会亮一下，然后重新沉进黑暗里。靠这几次闪光记住路，找到钥匙，再找到门。</p>
      </div>
      <div class="play-stat">
        <b id="echo-count">0/3</b>
        <span>通关</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="chips" id="echo-levels"></div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="echo-reset">重来 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage echo-stage" id="echo-stage">
      <canvas id="echo-canvas" aria-label="回声：全黑迷宫，靠声呐探路"></canvas>
      <div class="echo-hud">
        <span>发声 <b id="echo-shots">0</b></span>
        <span>时间 <b id="echo-time">0.0</b>s</span>
        <span id="echo-key">钥匙 · 未找到</span>
      </div>
      <div class="play-toast" id="echo-toast" aria-live="polite"></div>
      <div class="echo-pad" aria-hidden="true">
        <button type="button" data-dir="up">▲</button>
        <button type="button" data-dir="left">◀</button>
        <button type="button" data-dir="down">▼</button>
        <button type="button" data-dir="right">▶</button>
      </div>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>WASD / 方向键走动，<b>空格</b>或点画面发声。手机用右下角的十字键，点画面也能发声。</p></div>
      <div class="note-cell"><b>为什么有意思</b><p>你听到的不是房间，是房间的<b>回声</b>。声音能告诉你墙在哪，但不能告诉你路怎么走——那部分得靠你自己的记忆。</p></div>
      <div class="note-cell"><b>评级</b><p>发声越少越接近 S。摸索是必要的，但记住之后就该闭嘴往前走。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#echo-canvas');
  const ctx = canvas.getContext('2d');
  const toast = root.querySelector('#echo-toast');
  const shotsEl = root.querySelector('#echo-shots');
  const timeEl = root.querySelector('#echo-time');
  const keyEl = root.querySelector('#echo-key');
  const countEl = root.querySelector('#echo-count');
  const levelsEl = root.querySelector('#echo-levels');

  let level = 0;
  let grid = null;
  let glow = null;
  let seen = null;
  let player = { x: 1.5, y: 1.5 };
  let key = { x: 0, y: 0 };
  let door = { x: 0, y: 0 };
  let hasKey = false;
  let keyKnown = false;
  let keyFlash = 0;
  let waves = [];
  let shots = 0;
  let elapsed = 0;
  let mode = 'play';           // play | win
  let lockTimer = 0;
  let scale = 1;
  let t = 0;
  let last = 0;
  let raf = 0;
  const keys = { up: false, down: false, left: false, right: false };

  const isWall = (cx, cy) => {
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return true;
    return grid[cy * COLS + cx] === 1;
  };

  function canStand(x, y) {
    const r = 0.3;
    const x0 = Math.floor(x - r);
    const x1 = Math.floor(x + r);
    const y0 = Math.floor(y - r);
    const y1 = Math.floor(y + r);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        if (isWall(cx, cy)) return false;
      }
    }
    return true;
  }

  function loadLevel(i) {
    level = Math.max(0, Math.min(LEVELS.length - 1, i));
    const def = LEVELS[level];
    grid = genMaze(COLS, ROWS, def.seed);
    glow = new Float32Array(COLS * ROWS);
    seen = new Uint8Array(COLS * ROWS);

    const dist = bfs(grid, COLS, ROWS, 1, 1);
    // 出口：离起点最远的可走格
    let best = -1;
    let bestIdx = 1 * COLS + 1;
    for (let idx = 0; idx < dist.length; idx += 1) {
      if (dist[idx] > best) { best = dist[idx]; bestIdx = idx; }
    }
    const dx = bestIdx % COLS;
    const dy = (bestIdx - dx) / COLS;
    door = { x: dx + 0.5, y: dy + 0.5 };

    // 钥匙：放在离起点约六成路程的地方，且别和出口重合
    const target = best * 0.6;
    let pick = -1;
    let pickGap = Infinity;
    for (let idx = 0; idx < dist.length; idx += 1) {
      if (dist[idx] < 4) continue;
      const gap = Math.abs(dist[idx] - target);
      if (gap < pickGap && idx !== bestIdx) { pickGap = gap; pick = idx; }
    }
    const kx = pick % COLS;
    const ky = (pick - kx) / COLS;
    key = { x: kx + 0.5, y: ky + 0.5 };

    player = { x: 1.5, y: 1.5 };
    hasKey = false;
    keyKnown = false;
    waves = [];
    shots = 0;
    elapsed = 0;
    mode = 'play';
    lockTimer = 0;
    toast.className = 'play-toast';
    toast.textContent = '';
    shotsEl.textContent = '0';
    timeEl.textContent = '0.0';
    keyEl.textContent = '钥匙 · 未找到';
    keyEl.className = '';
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

  function ping() {
    if (mode !== 'play') return;
    waves.push({ r: 0.35, life: 1 });
    shots += 1;
    shotsEl.textContent = String(shots);
  }

  function updateWaves(dt) {
    for (const w of waves) {
      w.r += SONAR_SPEED * dt;
      w.life = Math.max(0, 1 - w.r / SONAR_MAX);
    }
    waves = waves.filter((w) => w.life > 0.01);

    // 波前扫过哪一格，哪一格就亮起来
    for (const w of waves) {
      const lo = Math.max(0, Math.floor(w.r - 0.8));
      const hi = Math.ceil(w.r + 0.8);
      const px = Math.floor(player.x);
      const py = Math.floor(player.y);
      for (let cy = Math.max(0, py - hi); cy <= Math.min(ROWS - 1, py + hi); cy += 1) {
        for (let cx = Math.max(0, px - hi); cx <= Math.min(COLS - 1, px + hi); cx += 1) {
          const idx = cy * COLS + cx;
          if (grid[idx] !== 1) continue;
          const d = Math.hypot(cx + 0.5 - player.x, cy + 0.5 - player.y);
          if (Math.abs(d - w.r) < 0.62 && lo <= d && d <= hi) {
            glow[idx] = Math.max(glow[idx], 0.6 + w.life * 0.55);
          }
        }
      }
    }
    // 被扫到的钥匙会记住位置（否则全黑里等于大海捞针）
    if (!hasKey) {
      const kd = Math.hypot(key.x - player.x, key.y - player.y);
      if (waves.some((w) => Math.abs(kd - w.r) < 1.1)) {
        keyKnown = true;
        keyFlash = 1;
      }
    }
  }

  function updatePlayer(dt) {
    if (mode !== 'play') return;
    let dx = 0;
    let dy = 0;
    if (keys.left) dx -= 1;
    if (keys.right) dx += 1;
    if (keys.up) dy -= 1;
    if (keys.down) dy += 1;
    if (!dx && !dy) return;

    const len = Math.hypot(dx, dy);
    const vx = (dx / len) * SPEED * dt;
    const vy = (dy / len) * SPEED * dt;

    const beforeX = player.x;
    const beforeY = player.y;
    if (canStand(player.x + vx, player.y)) player.x += vx;
    if (canStand(player.x, player.y + vy)) player.y += vy;

    // 撞墙时把那一格点亮一点：全黑里没有触感是最难受的，这是唯一的「摸到墙」的反馈
    if (Math.abs(vx) > 1e-5 && player.x === beforeX) {
      bump(player.x + Math.sign(vx) * 0.62, player.y);
    }
    if (Math.abs(vy) > 1e-5 && player.y === beforeY) {
      bump(player.x, player.y + Math.sign(vy) * 0.62);
    }

    // 走过的格子记下来，给一点点方向感
    const cx = Math.floor(player.x);
    const cy = Math.floor(player.y);
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS) seen[ny * COLS + nx] = 1;
      }
    }
  }

  function bump(x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
    const idx = cy * COLS + cx;
    if (grid[idx] !== 1) return;
    glow[idx] = Math.max(glow[idx], 0.3);
  }

  function checkPickups() {
    if (mode !== 'play') return;
    if (!hasKey && Math.hypot(player.x - key.x, player.y - key.y) < 0.62) {
      hasKey = true;
      keyEl.textContent = '钥匙 · 已拿到';
      keyEl.className = 'has';
      showToast('钥匙到手 · 门在远处', 'good');
    }
    if (!hasKey && Math.hypot(player.x - door.x, player.y - door.y) < 0.9 && toastTimer <= 0) {
      showToast('门锁着 · 先找钥匙', 'bad');
    }
    if (hasKey && Math.hypot(player.x - door.x, player.y - door.y) < 0.72) {
      mode = 'win';
      lockTimer = 1.5;
      if (!cleared.has(level)) {
        cleared.add(level);
        saveCleared(cleared);
        updateCount();
        renderChips();
      }
      const grade = shots <= 6 ? 'S' : shots <= 11 ? 'A' : 'B';
      showToast(`${grade} · 发声 ${shots} 次`, 'good');
    }
  }

  let toastTimer = 0;
  function showToast(text, kind) {
    toast.textContent = text;
    toast.className = `play-toast show ${kind === 'bad' ? 'bad' : 'good'}`;
    toastTimer = 1.4;
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#03060a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 很淡的地板参考：让玩家知道自己在动，但不泄露布局
    ctx.strokeStyle = 'rgba(120, 180, 255, .035)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let x = 0; x <= COLS; x += 1) {
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, H);
    }
    for (let y = 0; y <= ROWS; y += 1) {
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(W, y * CELL);
    }
    ctx.stroke();

    // 走过的路
    for (let cy = 0; cy < ROWS; cy += 1) {
      for (let cx = 0; cx < COLS; cx += 1) {
        const idx = cy * COLS + cx;
        if (!seen[idx] || grid[idx] === 1) continue;
        ctx.fillStyle = 'rgba(150, 200, 255, .05)';
        ctx.beginPath();
        ctx.arc(cx * CELL + CELL / 2, cy * CELL + CELL / 2, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 墙：只有被波扫过的才看得见。用「深色块 + 亮边」画，别用灰底铺满，
    // 否则一屏方块会糊成一块脏马赛克。
    for (let cy = 0; cy < ROWS; cy += 1) {
      for (let cx = 0; cx < COLS; cx += 1) {
        const idx = cy * COLS + cx;
        const g = glow[idx];
        if (g < 0.05 || grid[idx] !== 1) continue;
        const x = cx * CELL;
        const y = cy * CELL;
        const a = Math.min(1, g);
        ctx.fillStyle = `rgba(14, 34, 48, ${a * 0.55})`;
        ctx.fillRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
        ctx.strokeStyle = `rgba(104, 226, 255, ${a * 0.85})`;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
      }
    }

    // 门
    const doorGlow = hasKey ? 0.55 + 0.45 * Math.sin(t * 3.4) : 0.24 + 0.1 * Math.sin(t * 1.6);
    ctx.save();
    ctx.translate(door.x * CELL, door.y * CELL);
    ctx.strokeStyle = hasKey ? `rgba(46, 230, 168, ${doorGlow})` : `rgba(150, 176, 210, ${doorGlow})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(-CELL * 0.32, -CELL * 0.34, CELL * 0.64, CELL * 0.68);
    if (hasKey) {
      ctx.fillStyle = `rgba(46, 230, 168, ${doorGlow * 0.16})`;
      ctx.fillRect(-CELL * 0.32, -CELL * 0.34, CELL * 0.64, CELL * 0.68);
    }
    ctx.restore();

    // 钥匙
    if (!hasKey) {
      const base = keyKnown ? 0.4 + 0.4 * Math.sin(t * 3) : 0.16 + 0.08 * Math.sin(t * 2.2);
      const flash = keyFlash * 0.9;
      ctx.save();
      ctx.translate(key.x * CELL, key.y * CELL);
      if (flash > 0.05) {
        const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, CELL * 1.4);
        halo.addColorStop(0, `rgba(255, 179, 64, ${flash * 0.5})`);
        halo.addColorStop(1, 'rgba(255, 179, 64, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, CELL * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = `rgba(255, 179, 64, ${Math.min(1, Math.max(0.1, base + flash))})`;
      ctx.fillRect(-4.4, -4.4, 8.8, 8.8);
      ctx.restore();
    }

    // 声波
    for (const w of waves) {
      ctx.strokeStyle = `rgba(92, 225, 255, ${0.42 * w.life})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(player.x * CELL, player.y * CELL, w.r * CELL, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(160, 240, 255, ${0.16 * w.life})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(player.x * CELL, player.y * CELL, w.r * CELL, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 玩家
    const px = player.x * CELL;
    const py = player.y * CELL;
    const halo = ctx.createRadialGradient(px, py, 0, px, py, 30);
    halo.addColorStop(0, 'rgba(220, 245, 255, .5)');
    halo.addColorStop(0.4, 'rgba(92, 225, 255, .16)');
    halo.addColorStop(1, 'rgba(92, 225, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2fbff';
    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    t += dt;

    if (mode === 'play') {
      elapsed += dt;
      timeEl.textContent = elapsed.toFixed(1);
      updatePlayer(dt);
      updateWaves(dt);
      checkPickups();
      // 亮度衰减：满亮到看不见大约 1 秒，墙会「亮一下就走」
      const decay = Math.pow(0.03, dt);
      for (let i = 0; i < glow.length; i += 1) glow[i] *= decay;
    } else if (lockTimer > 0) {
      lockTimer -= dt;
      if (lockTimer <= 0) {
        if (level < LEVELS.length - 1) loadLevel(level + 1);
        else loadLevel(level);
      }
    }

    if (keyFlash > 0) keyFlash = Math.max(0, keyFlash - dt * 1.1);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toast.className = 'play-toast';
    }

    draw();
    raf = requestAnimationFrame(frame);
  }

  function setDir(dir, on) {
    if (dir in keys) keys[dir] = on;
  }

  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') { setDir('up', true); e.preventDefault(); }
    else if (k === 's' || e.key === 'ArrowDown') { setDir('down', true); e.preventDefault(); }
    else if (k === 'a' || e.key === 'ArrowLeft') { setDir('left', true); e.preventDefault(); }
    else if (k === 'd' || e.key === 'ArrowRight') { setDir('right', true); e.preventDefault(); }
    else if (k === ' ') { ping(); e.preventDefault(); }
    else if (k === 'r') loadLevel(level);
    else if (k === 'n' && level < LEVELS.length - 1) loadLevel(level + 1);
  }

  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') setDir('up', false);
    else if (k === 's' || e.key === 'ArrowDown') setDir('down', false);
    else if (k === 'a' || e.key === 'ArrowLeft') setDir('left', false);
    else if (k === 'd' || e.key === 'ArrowRight') setDir('right', false);
  }

  // 手机上按一下画面也发一声
  canvas.addEventListener('pointerdown', () => ping());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  levelsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lv]');
    if (btn) loadLevel(Number(btn.dataset.lv));
  });
  root.querySelector('#echo-reset').addEventListener('click', () => loadLevel(level));

  const pad = root.querySelector('.echo-pad');
  pad.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-dir]');
    if (!btn) return;
    e.preventDefault();
    setDir(btn.dataset.dir, true);
    btn.classList.add('on');
  });
  const releasePad = (e) => {
    const btn = e.target.closest?.('[data-dir]');
    if (btn) {
      setDir(btn.dataset.dir, false);
      btn.classList.remove('on');
    }
  };
  pad.addEventListener('pointerup', releasePad);
  pad.addEventListener('pointercancel', releasePad);
  pad.addEventListener('pointerleave', releasePad);

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  loadLevel(0);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
