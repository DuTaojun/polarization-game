// D4 对推 2048：左右各一块 4×4，同一套出块序列，90 秒里谁分高谁赢。
// 出块位置和数值两边完全一样——输赢只取决于你怎么推，不取决于运气。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { duoHead, duoBar, duoTouchNote, duoNames, recordDuo, showDuelOver, DUO_COLORS } from './duo-kit.js';
import { rrect } from './kid-kit.js';

const W = 900;
const H = 560;
const PAD = 12;
const GAP = 10;
const CELL = 72;
const BW = CELL * 4 + GAP * 3 + PAD * 2;
const BY = 150;
const AX = 54;
const BX = W - 54 - BW;
const LIMIT = 90;

const COLORS = {
  2: ['#10202c', '#8fb6cc'],
  4: ['#122633', '#a5cfe6'],
  8: ['#13424a', '#7fe6cf'],
  16: ['#175354', '#8df0d4'],
  32: ['#1d4a63', '#7fd2ff'],
  64: ['#1f3d7a', '#9ec4ff'],
  128: ['#3c2f74', '#c7b5ff'],
  256: ['#53306f', '#e0b3ff'],
  512: ['#6d2f4f', '#ffaed0'],
  1024: ['#7c2b33', '#ffb3ae'],
  2048: ['#8a5a12', '#ffe1a1'],
};

