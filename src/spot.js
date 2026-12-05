// 找不同：左右两张一模一样的画，藏着几处不一样。
// 不用图片素材——两边的图案都是现场按同一份"底稿"画出来的，
// 只在少数格子上改一处（换颜色 / 换形状 / 换大小 / 少一个 / 转个方向）。
// 所以每一局都是新的，也不会因为加载图片慢半拍。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { awardSticker } from './kid-stickers.js';
import { setMascotMood } from './mascot.js';
import { createSparks } from './kid-sparks.js';
import {
  bindKidLevel, clamp, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, readKidBest, rrect, saveKidBest,
} from './kid-kit.js';

const W = 960;
const H = 560;
const COLS = 5;
const ROWS = 3;
const PAD = 20;
const GAP = 16;
const PANE_GAP = 22;
const TOP = 74;
const PANE_W = (W - PAD * 2 - PANE_GAP) / 2;
const PANE_H = H - TOP - PAD;

const CFG = {
  easy: { diffs: 4, time: 0, lives: 0 },
  hard: { diffs: 6, time: 90, lives: 3 },
};

const SHAPES = ['circle', 'square', 'star', 'heart', 'leaf', 'diamond', 'flower'];
const COLORS = ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff', '#b98cff', '#ffd166', '#7ee787'];

const paneX = (side) => PAD + side * (PANE_W + PANE_GAP);

