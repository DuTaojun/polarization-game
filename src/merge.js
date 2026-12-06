// 合并：4×4 的格子，方向键一推，同数的两块并成一块。
// 纯娱乐向的慢节奏一款：没有时间限制，只有一步走错之后还想再开一局。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const COLS = 4;
const ROWS = 4;
const CELL = 116;
const GAP = 12;
const X0 = 18;
const Y0 = 76;
const W = GAP * 5 + CELL * 4 + X0 * 2;   // 560
const H = 620;
const KEY = 'playlab.merge.v1';
const ANIM = 0.105;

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

const PALETTE = {
  2: ['#1d3a48', '#bfe9ff'],
  4: ['#1d4644', '#c4ffef'],
  8: ['#1c5448', '#d9fff2'],
  16: ['#255c3c', '#e7ffe9'],
  32: ['#3a5c22', '#f3ffd8'],
  64: ['#5c5218', '#fff6cc'],
  128: ['#6b4a14', '#ffe8b0'],
  256: ['#7a3c14', '#ffdcb0'],
  512: ['#7d2a24', '#ffd3c8'],
  1024: ['#6a2050', '#ffd3f2'],
  2048: ['#4d2478', '#ead7ff'],
};

function tileColor(v) {
  if (PALETTE[v]) return PALETTE[v];
  const hue = 268 + Math.min(60, (v / 4096) * 60);
  return [`hsl(${hue} 46% 30%)`, '#f1e8ff'];
}

function cx(c) { return X0 + GAP + c * (CELL + GAP) + CELL / 2; }
function cy(r) { return Y0 + GAP + r * (CELL + GAP) + CELL / 2; }

