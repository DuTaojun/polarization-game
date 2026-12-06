// 脉冲：四条轨道，方块随着节拍落下来。按 D F J K（或点轨道）在判定线上打掉它。
// 纯娱乐向：谱面是现场生成的，越打越快；四条命，打完就结算。
import { sfx } from './audio.js';
import { celebrate } from './music.js';
import { openSplash } from './splash.js';

const W = 1000;
const H = 620;
const LANES = 4;
const LANE_W = 118;
const FIELD_W = LANE_W * LANES;
const FIELD_X = (W - FIELD_W) / 2;
const HIT_Y = 498;
const TOP_Y = 54;
const LEAD = 1.5;          // 方块从顶走到判定线要几秒
const WIN_PERFECT = 0.055;
const WIN_GOOD = 0.15;
const LIVES = 4;
const KEY = 'playlab.pulse.v1';
const KEYMAP = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const LANE_HUE = [190, 264, 330, 44];
const LANE_KEY = ['D', 'F', 'J', 'K'];

// 一小节 = 8 个八分音符，每个 pattern 是 [第几格, 第几条轨]
const BARS = [
  [[0, 0], [2, 1], [4, 2], [6, 3]],
  [[0, 2], [2, 1], [4, 0], [6, 1]],
  [[0, 1], [2, 3], [4, 2], [6, 0]],
  [[0, 0], [2, 0], [4, 2], [6, 2]],
  [[0, 0], [1, 1], [2, 2], [3, 3], [4, 0], [5, 1], [6, 2], [7, 3]],
  [[0, 3], [2, 2], [4, 1], [6, 0]],
  [[0, 0], [2, 2], [3, 3], [4, 2], [6, 0]],
  [[0, 2], [2, 3], [4, 1], [6, 2]],
];
const POOLS = [[0, 1, 2], [0, 1, 2, 3, 5], [0, 1, 2, 4, 5, 6, 7]];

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

