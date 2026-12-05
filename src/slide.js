// 滑块拼图：一格空着，把拼图一块块推进空格，把整张画拼回来。
// 轻松档 3×3，挑战档 4×4；两种都不计时，比的是步数。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, rrect, readKidRecord, saveKidLeast,
} from './kid-kit.js';
import { dailySeed, markDaily, seededRandom } from './kid-daily.js';

// #slide?daily=1 是「每日一局」：3×3、题目由日期定、拼完盖章。
const isDaily = () => (location.hash.split('?')[1] || '').includes('daily=1');

const W = 640;
const H = 640;
const BOARD = 500;
const BX = (W - BOARD) / 2;
const BY = 116;
const GAP = 6;

const CFG = {
  easy: { n: 3 },
  hard: { n: 4 },
};

// 用代码画一张图当拼图底板，省掉一张图片资源
function makePoster() {
  const size = 600;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');

  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#1d1b45');
  sky.addColorStop(0.35, '#4b2a5e');
  sky.addColorStop(0.62, '#a24d63');
  sky.addColorStop(0.82, '#e08a5c');
  sky.addColorStop(1, '#f2b96b');
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);

  // 星星
  for (let i = 0; i < 70; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size * 0.5;
    g.globalAlpha = 0.25 + Math.random() * 0.6;
    g.fillStyle = '#fff3d6';
    g.beginPath();
    g.arc(x, y, Math.random() * 1.8 + 0.5, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // 太阳
  const sun = g.createRadialGradient(430, 300, 10, 430, 300, 120);
  sun.addColorStop(0, 'rgba(255, 236, 180, .95)');
  sun.addColorStop(0.35, 'rgba(255, 190, 120, .6)');
  sun.addColorStop(1, 'rgba(255, 160, 90, 0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#ffe9b8';
  g.beginPath();
  g.arc(430, 300, 54, 0, Math.PI * 2);
  g.fill();

  // 三层山
  const hills = [
    { base: 430, amp: 56, color: '#8c4a63', step: 0.006, off: 0 },
    { base: 480, amp: 44, color: '#653a5a', step: 0.009, off: 40 },
    { base: 540, amp: 32, color: '#3d2745', step: 0.013, off: 90 },
  ];
  for (const h of hills) {
    g.fillStyle = h.color;
    g.beginPath();
    g.moveTo(0, size);
    for (let x = 0; x <= size; x += 8) {
      const y = h.base - Math.sin((x + h.off) * h.step) * h.amp - Math.cos((x + h.off) * h.step * 2.1) * h.amp * 0.4;
      g.lineTo(x, y);
    }
    g.lineTo(size, size);
    g.closePath();
    g.fill();
  }

  // 热气球
  const bx = 208;
  const by = 226;
  const balloon = g.createLinearGradient(bx - 60, by - 70, bx + 60, by + 50);
  balloon.addColorStop(0, '#ffd166');
  balloon.addColorStop(0.5, '#ff8a5c');
  balloon.addColorStop(1, '#c94f6d');
  g.fillStyle = balloon;
  g.beginPath();
  g.ellipse(bx, by, 58, 66, 0, 0, Math.PI * 2);
  g.fill();

  // 气球上的竖条纹
  g.save();
  g.beginPath();
  g.ellipse(bx, by, 58, 66, 0, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = 'rgba(255, 240, 210, .35)';
  g.lineWidth = 7;
  for (let i = -2; i <= 2; i += 1) {
    g.beginPath();
    g.moveTo(bx + i * 24, by - 70);
    g.lineTo(bx + i * 30, by + 70);
    g.stroke();
  }
  g.restore();

  // 吊篮
  g.strokeStyle = 'rgba(90, 52, 40, .85)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(bx - 28, by + 58);
  g.lineTo(bx - 16, by + 94);
  g.moveTo(bx + 28, by + 58);
  g.lineTo(bx + 16, by + 94);
  g.stroke();
  g.fillStyle = '#8a5334';
  rrect(g, bx - 20, by + 90, 40, 30, 6);
  g.fill();
  g.strokeStyle = 'rgba(255, 220, 170, .45)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(bx - 16, by + 100);
  g.lineTo(bx + 16, by + 100);
  g.stroke();

  // 鸟
  g.strokeStyle = 'rgba(40, 24, 40, .6)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  for (const [x, y, s] of [[330, 150, 1], [366, 178, 0.8], [510, 190, 0.9]]) {
    g.beginPath();
    g.moveTo(x - 12 * s, y);
    g.quadraticCurveTo(x - 5 * s, y - 8 * s, x, y);
    g.quadraticCurveTo(x + 5 * s, y - 8 * s, x + 12 * s, y);
    g.stroke();
  }

  return c;
}

export function mountSlide(root) {
  const daily = isDaily();
  const cfg = () => (daily ? { n: 3 } : CFG[getKidLevel()]);
  const bestField = () => (daily ? 'bestMovesDaily' : getKidLevel() === 'hard' ? 'bestMovesHard' : 'bestMovesEasy');
  const best0 = Number(readKidRecord('slide')[bestField()]) || 0;

  root.innerHTML = `
    ${kidHead({
      index: daily ? '每日' : 'K6',
      name: daily ? '今天的一局' : '滑块拼图',
      en: daily ? 'DAILY PUZZLE' : 'SLIDE',
      desc: daily
        ? '每天一道固定的题，<b>把九块拼回原位</b>就盖章。同一天进来，题目都一样。'
        : '拼图少了一块，<b>只能往空格里推</b>。把整张画拼回来就赢；想不起来原图长什么样，按住「看原图」。',
      record: best0 ? `${best0} 步` : '',
      recordLabel: daily ? '你的最少步数' : '最少步数',
      skill: daily ? '空间推理 · 坚持一下' : '空间推理',
    })}
    ${kidBar({
      toggle: !daily,
      legend: `
        <span class="kid-chip"><i class="dot tile"></i>点空格旁边的块 推过去</span>
        <span class="kid-chip"><i class="dot idle"></i>没有时间限制</span>`,
      extra: '<button type="button" class="ghost" id="slide-peek">按住看原图</button>',
    })}
    <div class="stage play-stage slide-stage" id="slide-stage">
      <canvas id="slide-canvas" aria-label="滑块拼图：把方块推进空格，拼回原图"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '点空格上下左右紧挨着的那一块，它就会滑进空格。一直推，直到整张画回到原位。'],
      ['怎么拼得快', '先拼最上面一行和最左面一列，剩下的两行就好办了。别来回推同一块——那只是在绕圈。'],
      ['看原图', '按住上面那个按钮能看原图，松手就收起来。看多少次都不扣分。'],
    ])}
  `;

  const canvas = root.querySelector('#slide-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#slide-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);
  const poster = makePoster();

  let raf = 0;
  let last = 0;
  let paused = true;
  let t = 0;
  let elapsed = 0;
  let state = 'run';
  let overT = 0;
  let n = 3;
  let board = [];
  let blank = 0;
  let offs = [];
  let moves = 0;
  let best = best0;
  let bestAtStart = best0;
  let peek = false;
  let cell = 0;
  let confetti = [];

  function cellSize() {
    return (BOARD - GAP * (n - 1)) / n;
  }

  function posRect(pos) {
    const r = Math.floor(pos / n);
    const c = pos % n;
    return {
      x: BX + c * (cell + GAP),
      y: BY + r * (cell + GAP),
      w: cell,
      h: cell,
    };
  }

  function neighbors(pos) {
    const r = Math.floor(pos / n);
    const c = pos % n;
    const out = [];
    if (r > 0) out.push(pos - n);
    if (r < n - 1) out.push(pos + n);
    if (c > 0) out.push(pos - 1);
    if (c < n - 1) out.push(pos + 1);
    return out;
  }

  function shuffle() {
    board = Array.from({ length: n * n }, (_, i) => i);
    blank = n * n - 1;
    let prev = -1;
    // 每日一局用日期种子：同一天、任何设备，打乱顺序都一模一样
    const rng = daily ? seededRandom(dailySeed()) : Math.random;
    for (let i = 0; i < 120 * n * n; i += 1) {
      const opts = neighbors(blank).filter((p) => p !== prev);
      const pick = opts[Math.floor(rng() * opts.length)];
      prev = blank;
      board[blank] = board[pick];
      board[pick] = null;
      blank = pick;
    }
    if (isSolved()) shuffle();
  }

  function isSolved() {
    for (let i = 0; i < n * n - 1; i += 1) {
      if (board[i] !== i) return false;
    }
    return board[n * n - 1] === null;
  }

  function reset() {
    n = cfg().n;
    cell = cellSize();
    offs = new Array(n * n).fill(null).map(() => ({ x: 0, y: 0 }));
    moves = 0;
    elapsed = 0;
    state = 'run';
    overT = 0;
    peek = false;
    confetti = [];
    shuffle();
    bestAtStart = Number(readKidRecord('slide')[bestField()]) || 0;
    best = bestAtStart;
    bestEl.textContent = best ? `${best} 步` : '—';
  }

  function move(pos) {
    if (state !== 'run' || peek) return;
    if (pos < 0 || pos >= n * n) return;
    if (board[pos] === null) return;
    if (!neighbors(blank).includes(pos)) return;
    const from = posRect(pos);
    const to = posRect(blank);
    board[blank] = board[pos];
    board[pos] = null;
    offs[blank] = { x: from.x - to.x, y: from.y - to.y };
    offs[pos] = { x: 0, y: 0 };
    blank = pos;
    moves += 1;
    sfx.tick(1.25);
    if (isSolved()) win();
  }

  function win() {
    state = 'over';
    overT = 0;
    if (daily) markDaily();
    best = saveKidLeast('slide', bestField(), moves);
    bestEl.textContent = best ? `${best} 步` : '—';
    sfx.clear();
    setMascotMood(root, 'happy', 2400);
    for (let i = 0; i < 80; i += 1) {
      confetti.push({
        x: W / 2 + (Math.random() - 0.5) * 260,
        y: H / 2 + (Math.random() - 0.5) * 100,
        vx: (Math.random() - 0.5) * 480,
        vy: -200 - Math.random() * 380,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 12,
        life: 1,
        color: ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff', '#b98cff'][i % 5],
      });
    }
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    for (let i = 0; i < offs.length; i += 1) {
      const o = offs[i];
      if (!o) continue;
      const k = Math.min(1, dt * 16);
      o.x -= o.x * k;
      o.y -= o.y * k;
      if (Math.abs(o.x) < 0.4) o.x = 0;
      if (Math.abs(o.y) < 0.4) o.y = 0;
    }
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const p = confetti[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 880 * dt;
      p.rot += p.spin * dt;
      p.life -= dt * 0.55;
      if (p.life <= 0) confetti.splice(i, 1);
    }
    if (state === 'over') {
      overT += dt;
      return;
    }
    if (!peek) elapsed += dt;
  }

  function drawPosterPiece(piece, x, y, w, h) {
    const pr = Math.floor(piece / n);
    const pc = piece % n;
    const sw = poster.width / n;
    const sh = poster.height / n;
    ctx.drawImage(poster, pc * sw, pr * sh, sw, sh, x, y, w, h);
  }

  function drawBoard() {
    // 底板
    ctx.fillStyle = 'rgba(8, 12, 22, .9)';
    rrect(ctx, BX - 12, BY - 12, BOARD + 24, BOARD + 24, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 168, 255, .16)';
    ctx.lineWidth = 1.4;
    rrect(ctx, BX - 12, BY - 12, BOARD + 24, BOARD + 24, 20);
    ctx.stroke();

    if (peek) {
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.drawImage(poster, BX, BY, BOARD, BOARD);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255, 209, 102, .85)';
      ctx.lineWidth = 4;
      rrect(ctx, BX, BY, BOARD, BOARD, 10);
      ctx.stroke();
      ctx.fillStyle = 'rgba(8, 12, 20, .78)';
      rrect(ctx, BX + 14, BY + 14, 96, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.font = '600 13px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('原图', BX + 28, BY + 30);
      ctx.restore();
      return;
    }

    for (let pos = 0; pos < n * n; pos += 1) {
      const piece = board[pos];
      const r = posRect(pos);
      const off = offs[pos] || { x: 0, y: 0 };
      const x = r.x + off.x;
      const y = r.y + off.y;

      if (piece === null) {
        ctx.fillStyle = 'rgba(4, 7, 14, .8)';
        rrect(ctx, r.x, r.y, r.w, r.h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(124, 168, 255, .18)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 6]);
        rrect(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 12, 6);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      ctx.save();
      rrect(ctx, x, y, r.w, r.h, 8);
      ctx.clip();
      drawPosterPiece(piece, x, y, r.w, r.h);
      ctx.restore();

      ctx.strokeStyle = 'rgba(6, 10, 20, .5)';
      ctx.lineWidth = 2;
      rrect(ctx, x, y, r.w, r.h, 8);
      ctx.stroke();

      // 左上角一点高光，让每块有厚度
      ctx.strokeStyle = 'rgba(255, 255, 255, .22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + r.h - 8);
      ctx.lineTo(x + 8, y + 8);
      ctx.lineTo(x + r.w - 8, y + 8);
      ctx.stroke();
    }
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('MOVES', 56, 42);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 28px ui-monospace, Consolas, monospace';
    ctx.fillText(String(moves), 56, 72);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('TIME', W - 56, 42);
    ctx.fillStyle = peek ? 'rgba(255, 209, 102, .9)' : '#eef5ff';
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    const m = Math.floor(elapsed / 60);
    const s = Math.floor(elapsed % 60);
    ctx.fillText(`${m}:${String(s).padStart(2, '0')}`, W - 56, 72);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .45)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(`${n} × ${n} · 最少 ${best || '—'} 步`, W / 2, 62);
    ctx.restore();
  }

  function drawConfetti() {
    for (const p of confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-4, -6, 8, 12);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5, 9, 18, .9)';
    rrect(ctx, 14, 14, W - 28, H - 28, 24);
    ctx.fill();

    const pw = 480;
    const ph = 300;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = 'rgba(9, 15, 27, .97)';
    rrect(ctx, px, py, pw, ph, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 168, 255, .22)';
    ctx.lineWidth = 1.4;
    rrect(ctx, px, py, pw, ph, 22);
    ctx.stroke();

    const isBest = bestAtStart === 0 || moves < bestAtStart;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'COMPLETE', W / 2, py + 46);

    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 58px ui-monospace, Consolas, monospace';
    ctx.fillText(`${moves} 步`, W / 2, py + 122);

    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`用时 ${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')} · 最少 ${best} 步`, W / 2, py + 162);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.fillStyle = `rgba(78, 224, 176, ${0.55 + pulse * 0.4})`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来一局', W / 2, py + 232);
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const g = ctx.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H * 0.35, 520);
    g.addColorStop(0, '#121a2e');
    g.addColorStop(1, '#060a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    drawBoard();
    drawConfetti();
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

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.6) reset();
      return;
    }
    const p = localPoint(canvas, e, W, H);
    if (p.x < BX || p.x > BX + BOARD || p.y < BY || p.y > BY + BOARD) return;
    const c = Math.floor((p.x - BX) / (cell + GAP));
    const r = Math.floor((p.y - BY) / (cell + GAP));
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    // 点空白格旁边的那一块
    const tapped = r * n + c;
    if (neighbors(blank).includes(tapped)) move(tapped);
    else if (neighbors(tapped).includes(blank)) move(blank);
  });

  const peekBtn = root.querySelector('#slide-peek');
  const onPeekDown = (e) => { e.preventDefault(); peek = true; };
  const onPeekUp = () => { peek = false; };
  peekBtn.addEventListener('pointerdown', onPeekDown);
  peekBtn.addEventListener('pointerup', onPeekUp);
  peekBtn.addEventListener('pointerleave', onPeekUp);
  peekBtn.addEventListener('pointercancel', onPeekUp);

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (overT > 0.6) reset();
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
    index: 'K6',
    name: '滑块拼图',
    en: 'SLIDE',
    tip: '把块推进空格 · <b>拼回原图</b>',
    accent: 'cyan',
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
