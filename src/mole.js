// 打地鼠：九个小洞，地鼠一只只往上钻，点下去就缩回去。
// 轻松档不会输，炸弹只是扣分；挑战档三颗心，打到炸弹掉一颗。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, clamp, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, rnd, rrect, saveKidBest, readKidBest,
} from './kid-kit.js';

const W = 900;
const H = 560;

const CFG = {
  easy: { time: 60, interval: 0.74, up: 1.95, bomb: 0.1, lives: 0, rise: 6.5 },
  hard: { time: 60, interval: 0.46, up: 1.35, bomb: 0.2, lives: 3, rise: 8 },
};

const COLS = [150, 450, 750];
const ROWS = [196, 330, 464];
const RX = 78;
const RY = 32;

const SOIL = ['#3a2a24', '#2e211d', '#241a17'];

export function mountMole(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('mole');

  root.innerHTML = `
    ${kidHead({
      index: 'K1',
      name: '打地鼠',
      en: 'WHACK',
      desc: '地鼠从洞里钻出来，<b>点一下就缩回去</b>。连续打中会加乘，偶尔冒出带引线的炸弹鼠——别打它。',
      record: best0 || '',
      recordLabel: '最高分',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot mole"></i>地鼠 +分</span>
        <span class="kid-chip"><i class="dot bomb"></i>炸弹 别打</span>
        <span class="kid-chip"><i class="dot heart"></i>挑战档 3 颗心</span>`,
    })}
    <div class="stage play-stage mole-stage" id="mole-stage">
      <canvas id="mole-canvas" aria-label="打地鼠：点击从洞里钻出来的地鼠"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '地鼠露头就点它。打得越快分越高，连续不打空会累积连击，每 5 连乘数 +1。'],
      ['炸弹鼠', '带黄色引线、红眼睛的那只不能打。轻松档只扣分，挑战档会掉一颗心，掉完就结束。'],
      ['键盘也能玩', '小键盘 7 8 9 / 4 5 6 / 1 2 3 正好对应九个洞，比鼠标还快。'],
    ])}
  `;

  const canvas = root.querySelector('#mole-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#mole-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let state = 'run';
  let overT = 0;
  let timeLeft = 60;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let hits = 0;
  let misses = 0;
  let lives = 3;
  let best = best0;
  let bestAtStart = best0;
  let spawnT = 0.4;
  let shake = 0;
  let flash = 0;
  let endReason = '时间到';

  let holes = [];
  let pops = [];
  let floats = [];
  let swing = null;
  let dirt = [];

  function buildHoles() {
    holes = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        holes.push({
          x: COLS[c], y: ROWS[r],
          kind: null, phase: 'idle', age: 0, dur: 1, rise: 0,
        });
      }
    }
  }

  function seedDirt() {
    dirt = Array.from({ length: 150 }, () => ({
      x: Math.random() * W,
      y: rnd(120, H - 10),
      r: rnd(0.8, 2.6),
      a: rnd(0.05, 0.2),
      light: Math.random() < 0.35,
    }));
  }

  function reset() {
    const c = cfg();
    timeLeft = c.time;
    score = 0;
    combo = 0;
    maxCombo = 0;
    hits = 0;
    misses = 0;
    lives = c.lives;
    state = 'run';
    overT = 0;
    spawnT = 0.4;
    shake = 0;
    flash = 0;
    pops = [];
    floats = [];
    swing = null;
    bestAtStart = readKidBest('mole');
    best = bestAtStart;
    buildHoles();
    seedDirt();
    bestEl.textContent = best || '—';
  }

  function mult() {
    return 1 + Math.min(3, Math.floor(combo / 5));
  }

  function spawn() {
    const c = cfg();
    const free = holes.filter((h) => h.kind === null);
    if (!free.length) return;
    const hole = free[Math.floor(Math.random() * free.length)];
    const bomb = Math.random() < c.bomb;
    hole.kind = bomb ? 'bomb' : 'mole';
    hole.phase = 'up';
    hole.age = 0;
    hole.dur = c.up * rnd(0.82, 1.15);
    hole.rise = 0;
    sfx.tick(bomb ? 0.55 : 1.4);
  }

  function pop(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 90 + Math.random() * 260;
      pops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 1, color, r: rnd(2, 4.4) });
    }
  }

  function addScore(n, x, y, label) {
    score = Math.max(0, score + n);
    floats.push({ x, y, text: label || (n >= 0 ? `+${n}` : String(n)), life: 1, bad: n < 0 });
    if (score > best) {
      best = score;
      bestEl.textContent = best;
    }
  }

  function whack(hole, x, y) {
    swing = { x, y, t: 0 };
    if (hole.kind === 'bomb') {
      hole.phase = 'hit';
      hole.age = 0;
      combo = 0;
      addScore(-18, hole.x, hole.y - 52, '−18');
      pop(hole.x, hole.y - 46, '#ff5c7a', 18);
      shake = 1;
      flash = 0.8;
      if (cfg().lives > 0) {
        lives -= 1;
        sfx.miss();
        if (lives <= 0) end('没命了');
      } else {
        sfx.miss();
      }
      return;
    }

    if (hole.kind !== 'mole' || hole.phase !== 'up') return;
    const speedBonus = hole.age < 0.42 ? 6 : 0;
    const gain = (10 + speedBonus) * mult();
    hits += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    addScore(gain, hole.x, hole.y - 58);
    pop(hole.x, hole.y - 48, '#ffd166', 14);
    hole.phase = 'hit';
    hole.age = 0;
    sfx.ladder(combo);
  }

  function tapAt(x, y) {
    const hole = holes.find((h) => Math.hypot(h.x - x, (h.y - y) * 2.2) < RX * 0.94);
    if (!hole) return;
    if (hole.kind && hole.phase === 'up' && hole.rise > 0.42) {
      whack(hole, hole.x, hole.y - 30);
    } else {
      // 打空：只扬一点土，不掉命也不掉分，断连击
      combo = 0;
      pop(x, y, '#8a6a52', 6);
      sfx.tick(0.5);
    }
  }

  function end(reason) {
    if (state === 'over') return;
    state = 'over';
    overT = 0;
    best = saveKidBest('mole', score);
    bestEl.textContent = best || '—';
    sfx.grade(score > 900 ? 'S' : score > 600 ? 'A' : 'B');
    setMascotMood(root, score > 300 ? 'happy' : 'sad', 2200);
    endReason = reason || '时间到';
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    if (swing) {
      swing.t += dt;
      if (swing.t > 0.2) swing = null;
    }

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const p = pops[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 620 * dt;
      p.life -= dt * 1.7;
      if (p.life <= 0) pops.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.y -= dt * 48;
      f.life -= dt * 1.25;
      if (f.life <= 0) floats.splice(i, 1);
    }

    for (const hole of holes) {
      if (!hole.kind) continue;
      if (hole.phase === 'up') {
        hole.age += dt;
        hole.rise = Math.min(1, hole.rise + dt * cfg().rise);
        if (hole.age > hole.dur) {
          hole.phase = 'down';
          hole.age = 0;
          if (hole.kind === 'mole' && hole.rise > 0.9) {
            combo = 0;
            misses += 1;
          }
        }
      } else {
        hole.rise = Math.max(0, hole.rise - dt * 9);
        if (hole.rise <= 0) {
          hole.kind = null;
          hole.phase = 'idle';
          hole.age = 0;
        }
      }
    }

    if (state === 'over') {
      overT += dt;
      return;
    }

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      end('时间到');
      return;
    }

    spawnT -= dt;
    if (spawnT <= 0) {
      const c = cfg();
      // 屏幕上最多同时三只，避免小孩眼睛不够用
      if (holes.filter((h) => h.kind).length < 3) spawn();
      const rush = Math.max(0.62, 1 - (c.time - timeLeft) / c.time * 0.28);
      spawnT = c.interval * rush * rnd(0.82, 1.18);
    }
  }

  function drawSoil() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#241a20');
    g.addColorStop(0.18, '#2c1f1e');
    g.addColorStop(1, '#1a1214');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 远处的一圈暖光，像一盏挂在田里的灯
    const glow = ctx.createRadialGradient(W / 2, 90, 20, W / 2, 90, 480);
    glow.addColorStop(0, 'rgba(255, 179, 64, .12)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    for (const d of dirt) {
      ctx.globalAlpha = d.a;
      ctx.fillStyle = d.light ? '#ffcf9a' : '#0f0a0c';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHole(hole) {
    // 洞口的一圈土堆
    ctx.fillStyle = SOIL[0];
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y + 7, RX + 15, RY + 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 洞
    const g = ctx.createLinearGradient(0, hole.y - RY, 0, hole.y + RY);
    g.addColorStop(0, '#0b0608');
    g.addColorStop(1, '#1b1013');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y, RX, RY, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMole(hole) {
    if (!hole.kind || hole.rise <= 0.01) return;
    const lift = hole.rise * 78;
    const cx = hole.x;
    const cy = hole.y + 30 - lift;
    const bomb = hole.kind === 'bomb';
    const dead = hole.phase === 'hit';

    ctx.save();
    // 只在洞口中线以上画，制造「从洞里钻出来」的遮挡
    ctx.beginPath();
    ctx.rect(hole.x - RX - 40, hole.y - 200, RX * 2 + 80, RY * 0.55 + 200);
    ctx.clip();

    // 耳朵先画，只露出外圈，看着像从脑袋两侧支出来的
    ctx.fillStyle = bomb ? '#5f3d94' : '#a86a49';
    ctx.beginPath();
    ctx.ellipse(cx - 44, cy - 30, 14, 15, -0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy - 30, 14, 15, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // 身体
    const body = ctx.createLinearGradient(cx, cy - 44, cx, cy + 44);
    if (bomb) {
      body.addColorStop(0, '#9a6ce0');
      body.addColorStop(1, '#4b2c78');
    } else {
      body.addColorStop(0, '#e6b08a');
      body.addColorStop(1, '#b3795a');
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 47, 45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 肚皮
    ctx.fillStyle = bomb ? 'rgba(222, 196, 255, .3)' : 'rgba(255, 226, 200, .5)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛
    if (dead) {
      ctx.strokeStyle = '#1b0f14';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const dx of [-15, 15]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx - 6, cy - 12);
        ctx.lineTo(cx + dx + 6, cy + 2);
        ctx.moveTo(cx + dx + 6, cy - 12);
        ctx.lineTo(cx + dx - 6, cy + 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#fdf7ef';
      ctx.beginPath();
      ctx.ellipse(cx - 15, cy - 6, 9, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 15, cy - 6, 9, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bomb ? '#ff4b6e' : '#231512';
      ctx.beginPath();
      ctx.arc(cx - 14, cy - 5 + Math.sin(t * 3 + cx) * 1.2, 4.2, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 5 + Math.sin(t * 3 + cx) * 1.2, 4.2, 0, Math.PI * 2);
      ctx.fill();
      // 高光
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.arc(cx - 17, cy - 9, 1.8, 0, Math.PI * 2);
      ctx.arc(cx + 13, cy - 9, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 鼻子 + 牙
    ctx.fillStyle = bomb ? '#ff87a2' : '#ff9db0';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 7, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8ee';
    ctx.fillRect(cx - 7, cy + 22, 6, 8);
    ctx.fillRect(cx + 1, cy + 22, 6, 8);

    // 炸弹引线
    if (bomb) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 44);
      ctx.quadraticCurveTo(cx + 22, cy - 60, cx + 14, cy - 70);
      ctx.stroke();
      const spark = 0.6 + 0.4 * Math.sin(t * 16);
      ctx.fillStyle = `rgba(255, 210, 120, ${spark})`;
      ctx.beginPath();
      ctx.arc(cx + 14, cy - 71, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 255, 220, ${spark * 0.8})`;
      ctx.beginPath();
      ctx.arc(cx + 14, cy - 71, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 洞口前沿的一道亮边，把身体和地面分开
    ctx.strokeStyle = 'rgba(255, 190, 130, .35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y, RX, RY, 0, 0.12, Math.PI - 0.12);
    ctx.stroke();
  }

  function drawPops() {
    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.textAlign = 'center';
      ctx.fillStyle = f.bad ? '#ff8a9e' : '#ffe9a8';
      ctx.font = '700 22px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawSwing() {
    if (!swing) return;
    const p = swing.t / 0.2;
    const angle = -1.1 + p * 1.9;
    ctx.save();
    ctx.translate(swing.x, swing.y);
    ctx.rotate(angle);
    ctx.globalAlpha = 1 - p * 0.8;
    ctx.fillStyle = '#8a5a3c';
    rrect(ctx, -5, -70, 10, 56, 5);
    ctx.fill();
    ctx.fillStyle = '#ff9d6b';
    rrect(ctx, -30, -96, 60, 30, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 226, 190, .7)';
    rrect(ctx, -24, -92, 48, 9, 5);
    ctx.fill();
    ctx.restore();
  }

  function drawHud() {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255, 210, 170, .6)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 42, 42);
    ctx.fillStyle = '#fff4e6';
    ctx.font = '700 34px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 42, 76);

    if (combo >= 2) {
      ctx.fillStyle = 'rgba(255, 209, 102, .92)';
      ctx.font = '700 17px ui-monospace, Consolas, monospace';
      ctx.fillText(`×${mult()} · ${combo} 连`, 42, 102);
    }

    // 时间条贴在最上面，别挡住从洞里钻出来的地鼠
    const total = cfg().time;
    const p = clamp(timeLeft / total, 0, 1);
    ctx.fillStyle = 'rgba(255, 210, 170, .12)';
    ctx.fillRect(0, 0, W, 5);
    ctx.fillStyle = timeLeft < 10 ? '#ff7a8e' : '#ffcf7a';
    ctx.fillRect(0, 0, W * p, 5);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 225, 190, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('TIME', W - 42, 42);
    ctx.fillStyle = '#fff4e6';
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(timeLeft.toFixed(1), W - 42, 70);

    if (cfg().lives > 0) {
      for (let i = 0; i < cfg().lives; i += 1) {
        const x = W - 58 - i * 28;
        const y = 92;
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.bezierCurveTo(x, y - 2, x - 12, y - 2, x - 12, y + 5);
        ctx.bezierCurveTo(x - 12, y + 12, x, y + 16, x, y + 20);
        ctx.bezierCurveTo(x, y + 16, x + 12, y + 12, x + 12, y + 5);
        ctx.bezierCurveTo(x + 12, y - 2, x, y - 2, x, y + 6);
        ctx.fillStyle = i < lives ? '#ff7a8e' : 'rgba(255, 122, 142, .2)';
        ctx.fill();
      }
    }
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.6);
    ctx.save();
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 520);
    g.addColorStop(0, 'rgba(10, 5, 8, .8)');
    g.addColorStop(1, 'rgba(10, 5, 8, .94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const isBest = score > bestAtStart && score > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 220, 180, .55)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : endReason, W / 2, H / 2 - 96);

    ctx.fillStyle = '#fff4e6';
    ctx.font = '700 76px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 - 8);

    ctx.fillStyle = 'rgba(255, 220, 180, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`打中 ${hits} · 漏掉 ${misses} · 最高 ${maxCombo} 连`, W / 2, H / 2 + 34);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.fillStyle = `rgba(255, 209, 102, ${0.55 + pulse * 0.4})`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来一局', W / 2, H / 2 + 96);
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
    ctx.translate(sx, sy);

    drawSoil();
    for (const hole of holes) drawHole(hole);
    for (const hole of holes) drawMole(hole);
    drawPops();
    drawSwing();
    drawHud();
    drawOverlay();

    if (flash > 0) {
      ctx.globalAlpha = flash * 0.16;
      ctx.fillStyle = '#ff5c7a';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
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
      if (overT > 0.5) reset();
      return;
    }
    const p = localPoint(canvas, e, W, H);
    tapAt(p.x, p.y);
  });

  const KEYMAP = { '7': 0, '8': 1, '9': 2, '4': 3, '5': 4, '6': 5, '1': 6, '2': 7, '3': 8 };
  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (overT > 0.5) reset();
      return;
    }
    const idx = KEYMAP[e.key];
    if (idx === undefined) return;
    const hole = holes[idx];
    if (hole && hole.kind && hole.phase === 'up' && hole.rise > 0.42) whack(hole, hole.x, hole.y - 30);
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
    index: 'K1',
    name: '打地鼠',
    en: 'WHACK',
    tip: '点一下地鼠 · <b>别打炸弹</b>',
    accent: 'red',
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