export function mountSpot(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('spot');

  root.innerHTML = `
    ${kidHead({
      index: 'K9',
      name: '找不同',
      en: 'SPOT',
      desc: '两张画看着一样，其实藏着几处不一样。找到一处就<b>点它一下</b>，两边会同时圈出来。',
      record: best0 || '',
      recordLabel: '最高分',
      skill: '观察力 · 比细节',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot pair"></i>找到一处 +分</span>
        <span class="kid-chip"><i class="dot idle"></i>点错不扣分，只是找不到</span>`,
    })}
    <div class="stage play-stage spot-stage" id="spot-stage">
      <canvas id="spot-canvas" aria-label="找不同：左右两张画，点出不一样的地方"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '从左图或右图里找到不一样的地方，点一下就圈住。左右都圈上才算找到。'],
      ['找得快的方法', '一格一格看：先看颜色，再看形状，最后看大小和缺口。别东看一眼西看一眼。'],
      ['点错了会怎样', '不会扣分，也不会结束，只是画会抖一下。放开点。'],
    ])}
  `;

  const canvas = root.querySelector('#spot-canvas');
  const stage = root.querySelector('#spot-stage');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);
  const sparks = createSparks();

  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let state = 'run';
  let overT = 0;
  let items = [];
  let diffs = [];
  let found = new Set();
  let mistakes = 0;
  let elapsed = 0;
  let timeLeft = 90;
  let lives = 3;
  let score = 0;
  let shake = 0;
  let best = best0;
  let bestAtStart = best0;
  let cells = [];

  function layout() {
    cells = [];
    const cw = (PANE_W - PAD * 2 - GAP * (COLS - 1)) / COLS;
    const ch = (PANE_H - PAD * 2 - GAP * (ROWS - 1)) / ROWS;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        cells.push({
          x: PAD * 1.6 + c * (cw + GAP),
          y: TOP + PAD * 1.6 + r * (ch + GAP),
          w: cw,
          h: ch,
        });
      }
    }
  }

  function makeItem() {
    return {
      shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: 0.78 + Math.random() * 0.3,
      rot: Math.random() < 0.4 ? Math.PI / 6 : 0,
      missing: false,
    };
  }

  function build() {
    layout();
    const total = COLS * ROWS;
    items = Array.from({ length: total }, () => {
      const base = makeItem();
      return { left: { ...base }, right: { ...base } };
    });

    const kinds = ['color', 'shape', 'size', 'missing', 'rotate'];
    const picked = [];
    while (picked.length < cfg().diffs) {
      const cell = Math.floor(Math.random() * total);
      if (picked.includes(cell)) continue;
      picked.push(cell);
    }

    diffs = picked.map((cell, i) => {
      const kind = kinds[i % kinds.length];
      const cellItems = items[cell];
      if (kind === 'color') {
        const others = COLORS.filter((c) => c !== cellItems.left.color);
        cellItems.right.color = others[Math.floor(Math.random() * others.length)];
      } else if (kind === 'shape') {
        const others = SHAPES.filter((s) => s !== cellItems.left.shape);
        cellItems.right.shape = others[Math.floor(Math.random() * others.length)];
      } else if (kind === 'size') {
        cellItems.right.size = clamp(cellItems.left.size * (Math.random() < 0.5 ? 0.58 : 1.34), 0.4, 1.35);
      } else if (kind === 'missing') {
        cellItems.right.missing = true;
      } else {
        cellItems.right.rot = cellItems.left.rot + Math.PI / 3;
      }
      return { cell, kind };
    });

    found = new Set();
    mistakes = 0;
    elapsed = 0;
    timeLeft = cfg().time || 0;
    lives = cfg().lives || 0;
    score = 0;
    state = 'run';
    overT = 0;
    shake = 0;
    sparks.clear();
    bestAtStart = readKidBest('spot');
    best = bestAtStart;
    bestEl.textContent = best || '—';
  }

  // 一个图案：所有形状都在 1×1 的单位框里画，方便统一缩放
  function shapePath(shape) {
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(0, 0, 0.46, 0, Math.PI * 2);
    } else if (shape === 'square') {
      rrect(ctx, -0.4, -0.4, 0.8, 0.8, 0.14);
    } else if (shape === 'star') {
      for (let i = 0; i < 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 0.2 : 0.48;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else if (shape === 'heart') {
      ctx.moveTo(0, 0.42);
      ctx.bezierCurveTo(-0.62, -0.02, -0.3, -0.5, 0, -0.2);
      ctx.bezierCurveTo(0.3, -0.5, 0.62, -0.02, 0, 0.42);
      ctx.closePath();
    } else if (shape === 'leaf') {
      ctx.moveTo(-0.4, 0.34);
      ctx.quadraticCurveTo(-0.2, -0.46, 0.44, -0.34);
      ctx.quadraticCurveTo(0.3, 0.3, -0.4, 0.34);
      ctx.closePath();
    } else if (shape === 'diamond') {
      ctx.moveTo(0, -0.46);
      ctx.lineTo(0.34, 0);
      ctx.lineTo(0, 0.46);
      ctx.lineTo(-0.34, 0);
      ctx.closePath();
    } else {
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const x = Math.cos(a) * 0.3;
        const y = Math.sin(a) * 0.3;
        ctx.moveTo(x + 0.3, y);
        ctx.arc(x, y, 0.3, 0, Math.PI * 2);
      }
    }
  }

  function drawPane(side) {
    const x = paneX(side);
    ctx.save();
    ctx.translate(x + (shake && side === 0 ? Math.sin(t * 60) * shake * 6 : 0), 0);
    // 纸
    rrect(ctx, 0, TOP, PANE_W, PANE_H, 14);
    ctx.fillStyle = 'rgba(238, 244, 255, .97)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 160, 220, .3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      const item = items[i]?.[side === 0 ? 'left' : 'right'];
      if (!item || item.missing) continue;
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      const s = Math.min(c.w, c.h) * item.size;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(item.rot);
      ctx.scale(s, s);
      ctx.fillStyle = item.color;
      ctx.shadowColor = 'rgba(40, 60, 90, .22)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      shapePath(item.shape);
      ctx.fill();
      ctx.restore();

      // 找到的差异：两边都画一个圈
      const hit = found.has(i);
      if (hit) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        ctx.strokeStyle = `rgba(46, 230, 168, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(c.w, c.h) * 0.52, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 边框
    rrect(ctx, 0.5, TOP + 0.5, PANE_W - 1, PANE_H - 1, 14);
    ctx.strokeStyle = 'rgba(124, 168, 255, .2)';
    ctx.stroke();
    ctx.restore();
  }

  function drawHud() {
    const total = diffs.length;
    const left = total - found.size;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('FOUND', 20, 34);
    ctx.fillStyle = '#4ee0b0';
    ctx.font = '700 22px ui-monospace, Consolas, monospace';
    ctx.fillText(String(found.size), 20, 60);
    ctx.fillStyle = 'rgba(190, 210, 240, .4)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(` / ${total}`, 20 + ctx.measureText(String(found.size)).width + 22, 60);

    ctx.textAlign = 'right';
    if (cfg().time) {
      const p = clamp(timeLeft / cfg().time, 0, 1);
      ctx.fillStyle = timeLeft < 15 ? '#ff7a8e' : '#8fa4c4';
      ctx.font = '700 20px ui-monospace, Consolas, monospace';
      ctx.fillText(`${Math.ceil(timeLeft)}s`, W - 22, 60);
      ctx.fillStyle = 'rgba(190, 210, 240, .12)';
      rrect(ctx, W - 168, 40, 146, 5, 3);
      ctx.fill();
      ctx.fillStyle = timeLeft < 15 ? '#ff7a8e' : '#5cc8ff';
      rrect(ctx, W - 168, 40, 146 * p, 5, 3);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .42)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`SCORE ${score}`, W / 2, 60);

    if (cfg().lives) {
      for (let i = 0; i < cfg().lives; i += 1) {
        ctx.fillStyle = i < lives ? '#ff7a8e' : 'rgba(255, 122, 142, .18)';
        ctx.beginPath();
        ctx.arc(W / 2 - (cfg().lives - 1) * 9 + i * 18, 22, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (left === 0) {
      ctx.fillStyle = 'rgba(78, 224, 176, .8)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      ctx.fillText('全找到了', W / 2, 90);
    }
  }

  function pick(event) {
    if (state !== 'run') {
      if (overT > 0.6) build();
      return;
    }
    const p = localPoint(canvas, event, W, H);
    if (p.y < TOP) return;
    const side = p.x < W / 2 - 6 ? 0 : 1;
    const px = p.x - paneX(side);
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      if (px >= c.x - GAP / 2 && px <= c.x + c.w + GAP / 2 && p.y >= c.y - GAP / 2 && p.y <= c.y + c.h + GAP / 2) {
        hit(i, p.x, p.y);
        return;
      }
    }
  }

  function hit(cell, x, y) {
    const diff = diffs.find((d) => d.cell === cell);
    if (diff && !found.has(cell)) {
      found.add(cell);
      score += 100;
      sfx.pair();
      sparks.burst(x, y, { color: '#4ee0b0', count: 16, power: 1.2 });
      setMascotMood(root, 'happy');
      if (found.size === diffs.length) win();
      return;
    }
    // 点到了没差异的格子，或者已经圈过的地方：抖一下，不扣分
    mistakes += 1;
    shake = 1;
    sfx.nope();
    if (cfg().lives) {
      lives -= 1;
      if (lives <= 0) lose();
    }
  }

  function win() {
    state = 'over';
    overT = 0;
    const timeBonus = cfg().time ? Math.round(timeLeft * 8) : Math.max(0, 240 - Math.round(elapsed * 4));
    const penalty = mistakes * 30;
    score = Math.max(0, found.size * 100 + timeBonus - penalty);
    const prevBest = best;
    best = saveKidBest('spot', score);
    bestEl.textContent = best || '—';
    if (score > prevBest) awardSticker('找不同破了纪录');
    sfx.finish(true);
    setMascotMood(root, 'happy', 2400);
    for (let i = 0; i < 60; i += 1) {
      sparks.burst(W / 2 + (Math.random() - 0.5) * 420, H / 2 + (Math.random() - 0.5) * 200, {
        count: 4, power: 1.1, color: COLORS[i % COLORS.length],
      });
    }
  }

  function lose() {
    state = 'over';
    overT = 0;
    best = saveKidBest('spot', score);
    sfx.finish(false);
    setMascotMood(root, 'sad', 2000);
  }

  function draw() {
    // 内部按 W×H 画，画布像素按 CSS 宽度缩放
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawPane(0);
    drawPane(1);
    sparks.draw(ctx);
    drawHud();

    if (state === 'over') {
      const a = Math.min(1, overT * 2.2);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(5, 9, 18, .86)';
      rrect(ctx, 0, 0, W, H, 0);
      ctx.fill();

      const won = found.size === diffs.length;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190, 210, 240, .6)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      ctx.fillText(won ? 'ALL FOUND' : 'TIME UP', W / 2, H / 2 - 92);

      ctx.fillStyle = won ? '#4ee0b0' : '#ff9db4';
      ctx.font = '700 30px ui-monospace, Consolas, monospace';
      ctx.fillText(won ? '全部找到了' : '时间到了', W / 2, H / 2 - 44);

      ctx.fillStyle = '#eef5ff';
      ctx.font = '700 64px ui-monospace, Consolas, monospace';
      ctx.fillText(String(score), W / 2, H / 2 + 26);

      ctx.fillStyle = 'rgba(190, 210, 240, .6)';
      ctx.font = '600 13px ui-monospace, Consolas, monospace';
      ctx.fillText(`找到 ${found.size}/${diffs.length} · 点错 ${mistakes} 次 · 最高 ${best || score}`, W / 2, H / 2 + 62);

      const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
      ctx.fillStyle = `rgba(78, 224, 176, ${0.55 + pulse * 0.4})`;
      ctx.font = '600 15px ui-monospace, Consolas, monospace';
      ctx.fillText('点一下 再来一局', W / 2, H / 2 + 116);
      ctx.restore();
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) {
      t += dt;
      if (state === 'run') {
        elapsed += dt;
        if (cfg().time) {
          timeLeft -= dt;
          if (timeLeft <= 0) {
            timeLeft = 0;
            lose();
          }
        }
      } else {
        overT += dt;
      }
    }
    shake = Math.max(0, shake - dt * 2.4);
    sparks.step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(e); });
  const keyHandler = (e) => {
    if (e.key === 'r' || e.key === 'R') build();
  };
  window.addEventListener('keydown', keyHandler);
  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  build();
  bestEl.textContent = best || '—';

  const splash = openSplash(stage, {
    index: 'K9', name: '找不同', en: 'SPOT THE DIFFERENCE', tip: '两张画，藏着几处不一样', accent: 'teal',
  });
  splash.done.then(() => { paused = false; last = performance.now(); });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', keyHandler);
    splash.finish();
  };
}
