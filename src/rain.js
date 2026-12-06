// 骤雨：天上下刀。左右躲，贴着刀锋擦过去加分，被碰到掉一条命。
// 纯娱乐向的街机，一局通常不到两分钟——短、紧、立刻想再来一次。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const W = 1000;
const H = 620;
const FLOOR = H - 68;      // 玩家所在的水平线
const PLAYER_R = 13;
const MAX_SPEED = 980;     // px/s
const KEY = 'playlab.rain.v1';
const LIVES = 3;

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

export function mountRain(root) {
  let best = loadBest();

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 05 · Downpour</div>
        <h1>骤雨</h1>
        <p>天上下刀。左右躲开，<b>贴着刀锋擦过去能加分</b>，被碰到掉一条命。三条命，能撑多久？</p>
      </div>
      <div class="play-stat">
        <b id="rain-best">${best || '—'}</b>
        <span>最高分</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="rain-legend">
        <span><i class="dot graze"></i>擦身 +8</span>
        <span><i class="dot orb"></i>光点 +30</span>
        <span><i class="dot blade"></i>刀锋 −1 命</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="rain-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage rain-stage" id="rain-stage">
      <canvas id="rain-canvas" aria-label="骤雨：左右移动躲开落下的光刃"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>鼠标或手指在画面上划过，人就跟着走。也可以按 <b>← →</b>。躲开从上往下落的刀刃，别被碰到。</p></div>
      <div class="note-cell"><b>为什么要贴着躲</b><p>离刀锋很近但没被碰到，会算一次「擦身」，比吃光点还值。所以真正的玩法不是躲得远，是<b>敢贴着走</b>。</p></div>
      <div class="note-cell"><b>难度曲线</b><p>每攒 260 分速度提一档，落刀也更密。前 30 秒是热身，一分半之后基本只能靠预判。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#rain-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#rain-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;

  let player = { x: W / 2, tx: W / 2, vx: 0, inv: 0, hurt: 0 };
  let blades = [];
  let orbs = [];
  let sparks = [];
  let rings = [];
  let drizzle = [];
  let score = 0;
  let lives = LIVES;
  let bestAtStart = 0;   // 开局时的纪录：结算不能拿刚刷新的纪录去比
  let state = 'ready';   // ready | over
  let overT = 0;
  let spawnT = 0;
  let orbT = 1.2;
  let shake = 0;
  let flashRed = 0;
  let keys = { left: false, right: false };
  let dragging = false;
  let combo = 0;         // 连续擦身，断了就清零
  let comboPop = 0;
  let paused = true;     // 启动闪屏结束后才开始计时

  function level() {
    return 1 + Math.floor(score / 260);
  }

  function reset() {
    player = { x: W / 2, tx: W / 2, vx: 0, inv: 0, hurt: 0 };
    blades = [];
    orbs = [];
    sparks = [];
    rings = [];
    score = 0;
    lives = LIVES;
    bestAtStart = best;
    state = 'ready';
    overT = 0;
    spawnT = 0.12;
    orbT = 1.4;
    shake = 0;
    flashRed = 0;
    combo = 0;
    comboPop = 0;
    drizzle = Array.from({ length: 70 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      v: rnd(420, 900),
      len: rnd(8, 26),
      a: rnd(0.08, 0.3),
    }));
    updateMeta();
  }

  function updateMeta() {
    if (score > best) {
      best = score;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }
  }

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * W;
  }

  function spawnBlade() {
    const lv = level();
    const w = rnd(6, 11);
    blades.push({
      x: rnd(40, W - 40),
      y: -40,
      vy: rnd(400, 470) + lv * 30,
      len: rnd(92, 158),
      w,
      hue: lv >= 4 ? 348 : lv >= 2 ? 32 : 190,
      grazed: false,
      wob: rnd(0, Math.PI * 2),
    });
  }

  function spawnOrb() {
    orbs.push({
      x: rnd(50, W - 50),
      y: -30,
      vy: rnd(120, 170) + level() * 10,
      r: 7,
      ph: rnd(0, Math.PI * 2),
    });
  }

  function hit() {
    if (player.inv > 0) return;
    lives -= 1;
    player.inv = 1.3;
    player.hurt = 1;
    shake = 1;
    flashRed = 1;
    combo = 0;
    sfx.miss();
    if (lives <= 0) {
      state = 'over';
      overT = 0;
      if (score > best) {
        best = score;
        saveBest(best);
        celebrate();
        bestEl.textContent = best;
      }
    }
  }

  function addScore(n) {
    score += n;
    if (score > best) {
      best = score;
      bestEl.textContent = best;
    }
  }

  function step(dt) {
    if (paused) return;
    // 玩家：指针优先，键盘叠加
    let dir = 0;
    if (keys.left) dir -= 1;
    if (keys.right) dir += 1;
    if (dir !== 0) player.tx += dir * MAX_SPEED * dt;
    player.tx = Math.max(PLAYER_R + 4, Math.min(W - PLAYER_R - 4, player.tx));

    const k = 16;
    player.vx += (player.tx - player.x) * k * dt;
    player.vx *= Math.pow(0.0016, dt);
    player.x += player.vx * dt;
    if (player.x < PLAYER_R) { player.x = PLAYER_R; player.vx *= -0.2; }
    if (player.x > W - PLAYER_R) { player.x = W - PLAYER_R; player.vx *= -0.2; }

    if (player.inv > 0) player.inv -= dt;
    if (player.hurt > 0) player.hurt -= dt * 2.6;

    const lv = level();
    const rate = Math.max(0.085, 0.27 - lv * 0.03);

    if (state === 'ready') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnBlade();
        // 高等级偶尔一次落两把，制造夹缝
        if (lv >= 2 && Math.random() < 0.34) spawnBlade();
        spawnT = rate * rnd(0.78, 1.24);
      }
      orbT -= dt;
      if (orbT <= 0) {
        spawnOrb();
        orbT = rnd(1.5, 2.8);
      }
    }

    for (let i = blades.length - 1; i >= 0; i -= 1) {
      const b = blades[i];
      b.y += b.vy * dt;
      // 刀扎进地面就收走，不然会穿过那条地平线继续往下，看着像插进地里
      if (b.y > FLOOR + 34) { blades.splice(i, 1); continue; }

      // 碰撞：刀是竖直细条，用「竖直区间 + 水平半径」近似
      const overlapY = Math.abs(b.y - FLOOR) < b.len * 0.5 + PLAYER_R;
      const dx = Math.abs(b.x - player.x);
      if (overlapY && dx < b.w * 0.5 + PLAYER_R) {
        hit();
        blades.splice(i, 1);
        continue;
      }

      // 擦身：很近但没碰上，一次刀只算一次
      if (!b.grazed && overlapY && dx < b.w * 0.5 + PLAYER_R + 22) {
        b.grazed = true;
        combo += 1;
        comboPop = 1;
        addScore(8 + Math.min(12, combo));
        rings.push({ x: player.x, y: FLOOR, r: 10, life: 1 });
        sfx.tick(0.9 + Math.min(0.7, combo * 0.05));
      }
    }

    for (let i = orbs.length - 1; i >= 0; i -= 1) {
      const o = orbs[i];
      o.y += o.vy * dt;
      if (o.y > H + 30) { orbs.splice(i, 1); continue; }
      if (Math.hypot(o.x - player.x, o.y - FLOOR) < o.r + PLAYER_R + 6) {
        addScore(30);
        for (let n = 0; n < 10; n += 1) {
          const a = (n / 10) * Math.PI * 2;
          sparks.push({ x: o.x, y: o.y, vx: Math.cos(a) * rnd(60, 190), vy: Math.sin(a) * rnd(60, 190) - 40, life: 1, hue: 44 });
        }
        sfx.hit(3);
        orbs.splice(i, 1);
      }
    }

    for (const d of drizzle) {
      d.y += d.v * dt;
      if (d.y > H) { d.y = -d.len; d.x = Math.random() * W; }
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.life -= dt * 1.7;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.r += 130 * dt;
      r.life -= dt * 2.1;
      if (r.life <= 0) rings.splice(i, 1);
    }

    if (shake > 0) shake = Math.max(0, shake - dt * 2.8);
    if (flashRed > 0) flashRed = Math.max(0, flashRed - dt * 2.2);
    if (comboPop > 0) comboPop = Math.max(0, comboPop - dt * 2.4);
    if (state === 'over') overT += dt;
    updateMeta();
  }

  function drawBackground(lv) {
    const hue = 210 - Math.min(52, (lv - 1) * 9);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `hsl(${hue} 40% 8%)`);
    g.addColorStop(0.6, `hsl(${hue} 44% 5%)`);
    g.addColorStop(1, `hsl(${hue + 18} 38% 4%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 装饰性细雨
    ctx.strokeStyle = 'rgba(180, 220, 255, .5)';
    ctx.lineWidth = 1;
    for (const d of drizzle) {
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x, d.y + d.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 玩家脚下的地平光带
    const floor = ctx.createLinearGradient(0, FLOOR - 60, 0, H);
    floor.addColorStop(0, 'rgba(92, 225, 255, 0)');
    floor.addColorStop(0.55, 'rgba(92, 225, 255, .13)');
    floor.addColorStop(1, 'rgba(92, 225, 255, .03)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, FLOOR - 90, W, H - FLOOR + 90);

    ctx.strokeStyle = 'rgba(120, 210, 255, .3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR + 18);
    ctx.lineTo(W, FLOOR + 18);
    ctx.stroke();
  }

  function drawBlades() {
    for (const b of blades) {
      const top = b.y - b.len;
      const fade = b.y > FLOOR + 6 ? Math.max(0, 1 - (b.y - FLOOR - 6) / 34) : 1;
      if (fade <= 0) continue;
      ctx.save();
      ctx.globalAlpha = fade;
      const g = ctx.createLinearGradient(b.x, top, b.x, b.y + 10);
      g.addColorStop(0, `hsla(${b.hue} 90% 78% / 0)`);
      g.addColorStop(0.45, `hsla(${b.hue} 92% 70% / .75)`);
      g.addColorStop(1, `hsla(${b.hue} 96% 82% / .95)`);
      ctx.strokeStyle = g;
      ctx.lineWidth = b.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, top);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // 刀尖：往下收成一个尖，才像落下来的刀
      ctx.fillStyle = `hsla(${b.hue} 100% 90% / .95)`;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.w * 4.2);
      ctx.lineTo(b.x - b.w * 0.72, b.y - b.w * 0.7);
      ctx.lineTo(b.x + b.w * 0.72, b.y - b.w * 0.7);
      ctx.closePath();
      ctx.fill();

      if (b.grazed) {
        ctx.strokeStyle = 'rgba(46, 230, 168, .35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.w * 0.5 + 12, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.lineCap = 'butt';
  }

  function drawOrbs() {
    for (const o of orbs) {
      const p = 0.6 + 0.4 * Math.sin(t * 5 + o.ph);
      const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 3.4);
      g.addColorStop(0, `rgba(255, 245, 205, ${p})`);
      g.addColorStop(0.28, `rgba(255, 208, 110, ${0.62 * p})`);
      g.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 3.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff6dd';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // 四角星：光点得看得出"可以吃"，不然只是个黄点
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(t * 0.9 + o.ph);
      ctx.strokeStyle = `rgba(255, 224, 150, ${0.5 * p})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-o.r * 2.1, 0); ctx.lineTo(o.r * 2.1, 0);
      ctx.moveTo(0, -o.r * 2.1); ctx.lineTo(0, o.r * 2.1);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer() {
    if (player.inv > 0 && Math.floor(player.inv * 14) % 2 === 0) return;
    const hurt = Math.max(0, player.hurt);
    const hue = hurt > 0.1 ? 352 : 176;

    const halo = ctx.createRadialGradient(player.x, FLOOR, 0, player.x, FLOOR, 56);
    halo.addColorStop(0, `hsla(${hue} 92% 72% / .62)`);
    halo.addColorStop(1, `hsla(${hue} 90% 70% / 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(player.x, FLOOR, 56, 0, Math.PI * 2);
    ctx.fill();

    // 楔形
    ctx.beginPath();
    ctx.moveTo(player.x, FLOOR - 25);
    ctx.lineTo(player.x + 15, FLOOR + 14);
    ctx.lineTo(player.x - 15, FLOOR + 14);
    ctx.closePath();
    const g = ctx.createLinearGradient(player.x, FLOOR - 25, player.x, FLOOR + 14);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, `hsl(${hue} 86% 58%)`);
    ctx.fillStyle = g;
    ctx.fill();

    // 地面投影：一条扁椭圆，比"倒三角"稳
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.translate(player.x, FLOOR + 20);
    ctx.scale(1, 0.3);
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hue} 90% 62%)`;
    ctx.fill();
    ctx.restore();
  }

  function drawHud() {
    ctx.save();
    // 不铺底色（那块矩形会有硬边，压在画面上像块补丁），改用文字阴影把字托出来
    ctx.shadowColor = 'rgba(2, 5, 10, .95)';
    ctx.shadowBlur = 14;

    ctx.font = '600 13px Consolas, ui-monospace, monospace';
    ctx.fillStyle = 'rgba(160, 190, 220, .68)';
    ctx.fillText('SCORE', 26, 38);

    ctx.font = '700 40px Consolas, ui-monospace, monospace';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(String(score), 26, 80);

    // 命
    for (let i = 0; i < LIVES; i += 1) {
      const on = i < lives;
      ctx.beginPath();
      ctx.arc(W - 34 - i * 24, 40, 6, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#ff6b8a' : 'rgba(255, 107, 138, .18)';
      ctx.fill();
      if (on) {
        ctx.shadowColor = 'rgba(255, 107, 138, .9)';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowColor = 'rgba(2, 5, 10, .95)';
        ctx.shadowBlur = 14;
      }
    }

    ctx.font = '600 12px Consolas, ui-monospace, monospace';
    ctx.fillStyle = 'rgba(160, 190, 220, .55)';
    ctx.fillText(`LEVEL ${level()}`, 26, 102);

    // 连击擦身
    if (combo > 1 && comboPop > 0) {
      ctx.globalAlpha = comboPop;
      ctx.font = '700 15px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(46, 230, 168, .9)';
      ctx.fillText(`擦身 ×${combo}`, 26, 108);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4, 8, 14, .8)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(score > bestAtStart && score > 0 ? 'NEW BEST' : 'WIPED OUT', W / 2, H / 2 - 66);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 66px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 + 12);

    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`最高 ${Math.max(bestAtStart, best)}`, W / 2, H / 2 + 40);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, H / 2 + 100);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 16 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 16 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground(level());

    for (const r of rings) {
      ctx.globalAlpha = Math.max(0, r.life) * 0.6;
      ctx.strokeStyle = '#2ee6a8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    drawOrbs();
    drawBlades();

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = `hsl(${s.hue} 90% 66%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (state === 'ready') drawPlayer();
    drawHud();

    if (flashRed > 0) {
      ctx.fillStyle = `rgba(255, 60, 90, ${flashRed * 0.16})`;
      ctx.fillRect(0, 0, W, H);
    }

    drawOverlay();
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    t += dt;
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

  function onPointer(e) {
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    player.tx = toWorld(e);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
    if (e.key === 'r' || e.key === 'R') reset();
    if (e.code === 'Space' && state === 'over' && overT > 0.5) { e.preventDefault(); reset(); }
  }

  function onKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    onPointer(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) onPointer(e);
  });
  const stopDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('pointerleave', stopDrag);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  root.querySelector('#rain-reset').addEventListener('click', () => {
    reset();
    player.inv = 0.6;
  });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(root.querySelector('#rain-stage'), {
    index: 'ROOM 05',
    name: '骤雨',
    en: 'DOWNPOUR',
    tip: '左右移动 · <b>贴着刀锋擦过去</b>才加分',
    accent: 'red',
    hold: 1500,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