export function mountDuel2048(root) {
  const names = duoNames();
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let scale = 1;

  let queue = [];
  let boards = [];
  let state = 'run';
  let left = LIMIT;
  let winner = null;
  let resultNote = '';
  let shake = 0;

  root.innerHTML = `
    ${duoHead({
      index: 'D4',
      name: '对推 2048',
      en: 'DUEL 2048',
      desc: '左右各一块 4×4，<b>出块位置和数值完全一样</b>。90 秒里谁分高谁赢；谁先合出 2048，直接结束。',
      aKeys: 'W A S D',
      bKeys: '↑ ↓ ← →',
    })}
    ${duoBar({
      legend: '<span><i class="dot orb"></i>同数相撞 ×2</span><span><i class="dot perfect"></i>先到 2048 直接赢</span><span><i class="dot life"></i>90 秒</span>',
      extra: '<button type="button" class="ghost" id="duo-names">改名字</button>',
    })}

    ${duoTouchNote()}
    <div class="stage play-stage duel-stage" id="duel-2048-stage">
      <canvas id="duel-2048-canvas" aria-label="对推 2048：A 用 WASD，B 用方向键"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>公平在哪</b><p>两边接到的是同一串方块：同一个位置、同一个数值、同一时刻。所以分差只来自推法，不来自手气。</p></div>
      <div class="note-cell"><b>不急着合</b><p>把大数往一个角里赶，别让它到处跑。空位留得越多，后面越不容易被堵死。</p></div>
      <div class="note-cell"><b>键盘分区</b><p>A 用 W A S D 推左边，B 用方向键推右边。两个人同时按不会互相影响，但眼睛容易看串——先盯自己的盘。</p></div>
    </div>
  `;

  const stage = root.querySelector('#duel-2048-stage');
  const canvas = root.querySelector('#duel-2048-canvas');
  const ctx = canvas.getContext('2d');

  function makeQueue() {
    const list = [];
    let seed = (Date.now() ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let x = seed;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 400; i += 1) {
      list.push({ cell: Math.floor(rand() * 16), v: rand() < 0.9 ? 2 : 4 });
    }
    return list;
  }

  function newBoard() {
    return { tiles: [], score: 0, anim: 1, spawnIdx: 0, won: false, id: Math.random() };
  }

  function occupiedCells(board) {
    const set = new Set(board.tiles.map((tile) => tile.r * 4 + tile.c));
    return set;
  }

  function spawn(board) {
    for (let tries = 0; tries < 40; tries += 1) {
      const item = queue[(board.spawnIdx + tries) % queue.length];
      const cell = item.cell;
      if (!occupiedCells(board).has(cell)) {
        board.spawnIdx += tries + 1;
        board.tiles.push({
          v: item.v, r: Math.floor(cell / 4), c: cell % 4,
          fromR: Math.floor(cell / 4), fromC: cell % 4, pop: 1, merged: false,
        });
        return;
      }
    }
    // 队列位置都被占满时随便找个空格，避免卡住
    const free = [];
    const used = occupiedCells(board);
    for (let i = 0; i < 16; i += 1) if (!used.has(i)) free.push(i);
    if (!free.length) return;
    const cell = free[0];
    board.tiles.push({ v: 2, r: Math.floor(cell / 4), c: cell % 4, fromR: Math.floor(cell / 4), fromC: cell % 4, pop: 1, merged: false });
  }

  function reset() {
    queue = makeQueue();
    boards = [newBoard(), newBoard()];
    boards.forEach((board) => {
      board.anim = 1;
      spawn(board);
      spawn(board);
    });
    state = 'run';
    left = LIMIT;
    winner = null;
    resultNote = '';
    shake = 0;
    stage.querySelector('.duel-over')?.remove();
  }

  function move(board, dir) {
    const horiz = dir === 'left' || dir === 'right';
    const forward = dir === 'left' || dir === 'up';
    let moved = false;
    let gained = 0;
    const kept = [];

    for (let line = 0; line < 4; line += 1) {
      const list = board.tiles
        .filter((tile) => (horiz ? tile.r : tile.c) === line)
        .sort((a, b) => (horiz
          ? (forward ? a.c - b.c : b.c - a.c)
          : (forward ? a.r - b.r : b.r - a.r)));

      let slot = 0;
      let lastTile = null;
      for (const tile of list) {
        const pos = forward ? slot : 3 - slot;
        if (lastTile && lastTile.v === tile.v && !lastTile.merged) {
          lastTile.v *= 2;
          lastTile.merged = true;
          lastTile.pop = 1;
          lastTile.fromR = tile.fromR;
          lastTile.fromC = tile.fromC;
          gained += lastTile.v;
          moved = true;
          if (lastTile.v >= 2048) board.won = true;
          sfx.pop(Math.min(2.2, 1 + Math.log2(lastTile.v) / 12));
        } else {
          const nr = horiz ? line : pos;
          const nc = horiz ? pos : line;
          if (nr !== tile.r || nc !== tile.c) moved = true;
          tile.fromR = tile.r;
          tile.fromC = tile.c;
          tile.r = nr;
          tile.c = nc;
          lastTile = tile;
          kept.push(tile);
          slot += 1;
        }
      }
    }

    board.tiles = kept;
    board.tiles.forEach((tile) => { tile.merged = false; });
    board.score += gained;
    if (moved) {
      board.anim = 0;
      spawn(board);
    }
    return moved;
  }

  function tileAt(board, r, c) {
    return board.tiles.find((tile) => tile.r === r && tile.c === c);
  }

  function finish() {
    if (state === 'over') return;
    state = 'over';
    const a = boards[0];
    const b = boards[1];
    if (a.won && !b.won) winner = 'a';
    else if (b.won && !a.won) winner = 'b';
    else if (a.won && b.won) winner = a.score === b.score ? 'draw' : (a.score > b.score ? 'a' : 'b');
    else if (a.score === b.score) winner = 'draw';
    else winner = a.score > b.score ? 'a' : 'b';

    resultNote = a.won || b.won
      ? '有人先合出了 2048，这一局提前结束。'
      : '90 秒到，比分高的赢；一样高就是平局。';

    recordDuo('duel-2048', winner);
    sfx.finish(winner !== 'draw');
    setTimeout(() => {
      if (state !== 'over') return;
      showDuelOver(stage, {
        winner,
        nameA: names.a,
        nameB: names.b,
        scoreA: String(a.score),
        scoreB: String(b.score),
        labelA: `最大 ${maxTile(a)}`,
        labelB: `最大 ${maxTile(b)}`,
        note: resultNote,
        onAgain: () => reset(),
      });
    }, 500);
  }

  function maxTile(board) {
    return board.tiles.reduce((m, tile) => Math.max(m, tile.v), 0) || 0;
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    boards.forEach((board) => {
      if (board.anim < 1) board.anim = Math.min(1, board.anim + dt / 0.12);
      board.tiles.forEach((tile) => { if (tile.pop > 0) tile.pop = Math.max(0, tile.pop - dt * 3.2); });
    });
    if (state !== 'run') return;
    left = Math.max(0, left - dt);
    if (left <= 0) finish();
  }

  function drawBoard(board, bx, accent, label, name) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 26, .82)';
    rrect(ctx, bx, BY, BW, BW, 16);
    ctx.fill();
    ctx.strokeStyle = accent.replace('rgb', 'rgba').replace(')', ', .28)');
    ctx.lineWidth = 1.5;
    rrect(ctx, bx + 0.5, BY + 0.5, BW - 1, BW - 1, 16);
    ctx.stroke();

    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const x = bx + PAD + c * (CELL + GAP);
        const y = BY + PAD + r * (CELL + GAP);
        ctx.fillStyle = 'rgba(120, 190, 230, .05)';
        rrect(ctx, x, y, CELL, CELL, 10);
        ctx.fill();
        if (tileAt(board, r, c)) continue;
      }
    }

    const ease = 1 - Math.pow(1 - board.anim, 3);
    for (const tile of board.tiles) {
      const fr = tile.fromR + (tile.r - tile.fromR) * ease;
      const fc = tile.fromC + (tile.c - tile.fromC) * ease;
      const x = bx + PAD + fc * (CELL + GAP);
      const y = BY + PAD + fr * (CELL + GAP);
      const pop = 1 + tile.pop * 0.08;
      const size = CELL * pop;
      const cx = x + CELL / 2;
      const cy = y + CELL / 2;
      const [bg, fg] = COLORS[tile.v] || ['#7a5a10', '#ffe9b0'];
      ctx.save();
      ctx.fillStyle = bg;
      ctx.shadowColor = 'rgba(0, 0, 0, .3)';
      ctx.shadowBlur = 8;
      rrect(ctx, cx - size / 2, cy - size / 2, size, size, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (tile.v >= 128) {
        ctx.strokeStyle = fg;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1;
        rrect(ctx, cx - size / 2 + 1, cy - size / 2 + 1, size - 2, size - 2, 9);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = fg;
      const text = String(tile.v);
      ctx.font = `700 ${text.length > 3 ? 22 : text.length > 2 ? 26 : 30}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 1);
      ctx.restore();
    }

    // 板头
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`${label} · ${name}`, bx, BY - 52);
    ctx.fillStyle = accent;
    ctx.font = '700 30px ui-monospace, Consolas, monospace';
    ctx.fillText(String(board.score), bx, BY - 16);
    ctx.fillStyle = 'rgba(150, 180, 210, .4)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`最大 ${maxTile(board)}`, bx + 96, BY - 20);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 8 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, 0);

    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#061019');
    g.addColorStop(0.5, '#050a12');
    g.addColorStop(1, '#0b0714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const aGlow = ctx.createRadialGradient(AX + BW / 2, BY + BW / 2, 40, AX + BW / 2, BY + BW / 2, 380);
    aGlow.addColorStop(0, 'rgba(92, 225, 255, .07)');
    aGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = aGlow;
    ctx.fillRect(0, 0, W / 2, H);

    const bGlow = ctx.createRadialGradient(BX + BW / 2, BY + BW / 2, 40, BX + BW / 2, BY + BW / 2, 380);
    bGlow.addColorStop(0, 'rgba(255, 122, 162, .06)');
    bGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bGlow;
    ctx.fillRect(W / 2, 0, W / 2, H);

    drawBoard(boards[0], AX, 'rgb(92, 225, 255)', 'A', names.a);
    drawBoard(boards[1], BX, 'rgb(255, 122, 162)', 'B', names.b);

    // 中间计时
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = left <= 10 ? '#ff7aa2' : 'rgba(200, 230, 250, .72)';
    ctx.font = '700 34px ui-monospace, Consolas, monospace';
    ctx.fillText(`${Math.ceil(left)}`, W / 2, 72);
    ctx.fillStyle = 'rgba(150, 180, 210, .38)';
    ctx.font = '600 10px ui-monospace, Consolas, monospace';
    ctx.fillText('SECONDS', W / 2, 90);
    ctx.strokeStyle = 'rgba(140, 190, 230, .12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2, 102);
    ctx.lineTo(W / 2, BY + BW);
    ctx.stroke();
    ctx.restore();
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
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state !== 'run') return;
    const A = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
    const B = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (A[e.code]) {
      e.preventDefault();
      if (move(boards[0], A[e.code]) && boards[0].won) finish();
      return;
    }
    if (B[e.code]) {
      e.preventDefault();
      if (move(boards[1], B[e.code]) && boards[1].won) finish();
    }
  }

  window.addEventListener('keydown', onKey);
  root.querySelector('#duo-reset').addEventListener('click', () => reset());
  root.querySelector('#duo-names')?.addEventListener('click', () => { location.hash = '#duo'; });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: '双人区 · D4',
    name: '对推 2048',
    en: 'DUEL 2048',
    tip: 'A 用 W A S D · B 用 ↑ ↓ ← → · 90 秒',
    accent: 'blue',
    hold: 1600,
  });
  let startTimer = 0;
  splash.done.then(() => {
    startTimer = setTimeout(() => { paused = false; last = 0; }, 800);
  });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    if (startTimer) clearTimeout(startTimer);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    stage.querySelector('.duel-over')?.remove();
  };
}