function rrect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function mountPulse(root) {
  let best = loadBest();
  let bestAtStart = best;

  root.innerHTML = `
    <div class="play-head">
      <div>
        <div class="eyebrow">Room 06 · Pulse</div>
        <h1>脉冲</h1>
        <p>四条轨道，光块随着节拍往下掉。在判定线上按 <b>D F J K</b>（或点轨道）打掉它。谱面是现场算的，越打越快。</p>
      </div>
      <div class="play-stat">
        <b id="pulse-best">${best || '—'}</b>
        <span>最高分</span>
      </div>
    </div>

    <div class="play-bar">
      <div class="pulse-legend">
        <span><i class="dot perfect"></i>正中 +120</span>
        <span><i class="dot good"></i>偏差 +60</span>
        <span><i class="dot life"></i>漏 4 个结束</span>
      </div>
      <div class="play-actions">
        <button type="button" class="btn ghost" id="pulse-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>

    <div class="stage play-stage pulse-stage" id="pulse-stage">
      <canvas id="pulse-canvas" aria-label="脉冲：按 D F J K 击打落下的光块"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么玩</b><p>方块落到判定线的一瞬间按对应轨道的键。手机上直接点四条轨道。判定只看时间差，不看手速。</p></div>
      <div class="note-cell"><b>连击是全部</b><p>连击每 10 个，得分倍率 +1，最高 ×8。断一次连击，倍率立刻回到 ×1——所以稳比快值钱。</p></div>
      <div class="note-cell"><b>为什么没有歌</b><p>谱面由四条轨的节拍现场生成，速度逐段加快。你听到的底鼓就是这一段的拍子，跟着它按比看方块更准。</p></div>
    </div>
  `;

  const canvas = root.querySelector('#pulse-canvas');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#pulse-best');

  let scale = 1;
  let raf = 0;
  let last = 0;
  let t = 0;

  let chart = [];
  let songTime = 0;
  let barStart = 1.7;
  let barIndex = 0;
  let bpm = 104;
  let beatAcc = 0;
  let beatIdx = -1;
  let lives = LIVES;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let state = 'run';       // run | over
  let paused = true;
  let overT = 0;
  let flashRed = 0;
  let laneFlash = [0, 0, 0, 0];
  let hitRings = [];       // { lane, life, perfect }
  let sparks = [];
  let judge = null;        // { text, life, hue }
  let scorePop = 0;

  function mult() {
    return 1 + Math.min(7, Math.floor(combo / 10));
  }

  function reset() {
    chart = [];
    songTime = 0;
    barStart = 1.7;
    barIndex = 0;
    bpm = 104;
    beatAcc = 0;
    beatIdx = -1;
    lives = LIVES;
    score = 0;
    combo = 0;
    maxCombo = 0;
    state = 'run';
    overT = 0;
    flashRed = 0;
    laneFlash = [0, 0, 0, 0];
    hitRings = [];
    sparks = [];
    judge = null;
    scorePop = 0;
    bestAtStart = best;
    extendChart(1.7 + LEAD + 4);
  }

  function extendChart(until) {
    while (barStart < until) {
      const beat = 60 / bpm;
      const tier = barIndex < 4 ? 0 : barIndex < 10 ? 1 : 2;
      const pool = POOLS[tier];
      const pattern = BARS[pool[Math.floor(Math.random() * pool.length)]];
      for (const [step, lane] of pattern) {
        chart.push({ lane, time: barStart + step * beat * 0.5, judged: null });
      }
      barStart += beat * 4;
      barIndex += 1;
      // 每三小节提一点速，到 178 封顶，不然眼睛跟不上
      bpm = Math.min(178, 104 + Math.floor(barIndex / 3) * 4);
    }
  }

  function noteY(note) {
    return HIT_Y - ((note.time - songTime) / LEAD) * (HIT_Y - TOP_Y);
  }

  function addScore(n) {
    score += n;
    scorePop = 1;
    if (score > best) {
      best = score;
      saveBest(best);
      celebrate();
      bestEl.textContent = best;
    }
  }

  function press(lane) {
    if (paused || state !== 'run') return;
    laneFlash[lane] = 1;

    let target = null;
    for (const n of chart) {
      if (n.judged || n.lane !== lane) continue;
      const d = n.time - songTime;
      if (d > WIN_GOOD || d < -WIN_GOOD) continue;
      if (!target || Math.abs(d) < Math.abs(target.time - songTime)) target = n;
    }

    if (!target) {
      sfx.tick(0.62);
      return;
    }

    const diff = Math.abs(target.time - songTime);
    const perfect = diff <= WIN_PERFECT;
    target.judged = perfect ? 'perfect' : 'good';
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    addScore((perfect ? 120 : 60) * mult());
    judge = { text: perfect ? 'PERFECT' : 'GOOD', life: 1, hue: perfect ? LANE_HUE[lane] : 210 };
    hitRings.push({ lane, life: 1, perfect });
    const cx = FIELD_X + lane * LANE_W + LANE_W / 2;
    for (let i = 0; i < (perfect ? 8 : 4); i += 1) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({
        x: cx, y: HIT_Y, vx: Math.cos(a) * (60 + Math.random() * 150),
        vy: Math.sin(a) * (40 + Math.random() * 90) - 40, life: 1, hue: LANE_HUE[lane],
      });
    }
    sfx.hit(Math.min(9, 2 + Math.floor(combo / 7)));
    if (perfect) sfx.tick(1.4);
  }

  function end() {
    state = 'over';
    overT = 0;
    sfx.miss();
    sfx.grade(score > 9000 ? 'S' : score > 5000 ? 'A' : 'B');
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (flashRed > 0) flashRed = Math.max(0, flashRed - dt * 2.4);
    if (scorePop > 0) scorePop = Math.max(0, scorePop - dt * 3.2);
    for (let i = 0; i < LANES; i += 1) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 4.6);

    if (state === 'over') {
      overT += dt;
      updateParticles(dt);
      return;
    }

    songTime += dt;
    beatAcc += dt * (bpm / 60);
    const bi = Math.floor(beatAcc);
    if (bi !== beatIdx) {
      beatIdx = bi;
      // 每拍一个底鼓，第四拍加一记擦片：这是全曲唯一的"伴奏"
      if (bi % 4 === 0) sfx.kick();
      else sfx.hat();
    }

    extendChart(songTime + LEAD + 4);

    for (const n of chart) {
      if (n.judged) continue;
      if (songTime > n.time + WIN_GOOD) {
        n.judged = 'miss';
        combo = 0;
        lives -= 1;
        judge = { text: 'MISS', life: 1, hue: 350 };
        flashRed = 0.8;
        sfx.miss();
        if (lives <= 0) { end(); break; }
      }
    }

    if (chart.length > 160) {
      chart = chart.filter((n) => !(n.judged && songTime - n.time > 1.4));
    }

    updateParticles(dt);
    if (judge) {
      judge.life -= dt * 1.6;
      if (judge.life <= 0) judge = null;
    }
  }

  function updateParticles(dt) {
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 380 * dt;
      s.life -= dt * 1.8;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = hitRings.length - 1; i >= 0; i -= 1) {
      hitRings[i].life -= dt * 2.2;
      if (hitRings[i].life <= 0) hitRings.splice(i, 1);
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#070d16');
    g.addColorStop(0.62, '#050a13');
    g.addColorStop(1, '#080a16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 节拍横线：随拍子往下滚一格，给"速度"一个参照
    const off = (beatAcc % 1) * 62;
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 180, 255, .05)';
    ctx.lineWidth = 1;
    for (let y = -62 + off; y < H; y += 62) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // 判定线附近的辉光
    const glow = ctx.createRadialGradient(W / 2, HIT_Y, 16, W / 2, HIT_Y, 330);
    glow.addColorStop(0, 'rgba(92, 225, 255, .13)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, HIT_Y - 330, W, 660);

    // 两侧的背景刻度
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 170, 220, .09)';
    for (let i = 0; i < 7; i += 1) {
      const x = 44 + i * 8;
      ctx.beginPath();
      ctx.moveTo(x, HIT_Y - 210);
      ctx.lineTo(x, HIT_Y - 190);
      ctx.moveTo(W - x, HIT_Y - 210);
      ctx.lineTo(W - x, HIT_Y - 190);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawField() {
    ctx.save();
    for (let i = 0; i < LANES; i += 1) {
      const x = FIELD_X + i * LANE_W;
      const hue = LANE_HUE[i];

      // 轨道底：越低越亮，像一条通往判定线的光槽。色相只做很淡的染色，
      // 不然第四轨的琥珀色会变成一整块黄方块
      const g = ctx.createLinearGradient(0, TOP_Y, 0, HIT_Y + 40);
      g.addColorStop(0, `hsla(${hue} 60% 55% / .008)`);
      g.addColorStop(0.72, `hsla(${hue} 60% 55% / .028)`);
      g.addColorStop(1, `hsla(${hue} 60% 58% / .07)`);
      ctx.fillStyle = g;
      ctx.fillRect(x + 3, TOP_Y, LANE_W - 6, HIT_Y - TOP_Y + 44);

      // 命中的那一帧：整条轨道亮一下
      if (laneFlash[i] > 0) {
        const f = laneFlash[i];
        const lg = ctx.createLinearGradient(0, TOP_Y, 0, HIT_Y + 44);
        lg.addColorStop(0, `hsla(${hue} 90% 68% / 0)`);
        lg.addColorStop(1, `hsla(${hue} 90% 68% / ${0.34 * f})`);
        ctx.fillStyle = lg;
        ctx.fillRect(x + 3, TOP_Y, LANE_W - 6, HIT_Y - TOP_Y + 44);
      }

      // 分割线
      ctx.strokeStyle = 'rgba(130, 190, 255, .09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, TOP_Y);
      ctx.lineTo(x, HIT_Y + 44);
      ctx.stroke();
    }
    const right = FIELD_X + FIELD_W;
    ctx.strokeStyle = 'rgba(130, 190, 255, .09)';
    ctx.beginPath();
    ctx.moveTo(right, TOP_Y);
    ctx.lineTo(right, HIT_Y + 44);
    ctx.stroke();
    ctx.restore();
  }

  function drawNotes() {
    for (const n of chart) {
      if (n.judged) continue;
      const y = noteY(n);
      if (y < TOP_Y - 30 || y > HIT_Y + 60) continue;
      const x = FIELD_X + n.lane * LANE_W;
      const hue = LANE_HUE[n.lane];
      const a = Math.min(1, (y - TOP_Y) / 90 + 0.3);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.shadowColor = `hsl(${hue} 90% 60%)`;
      ctx.shadowBlur = 16;

      const g = ctx.createLinearGradient(x, y, x + LANE_W, y);
      g.addColorStop(0, `hsl(${hue} 88% 62%)`);
      g.addColorStop(0.5, `hsl(${hue + 12} 92% 74%)`);
      g.addColorStop(1, `hsl(${hue} 88% 62%)`);
      ctx.fillStyle = g;
      rrect(ctx, x + 12, y - 8, LANE_W - 24, 16, 8);
      ctx.fill();

      // 中间那道白芯
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, .72)';
      rrect(ctx, x + 20, y - 2, LANE_W - 40, 4, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawHitLine() {
    const right = FIELD_X + FIELD_W;
    const barPulse = 1 - (beatAcc % 1);

    ctx.save();
    ctx.strokeStyle = `rgba(220, 250, 255, ${0.18 + barPulse * 0.2})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(FIELD_X - 26, HIT_Y);
    ctx.lineTo(right + 26, HIT_Y);
    ctx.stroke();

    // 每条轨道的判定块
    for (let i = 0; i < LANES; i += 1) {
      const x = FIELD_X + i * LANE_W;
      const hue = LANE_HUE[i];
      const f = laneFlash[i];
      ctx.fillStyle = `hsla(${hue} 90% 70% / ${0.12 + f * 0.6})`;
      rrect(ctx, x + 10, HIT_Y - 3, LANE_W - 20, 6, 3);
      ctx.fill();
    }
    ctx.restore();

    // 命中扩散环
    for (const r of hitRings) {
      const x = FIELD_X + r.lane * LANE_W + LANE_W / 2;
      const p = 1 - r.life;
      ctx.save();
      ctx.globalAlpha = r.life * 0.8;
      ctx.strokeStyle = `hsl(${LANE_HUE[r.lane]} 92% 76%)`;
      ctx.lineWidth = r.perfect ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.ellipse(x, HIT_Y, 22 + p * 58, 8 + p * 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawKeys() {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < LANES; i += 1) {
      const x = FIELD_X + i * LANE_W + LANE_W / 2;
      const f = laneFlash[i];
      ctx.fillStyle = `hsla(${LANE_HUE[i]} 80% 74% / ${0.42 + f * 0.5})`;
      rrect(ctx, x - 16, HIT_Y + 20, 32, 32, 9);
      ctx.fill();
      ctx.fillStyle = `rgba(6, 12, 20, ${0.72 + f * 0.2})`;
      ctx.font = '700 14px ui-monospace, Consolas, monospace';
      ctx.fillText(LANE_KEY[i], x, HIT_Y + 42);
    }
    ctx.restore();
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 48, 46);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '600 30px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 48, 76);
    if (scorePop > 0) {
      ctx.fillStyle = `rgba(120, 230, 255, ${scorePop * 0.4})`;
      ctx.fillText(String(score), 48, 76);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 180, 210, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('BPM', W - 48, 46);
    ctx.fillStyle = 'rgba(190, 225, 255, .8)';
    ctx.font = '600 20px ui-monospace, Consolas, monospace';
    ctx.fillText(String(Math.round(bpm)), W - 48, 72);

    // 命：四颗灯
    for (let i = 0; i < LIVES; i += 1) {
      const on = i < lives;
      ctx.beginPath();
      ctx.arc(W - 48 - i * 18, 96, 4, 0, Math.PI * 2);
      ctx.fillStyle = on ? 'rgba(255, 120, 148, .9)' : 'rgba(255, 120, 148, .16)';
      ctx.fill();
    }
    ctx.restore();

    // 连击与倍率：压在场中央，不抢判定线
    if (combo >= 2) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(225, 245, 255, .07)';
      ctx.font = '700 104px ui-monospace, Consolas, monospace';
      ctx.fillText(String(combo), W / 2, 300);
      ctx.fillStyle = 'rgba(150, 220, 255, .28)';
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillText(`COMBO  ×${mult()}`, W / 2, 330);
      ctx.restore();
    }

    if (judge) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, judge.life * 1.6);
      ctx.textAlign = 'center';
      ctx.fillStyle = `hsl(${judge.hue} 92% 76%)`;
      ctx.font = '700 15px ui-monospace, Consolas, monospace';
      ctx.fillText(judge.text, W / 2, HIT_Y - 64 - (1 - judge.life) * 16);
      ctx.restore();
    }

    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = `hsl(${s.hue} 92% 76%)`;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      ctx.restore();
    }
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
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(150, 180, 210, .6)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(isBest ? 'NEW BEST' : 'SIGNAL LOST', W / 2, H / 2 - 86);

    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 68px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), W / 2, H / 2 - 4);

    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 13px ui-monospace, Consolas, monospace';
    ctx.fillText(`最高连击 ${maxCombo} · 最佳 ${Math.max(bestAtStart, best)}`, W / 2, H / 2 + 28);

    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(120, 230, 190, ${0.5 + pulse * 0.4})`;
    ctx.font = '600 14px ui-monospace, Consolas, monospace';
    ctx.fillText('点一下 再来', W / 2, H / 2 + 92);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    drawBackground();
    drawField();
    drawNotes();
    drawHitLine();
    drawKeys();
    drawHud();
    drawOverlay();

    if (flashRed > 0) {
      ctx.save();
      ctx.globalAlpha = flashRed * 0.34;
      const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 520);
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

  function onKeyDown(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    if (state === 'over') {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); reset(); }
      return;
    }
    const lane = KEYMAP[e.code];
    if (lane === undefined) return;
    e.preventDefault();
    press(lane);
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'over') {
      if (overT > 0.5) reset();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const lane = Math.floor((x - FIELD_X) / LANE_W);
    if (lane < 0 || lane >= LANES) return;
    press(lane);
  });
  window.addEventListener('keydown', onKeyDown);
  root.querySelector('#pulse-reset').addEventListener('click', () => reset());

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(root.querySelector('#pulse-stage'), {
    index: 'ROOM 06',
    name: '脉冲',
    en: 'PULSE',
    tip: '四轨落点 · <b>D F J K</b> 或直接点轨道',
    accent: 'red',
    hold: 1700,
  });
  splash.done.then(() => {
    if (state === 'over') return;
    paused = false;
    last = 0;
  });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
  };
}
