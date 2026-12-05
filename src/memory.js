// 翻牌配对：一次翻两张，一样的留在桌上。没有倒计时，比的是步数。
// 轻松档 3 对，挑战档 6 对——同一套规则，只是牌变多了。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, CANDY, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, rrect, readKidRecord, saveKidLeast,
} from './kid-kit.js';

const W = 800;
const H = 560;

const CFG = {
  easy: { cols: 3, rows: 2, pairs: 3 },
  hard: { cols: 4, rows: 3, pairs: 6 },
};

function shapePath(ctx, type, x, y, s) {
  ctx.beginPath();
  if (type === 0) {
    ctx.arc(x, y, s * 0.44, 0, Math.PI * 2);
  } else if (type === 1) {
    ctx.moveTo(x, y - s * 0.44);
    ctx.bezierCurveTo(x + s * 0.42, y - s * 0.16, x + s * 0.34, y + s * 0.44, x, y + s * 0.44);
    ctx.bezierCurveTo(x - s * 0.34, y + s * 0.44, x - s * 0.42, y - s * 0.16, x, y - s * 0.44);
  } else if (type === 2) {
    ctx.moveTo(x, y - s * 0.46);
    ctx.lineTo(x + s * 0.42, y + s * 0.3);
    ctx.lineTo(x - s * 0.42, y + s * 0.3);
    ctx.closePath();
  } else if (type === 3) {
    ctx.moveTo(x, y - s * 0.46);
    ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.1, x + s * 0.3, y);
    ctx.quadraticCurveTo(x + s * 0.1, y + s * 0.4, x, y + s * 0.46);
    ctx.quadraticCurveTo(x - s * 0.1, y + s * 0.4, x - s * 0.3, y);
    ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.1, x, y - s * 0.46);
  } else if (type === 4) {
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = x + Math.cos(a) * s * 0.44;
      const py = y + Math.sin(a) * s * 0.44;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    for (let i = 0; i < 10; i += 1) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const rr = i % 2 === 0 ? s * 0.48 : s * 0.2;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function mountMemory(root) {
  const cfg = () => CFG[getKidLevel()];
  const bestField = () => (getKidLevel() === 'hard' ? 'bestMovesHard' : 'bestMovesEasy');
  const best0 = Number(readKidRecord('memory')[bestField()]) || 0;

  root.innerHTML = `
    ${kidHead({
      index: 'K5',
      name: '翻牌配对',
      en: 'PAIRS',
      desc: '牌都扣着，<b>一次翻两张，找出一样的图案</b>。一样就留在桌上，不一样就翻回去。没有倒计时，慢慢想。',
      record: best0 ? `${best0} 步` : '',
      recordLabel: '最少步数',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot pair"></i>一样的 留下</span>
        <span class="kid-chip"><i class="dot idle"></i>不一样的 翻回去</span>
        <span class="kid-chip"><i class="dot graze"></i>步数越少 越厉害</span>`,
    })}
    <div class="stage play-stage memory-stage" id="memory-stage">
      <canvas id="memory-canvas" aria-label="翻牌配对：翻开两张一样的牌"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '点一张翻开，再点另一张。图案一样就留在桌上，不一样会自己翻回去。'],
      ['记位置', '翻开过的牌虽然扣回去了，位置是可以记住的。第二次翻的时候直接去找它。'],
      ['难度差在哪', '轻松档只有 3 对牌，挑战档 6 对。两种都不计时，只比用了多少步。'],
    ])}
  `;

  const canvas = root.querySelector('#memory-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#memory-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let paused = true;
  let t = 0;
  let elapsed = 0;
  let state = 'run';
  let overT = 0;
  let cards = [];
  let open = [];
  let busy = 0;
  let moves = 0;
  let matched = 0;
  let pairs = 3;
  let cols = 3;
  let rows = 2;
  let cellW = 0;
  let cellH = 0;
  let gap = 16;
  let best = best0;
  let bestAtStart = best0;
  let confetti = [];
  let shake = 0;

  function layout() {
    const c = cfg();
    cols = c.cols;
    rows = c.rows;
    pairs = c.pairs;
    const marginX = 56;
    const marginY = 74;
    gap = c.cols === 3 ? 20 : 16;
    cellW = (W - marginX * 2 - gap * (cols - 1)) / cols;
    cellH = (H - marginY * 2 - gap * (rows - 1)) / rows;
  }

  function cardRect(i) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    return {
      x: 56 + c * (cellW + gap),
      y: 74 + r * (cellH + gap),
      w: cellW,
      h: cellH,
    };
  }

  function reset() {
    layout();
    const symbols = [];
    for (let i = 0; i < pairs; i += 1) {
      symbols.push(i, i);
    }
    for (let i = symbols.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [symbols[i], symbols[j]] = [symbols[j], symbols[i]];
    }
    cards = symbols.map((s) => ({ sym: s, up: false, done: false, flip: 0, pop: 0 }));
    open = [];
    busy = 0;
    moves = 0;
    matched = 0;
    elapsed = 0;
    state = 'run';
    overT = 0;
    confetti = [];
    shake = 0;
    bestAtStart = Number(readKidRecord('memory')[bestField()]) || 0;
    best = bestAtStart;
    bestEl.textContent = best ? `${best} 步` : '—';
  }

  function flipUp(card) {
    if (card.up || card.done || busy > 0 || state !== 'run') return;
    card.up = true;
    card.flip = 1;
    sfx.tick(1.6);
    open.push(card);
    if (open.length === 2) {
      busy = 0.62;
      moves += 1;
    }
  }

  function resolvePair() {
    const [a, b] = open;
    if (!a || !b) return;
    if (a.sym === b.sym) {
      a.done = true;
      b.done = true;
      a.pop = 1;
      b.pop = 1;
      matched += 1;
      sfx.pair();
      sfx.ladder(Math.min(8, matched));
      if (matched >= pairs) win();
    } else {
      a.up = false;
      b.up = false;
      sfx.tick(0.7);
      shake = 0.6;
    }
    open = [];
  }

  function win() {
    state = 'over';
    overT = 0;
    best = saveKidLeast('memory', bestField(), moves);
    bestEl.textContent = best ? `${best} 步` : '—';
    sfx.clear();
    setMascotMood(root, 'happy', 2600);
    for (let i = 0; i < 90; i += 1) {
      confetti.push({
        x: W / 2 + (Math.random() - 0.5) * 200,
        y: H / 2 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 520,
        vy: -180 - Math.random() * 420,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 12,
        life: 1,
        color: CANDY[Math.floor(Math.random() * CANDY.length)],
      });
    }
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);

    for (const card of cards) {
      const target = card.up || card.done ? 1 : 0;
      card.flip += (target - card.flip) * Math.min(1, dt * 16);
      if (card.pop > 0) card.pop = Math.max(0, card.pop - dt * 1.6);
    }

    if (busy > 0) {
      busy -= dt;
      if (busy <= 0) {
        busy = 0;
        resolvePair();
      }
    }

    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const p = confetti[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
      p.rot += p.spin * dt;
      p.life -= dt * 0.6;
      if (p.life <= 0) confetti.splice(i, 1);
    }

    if (state === 'over') {
      overT += dt;
      return;
    }
    elapsed += dt;
  }

  function drawBack(x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#243a63');
    g.addColorStop(0.55, '#1a2b4a');
    g.addColorStop(1, '#0e1830');
    ctx.fillStyle = g;
    rrect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 180, 255, .4)';
    ctx.lineWidth = 1.6;
    rrect(ctx, x, y, w, h, 16);
    ctx.stroke();

    ctx.save();
    rrect(ctx, x, y, w, h, 16);
    ctx.clip();
    ctx.strokeStyle = 'rgba(120, 180, 255, .1)';
    ctx.lineWidth = 1;
    for (let d = -h; d < w; d += 16) {
      ctx.beginPath();
      ctx.moveTo(x + d, y + h);
      ctx.lineTo(x + d + h, y);
      ctx.stroke();
    }
    ctx.restore();

    // 中间一个小问号
    ctx.fillStyle = 'rgba(150, 205, 255, .22)';
    ctx.font = '700 40px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x + w / 2, y + h / 2);
  }

  function drawFace(card, x, y, w, h, scale) {
    const color = CANDY[card.sym % CANDY.length];
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(246, 250, 255, .96)');
    g.addColorStop(1, 'rgba(206, 222, 246, .9)');
    ctx.fillStyle = g;
    rrect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = card.done ? 'rgba(78, 224, 176, .8)' : 'rgba(255, 255, 255, .6)';
    ctx.lineWidth = card.done ? 3 : 1.6;
    rrect(ctx, x, y, w, h, 16);
    ctx.stroke();

    const s = Math.min(w, h) * 0.62 * scale;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const grad = ctx.createRadialGradient(cx - s * 0.18, cy - s * 0.2, s * 0.05, cx, cy, s * 0.6);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, color);
    grad.addColorStop(1, 'rgba(20, 30, 50, .9)');
    ctx.fillStyle = grad;
    shapePath(ctx, card.sym % 6, cx, cy, s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, .65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function drawCard(card, i) {
    const { x, y, w, h } = cardRect(i);
    const face = card.flip > 0.5;
    const squeeze = Math.abs(Math.cos(Math.PI * card.flip));
    const ww = Math.max(2, w * squeeze);
    const xx = x + (w - ww) / 2;
    const grow = 1 + card.pop * 0.06;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(grow, grow);
    ctx.translate(-(x + w / 2), -(y + h / 2));
    if (face) drawFace(card, xx, y, ww, h, 1);
    else drawBack(xx, y, ww, h);
    ctx.restore();
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('MOVES', 56, 30);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(moves), 56, 58);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 210, 240, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('TIME', W - 56, 30);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(fmtTime(elapsed), W - 56, 58);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`已配对 ${matched} / ${pairs}`, W / 2, 56);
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

    // 结算面板单独铺一块实底，别让文字压在牌面上
    const pw = 500;
    const ph = 330;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = 'rgba(9, 15, 27, .97)';
    rrect(ctx, px, py, pw, ph, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 168, 255, .22)';
    ctx.lineWidth = 1.4;
    rrect(ctx, px, py, pw, ph, 22);
    ctx.stroke();

    const stars = moves <= pairs * 1.4 ? 3 : moves <= pairs * 2 ? 2 : 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText('ALL MATCHED', W / 2, py + 44);

    for (let i = 0; i < 3; i += 1) {
      const x = W / 2 + (i - 1) * 52;
      const y = py + 92;
      ctx.fillStyle = i < stars ? '#ffd166' : 'rgba(255, 209, 102, .16)';
      shapePath(ctx, 5, x, y, 44);
      ctx.fill();
    }

    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 40px ui-monospace, Consolas, monospace';
    ctx.fillText(`${moves} 步`, W / 2, py + 176);

    ctx.fillStyle = 'rgba(190, 210, 240, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    const isBest = bestAtStart === 0 || moves < bestAtStart;
    ctx.fillText(`${isBest ? '新纪录 · ' : ''}用时 ${fmtTime(elapsed)} · 最少 ${best} 步`, W / 2, py + 212);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.fillStyle = `rgba(78, 224, 176, ${0.55 + pulse * 0.4})`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来一局', W / 2, py + 268);
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const g = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, 560);
    g.addColorStop(0, '#141d33');
    g.addColorStop(1, '#070b14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 8 : 0;
    ctx.translate(sx, 0);
    for (let i = 0; i < cards.length; i += 1) drawCard(cards[i], i);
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
    for (let i = 0; i < cards.length; i += 1) {
      const r = cardRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        flipUp(cards[i]);
        return;
      }
    }
  });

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
    index: 'K5',
    name: '翻牌配对',
    en: 'PAIRS',
    tip: '一次翻两张 · <b>找出一样的</b>',
    accent: 'blue',
    hold: 1300,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
  };
}
