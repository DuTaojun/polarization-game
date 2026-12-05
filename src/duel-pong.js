// D2 对决乒乓：一块场地，两块挡板。A 用 W / S，B 用 ↑ / ↓，谁先到 7 分谁赢。
// 手机上两个人各按自己那一半拖动也行——一边一根手指，正好。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { duoHead, duoBar, duoNames, recordDuo, showDuelOver, DUO_COLORS } from './duo-kit.js';
import { rrect } from './kid-kit.js';

const W = 960;
const H = 560;
const MARGIN = 26;
const PADDLE_W = 14;
const PADDLE_H = 104;
const BALL_R = 9;
const WIN_SCORE = 7;

export function mountDuelPong(root) {
  const names = duoNames();
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let scale = 1;

  let state = 'serve';
  let pauseT = 0;
  let scoreA = 0;
  let scoreB = 0;
  let winner = null;
  let shake = 0;
  let flashSide = null;
  let flash = 0;
  let sparks = [];
  let trail = [];
  let serveDir = 1;

  const paddles = {
    a: { y: H / 2, target: H / 2, vy: 0 },
    b: { y: H / 2, target: H / 2, vy: 0 },
  };
  const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, speed: 430 };
  const held = new Map();

  root.innerHTML = `
    ${duoHead({
      index: 'D2',
      name: '对决乒乓',
      en: 'DUEL PONG',
      desc: '最老的双人游戏，也是最不需要解释的一个：球在中间，<b>谁漏掉谁丢分，先到 7 分赢</b>。每挡一次，球就快一点。',
      aKeys: 'W / S',
      bKeys: '↑ / ↓',
    })}
    ${duoBar({
      legend: '<span><i class="dot orb"></i>先到 7 分</span><span><i class="dot perfect"></i>每挡一次更快</span><span><i class="dot life"></i>手机：各拖半场</span>',
      extra: '<button type="button" class="ghost" id="duo-names">改名字</button>',
    })}

    <div class="stage play-stage duel-stage" id="duel-pong-stage">
      <canvas id="duel-pong-canvas" aria-label="对决乒乓：A 用 W/S，B 用方向键上下"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么打</b><p>挡板只能上下走。球碰到挡板会被弹回去，撞到上下边界也反弹。没接住就丢一分，先到 7 分赢。</p></div>
      <div class="note-cell"><b>越打越快</b><p>每被挡回一次，球速加一点。开局可以慢慢找手感，五分之后就真的要靠反应了。</p></div>
      <div class="note-cell"><b>手机上玩</b><p>左半边屏幕归 A，右半边归 B。两个人各用一根手指按住自己那半上下拖，不用抢同一块屏。</p></div>
    </div>
  `;

  const stage = root.querySelector('#duel-pong-stage');
  const canvas = root.querySelector('#duel-pong-canvas');
  const ctx = canvas.getContext('2d');

  function reset() {
    scoreA = 0;
    scoreB = 0;
    winner = null;
    state = 'serve';
    pauseT = 0.7;
    serveDir = Math.random() < 0.5 ? 1 : -1;
    ball.x = W / 2;
    ball.y = H / 2;
    ball.speed = 430;
    ball.vx = 0;
    ball.vy = 0;
    paddles.a.y = H / 2;
    paddles.b.y = H / 2;
    paddles.a.target = H / 2;
    paddles.b.target = H / 2;
    trail = [];
    sparks = [];
    stage.querySelector('.duel-over')?.remove();
  }

  function serve() {
    const angle = (Math.random() * 0.5 - 0.25) * Math.PI;
    ball.vx = Math.cos(angle) * ball.speed * serveDir;
    ball.vy = Math.sin(angle) * ball.speed;
    state = 'play';
    sfx.tick(1.3);
  }

  function point(who) {
    if (who === 'a') scoreA += 1; else scoreB += 1;
    flashSide = who === 'a' ? 'b' : 'a';
    flash = 1;
    shake = 0.6;
    sfx.nope();
    if (scoreA >= WIN_SCORE || scoreB >= WIN_SCORE) {
      winner = scoreA >= WIN_SCORE ? 'a' : 'b';
      state = 'over';
      recordDuo('duel-pong', winner);
      sfx.grade('A');
      setTimeout(() => {
        if (state !== 'over') return;
        showDuelOver(stage, {
          winner,
          nameA: names.a,
          nameB: names.b,
          scoreA: String(scoreA),
          scoreB: String(scoreB),
          labelA: 'A',
          labelB: 'B',
          note: `打了 ${scoreA + scoreB} 个球，最后一个落在${winner === 'a' ? names.b : names.a}那半边。`,
          onAgain: () => reset(),
        });
      }, 600);
      return;
    }
    state = 'serve';
    pauseT = 0.8;
    ball.x = W / 2;
    ball.y = H / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.speed = 430;
    serveDir = who === 'a' ? -1 : 1;
    trail = [];
  }

  function hitPaddle(p) {
    const offset = (ball.y - p.y) / (PADDLE_H / 2);
    const angle = Math.max(-0.62, Math.min(0.62, offset * 0.6));
    ball.speed = Math.min(980, ball.speed * 1.045);
    const dir = ball.vx > 0 ? -1 : 1;
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;
    ball.x += dir * 3;
    sfx.pop(1 + (ball.speed - 430) / 700);
    for (let i = 0; i < 6; i += 1) {
      sparks.push({
        x: ball.x, y: ball.y,
        vx: -dir * (60 + Math.random() * 120), vy: (Math.random() - 0.5) * 220,
        life: 1, color: dir > 0 ? DUO_COLORS.a : DUO_COLORS.b,
      });
    }
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    if (shake > 0) shake = Math.max(0, shake - dt * 2.4);
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 1.9;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // 挡板追目标点，速度有限，手感比直接赋值更像"挡板"而不是光标
    ['a', 'b'].forEach((who) => {
      const p = paddles[who];
      const diff = p.target - p.y;
      const max = 780 * dt;
      p.y += Math.max(-max, Math.min(max, diff));
      p.y = Math.max(MARGIN + PADDLE_H / 2, Math.min(H - MARGIN - PADDLE_H / 2, p.y));
    });

    if (state === 'serve') {
      pauseT -= dt;
      if (pauseT <= 0) serve();
      return;
    }
    if (state === 'over') return;

    trail.push({ x: ball.x, y: ball.y, life: 1 });
    if (trail.length > 22) trail.shift();
    for (const p of trail) p.life -= dt * 1.8;

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y < MARGIN + BALL_R) {
      ball.y = MARGIN + BALL_R;
      ball.vy = Math.abs(ball.vy);
      sfx.tick(0.8);
    } else if (ball.y > H - MARGIN - BALL_R) {
      ball.y = H - MARGIN - BALL_R;
      ball.vy = -Math.abs(ball.vy);
      sfx.tick(0.8);
    }

    const leftX = 40 + PADDLE_W / 2;
    const rightX = W - 40 - PADDLE_W / 2;
    // 用"这一帧从哪跨到哪"判定，而不是只看当前位置：
    // 球速最高时一帧能走四十多像素，只看当前位置会直接穿过挡板。
    const prevX = ball.x - ball.vx * dt;
    const crossedLeft = ball.vx < 0 && prevX - BALL_R >= leftX && ball.x - BALL_R <= leftX;
    const crossedRight = ball.vx > 0 && prevX + BALL_R <= rightX && ball.x + BALL_R >= rightX;

    if (crossedLeft && Math.abs(ball.y - paddles.a.y) < PADDLE_H / 2 + BALL_R) {
      ball.x = leftX + BALL_R;
      hitPaddle(paddles.a);
    }
    if (crossedRight && Math.abs(ball.y - paddles.b.y) < PADDLE_H / 2 + BALL_R) {
      ball.x = rightX - BALL_R;
      hitPaddle(paddles.b);
    }

    if (ball.x < -20) point('b');
    else if (ball.x > W + 20) point('a');
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#061019');
    g.addColorStop(0.5, '#050a12');
    g.addColorStop(1, '#0a0714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const aGlow = ctx.createRadialGradient(60, H / 2, 10, 60, H / 2, 340);
    aGlow.addColorStop(0, 'rgba(92, 225, 255, .1)');
    aGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = aGlow;
    ctx.fillRect(0, 0, W / 2, H);

    const bGlow = ctx.createRadialGradient(W - 60, H / 2, 10, W - 60, H / 2, 340);
    bGlow.addColorStop(0, 'rgba(255, 122, 162, .1)');
    bGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bGlow;
    ctx.fillRect(W / 2, 0, W / 2, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(140, 190, 230, .16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.beginPath();
    ctx.moveTo(W / 2, MARGIN);
    ctx.lineTo(W / 2, H - MARGIN);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(140, 190, 230, .18)';
    ctx.lineWidth = 2;
    rrect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN * 2, 14);
    ctx.stroke();
    ctx.restore();

    // 底线：让"出界"这件事看得见
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 190, 230, .08)';
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.moveTo(40, MARGIN);
    ctx.lineTo(40, H - MARGIN);
    ctx.moveTo(W - 40, MARGIN);
    ctx.lineTo(W - 40, H - MARGIN);
    ctx.stroke();
    ctx.restore();
  }

  function drawScores() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 64px ui-monospace, Consolas, monospace';
    ctx.fillStyle = `rgba(92, 225, 255, ${0.18 + (state === 'over' && winner === 'a' ? 0.5 : 0)})`;
    ctx.fillText(String(scoreA), W / 2 - 120, 92);
    ctx.fillStyle = `rgba(255, 122, 162, ${0.18 + (state === 'over' && winner === 'b' ? 0.5 : 0)})`;
    ctx.fillText(String(scoreB), W / 2 + 120, 92);

    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(150, 180, 210, .5)';
    ctx.fillText(names.a, W / 2 - 120, 116);
    ctx.fillText(names.b, W / 2 + 120, 116);
    ctx.fillStyle = 'rgba(150, 180, 210, .32)';
    ctx.fillText('先到 7 分', W / 2, 116);
    ctx.restore();
  }

  function drawPaddles() {
    const glow = (who, color) => {
      const p = paddles[who];
      const x = who === 'a' ? 40 : W - 40;
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
      ctx.fillStyle = color;
      rrect(ctx, x - PADDLE_W / 2, p.y - PADDLE_H / 2, PADDLE_W, PADDLE_H, 7);
      ctx.fill();
      ctx.restore();

      // 挡板上的刻度，让上下移动有速度感
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, .35)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x - 3, p.y + i * 18);
        ctx.lineTo(x + 3, p.y + i * 18);
        ctx.stroke();
      }
      ctx.restore();
    };
    glow('a', DUO_COLORS.a);
    glow('b', DUO_COLORS.b);
  }

  function drawBall() {
    for (let i = 0; i < trail.length; i += 1) {
      const p = trail[i];
      const k = i / trail.length;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life) * k * 0.5;
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, BALL_R * (0.3 + k * 0.7), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = 'rgba(230, 250, 255, .95)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#f4feff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      ctx.restore();
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawScores();
    drawPaddles();
    drawBall();

    if (flash > 0 && flashSide) {
      ctx.save();
      const side = flashSide === 'a' ? 0 : W / 2;
      const grad = ctx.createLinearGradient(side, 0, side + W / 2, 0);
      const color = flashSide === 'a' ? 'rgba(92, 225, 255,' : 'rgba(255, 122, 162,';
      grad.addColorStop(flashSide === 'a' ? 0 : 1, `${color} ${flash * 0.3})`);
      grad.addColorStop(flashSide === 'a' ? 1 : 0, `${color} 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(side, 0, W / 2, H);
      ctx.restore();
    }

    if (state === 'serve' && pauseT > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(200, 230, 250, .5)';
      ctx.font = '600 14px ui-monospace, Consolas, monospace';
      ctx.fillText('准备…', W / 2, H / 2 + 54);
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
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    const step = 64;
    if (e.code === 'KeyW') { e.preventDefault(); paddles.a.target -= step; }
    if (e.code === 'KeyS') { e.preventDefault(); paddles.a.target += step; }
    if (e.code === 'ArrowUp') { e.preventDefault(); paddles.b.target -= step; }
    if (e.code === 'ArrowDown') { e.preventDefault(); paddles.b.target += step; }
  }

  function pointerWho(e) {
    const rect = canvas.getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? 'a' : 'b';
  }

  function moveTo(who, clientY) {
    const rect = canvas.getBoundingClientRect();
    const y = ((clientY - rect.top) / rect.height) * H;
    paddles[who].target = y;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const who = pointerWho(e);
    held.set(e.pointerId, who);
    canvas.setPointerCapture?.(e.pointerId);
    moveTo(who, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    const who = held.get(e.pointerId);
    if (!who) return;
    e.preventDefault();
    moveTo(who, e.clientY);
  });
  const release = (e) => held.delete(e.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.addEventListener('keydown', onKey);
  root.querySelector('#duo-reset').addEventListener('click', () => reset());
  root.querySelector('#duo-names')?.addEventListener('click', () => { location.hash = '#duo'; });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: '双人区 · D2',
    name: '对决乒乓',
    en: 'DUEL PONG',
    tip: 'A 用 W / S · B 用 ↑ / ↓',
    accent: 'red',
    hold: 1500,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    stage.querySelector('.duel-over')?.remove();
  };
}
