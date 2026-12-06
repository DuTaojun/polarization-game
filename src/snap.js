// 猎光：光点在黑暗里亮一下，手快点掉它。点空、放过都会掉时间。
// 纯娱乐向的反应游戏，一局 40 秒上下，靠连击把时间续下去。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const W = 1000;
const H = 620;
const KEY = 'playlab.snap.v1';
const START_TIME = 40;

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

function rnd(a, b) {
  return a + Math.random() * (b - a);
}

export function mountSnap(root) {
  let best = loadBest();
  let bestAtStart = best;

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 07 · Snap</div>
        <h1>猎光</h1>
        <p>黑暗里会随机亮起光点，<b>亮得越短、点得越快，分越高</b>。点空和漏掉都要扣时间。四十秒，看你能续到多久。</p>
      </div>
      <div class="play-stat">
        <b id="snap-best">${best || '—'}</b>
        <span>最高分</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="snap-legend">
        <span><i class="dot orb"></i>光点 +时间</span>
        <span><i class="dot graze"></i>金点 ×3</span>
        <span><i class="dot blade"></i>点空 −时间</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="snap-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage snap-stage" id="snap-stage">
      <canvas id="snap-canvas" aria-label="猎光：点击亮起的光点"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>光点亮起来就点它。光点会随着时间收缩，缩到没有了就算漏掉，扣 1 秒；点空扣 0.4 秒。每命中一个都回一点时间。</p></div>
      <div class="note-cell"><b>连击在涨倍率</b><p>连续命中每 5 个倍率 +1，最高 ×5。金点只亮很短一下，但值三倍分，也回更多时间。</p></div>
      <div class="note-cell"><b>手感提示</b><p>别追着光点跑，<b>用余光看整个画面</b>。眼睛盯住中心，光点在哪一侧亮起来，手就往哪边去。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#snap-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#snap-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;

  let targets = [];
  let sparks = [];
  let rings = [];
  let floats = [];
  let dust = [];
  let timeLeft = START_TIME;
  let runTime = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let hits = 0;
  let taps = 0;
  let state = 'run';
  let overT = 0;
  let spawnT = 0.5;
  let shake = 0;
  let flashRed = 0;
  let flashGold = 0;

  function reset() {
    targets = [];
    sparks = [];
    rings = [];
    floats = [];
    dust = Array.from({ length: 90 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: rnd(0.5, 1.7),
      v: rnd(4, 18),
      a: rnd(0.06, 0.26),
    }));
    timeLeft = START_TIME;
    runTime = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    hits = 0;
    taps = 0;
    state = 'run';
    overT = 0;
    spawnT = 0.4;
    shake = 0;
    flashRed = 0;
    flashGold = 0;
    bestAtStart = best;
    spawn();
  }

  function mult() {
    return 1 + Math.min(4, Math.floor(combo / 5));
  }

  function spawn() {
    const gold = Math.random() < 0.14;
    const life = Math.max(gold ? 0.52 : 0.62, (gold ? 0.9 : 1.24) - runTime * 0.009);
    const r = gold ? rnd(22, 27) : rnd(27, 36);
    let x = 0;
    let y = 0;
    for (let i = 0; i < 24; i += 1) {
      x = rnd(110, W - 110);
      y = rnd(120, H - 92);
      if (targets.every((o) => Math.hypot(o.x - x, o.y - y) > 118)) break;
    }
    targets.push({ x, y, r, life, max: life, gold, born: t, age: 0 });
    sfx.tick(gold ? 1.6 : 1.1);
  }

  function addScore(n) {
    score += n;
    if (score > best) {
      best = score;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }
  }

  function pop(x, y, hue, count) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 70 + Math.random() * 240;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue });
    }
  }

  function hit(target) {
    const p = Math.min(1, target.age / target.max);
    const base = Math.round((28 + 72 * (1 - p)) * (target.gold ? 3 : 1));
    addScore(base * mult());
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    hits += 1;
    timeLeft = Math.min(48, timeLeft + (target.gold ? 0.95 : 0.45));
    rings.push({ x: target.x, y: target.y, r: target.r, life: 1, gold: target.gold });
    pop(target.x, target.y, target.gold ? 46 : 188, target.gold ? 22 : 12);
    floats.push({ x: target.x, y: target.y, text: `+${base * mult()}`, life: 1, gold: target.gold });
    if (target.gold) flashGold = 1;
    sfx.hit(Math.min(9, 2 + Math.floor(combo / 4)));
    if (target.gold) sfx.clear();
    targets = targets.filter((o) => o !== target);
  }

  function expire(target) {
    combo = 0;
    timeLeft -= 1;
    flashRed = 0.7;
    targets = targets.filter((o) => o !== target);
    rings.push({ x: target.x, y: target.y, r: target.r, life: 1, miss: true });
    sfx.miss();
  }

  function emptyTap(x, y) {
    combo = 0;
    timeLeft -= 0.4;
    rings.push({ x, y, r: 16, life: 1, miss: true });
    sfx.tick(0.4);
  }

  function end() {
    state = 'over';
    overT = 0;
    sfx.miss();
    sfx.grade(score > 5200 ? 'S' : score > 3200 ? 'A' : 'B');
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    if (flashRed > 0) flashRed = Math.max(0, flashRed - dt * 2.4);
    if (flashGold > 0) flashGold = Math.max(0, flashGold - dt * 2.2);

    for (const d of dust) {
      d.y -= d.v * dt;
      if (d.y < -4) { d.y = H + 4; d.x = Math.random() * W; }
    }

    if (state === 'over') {
      overT += dt;
      updateFx(dt);
      return;
    }

    runTime += dt;
    timeLeft -= dt;

    if (timeLeft <= 0) {
      timeLeft = 0;
      end();
      updateFx(dt);
      return;
    }

    spawnT -= dt;
    if (spawnT <= 0) {
      const active = targets.length;
      const cap = runTime < 8 ? 2 : runTime < 20 ? 3 : 4;
      if (active < cap) spawn();
      spawnT = Math.max(0.24, 0.66 - runTime * 0.008) * rnd(0.8, 1.2);
    }

    for (const o of targets) {
      o.age = (o.age || 0) + dt;
      if (o.age >= o.max) expire(o);
    }

    updateFx(dt);
  }

  function updateFx(dt) {
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.2, dt);
      s.vy *= Math.pow(0.2, dt);
      s.life -= dt * 1.9;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      rings[i].life -= dt * 2.4;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].life -= dt * 1.2;
      floats[i].y -= dt * 40;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0e18');
    g.addColorStop(0.55, '#060910');
    g.addColorStop(1, '#0a0810');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 很淡的瞄准网格
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 170, 230, .035)';
    for (let x = 0; x < W; x += 62) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 62) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore();

    for (const d of dust) {
      ctx.globalAlpha = d.a;
      ctx.fillStyle = '#bcdcff';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 中心的一圈弱光，给画面一个焦点
    const glow = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 420);
    glow.addColorStop(0, 'rgba(120, 190, 255, .05)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  function drawTargets() {
    for (const o of targets) {
      const p = Math.min(1, (o.age || 0) / o.max);
      const left = 1 - p;
      const r = o.r * (1 - p * 0.22);
      const hue = o.gold ? 44 : 188;

      ctx.save();
      // 外圈：剩余时间的弧
      ctx.strokeStyle = `hsla(${hue} 90% 72% / ${0.18 + left * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(o.x, o.y, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      ctx.stroke();

      // 内圈光晕
      const grad = ctx.createRadialGradient(o.x, o.y, 1, o.x, o.y, r);
      grad.addColorStop(0, `hsla(${hue} 100% 92% / ${0.9 * left + 0.1})`);
      grad.addColorStop(0.4, `hsla(${hue} 95% 70% / ${0.55 * left + 0.12})`);
      grad.addColorStop(1, `hsla(${hue} 90% 60% / 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(o.x, o.y, r, 0, Math.PI * 2);
      ctx.fill();

      // 十字准星：只画四小段，别做成十字架
      ctx.strokeStyle = `hsla(${hue} 95% 80% / ${0.25 + left * 0.45})`;
      ctx.lineWidth = 1.4;
      const arm = r + 16;
      const gap = r * 0.42;
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(o.x + Math.cos(a) * gap, o.y + Math.sin(a) * gap);
        ctx.lineTo(o.x + Math.cos(a) * arm, o.y + Math.sin(a) * arm);
        ctx.stroke();
      }

      // 刚出现的一下：一圈扩散
      const age = o.age || 0;
      if (age < 0.22) {
        const q = age / 0.22;
        ctx.globalAlpha = (1 - q) * 0.7;
        ctx.strokeStyle = `hsl(${hue} 95% 80%)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(o.x, o.y, r + q * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFx() {
    for (const r of rings) {
      const p = 1 - r.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.miss ? 'rgba(255, 92, 122, .9)' : r.gold ? 'rgba(255, 202, 110, .95)' : 'rgba(160, 235, 255, .9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r + p * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = `hsl(${s.hue} 95% 76%)`;
      ctx.fillRect(s.x - 1.6, s.y - 1.6, 3.2, 3.2);
      ctx.restore();
    }

    for (const f of floats) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.textAlign = 'center';
      ctx.fillStyle = f.gold ? '#ffd98a' : '#c8f4ff';
      ctx.font = '700 16px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y - 12);
      ctx.restore();
    }
  }

  function drawHud() {
    // 顶上的时间条
    const p = Math.max(0, Math.min(1, timeLeft / START_TIME));
    ctx.save();
    ctx.fillStyle = 'rgba(120, 190, 255, .08)';
    ctx.fillRect(0, 0, W, 4);
    const hue = timeLeft < 8 ? 350 : timeLeft < 16 ? 40 : 190;
    ctx.fillStyle = `hsl(${hue} 90% 62%)`;
    ctx.shadowColor = `hsl(${hue} 90% 62%)`;
    ctx.shadowBlur = 12;
    ctx.fillRect(0, 0, W * p, 4);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 52, 50);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '600 32px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 52, 82);

    ctx.fillStyle = `hsla(${hue} 80% 66% / .9)`;
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.fillText(`${timeLeft.toFixed(1)}s`, 52, 110);

    ctx.textAlign = 'right';
    if (combo >= 2) {
      ctx.fillStyle = 'rgba(225, 245, 255, .85)';
      ctx.font = '700 30px ui-monospace, Consolas, monospace';
      ctx.fillText(`×${mult()}`, W - 52, 82);
      ctx.fillStyle = 'rgba(150, 200, 235, .5)';
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillText(`${combo} 连`, W - 52, 104);
    }
    ctx.restore();
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.4);
    ctx.save();
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(4, 8, 14, .56)');
    g.addColorStop(0.5, 'rgba(4, 8, 14, .86)');
    g.addColorStop(1, 'rgba(4, 8, 14, .56)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const isBest = score > bestAtStart && score > 0;
    const acc = taps > 0 ? Math.round((hits / taps) * 100) : 0;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'LIGHT OUT', W / 2, H / 2 - 92);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 68px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 - 12);

    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`命中 ${hits} · 准确率 ${acc}% · 最高连击 ${maxCombo}`, W / 2, H / 2 + 24);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, H / 2 + 86);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 12 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawTargets();
    drawFx();
    drawHud();
    drawOverlay();

    if (flashGold > 0) {
      ctx.save();
      ctx.globalAlpha = flashGold * 0.18;
      ctx.fillStyle = '#ffcf7a';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (flashRed > 0) {
      ctx.save();
      ctx.globalAlpha = flashRed * 0.28;
      const g = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 540);
      g.addColorStop(0, 'rgba(255, 60, 90, 0)');
      g.addColorStop(1, 'rgba(255, 60, 90, .9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    step(dt);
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

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    taps += 1;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;

    let pick = null;
    let pickD = Infinity;
    for (const o of targets) {
      const p = Math.min(1, (o.age || 0) / o.max);
      const r = o.r * (1 - p * 0.22);
      const d = Math.hypot(o.x - x, o.y - y);
      if (d <= r + 8 && d < pickD) { pick = o; pickD = d; }
    }
    if (pick) hit(pick);
    else emptyTap(x, y);
  });

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (overT > 0.5) reset();
    }
  }
  window.addEventListener('keydown', onKey);
  root.querySelector('#snap-reset').addEventListener('click', () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(root.querySelector('#snap-stage'), {
    index: 'ROOM 07',
    name: '猎光',
    en: 'SNAP',
    tip: '光点亮起来就点 · <b>金点 ×3</b>',
    accent: 'amber',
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
