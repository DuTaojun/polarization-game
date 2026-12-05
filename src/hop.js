// 跳一跳：一个键，跳过所有尖刺。按住跳得更高，松手就落下来。
// 轻松档撞到只是踉跄一下、不会结束；挑战档撞到就结束。
import { sfx } from './audio.js';
import { setMascotMood } from './mascot.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, clamp, getKidLevel, kidBar, kidHead, kidNotes,
  makeFit, rnd, rrect, saveKidBest, readKidBest,
} from './kid-kit.js';

const W = 1000;
const H = 520;
const GROUND = 432;
const GRAVITY = 2650;
const JUMP = -840;
const HOLD = 1650;

const CFG = {
  easy: { speed: 380, max: 560, accel: 8, gap: [350, 570], height: [34, 54], hitEnds: false },
  hard: { speed: 470, max: 820, accel: 21, gap: [300, 470], height: [44, 70], hitEnds: true },
};

export function mountHop(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('hop');

  root.innerHTML = `
    ${kidHead({
      index: 'K3',
      name: '跳一跳',
      en: 'HOP',
      desc: '<b>按住跳得更高，松手就落下来</b>。尖刺一丛一丛地过来，跑得越远分越高。',
      record: best0 || '',
      recordLabel: '最远距离',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot hop"></i>按住 跳更高</span>
        <span class="kid-chip"><i class="dot blade"></i>尖刺 要跳过</span>
        <span class="kid-chip"><i class="dot graze"></i>越跑越快</span>`,
    })}
    <div class="stage play-stage hop-stage" id="hop-stage">
      <canvas id="hop-canvas" aria-label="跳一跳：按住跳跃，跳过尖刺"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '按住空格、方向键上，或者直接按住画面，小人就会起跳；按住不放会跳得更高。'],
      ['什么时候跳', '尖刺进入画面右三分之一时起跳最稳。跑得越快，越要提前一点。'],
      ['撞到会怎样', '轻松档只会踉跄一下、减速一下，绝不会结束；挑战档撞到就结束，距离会被记下来。'],
    ])}
  `;

  const canvas = root.querySelector('#hop-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#hop-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let paused = true;
  let state = 'run';
  let overT = 0;
  let t = 0;
  let dist = 0;
  let speed = 380;
  let best = best0;
  let bestAtStart = best0;
  let hold = false;
  let shake = 0;
  let flash = 0;
  let invuln = 0;
  let tumble = 0;
  let runPhase = 0;
  let lastMilestone = 0;

  const player = { x: 196, y: GROUND, vy: 0, w: 44, h: 56, grounded: true, rot: 0 };
  let obstacles = [];
  let spawnGap = 560;
  let dust = [];
  let stars = [];
  let trail = [];

  function reset() {
    const c = cfg();
    speed = c.speed;
    dist = 0;
    state = 'run';
    overT = 0;
    hold = false;
    shake = 0;
    flash = 0;
    invuln = 0;
    tumble = 0;
    runPhase = 0;
    lastMilestone = 0;
    player.y = GROUND;
    player.vy = 0;
    player.grounded = true;
    player.rot = 0;
    obstacles = [];
    spawnGap = 620;
    dust = [];
    trail = [];
    stars = Array.from({ length: 60 }, () => ({
      x: Math.random() * W,
      y: rnd(20, 300),
      r: rnd(0.7, 1.8),
      a: rnd(0.15, 0.6),
    }));
    bestAtStart = readKidBest('hop');
    best = bestAtStart;
    bestEl.textContent = best ? `${best} m` : '—';
  }

  function jump() {
    if (state !== 'run' || !player.grounded) return;
    player.vy = JUMP;
    player.grounded = false;
    sfx.pop(1.35);
  }

  function crash() {
    const c = cfg();
    if (invuln > 0) return;
    if (c.hitEnds) {
      state = 'over';
      overT = 0;
      best = saveKidBest('hop', Math.floor(dist));
      bestEl.textContent = best ? `${best} m` : '—';
      sfx.miss();
      sfx.grade(dist > 700 ? 'S' : dist > 420 ? 'A' : 'B');
      setMascotMood(root, dist > 120 ? 'happy' : 'sad', 2000);
      return;
    }
    // 轻松档：翻滚一下、减速，继续跑
    invuln = 1.6;
    tumble = 1;
    player.vy = -430;
    player.grounded = false;
    speed = Math.max(c.speed * 0.7, speed * 0.55);
    shake = 1;
    flash = 0.9;
    sfx.miss();
  }

  function spawnObstacle() {
    const c = cfg();
    const n = Math.random() < 0.22 ? 2 : 1;
    let x = W + 40;
    for (let i = 0; i < n; i += 1) {
      const h = rnd(c.height[0], c.height[1]);
      const w = rnd(30, 52);
      obstacles.push({ x, w, h, seed: Math.random() * 10 });
      x += w + rnd(26, 44);
    }
    spawnGap = rnd(c.gap[0], c.gap[1]) + (n - 1) * 60;
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    if (invuln > 0) invuln = Math.max(0, invuln - dt);
    if (tumble > 0) tumble = Math.max(0, tumble - dt * 1.6);

    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const d = dust[i];
      d.x -= speed * 0.6 * dt;
      d.life -= dt * 1.4;
      if (d.life <= 0) dust.splice(i, 1);
    }
    for (let i = trail.length - 1; i >= 0; i -= 1) {
      trail[i].life -= dt * 2.2;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }

    if (state === 'over') {
      overT += dt;
      return;
    }

    const c = cfg();
    speed = Math.min(c.max, speed + c.accel * dt);
    dist += speed * dt * 0.1;
    const milestone = Math.floor(dist / 100);
    if (milestone > lastMilestone) {
      lastMilestone = milestone;
      sfx.tick(1.15);
    }
    runPhase += dt * (speed / 110);

    // 按住时获得一点持续上推，手感比固定跳跃高一个档次
    if (hold && player.vy < 0) player.vy -= HOLD * dt;
    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y >= GROUND) {
      if (!player.grounded) {
        for (let i = 0; i < 6; i += 1) {
          dust.push({ x: player.x + rnd(-12, 12), y: GROUND - rnd(0, 4), v: rnd(20, 70), life: 1, r: rnd(1.5, 3) });
        }
        sfx.tick(0.7);
      }
      player.y = GROUND;
      player.vy = 0;
      player.grounded = true;
    }
    if (!player.grounded) {
      trail.push({ x: player.x - 6, y: player.y - 28, life: 1, r: rnd(2, 5) });
    }
    player.rot = player.grounded ? 0 : clamp(player.vy / 1400, -0.4, 0.5) + tumble * 0.6;

    // 地面扬尘
    if (player.grounded && Math.random() < dt * 18) {
      dust.push({ x: player.x - 14, y: GROUND - 2, v: rnd(15, 55), life: 1, r: rnd(1, 2.4) });
    }

    spawnGap -= speed * dt;
    if (spawnGap <= 0) spawnObstacle();

    const px = player.x - player.w / 2 + 5;
    const pw = player.w - 10;
    const py = player.y - player.h + 6;
    const ph = player.h - 6;
    for (const o of obstacles) {
      o.x -= speed * dt;
      if (o.hit) continue;
      if (px + pw > o.x && px < o.x + o.w && py + ph > GROUND - o.h) {
        o.hit = true;
        crash();
      }
    }
    obstacles = obstacles.filter((o) => o.x + o.w > -60);
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1226');
    g.addColorStop(0.5, '#152238');
    g.addColorStop(0.78, '#2b2b3f');
    g.addColorStop(1, '#131722');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      const tw = 0.6 + 0.4 * Math.sin(t * 1.8 + s.x);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#d8e8ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 月亮压低一点，别和右上角的 BEST 撞在一起
    ctx.fillStyle = 'rgba(200, 230, 255, .9)';
    ctx.beginPath();
    ctx.arc(724, 208, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200, 230, 255, .07)';
    ctx.beginPath();
    ctx.arc(724, 208, 82, 0, Math.PI * 2);
    ctx.fill();

    // 两层远山，越远动得越慢
    const layers = [
      { f: 0.12, color: 'rgba(24, 34, 54, .85)', base: 60, amp: 28, step: 0.0035 },
      { f: 0.3, color: 'rgba(16, 24, 40, .95)', base: 30, amp: 20, step: 0.006 },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      const off = (dist * 10 * l.f) % 200;
      for (let x = -200; x <= W + 200; x += 40) {
        const y = GROUND - l.base - Math.sin((x + off) * l.step) * l.amp - Math.cos((x + off) * l.step * 2.3) * l.amp * 0.5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, GROUND);
      ctx.closePath();
      ctx.fill();
    }

    // 地面
    const ground = ctx.createLinearGradient(0, GROUND, 0, H);
    ground.addColorStop(0, '#182436');
    ground.addColorStop(1, '#0a0e18');
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.strokeStyle = 'rgba(92, 225, 255, .55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    ctx.lineTo(W, GROUND);
    ctx.stroke();

    // 地面刻度：速度越快刷得越快
    ctx.strokeStyle = 'rgba(92, 225, 255, .16)';
    ctx.lineWidth = 1.4;
    const off = (dist * 10) % 80;
    for (let x = -off; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND + 12);
      ctx.lineTo(x + 26, GROUND + 12);
      ctx.stroke();
    }
  }

  function drawObstacle(o) {
    const baseY = GROUND;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, .55)';
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, baseY + 3, o.w * 0.7, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(o.x, baseY - o.h, o.x + o.w, baseY);
    g.addColorStop(0, '#ff8aa2');
    g.addColorStop(0.5, '#ff5c7a');
    g.addColorStop(1, '#96254a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(o.x, baseY);
    ctx.lineTo(o.x + o.w * 0.16, baseY - o.h * (0.62 + Math.sin(o.seed) * 0.12));
    ctx.lineTo(o.x + o.w * 0.4, baseY - o.h);
    ctx.lineTo(o.x + o.w * 0.62, baseY - o.h * 0.78);
    ctx.lineTo(o.x + o.w * 0.82, baseY - o.h * 0.9);
    ctx.lineTo(o.x + o.w, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 180, 195, .55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(o.x + o.w * 0.4, baseY - o.h);
    ctx.lineTo(o.x + o.w * 0.44, baseY - o.h * 0.3);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 120, 150, .18)';
    ctx.beginPath();
    ctx.arc(o.x + o.w / 2, baseY - o.h * 0.5, o.h * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer() {
    const x = player.x;
    const y = player.y;
    const h = player.h;
    const w = player.w;
    const blink = invuln > 0 && Math.floor(invuln * 12) % 2 === 0;

    // 影子
    ctx.fillStyle = `rgba(0, 0, 0, ${0.28 * clamp(1 - (GROUND - y) / 260, 0.1, 1)})`;
    ctx.beginPath();
    ctx.ellipse(x, GROUND + 3, w * 0.55, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y - h / 2);
    ctx.rotate(player.rot);

    if (!blink) {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, '#7df3c4');
      g.addColorStop(1, '#17a97a');
      ctx.fillStyle = g;
      rrect(ctx, -w / 2, -h / 2, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 255, 235, .55)';
      ctx.lineWidth = 1.6;
      rrect(ctx, -w / 2, -h / 2, w, h, 14);
      ctx.stroke();

      // 眼睛
      const ey = -h / 2 + 20 + (player.grounded ? Math.sin(runPhase * 2) * 1.2 : 0);
      ctx.fillStyle = '#04241b';
      ctx.beginPath();
      ctx.ellipse(-8, ey, 4, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(9, ey, 4, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      ctx.arc(-9, ey - 1.6, 1.4, 0, Math.PI * 2);
      ctx.arc(8, ey - 1.6, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // 嘴
      ctx.strokeStyle = '#04241b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, ey + 11, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // 腿
      ctx.strokeStyle = '#0d6b52';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      const swing = player.grounded ? Math.sin(runPhase * 2) * 5 : 0;
      ctx.beginPath();
      ctx.moveTo(-8, h / 2 - 2);
      ctx.lineTo(-9 + swing, h / 2 + 6);
      ctx.moveTo(8, h / 2 - 2);
      ctx.lineTo(9 - swing, h / 2 + 6);
      ctx.stroke();
    }
    ctx.restore();

    // 跳跃拖尾
    for (const tr of trail) {
      ctx.globalAlpha = Math.max(0, tr.life) * 0.35;
      ctx.fillStyle = '#4ee0b0';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * tr.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawDust() {
    for (const d of dust) {
      ctx.globalAlpha = Math.max(0, d.life) * 0.6;
      ctx.fillStyle = '#8fb6d8';
      ctx.beginPath();
      ctx.arc(d.x, d.y - d.v * (1 - d.life) * 0.2, d.r * d.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 190, 230, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('DISTANCE', 42, 44);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 38px ui-monospace, Consolas, monospace';
    ctx.fillText(`${Math.floor(dist)} m`, 42, 82);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 190, 230, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('BEST', W - 42, 44);
    ctx.fillStyle = 'rgba(230, 245, 255, .85)';
    ctx.font = '700 20px ui-monospace, Consolas, monospace';
    ctx.fillText(best ? `${best} m` : '—', W - 42, 70);

    if (!cfg().hitEnds) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(78, 224, 176, .42)';
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillText('轻松档 · 不会结束', 42, H - 22);
    }
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(6, 10, 18, .86)';
    ctx.fillRect(0, 0, W, H);

    const isBest = Math.floor(dist) > bestAtStart && dist > 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(150, 190, 230, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'STUMBLED', W / 2, H / 2 - 92);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 72px ui-monospace, Consolas, monospace';
    ctx.fillText(`${Math.floor(dist)} m`, W / 2, H / 2 - 8);

    ctx.fillStyle = 'rgba(150, 190, 230, .6)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`最远 ${best} m · 最快 ${Math.round(speed)} px/s`, W / 2, H / 2 + 32);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.fillStyle = `rgba(78, 224, 176, ${0.55 + pulse * 0.4})`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再跑一次', W / 2, H / 2 + 92);
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    ctx.translate(sx, sy);

    drawSky();
    for (const o of obstacles) drawObstacle(o);
    drawDust();
    drawPlayer();
    drawHud();
    drawOverlay();

    if (flash > 0) {
      ctx.globalAlpha = flash * 0.15;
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

  function press() {
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    hold = true;
    jump();
  }
  function release() {
    hold = false;
    if (player.vy < -220) player.vy *= 0.82;
  }

  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', release);

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) press();
    }
  }
  function onKeyUp(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') release();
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
    index: 'K3',
    name: '跳一跳',
    en: 'HOP',
    tip: '按住跳更高 · <b>跳过尖刺</b>',
    accent: 'teal',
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