export function mountMerge(root) {
  let best = loadBest();
  let bestAtStart = best;

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 09 · Merge</div>
        <h1>合并</h1>
        <p>方向键一推，同数的两块并成一块。每推一次都会多出一块，<b>格子满了又推不动就结束</b>。没有时间限制，慢慢想。</p>
      </div>
      <div class="play-stat">
        <b id="merge-best">${best || '—'}</b>
        <span>最高分</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="merge-legend">
        <span><i class="dot good"></i>同数相撞就合并</span>
        <span><i class="dot orb"></i>2 或 4 随机出现</span>
        <span><i class="dot perfect"></i>目标是 2048</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="merge-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage merge-stage" id="merge-stage">
      <canvas id="merge-canvas" aria-label="合并：方向键推动数字方块"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>方向键 / WASD 推，手机在画面上滑动。所有块一起往那个方向挤，撞到同数的就合并，分数加上合并出来的数。</p></div>
      <div class="note-cell"><b>最难的不是算</b><p>是忍。把大数固定在一个角上，只在下面两行来回推；一旦让大数离开角，后面每一步都会变得很挤。</p></div>
      <div class="note-cell"><b>这一款不太一样</b><p>前面几款都在比手快。这一款可以推一步停三秒——它考的是耐心，和愿不愿意为下一步留位置。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#merge-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#merge-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;

  let grid = [];
  let score = 0;
  let state = 'run';        // run | over
  let overT = 0;
  let anim = null;          // { t, moves, merged }
  let spawnTile = null;
  let shake = 0;
  let flash = 0;
  let popScore = 0;
  let reached = false;
  let touch = null;

  function blank() {
    return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null));
  }

  function eachTile(fn) {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (grid[r][c]) fn(grid[r][c], r, c);
      }
    }
  }

  function reset() {
    grid = blank();
    score = 0;
    state = 'run';
    overT = 0;
    anim = null;
    spawnTile = null;
    shake = 0;
    flash = 0;
    popScore = 0;
    reached = false;
    bestAtStart = best;
    addTile();
    addTile();
  }

  function addTile() {
    const empty = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (!grid[r][c]) empty.push([r, c]);
      }
    }
    if (!empty.length) return null;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    const tile = { v: Math.random() < 0.1 ? 4 : 2, spawn: 1, pop: 0 };
    grid[r][c] = tile;
    return { tile, r, c };
  }

  function canMove() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (!grid[r][c]) return true;
        const v = grid[r][c].v;
        if (c + 1 < COLS && grid[r][c + 1] && grid[r][c + 1].v === v) return true;
        if (r + 1 < ROWS && grid[r + 1][c] && grid[r + 1][c].v === v) return true;
      }
    }
    return false;
  }

  function lineCoords(line, dx, dy) {
    const out = [];
    for (let i = 0; i < 4; i += 1) {
      if (dx !== 0) out.push([line, dx > 0 ? 3 - i : i]);
      else out.push([dy > 0 ? 3 - i : i, line]);
    }
    return out;
  }

  function push(dx, dy) {
    if (paused || state !== 'run' || anim) return;
    const next = blank();
    const moves = [];
    let gained = 0;
    let moved = false;

    for (let line = 0; line < 4; line += 1) {
      const coords = lineCoords(line, dx, dy);
      const seq = [];
      for (const [r, c] of coords) {
        if (grid[r][c]) seq.push({ tile: grid[r][c], r, c });
      }

      let k = 0;
      let i = 0;
      while (i < seq.length) {
        const [tr, tc] = coords[k];
        if (i + 1 < seq.length && seq[i].tile.v === seq[i + 1].tile.v) {
          const v = seq[i].tile.v * 2;
          next[tr][tc] = { v, pop: 1, spawn: 0 };
          gained += v;
          moves.push({ v: seq[i].tile.v, fr: seq[i].r, fc: seq[i].c, tr, tc, merge: true });
          moves.push({ v: seq[i + 1].tile.v, fr: seq[i + 1].r, fc: seq[i + 1].c, tr, tc, merge: true });
          moved = true;
          i += 2;
        } else {
          next[tr][tc] = { v: seq[i].tile.v, pop: 0, spawn: 0 };
          if (seq[i].r !== tr || seq[i].c !== tc) moved = true;
          moves.push({ v: seq[i].tile.v, fr: seq[i].r, fc: seq[i].c, tr, tc, merge: false });
          i += 1;
        }
        k += 1;
      }
    }

    if (!moved) {
      sfx.tick(0.35);
      return;
    }

    grid = next;
    score += gained;
    if (gained > 0) {
      popScore = 1;
      sfx.hit(Math.min(9, 1 + Math.floor(Math.log2(Math.max(2, gained)) - 1)));
    } else {
      sfx.tick(0.8);
    }
    if (score > best) {
      best = score;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }

    if (!reached) {
      const top = Math.max(...next.flat().filter(Boolean).map((x) => x.v), 0);
      if (top >= 2048) {
        reached = true;
        flash = 1;
        sfx.clear();
      }
    }

    const spawned = addTile();
    spawnTile = spawned ? spawned.tile : null;
    anim = { t: 0, moves };
    if (gained >= 512) shake = 0.7;
    if (gained >= 1024) flash = 0.8;
  }

  function settle() {
    anim = null;
    spawnTile = null;
    if (!canMove()) {
      state = 'over';
      overT = 0;
      sfx.miss();
      sfx.grade(score > 12000 ? 'S' : score > 6000 ? 'A' : 'B');
    }
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    if (popScore > 0) popScore = Math.max(0, popScore - dt * 3);

    eachTile((tile) => {
      if (tile.pop > 0) tile.pop = Math.max(0, tile.pop - dt * 5);
      if (tile.spawn > 0) tile.spawn = Math.max(0, tile.spawn - dt * 5);
    });

    if (state === 'over') {
      overT += dt;
      return;
    }

    if (anim) {
      anim.t += dt;
      if (anim.t >= ANIM) settle();
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#080e1a');
    g.addColorStop(0.6, '#060a12');
    g.addColorStop(1, '#0a0816');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, 330, 60, W / 2, 330, 380);
    glow.addColorStop(0, 'rgba(177, 140, 255, .08)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', X0 + 4, 34);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '600 30px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), X0 + 62, 36);
    if (popScore > 0) {
      ctx.fillStyle = `rgba(200, 170, 255, ${popScore * 0.5})`;
      ctx.fillText(String(score), X0 + 62, 36);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 180, 210, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('BEST', W - X0 - 4, 34);
    ctx.fillStyle = 'rgba(200, 220, 245, .8)';
    ctx.font = '600 17px ui-monospace, Consolas, monospace';
    ctx.fillText(String(best), W - X0 - 4, 58);
    ctx.restore();
  }

  function drawTile(x, y, v, size, alpha = 1) {
    const [bg, fg] = tileColor(v);
    const s = size * 0.94;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = bg;
    ctx.shadowColor = bg;
    ctx.shadowBlur = v >= 128 ? 18 : 0;
    rrect(ctx, x - s / 2, y - s / 2, s, s, 10);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = fg;
    const digits = String(v).length;
    const fs = digits <= 2 ? 42 : digits === 3 ? 34 : 26;
    ctx.font = `700 ${fs}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(v), x, y + 1);
    ctx.restore();
  }

  function drawBoard() {
    const size = GAP * 5 + CELL * 4;
    ctx.save();
    ctx.fillStyle = 'rgba(14, 20, 34, .72)';
    rrect(ctx, X0, Y0, size, size, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(177, 140, 255, .13)';
    ctx.lineWidth = 1;
    rrect(ctx, X0 + 0.5, Y0 + 0.5, size - 1, size - 1, 16);
    ctx.stroke();

    ctx.fillStyle = 'rgba(120, 160, 220, .05)';
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        rrect(ctx, X0 + GAP + c * (CELL + GAP), Y0 + GAP + r * (CELL + GAP), CELL, CELL, 10);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTiles() {
    if (anim) {
      const p = Math.min(1, anim.t / ANIM);
      const e = 1 - Math.pow(1 - p, 3);
      for (const m of anim.moves) {
        const x = cx(m.fc) + (cx(m.tc) - cx(m.fc)) * e;
        const y = cy(m.fr) + (cy(m.tr) - cy(m.fr)) * e;
        drawTile(x, y, m.v, CELL, m.merge ? 0.75 + e * 0.25 : 1);
      }
      return;
    }

    eachTile((tile, r, c) => {
      let s = 1;
      if (tile.spawn > 0) s = 1 - tile.spawn * 0.3;
      if (tile.pop > 0) s += Math.sin(tile.pop * Math.PI) * 0.16;
      drawTile(cx(c), cy(r), tile.v, CELL * s, 1);
    });
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4, 8, 14, .84)';
    rrect(ctx, X0, Y0, GAP * 5 + CELL * 4, GAP * 5 + CELL * 4, 16);
    ctx.fill();

    const isBest = score > bestAtStart && score > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'NO MORE MOVES', W / 2, 236);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 58px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, 304);

    const top = Math.max(...grid.flat().filter(Boolean).map((x) => x.v), 0);
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`最大 ${top} · 最佳 ${Math.max(bestAtStart, best)}`, W / 2, 338);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, 400);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawHud();
    drawBoard();
    drawTiles();
    drawOverlay();

    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = flash * 0.2;
      ctx.fillStyle = '#c8a8ff';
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
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (overT > 0.5) reset();
      }
      return;
    }
    const map = {
      ArrowUp: [0, -1], KeyW: [0, -1],
      ArrowDown: [0, 1], KeyS: [0, 1],
      ArrowLeft: [-1, 0], KeyA: [-1, 0],
      ArrowRight: [1, 0], KeyD: [1, 0],
    };
    const d = map[e.code];
    if (!d) return;
    e.preventDefault();
    push(d[0], d[1]);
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) push(Math.sign(dx), 0);
    else push(0, Math.sign(dy));
  });

  window.addEventListener('keydown', onKey);
  root.querySelector('#merge-reset').addEventListener('click', () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(root.querySelector('#merge-stage'), {
    index: 'ROOM 09',
    name: '合并',
    en: 'MERGE',
    tip: '方向键 / WASD · 手机滑动 · 目标是 2048',
    accent: 'violet',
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
