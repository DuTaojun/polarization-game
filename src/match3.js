// 消消乐：六种宝石，交换相邻两块，三个连在一起就消掉。
// 轻松档两分钟、每消一组都算分，随便玩；挑战档一分半，节奏更紧。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, CANDY, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, rrect, saveKidBest, readKidBest,
} from './kid-kit.js';

const N = 6;
const PAD = 40;
const PAD_Y = 106;   // 顶部留一条给分数和时间，别压在第一行宝石上
const CELL = 100;
const W = PAD * 2 + CELL * N;
const H = PAD_Y + CELL * N + 40;

const CFG = {
  easy: { time: 120, hint: 3.6 },
  hard: { time: 90, hint: 6 },
};

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'hex', 'star'];

export function mountMatch3(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('match3');

  root.innerHTML = `
    ${kidHead({
      index: 'K4',
      name: '消消乐',
      en: 'MATCH',
      desc: '交换相邻的两块，<b>三个一样就连成线消掉</b>。消完上面的会掉下来，运气好能连着消好几轮，分数一轮比一轮高。',
      record: best0 || '',
      recordLabel: '最高分',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot candy"></i>三个连线 消掉</span>
        <span class="kid-chip"><i class="dot graze"></i>连消 ×2 ×3</span>
        <span class="kid-chip"><i class="dot idle"></i>发呆一会儿 会提示</span>`,
    })}
    <div class="stage play-stage match3-stage" id="match3-stage">
      <canvas id="match3-canvas" aria-label="消消乐：交换相邻宝石，三个连成线"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '点一块，再点它上下左右相邻的另一块，两块就换了位置。也可以直接从一块拖到旁边。'],
      ['只有能消才算', '换过去凑不成三个的，会自己换回来，不扣分也不扣时间，随便试。'],
      ['连消会加倍', '一组刚消完、上面的掉下来又凑成一组，就叫连消。第一轮 ×1，第二轮 ×2，第三轮 ×3。'],
    ])}
  `;

  const canvas = root.querySelector('#match3-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#match3-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let paused = true;
  let t = 0;
  let state = 'run';
  let timeLeft = 120;
  let score = 0;
  let best = best0;
  let bestAtStart = best0;
  let cascade = 0;
  let maxCascade = 0;
  let cleared = 0;
  let moves = 0;
  let overT = 0;
  let idleT = 0;
  let shake = 0;

  let grid = [];
  let phase = 'idle';
  let phaseT = 0;
  let sel = null;
  let popping = [];
  let hint = null;
  let wobble = null;
  let drag = null;
  let floats = [];
  let sparks = [];

  function makeTile(type) {
    return { t: type, oy: 0, pop: 0 };
  }

  function fillBoard() {
    for (let r = 0; r < N; r += 1) {
      grid[r] = [];
      for (let c = 0; c < N; c += 1) grid[r][c] = makeTile(Math.floor(Math.random() * 6));
    }
    // 重新洗掉初始就存在的三连
    let guard = 0;
    while (findMatches().size && guard < 200) {
      for (const key of findMatches()) {
        const [r, c] = key.split(',').map(Number);
        grid[r][c] = makeTile(Math.floor(Math.random() * 6));
      }
      guard += 1;
    }
  }

  function findMatches() {
    const marks = new Set();
    for (let r = 0; r < N; r += 1) {
      let run = 1;
      for (let c = 1; c <= N; c += 1) {
        const same = c < N && grid[r][c] && grid[r][c - 1] && grid[r][c].t === grid[r][c - 1].t;
        if (same) run += 1;
        else {
          if (run >= 3) for (let k = c - run; k < c; k += 1) marks.add(`${r},${k}`);
          run = 1;
        }
      }
    }
    for (let c = 0; c < N; c += 1) {
      let run = 1;
      for (let r = 1; r <= N; r += 1) {
        const same = r < N && grid[r][c] && grid[r - 1][c] && grid[r][c].t === grid[r - 1][c].t;
        if (same) run += 1;
        else {
          if (run >= 3) for (let k = r - run; k < r; k += 1) marks.add(`${k},${c}`);
          run = 1;
        }
      }
    }
    return marks;
  }

  function swappedMatches(a, b) {
    const tmp = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = tmp;
    const ok = findMatches().size > 0;
    const back = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = back;
    return ok;
  }

  function findMove() {
    for (let r = 0; r < N; r += 1) {
      for (let c = 0; c < N; c += 1) {
        if (c + 1 < N && swappedMatches({ r, c }, { r, c: c + 1 })) return [{ r, c }, { r, c: c + 1 }];
        if (r + 1 < N && swappedMatches({ r, c }, { r: r + 1, c })) return [{ r, c }, { r: r + 1, c }];
      }
    }
    return null;
  }

  function ensurePlayable() {
    let guard = 0;
    while (!findMove() && guard < 40) {
      fillBoard();
      guard += 1;
    }
  }

  function reset() {
    const c = cfg();
    timeLeft = c.time;
    score = 0;
    cascade = 0;
    maxCascade = 0;
    cleared = 0;
    moves = 0;
    state = 'run';
    overT = 0;
    idleT = 0;
    shake = 0;
    phase = 'idle';
    phaseT = 0;
    sel = null;
    popping = [];
    hint = null;
    wobble = null;
    drag = null;
    floats = [];
    sparks = [];
    grid = [];
    fillBoard();
    ensurePlayable();
    bestAtStart = readKidBest('match3');
    best = bestAtStart;
    bestEl.textContent = best || '—';
  }

  function addScore(n, x, y, label) {
    score += n;
    floats.push({ x, y, text: label || `+${n}`, life: 1 });
    if (score > best) {
      best = score;
      bestEl.textContent = best;
    }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 210;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color });
    }
  }

  function trySwap(a, b) {
    if (phase !== 'idle') return;
    sel = null;
    hint = null;
    idleT = 0;
    const tmp = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = tmp;
    moves += 1;
    const marks = findMatches();
    if (!marks.size) {
      // 换回去，抖一下
      const back = grid[a.r][a.c];
      grid[a.r][a.c] = grid[b.r][b.c];
      grid[b.r][b.c] = back;
      wobble = { a, b, t: 0 };
      sfx.tick(0.6);
      return;
    }
    sfx.tick(1.5);
    cascade = 0;
    startPop(marks);
  }

  function startPop(marks) {
    cascade += 1;
    maxCascade = Math.max(maxCascade, cascade);
    phase = 'pop';
    phaseT = 0;
    popping = [...marks].map((key) => {
      const [r, c] = key.split(',').map(Number);
      return { r, c, t: 0 };
    });
    const gain = marks.size * 10 * cascade;
    cleared += marks.size;
    const sample = popping[0];
    addScore(gain, PAD + (sample.c + 0.5) * CELL, PAD_Y + (sample.r + 0.5) * CELL, `+${gain}${cascade > 1 ? ` ×${cascade}` : ''}`);
    for (const p of popping.slice(0, 6)) {
      burst(PAD + (p.c + 0.5) * CELL, PAD_Y + (p.r + 0.5) * CELL, CANDY[(grid[p.r][p.c]?.t ?? 0)], 6);
    }
    sfx.ladder(cascade + 1);
  }

  function collapse() {
    for (let c = 0; c < N; c += 1) {
      const col = [];
      for (let r = N - 1; r >= 0; r -= 1) {
        if (grid[r][c]) col.push({ tile: grid[r][c], oldR: r });
      }
      for (let i = 0; i < N; i += 1) {
        const newR = N - 1 - i;
        const entry = col[i];
        if (entry) {
          entry.tile.oy = entry.oldR - newR;
          grid[newR][c] = entry.tile;
        } else {
          const tile = makeTile(Math.floor(Math.random() * 6));
          tile.oy = -(i - col.length + 1.6);
          grid[newR][c] = tile;
        }
      }
    }
    phase = 'fall';
    phaseT = 0;
  }

  function afterFall() {
    const marks = findMatches();
    if (marks.size) startPop(marks);
    else {
      phase = 'idle';
      cascade = 0;
      if (!findMove()) ensurePlayable();
    }
  }

  function end() {
    if (state === 'over') return;
    state = 'over';
    overT = 0;
    best = saveKidBest('match3', score);
    bestEl.textContent = best || '—';
    sfx.grade(score > 2200 ? 'S' : score > 1400 ? 'A' : 'B');
    setMascotMood(root, score > 800 ? 'happy' : 'sad', 2200);
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    if (wobble) {
      wobble.t += dt;
      if (wobble.t > 0.22) wobble = null;
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.life -= dt * 1.7;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.y -= dt * 46;
      f.life -= dt * 1.1;
      if (f.life <= 0) floats.splice(i, 1);
    }

    if (state === 'over') {
      overT += dt;
      return;
    }

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      end();
      return;
    }

    if (phase === 'pop') {
      phaseT += dt;
      for (const p of popping) p.t += dt;
      if (phaseT >= 0.24) {
        for (const p of popping) grid[p.r][p.c] = null;
        popping = [];
        collapse();
      }
      return;
    }

    if (phase === 'fall') {
      phaseT += dt;
      let moving = false;
      for (let r = 0; r < N; r += 1) {
        for (let c = 0; c < N; c += 1) {
          const tile = grid[r][c];
          if (!tile || tile.oy >= 0) continue;
          tile.oy = Math.min(0, tile.oy + dt * 11);
          if (tile.oy < 0) moving = true;
        }
      }
      if (!moving && phaseT > 0.18) afterFall();
      return;
    }

    // 空闲：攒够时间给一个提示
    idleT += dt;
    hint = idleT > cfg().hint ? findMove() : null;
  }

  function tilePath(type, x, y, s) {
    ctx.beginPath();
    if (type === 0) {
      ctx.arc(x, y, s * 0.42, 0, Math.PI * 2);
    } else if (type === 1) {
      rrect(ctx, x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, s * 0.18);
    } else if (type === 2) {
      ctx.moveTo(x, y - s * 0.44);
      ctx.lineTo(x + s * 0.42, y + s * 0.32);
      ctx.lineTo(x - s * 0.42, y + s * 0.32);
      ctx.closePath();
    } else if (type === 3) {
      ctx.moveTo(x, y - s * 0.45);
      ctx.lineTo(x + s * 0.38, y);
      ctx.lineTo(x, y + s * 0.45);
      ctx.lineTo(x - s * 0.38, y);
      ctx.closePath();
    } else if (type === 4) {
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const px = x + Math.cos(a) * s * 0.42;
        const py = y + Math.sin(a) * s * 0.42;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      for (let i = 0; i < 10; i += 1) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 === 0 ? s * 0.46 : s * 0.2;
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  function drawTile(r, c) {
    const tile = grid[r][c];
    if (!tile) return;
    const x = PAD + (c + 0.5) * CELL;
    const y = PAD_Y + (r + tile.oy + 0.5) * CELL;
    let pop = 1;
    const p = popping.find((q) => q.r === r && q.c === c);
    if (p) pop = Math.max(0, 1 - p.t / 0.24);
    let scale = 0.9 * pop;
    if (sel && sel.r === r && sel.c === c) scale *= 1.12;
    if (wobble && ((wobble.a.r === r && wobble.a.c === c) || (wobble.b.r === r && wobble.b.c === c))) {
      scale *= 1 + Math.sin(wobble.t * 60) * 0.06;
    }
    const size = CELL * scale;
    const color = CANDY[tile.t];

    ctx.save();
    // 底座的暗色方块，让格子有边界但不抢眼
    ctx.fillStyle = 'rgba(255, 255, 255, .035)';
    rrect(ctx, PAD + c * CELL + 5, PAD_Y + (r + tile.oy) * CELL + 5, CELL - 10, CELL - 10, 14);
    ctx.fill();

    const g = ctx.createRadialGradient(x - size * 0.18, y - size * 0.22, size * 0.05, x, y, size * 0.5);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, color);
    g.addColorStop(1, '#0b0f1a');
    ctx.fillStyle = g;
    tilePath(tile.t, x, y, size);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, .32)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, .55)';
    ctx.beginPath();
    ctx.ellipse(x - size * 0.13, y - size * 0.17, size * 0.11, size * 0.07, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBoard() {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 14, 26, .82)';
    rrect(ctx, 14, 14, W - 28, H - 28, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 168, 255, .18)';
    ctx.lineWidth = 1.4;
    rrect(ctx, 14, 14, W - 28, H - 28, 26);
    ctx.stroke();

    // 棋盘格底纹
    for (let r = 0; r < N; r += 1) {
      for (let c = 0; c < N; c += 1) {
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, .022)';
          rrect(ctx, PAD + c * CELL, PAD_Y + r * CELL, CELL, CELL, 12);
          ctx.fill();
        }
      }
    }

    // 只画棋盘区域内的东西
    ctx.beginPath();
    rrect(ctx, PAD - 4, PAD_Y - 4, CELL * N + 8, CELL * N + 8, 16);
    ctx.clip();
    for (let r = 0; r < N; r += 1) {
      for (let c = 0; c < N; c += 1) drawTile(r, c);
    }
    ctx.restore();

    // 提示：两个能换的格子闪一圈
    if (hint && phase === 'idle') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      for (const h of hint) {
        rrect(ctx, PAD + h.c * CELL + 8, PAD_Y + h.r * CELL + 8, CELL - 16, CELL - 16, 14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 选中框
    if (sel) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, .8)';
      ctx.lineWidth = 3;
      rrect(ctx, PAD + sel.c * CELL + 6, PAD_Y + sel.r * CELL + 6, CELL - 12, CELL - 12, 16);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFx() {
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3 * s.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4d8';
      ctx.font = '700 22px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 30, 30);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 30, 58);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('TIME', W - 30, 30);
    ctx.fillStyle = timeLeft < 15 ? '#ff8a9e' : '#eef5ff';
    ctx.font = '700 22px ui-monospace, Consolas, monospace';
    ctx.fillText(`${Math.ceil(timeLeft)}s`, W - 30, 58);

    if (cascade > 1) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 209, 102, .9)';
      ctx.font = '700 20px ui-monospace, Consolas, monospace';
      ctx.fillText(`连消 ×${cascade}`, W / 2, 46);
    }
    ctx.restore();
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5, 8, 16, .9)';
    rrect(ctx, 14, 14, W - 28, H - 28, 26);
    ctx.fill();

    const pw = 470;
    const ph = 290;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = 'rgba(9, 15, 27, .97)';
    rrect(ctx, px, py, pw, ph, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 168, 255, .22)';
    ctx.lineWidth = 1.4;
    rrect(ctx, px, py, pw, ph, 22);
    ctx.stroke();

    const isBest = score > bestAtStart && score > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'TIME UP', W / 2, py + 46);

    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 62px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, py + 118);

    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`消除 ${cleared} 块 · ${moves} 步 · 最高连消 ×${maxCascade}`, W / 2, py + 158);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.fillStyle = `rgba(255, 209, 102, ${0.55 + pulse * 0.4})`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来一局', W / 2, py + 228);
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    ctx.translate(sx, 0);

    drawBoard();
    drawFx();
    drawHud();
    drawOverlay();
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function cellAt(x, y) {
    const c = Math.floor((x - PAD) / CELL);
    const r = Math.floor((y - PAD_Y) / CELL);
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    return { r, c };
  }

  function adjacent(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    const p = localPoint(canvas, e, W, H);
    const cell = cellAt(p.x, p.y);
    if (!cell) return;
    drag = cell;
    idleT = 0;
    hint = null;
    if (sel && adjacent(sel, cell)) {
      trySwap(sel, cell);
      drag = null;
    } else if (sel && sel.r === cell.r && sel.c === cell.c) {
      sel = null;
    } else {
      sel = cell;
      sfx.tick(1);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || state !== 'run' || paused) return;
    const p = localPoint(canvas, e, W, H);
    const cell = cellAt(p.x, p.y);
    if (!cell) return;
    if (adjacent(drag, cell)) {
      trySwap(drag, cell);
      drag = null;
    }
  });

  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (overT > 0.5) reset();
    }
  }
  window.addEventListener('keydown', onKey);
  root.querySelector('#kid-reset').addEventListener('click', () => reset());
  bindKidLevel(root, () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: 'K4',
    name: '消消乐',
    en: 'MATCH',
    tip: '换两个相邻的 · <b>凑三个</b>',
    accent: 'violet',
    hold: 1400,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
  };
}
