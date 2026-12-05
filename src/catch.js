// 接水果：拖着小篮子接住掉下来的水果，别接到炸弹。
// 轻松档炸弹只扣分、不会输；挑战档三颗心，接到炸弹就掉一颗。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, clamp, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, rnd, rrect, saveKidBest, readKidBest,
} from './kid-kit.js';

const W = 900;
const H = 600;
const GROUND = 548;
const BASKET_W = 136;
const BASKET_H = 64;

const CFG = {
  easy: { time: 75, spawn: [0.66, 0.92], speed: [170, 235], bomb: 0.1, lives: 0, ramp: 5 },
  hard: { time: 75, spawn: [0.44, 0.66], speed: [255, 360], bomb: 0.2, lives: 3, ramp: 9 },
};

const FRUITS = [
  { id: 'apple', color: '#ff5c7a', dark: '#c8324f', pts: 10, r: 23 },
  { id: 'orange', color: '#ffb340', dark: '#d4831a', pts: 10, r: 25 },
  { id: 'pear', color: '#9fe06a', dark: '#6ea63e', pts: 6, r: 21 },
  { id: 'grape', color: '#b98cff', dark: '#7d55c9', pts: 18, r: 19 },
];

export function mountCatch(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('catch');

  root.innerHTML = `
    ${kidHead({
      index: 'K2',
      name: '接水果',
      en: 'CATCH',
      desc: '水果从天上掉下来，<b>把篮子拖到下面接住</b>。紫色的葡萄最值钱，黑色的炸弹不能接。',
      record: best0 || '',
      recordLabel: '最高分',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot fruit"></i>水果 +分</span>
        <span class="kid-chip"><i class="dot grape"></i>葡萄 ×2</span>
        <span class="kid-chip"><i class="dot bomb"></i>炸弹 别接</span>`,
    })}
    <div class="stage play-stage catch-stage" id="catch-stage">
      <canvas id="catch-canvas" aria-label="接水果：拖动篮子接住落下的水果"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '按住画面左右拖，篮子跟着走；也可以用左右方向键。接到就加分，连着接住会有乘数。'],
      ['别接炸弹', '带引线的黑色圆球是炸弹。轻松档只扣 20 分，挑战档会掉一颗心，三颗心掉完就结束。'],
      ['小提示', '一次掉两个的时候，先接靠边的那个——中间的总有机会补上。'],
    ])}
  `;

  const canvas = root.querySelector('#catch-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#catch-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let state = 'run';
  let overT = 0;
  let endReason = '时间到';
  let timeLeft = 75;
  let score = 0;
  let best = best0;
  let bestAtStart = best0;
  let combo = 0;
  let maxCombo = 0;
  let caught = 0;
  let missed = 0;
  let lives = 3;
  let spawnT = 0.5;
  let runTime = 0;
  let shake = 0;
  let flash = 0;

  let items = [];
  let pops = [];
  let splats = [];
  let floats = [];

  const basket = { x: W / 2, tx: W / 2 };
  const keys = { left: false, right: false };
  let pointerX = null;

  function reset() {
    const c = cfg();
    timeLeft = c.time;
    score = 0;
    combo = 0;
    maxCombo = 0;
    caught = 0;
    missed = 0;
    lives = c.lives;
    state = 'run';
    overT = 0;
    runTime = 0;
    spawnT = 0.45;
    shake = 0;
    flash = 0;
    items = [];
    pops = [];
    splats = [];
    floats = [];
    basket.x = W / 2;
    basket.tx = W / 2;
    pointerX = null;
    bestAtStart = readKidBest('catch');
    best = bestAtStart;
    bestEl.textContent = best || '—';
  }

  function mult() {
    return 1 + Math.min(3, Math.floor(combo / 4));
  }

  function spawn() {
    const c = cfg();
    const bomb = Math.random() < c.bomb;
    const fruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];
    const speed = rnd(c.speed[0], c.speed[1]) + Math.min(90, runTime * c.ramp);
    items.push({
      bomb,
      fruit,
      x: rnd(80, W - 80),
      y: -40,
      vy: bomb ? speed * 0.95 : speed,
      vx: rnd(-26, 26),
      spin: rnd(-2.4, 2.4),
      rot: rnd(0, Math.PI * 2),
      r: bomb ? 21 : fruit.r,
      dead: false,
    });
  }

  function addScore(n, x, y, label, bad) {
    score = Math.max(0, score + n);
    floats.push({ x, y, text: label, life: 1, bad });
    if (score > best) {
      best = score;
      bestEl.textContent = best;
    }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + rnd(-1.5, 1.5);
      const v = 90 + Math.random() * 230;
      pops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, r: rnd(2, 4) });
    }
  }

  function catchItem(item) {
    item.dead = true;
    if (item.bomb) {
      combo = 0;
      addScore(-20, item.x, item.y - 26, '−20', true);
      burst(item.x, item.y, '#ff5c7a', 22);
      shake = 1;
      flash = 0.9;
      sfx.miss();
      if (cfg().lives > 0) {
        lives -= 1;
        if (lives <= 0) end('没接住');
      }
      return;
    }

    caught += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    const gain = item.fruit.pts * mult();
    addScore(gain, item.x, item.y - 24, `+${gain}`);
    burst(item.x, item.y, item.fruit.color, 12);
    sfx.ladder(Math.min(8, combo));
    if (item.fruit.id === 'grape') sfx.clear();
  }

  function missItem(item) {
    item.dead = true;
    combo = 0;
    missed += 1;
    splats.push({ x: item.x, y: GROUND - 4, r: item.bomb ? 18 : item.r * 0.9, life: 1, color: item.bomb ? '#ff5c7a' : item.fruit.color });
    sfx.tick(0.45);
  }

  function end(reason) {
    if (state === 'over') return;
    state = 'over';
    overT = 0;
    endReason = reason || '时间到';
    best = saveKidBest('catch', score);
    bestEl.textContent = best || '—';
    sfx.grade(score > 900 ? 'S' : score > 620 ? 'A' : 'B');
    setMascotMood(root, score > 300 ? 'happy' : 'sad', 2200);
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const p = pops[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 760 * dt;
      p.life -= dt * 1.6;
      if (p.life <= 0) pops.splice(i, 1);
    }
    for (let i = splats.length - 1; i >= 0; i -= 1) {
      splats[i].life -= dt * 0.7;
      if (splats[i].life <= 0) splats.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.y -= dt * 50;
      f.life -= dt * 1.2;
      if (f.life <= 0) floats.splice(i, 1);
    }

    // 篮子：指针优先，键盘叠加
    const c = cfg();
    let dir = 0;
    if (keys.left) dir -= 1;
    if (keys.right) dir += 1;
    if (dir !== 0) basket.tx = clamp((pointerX ?? basket.tx) + dir * 620 * dt, 76, W - 76);
    basket.tx = clamp(basket.tx, 76, W - 76);
    basket.x += (basket.tx - basket.x) * Math.min(1, dt * 14);

    if (state === 'over') {
      overT += dt;
      return;
    }

    runTime += dt;
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      end('时间到');
      return;
    }

    spawnT -= dt;
    if (spawnT <= 0) {
      spawn();
      // 偶尔一次掉两个，制造一点选择
      if (runTime > 18 && Math.random() < 0.18) spawn();
      const rush = Math.max(0.62, 1 - runTime / 90 * 0.34);
      spawnT = rnd(c.spawn[0], c.spawn[1]) * rush;
    }

    const top = GROUND - BASKET_H;
    for (const item of items) {
      if (item.dead) continue;
      item.y += item.vy * dt;
      item.x += item.vx * dt;
      item.rot += item.spin * dt;
      if (item.x < 40 || item.x > W - 40) item.vx *= -1;

      const overBasket = item.y + item.r * 0.6 >= top && item.y - item.r < top + 34;
      if (overBasket && Math.abs(item.x - basket.x) < BASKET_W / 2 - 6) catchItem(item);
      else if (item.y - item.r > GROUND + 10) missItem(item);
    }
    items = items.filter((i) => !i.dead);
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a1430');
    g.addColorStop(0.42, '#2a1c3c');
    g.addColorStop(0.78, '#3a2436');
    g.addColorStop(1, '#1c1218');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 星星
    for (let i = 0; i < 46; i += 1) {
      const x = (i * 197 % W);
      const y = (i * 83 % 300) + 20;
      const tw = 0.35 + 0.35 * Math.sin(t * 1.6 + i);
      ctx.globalAlpha = tw * 0.5;
      ctx.fillStyle = '#dfe9ff';
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 月亮
    ctx.save();
    const mx = 764;
    const my = 92;
    const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 96);
    glow.addColorStop(0, 'rgba(255, 236, 190, .3)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 100, my - 100, 200, 200);
    ctx.fillStyle = '#ffeec2';
    ctx.beginPath();
    ctx.arc(mx, my, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(58, 36, 54, .22)';
    ctx.beginPath();
    ctx.arc(mx - 9, my - 6, 6, 0, Math.PI * 2);
    ctx.arc(mx + 10, my + 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 远处的山
    ctx.fillStyle = 'rgba(16, 12, 26, .7)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    for (let x = 0; x <= W; x += 60) {
      ctx.lineTo(x, GROUND - 90 - Math.sin(x * 0.006) * 46 - Math.cos(x * 0.013) * 22);
    }
    ctx.lineTo(W, GROUND);
    ctx.closePath();
    ctx.fill();

    // 地面
    const ground = ctx.createLinearGradient(0, GROUND, 0, H);
    ground.addColorStop(0, '#241826');
    ground.addColorStop(1, '#120c14');
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.strokeStyle = 'rgba(255, 190, 130, .28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    ctx.lineTo(W, GROUND);
    ctx.stroke();
  }

  function drawBasket() {
    const x = basket.x;
    const y = GROUND;
    ctx.save();
    ctx.translate(x, y);

    // 影子
    ctx.fillStyle = 'rgba(0, 0, 0, .3)';
    ctx.beginPath();
    ctx.ellipse(0, 2, BASKET_W / 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 篮身：上宽下窄
    const g = ctx.createLinearGradient(0, -BASKET_H, 0, 0);
    g.addColorStop(0, '#d99a4e');
    g.addColorStop(1, '#9c6428');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-BASKET_W / 2, -BASKET_H);
    ctx.lineTo(BASKET_W / 2, -BASKET_H);
    ctx.lineTo(BASKET_W / 2 - 18, 0);
    ctx.lineTo(-BASKET_W / 2 + 18, 0);
    ctx.closePath();
    ctx.fill();

    // 编织纹
    ctx.strokeStyle = 'rgba(80, 44, 12, .34)';
    ctx.lineWidth = 1.6;
    for (let i = 1; i < 4; i += 1) {
      const yy = -BASKET_H + (BASKET_H / 4) * i;
      const shrink = (18 / BASKET_H) * (BASKET_H - (BASKET_H + yy));
      ctx.beginPath();
      ctx.moveTo(-BASKET_W / 2 + shrink, yy);
      ctx.lineTo(BASKET_W / 2 - shrink, yy);
      ctx.stroke();
    }
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 26, -BASKET_H);
      ctx.lineTo(i * 22, 0);
      ctx.stroke();
    }

    // 篮口
    ctx.fillStyle = '#ffca7a';
    rrect(ctx, -BASKET_W / 2 - 4, -BASKET_H - 8, BASKET_W + 8, 13, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 214, .55)';
    rrect(ctx, -BASKET_W / 2 + 2, -BASKET_H - 6, BASKET_W - 4, 4, 2);
    ctx.fill();

    // 提手
    ctx.strokeStyle = 'rgba(255, 202, 122, .45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -BASKET_H - 6, 42, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }

  function drawItem(item) {
    const { x, y, r } = item;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(item.rot);

    if (item.bomb) {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 2, 0, 0, r);
      g.addColorStop(0, '#6f5a86');
      g.addColorStop(0.55, '#2e2338');
      g.addColorStop(1, '#14101a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 92, 122, .6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, .28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.26, r * 0.17, -0.6, 0, Math.PI * 2);
      ctx.fill();
      // 引线
      ctx.strokeStyle = '#d8c6a8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.34, -r * 0.86);
      ctx.quadraticCurveTo(r * 0.72, -r * 1.3, r * 0.5, -r * 1.48);
      ctx.stroke();
      const spark = 0.55 + 0.45 * Math.sin(t * 18 + x);
      ctx.fillStyle = `rgba(255, 210, 120, ${spark})`;
      ctx.beginPath();
      ctx.arc(r * 0.5, -r * 1.5, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.42, 2, 0, 0, r * 1.1);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, item.fruit.color);
      g.addColorStop(1, item.fruit.dark);
      ctx.fillStyle = g;

      if (item.fruit.id === 'pear') {
        ctx.beginPath();
        ctx.ellipse(0, r * 0.22, r * 0.82, r * 0.86, 0, 0, Math.PI * 2);
        ctx.ellipse(0, -r * 0.42, r * 0.56, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.fruit.id === 'grape') {
        for (const [ox, oy, rr] of [[-6, -4, 0.62], [6, -4, 0.62], [0, 6, 0.66], [0, -10, 0.5]]) {
          ctx.beginPath();
          ctx.arc(ox, oy, r * rr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 高光
      ctx.fillStyle = 'rgba(255, 255, 255, .5)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.26, r * 0.16, -0.55, 0, Math.PI * 2);
      ctx.fill();

      // 叶子和梗
      if (item.fruit.id !== 'grape') {
        ctx.strokeStyle = '#7a5a2e';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.82);
        ctx.lineTo(0, -r * 1.12);
        ctx.stroke();
        ctx.fillStyle = '#5fbf5a';
        ctx.beginPath();
        ctx.ellipse(r * 0.3, -r * 1.02, r * 0.3, r * 0.15, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFx() {
    for (const s of splats) {
      ctx.globalAlpha = Math.max(0, s.life) * 0.55;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r, s.r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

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
      ctx.fillStyle = f.bad ? '#ff8a9e' : '#ffeaa8';
      ctx.font = '700 20px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255, 220, 180, .6)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 40, 42);
    ctx.fillStyle = '#fff6e8';
    ctx.font = '700 34px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 40, 76);

    if (combo >= 2) {
      ctx.fillStyle = 'rgba(255, 209, 102, .92)';
      ctx.font = '700 16px ui-monospace, Consolas, monospace';
      ctx.fillText(`×${mult()} · ${combo} 连`, 40, 102);
    }

    // 时间条贴在最上面，别挡住落下来的水果
    const p = clamp(timeLeft / cfg().time, 0, 1);
    ctx.fillStyle = 'rgba(255, 210, 170, .12)';
    ctx.fillRect(0, 0, W, 5);
    ctx.fillStyle = timeLeft < 10 ? '#ff7a8e' : '#ffcf7a';
    ctx.fillRect(0, 0, W * p, 5);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 225, 190, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('TIME', W - 40, 42);
    ctx.fillStyle = '#fff6e8';
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(timeLeft.toFixed(1), W - 40, 70);

    if (cfg().lives > 0) {
      for (let i = 0; i < cfg().lives; i += 1) {
        const x = W - 54 - i * 28;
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
    ctx.fillStyle = 'rgba(8, 5, 12, .86)';
    ctx.fillRect(0, 0, W, H);

    const isBest = score > bestAtStart && score > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 220, 180, .55)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : endReason, W / 2, H / 2 - 96);

    ctx.fillStyle = '#fff6e8';
    ctx.font = '700 76px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 - 8);

    ctx.fillStyle = 'rgba(255, 220, 180, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`接到 ${caught} · 漏掉 ${missed} · 最高 ${maxCombo} 连`, W / 2, H / 2 + 34);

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
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    ctx.translate(sx, sy);

    drawSky();
    drawFx();
    for (const item of items) drawItem(item);
    drawBasket();
    drawHud();
    drawOverlay();

    if (flash > 0) {
      ctx.globalAlpha = flash * 0.18;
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
    pointerX = p.x;
    basket.tx = p.x;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state === 'over' || paused) return;
    const p = localPoint(canvas, e, W, H);
    pointerX = p.x;
    basket.tx = p.x;
  });
  canvas.addEventListener('pointerleave', () => { pointerX = null; });

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (overT > 0.5) reset();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  }
  function onKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  root.querySelector('#kid-reset').addEventListener('click', () => reset());
  bindKidLevel(root, () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: 'K2',
    name: '接水果',
    en: 'CATCH',
    tip: '拖动篮子 · <b>别接炸弹</b>',
    accent: 'amber',
    hold: 1400,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
  };
}
