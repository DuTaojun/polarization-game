// 叠塔：一块一块往上叠。点一下就落，偏一点就少一块，全偏就没了。
// 纯娱乐向：没有物理解算，也没有关卡，只有一条越收越窄的塔和一个"再来一次"。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const W = 560;
const H = 500;
const BASE_HW = 132;      // 首块半宽
const LEVEL_H = 56;       // 每层在屏幕上的垂直位移
const PLATE_D = 56;       // 板厚：必须等于层距，否则块与块之间会悬空
const TOWER_TOP = 352;    // 塔顶在屏幕上的基准 y
const AMP = 200;          // 移动块左右摆动的幅度
const DROP_T = 0.1;       // 落下的时长
const PERFECT = 7;        // 判定为"完美"的像素容差
const KEY = 'playlab.stack.v1';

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

// 一块方块的顶面菱形：中心 (x, y)，半宽 hw。用 4:1 的扁菱形：
// 菱形越扁，两层之间那一截"人字纹"越窄，完美叠加时塔才像一根整柱
function platePath(x, y, hw) {
  const hh = hw / 4;
  return [[x - hw, y], [x, y - hh], [x + hw, y], [x, y + hh]];
}

function tracePoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function mountStack(root) {
  let best = loadBest();
  let bestAtStart = best;

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 04 · Stack</div>
        <h1>叠塔</h1>
        <p>一块一块往上叠。点一下，方块落下；<b>对齐得越准，塔就越细</b>。没有关卡，只有你能叠多高。</p>
      </div>
      <div class="play-stat">
        <b id="stack-best">${best || '—'}</b>
        <span>最高层</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="stack-legend">
        <span><i class="dot perfect"></i>正中就是完美</span>
        <span><i class="dot narrow"></i>偏了会削掉一块</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="stack-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage stack-stage" id="stack-stage">
      <canvas id="stack-canvas" aria-label="叠塔：点击让方块落下"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>方块在顶部左右滑，<b>点一下（或按空格）</b>它就落下。落点与下面那块的重叠部分留下来，多出来的被切掉、掉下去。</p></div>
      <div class="note-cell"><b>为什么会上瘾</b><p>宽度只会变窄，不会变宽。所以前面每一次偷懒，都会在后面变成一座更细的塔——你是在跟自己的手抖算总账。</p></div>
      <div class="note-cell"><b>小技巧</b><p>别盯着方块，盯着<b>它下面那条边</b>和塔顶那条线的距离。速度会越来越快，实在跟不上就等它回到中间再按。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#stack-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#stack-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;

  let blocks = [];        // 已落定的塔，index 0 是底座
  let pieces = [];        // 被切掉、正在往下掉的碎片
  let moving = null;      // 正在滑动的方块 { x, hw, worldY, hue }
  let phase = 0;          // 滑动的相位
  let state = 'ready';    // ready | fall | over
  let fallT = 0;
  let camY = 0;
  let combo = 0;
  let flash = 0;          // 完美时的白闪
  let shake = 0;
  let floats = [];        // 飘字
  let overT = 0;
  let paused = true;      // 启动闪屏结束后才开始计时

  function levelHue(n) {
    return (168 + n * 4.4) % 360;
  }

  function baseY(n) {
    return TOWER_TOP - n * LEVEL_H;
  }

  function reset() {
    bestAtStart = best;
    blocks = [{ x: W / 2, hw: BASE_HW, worldY: baseY(0), hue: levelHue(0) }];
    pieces = [];
    floats = [];
    camY = 0;
    phase = 0;
    combo = 0;
    flash = 0;
    shake = 0;
    overT = 0;
    state = 'ready';
    fallT = 0;
    spawn();
  }

  function speed() {
    // 层数越高越快，但有上限，不让人完全没法玩
    return 1.35 + Math.min(2.1, blocks.length * 0.052);
  }

  // 摆动中心跟着塔身走，保证移动路径一定盖得住下面那块
  function swing() {
    const prev = blocks[blocks.length - 1];
    return {
      center: W / 2 + (prev.x - W / 2) * 0.55,
      amp: Math.min(AMP, W / 2 - 40),
    };
  }

  function currentX() {
    const { center, amp } = swing();
    return center + Math.sin(phase) * amp;
  }

  function spawn() {
    const n = blocks.length;
    const { center, amp } = swing();
    // 每块都从最左边出发：节奏可预期，玩家能数着拍子按
    phase = -Math.PI / 2;
    moving = { x: center - amp, hw: blocks[n - 1].hw, worldY: baseY(n), hue: levelHue(n) };
    state = 'ready';
  }

  function level() {
    return blocks.length - 1;
  }

  function drop() {
    if (state !== 'ready' || !moving) return;
    state = 'fall';
    fallT = 0;
    moving.x = currentX();
  }

  function resolve() {
    const prev = blocks[blocks.length - 1];
    const cur = moving;
    const dx = cur.x - prev.x;
    const gap = Math.abs(dx);
    const overlap = (cur.hw + prev.hw) - gap;

    if (overlap <= 4) {
      // 完全没接上：整块掉下去，塔就这么高
      pieces.push({
        x: cur.x, hw: cur.hw, y: cur.worldY, hue: cur.hue,
        vx: Math.sign(dx || 1) * 90, vy: -40, rot: 0, spin: Math.sign(dx || 1) * 2.4,
        alpha: 1, depth: PLATE_D,
      });
      moving = null;
      gameOver();
      return;
    }

    const left = Math.max(cur.x - cur.hw, prev.x - prev.hw);
    const right = Math.min(cur.x + cur.hw, prev.x + prev.hw);
    const nx = (left + right) / 2;
    const nhw = (right - left) / 2;
    const perfect = gap <= PERFECT;

    // 被切掉的那一段：飞出去
    if (!perfect) {
      const cutOnRight = cur.x > prev.x;
      const cutW = cur.hw - nhw;
      const cutX = cutOnRight ? right + cutW / 2 : left - cutW / 2;
      pieces.push({
        x: cutX, hw: cutW / 2, y: cur.worldY, hue: cur.hue,
        vx: (cutOnRight ? 1 : -1) * (60 + cutW * 0.9),
        vy: -30, rot: 0, spin: (cutOnRight ? 1 : -1) * 1.6,
        alpha: 1, depth: PLATE_D,
      });
    }

    blocks.push({
      x: perfect ? prev.x : nx,
      hw: perfect ? cur.hw : nhw,
      worldY: cur.worldY,
      hue: cur.hue,
      born: t,
    });

    if (perfect) {
      combo += 1;
      flash = 1;
      sfx.hit(Math.min(combo + 2, 9));
      floats.push({ text: combo > 1 ? `完美 ×${combo}` : '完美', x: cur.x, y: TOWER_TOP - LEVEL_H - 54, life: 1, hue: cur.hue });
    } else {
      combo = 0;
      sfx.tick(1 - Math.min(0.4, gap / 120));
    }

    camY -= LEVEL_H;
    if (blocks.length - 1 > best) {
      best = blocks.length - 1;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }

    if ((perfect ? cur.hw : nhw) < 9) {
      gameOver();
      return;
    }

    spawn();
  }

  function gameOver() {
    state = 'over';
    overT = 0;
    moving = null;
    shake = 1;
    sfx.miss();
  }

  function drawBackground() {
    const lvl = blocks.length;
    const hue = 196 - Math.min(70, lvl * 1.6);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `hsl(${hue} 46% 9%)`);
    g.addColorStop(0.55, `hsl(${hue + 10} 44% 6%)`);
    g.addColorStop(1, `hsl(${hue + 20} 40% 4%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 远处的斜线网格：给"高度"一点参照物
    ctx.save();
    ctx.strokeStyle = `hsla(${hue + 20} 60% 60% / .045)`;
    ctx.lineWidth = 1;
    const off = Math.abs(camY * 0.4) % 64;
    for (let i = -H; i < W + H; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i + off, 0);
      ctx.lineTo(i + off + H, H);
      ctx.stroke();
    }
    ctx.restore();

    const glow = ctx.createRadialGradient(W / 2, TOWER_TOP - 120, 20, W / 2, TOWER_TOP - 120, 380);
    glow.addColorStop(0, `hsla(${levelHue(blocks.length)} 70% 55% / .1)`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 从塔顶往上的一束柔光：用径向渐变拉长，没有硬边，
    // 上面那片空白才有"塔还会继续长"的意思
    ctx.save();
    ctx.translate(W / 2, TOWER_TOP - 30);
    ctx.scale(0.5, 1.6);
    const beam = ctx.createRadialGradient(0, 0, 8, 0, 0, 250);
    beam.addColorStop(0, `hsla(${levelHue(blocks.length)} 80% 64% / .16)`);
    beam.addColorStop(0.45, `hsla(${levelHue(blocks.length)} 80% 64% / .05)`);
    beam.addColorStop(1, 'transparent');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.arc(0, 0, 250, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 两侧的层高刻度：每层一格，每五层加长，随相机一起往上滚
    ctx.save();
    ctx.strokeStyle = `hsla(${hue + 24} 55% 72% / .085)`;
    ctx.lineWidth = 1;
    const base = Math.round(-camY / LEVEL_H);
    for (let i = base - 14; i < base + 6; i += 1) {
      const y = TOWER_TOP - (i - base) * LEVEL_H;
      if (y < 34 || y > H - 30) continue;
      const major = i % 5 === 0;
      const len = major ? 18 : 9;
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(18 + len, y);
      ctx.moveTo(W - 18, y);
      ctx.lineTo(W - 18 - len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 一块厚板：顶面菱形 + 左右两个侧面
  function drawPlate(x, y, hw, hue, opt = {}) {
    const hh = hw / 4;
    const depth = opt.depth ?? PLATE_D;
    const lift = opt.lift || 0;
    const top = platePath(x, y - lift, hw);

    // 侧面
    tracePoly(ctx, [[x - hw, y - lift], [x, y + hh - lift], [x, y + hh - lift + depth], [x - hw, y - lift + depth]]);
    ctx.fillStyle = `hsl(${hue} 58% 44%)`;
    ctx.fill();

    tracePoly(ctx, [[x + hw, y - lift], [x, y + hh - lift], [x, y + hh - lift + depth], [x + hw, y - lift + depth]]);
    ctx.fillStyle = `hsl(${hue} 54% 35%)`;
    ctx.fill();

    // 顶面
    tracePoly(ctx, top);
    const grad = ctx.createLinearGradient(x - hw, y - hh - lift, x + hw, y + hh - lift);
    grad.addColorStop(0, `hsl(${hue} 70% 66%)`);
    grad.addColorStop(1, `hsl(${hue + 14} 62% 55%)`);
    ctx.fillStyle = grad;
    ctx.fill();

    // 顶面描一圈极淡的白边：分层就变成看得出的设计，而不是"错位"
    ctx.strokeStyle = 'rgba(255, 255, 255, .1)';
    ctx.lineWidth = 1;
    tracePoly(ctx, top);
    ctx.stroke();

    // 顶面靠左的细高光，让板子有厚度
    ctx.strokeStyle = 'rgba(255, 255, 255, .26)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - hw + 1, y - lift);
    ctx.lineTo(x, y - hh - lift);
    ctx.stroke();
  }

  function drawTower() {
    // 从塔底往塔顶画：上面的块后画，才会盖住下面那块的顶面。
    // 反过来的话每层的顶面都会露出一条亮带，塔看上去像一摞错开的斜板。
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];
      const y = b.worldY - camY;
      if (y < -160 || y > H + 160) continue;
      const age = b.born === undefined ? 1 : Math.min(1, (t - b.born) / 0.12);
      drawPlate(b.x, y, b.hw, b.hue, { lift: (1 - age) * 6 });
    }
  }

  function drawMoving() {
    if (!moving || state === 'over') return;
    const y = moving.worldY - camY;
    const fall = state === 'fall' ? Math.min(1, fallT / DROP_T) : 0;
    const lift = (1 - fall) * 40;

    // 落点投影：告诉玩家现在按下去会落在哪
    const prev = blocks[blocks.length - 1];
    const left = Math.max(moving.x - moving.hw, prev.x - prev.hw);
    const right = Math.min(moving.x + moving.hw, prev.x + prev.hw);
    if (right > left) {
      ctx.save();
      ctx.globalAlpha = 0.35 + fall * 0.5;
      tracePoly(ctx, platePath((left + right) / 2, prev.worldY - camY - 1, (right - left) / 2));
      ctx.strokeStyle = `hsl(${moving.hue} 90% 76%)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    drawPlate(moving.x, y, moving.hw, moving.hue, { lift, depth: PLATE_D });

    // 完美边缘提示：两条细线对齐就知道正中
    ctx.save();
    ctx.strokeStyle = `hsla(${moving.hue} 90% 70% / .5)`;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.moveTo(moving.x, y - moving.hw / 4 - lift);
    ctx.lineTo(moving.x, y - moving.hw / 4 - lift - 26);
    ctx.stroke();
    ctx.restore();
  }

  function drawPieces() {
    for (const p of pieces) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y - camY);
      ctx.rotate(p.rot);
      drawPlate(0, 0, p.hw, p.hue, { depth: p.depth });
      ctx.restore();
    }
  }

  function drawHud() {
    const lvl = level();
    ctx.save();
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(233, 246, 255, .9)';
    ctx.font = '600 46px ui-monospace, Consolas, monospace';
    ctx.fillText(String(lvl), W / 2, 62);

    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.fillText('LAYERS', W / 2, 84);

    // 最高层刻度：塔顶上方那条细线，越接近越亮
    if (best > 0) {
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(150, 210, 255, .42)';
      ctx.fillText(`BEST ${best}`, W / 2, 110);
    }
    ctx.restore();
  }

  function drawFloats(dt) {
    for (const f of floats) {
      f.life -= dt * 0.9;
      const a = Math.max(0, f.life);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '700 15px ui-monospace, Consolas, monospace';
      ctx.fillStyle = `hsl(${f.hue} 90% 74%)`;
      ctx.fillText(f.text, f.x, f.y - (1 - a) * 34);
      ctx.restore();
    }
    floats = floats.filter((f) => f.life > 0);
  }

  function drawOverlay() {
    if (state !== 'over') return;
    const a = Math.min(1, overT * 2.6);
    ctx.save();
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(4, 8, 14, .5)');
    g.addColorStop(0.5, 'rgba(4, 8, 14, .82)');
    g.addColorStop(1, 'rgba(4, 8, 14, .5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const lvl = level();
    const isBest = lvl > bestAtStart && lvl > 0;
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'TOWER FELL', W / 2, H / 2 - 74);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 72px ui-monospace, Consolas, monospace';
    ctx.fillText(String(lvl), W / 2, H / 2 + 6);

    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`层 · 最佳 ${Math.max(bestAtStart, best)}`, W / 2, H / 2 + 34);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, H / 2 + 96);
    ctx.restore();
  }

  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawTower();
    drawPieces();
    drawMoving();
    drawHud();
    drawFloats(dt);

    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = flash * 0.3;
      const g = ctx.createRadialGradient(W / 2, TOWER_TOP - LEVEL_H, 30, W / 2, TOWER_TOP - LEVEL_H, 420);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    drawOverlay();
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 4.2);
    if (shake > 0) shake = Math.max(0, shake - dt * 2.4);

    if (state === 'ready' && moving) {
      phase += dt * speed();
      // 相位算出来的位置必须写回 moving.x：绘制和判定都只认这个值
      moving.x = currentX();
    } else if (state === 'fall') {
      fallT += dt;
      if (fallT >= DROP_T) resolve();
    } else if (state === 'over') {
      overT += dt;
    }

    for (let i = pieces.length - 1; i >= 0; i -= 1) {
      const p = pieces[i];
      p.vy += 1400 * dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.rot += p.spin * dt;
      p.alpha -= dt * 0.85;
      if (p.alpha <= 0 || p.y - camY > H + 240) pieces.splice(i, 1);
    }
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    update(dt);
    draw(dt);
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

  function tap() {
    if (paused) return;
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    drop();
  }

  function onKey(e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      tap();
    } else if (e.key === 'r' || e.key === 'R') {
      reset();
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tap();
  });
  window.addEventListener('keydown', onKey);
  root.querySelector('#stack-reset').addEventListener('click', () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(0); });
  ro.observe(canvas);
  fit();
  reset();
  draw(0);

  const splash = openSplash(root.querySelector('#stack-stage'), {
    index: 'ROOM 04',
    name: '叠塔',
    en: 'STACK',
    tip: '点一下落下 · <b>对准了就完美</b>',
    accent: 'violet',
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
