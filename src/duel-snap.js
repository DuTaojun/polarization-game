// D3 抢光点：同一块场地里两个光标，谁先碰到光点谁得分。45 秒，分数高的赢。
// A 用 WASD，B 用方向键；手机上一人按住自己那半边，光标会朝手指追过去。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { duoHead, duoBar, duoNames, recordDuo, showDuelOver, DUO_COLORS } from './duo-kit.js';

const W = 960;
const H = 560;
const PAD = 40;
const SPEED = 430;
const CURSOR_R = 17;
const TARGET_R = 22;
const TIME = 45;

export function mountDuelSnap(root) {
  const names = duoNames();
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let scale = 1;

  let state = 'run';
  let left = TIME;
  let winner = null;
  let shake = 0;
  let flash = 0;
  let spawnT = 0;
  let goldT = 7;
  let targets = [];
  let rings = [];
  let floats = [];
  let sparks = [];
  let seq = 0;

  const players = {
    a: { x: PAD + 80, y: H / 2, score: 0, color: DUO_COLORS.a, trail: [], target: null },
    b: { x: W - PAD - 80, y: H / 2, score: 0, color: DUO_COLORS.b, trail: [], target: null },
  };
  const keys = new Set();
  const held = new Map();

  root.innerHTML = `
    ${duoHead({
      index: 'D3',
      name: '抢光点',
      en: 'DUEL SNAP',
      desc: '同一个场地，两个光标。光点随机亮起来，<b>谁先贴上谁得分</b>，金色的值三分。45 秒，分高者赢。',
      aKeys: 'W A S D',
      bKeys: '↑ ↓ ← →',
    })}
    ${duoBar({
      legend: '<span><i class="dot orb"></i>光点 +1</span><span><i class="dot perfect"></i>金点 +3</span><span><i class="dot life"></i>45 秒</span>',
      extra: '<button type="button" class="ghost" id="duo-names">改名字</button>',
    })}

    <div class="stage play-stage duel-stage" id="duel-snap-stage">
      <canvas id="duel-snap-canvas" aria-label="抢光点：A 用 WASD，B 用方向键"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么抢</b><p>光标贴着光点就算抢到，不用按键。两个人同时贴上去，谁的中心更近算谁的。</p></div>
      <div class="note-cell"><b>别只追一个</b><p>场上最多同时亮四个点。追最近的那个，往往比横穿整个场地去抢远处的更划算。</p></div>
      <div class="note-cell"><b>手机上玩</b><p>左半边按住归 A，右半边按住归 B，光标会朝手指的方向追。两个人各用一根手指，谁也别越过中线。</p></div>
    </div>
  `;

  const stage = root.querySelector('#duel-snap-stage');
  const canvas = root.querySelector('#duel-snap-canvas');
  const ctx = canvas.getContext('2d');

  function reset() {
    state = 'run';
    left = TIME;
    winner = null;
    shake = 0;
    flash = 0;
    spawnT = 0.2;
    goldT = 7;
    targets = [];
    rings = [];
    floats = [];
    sparks = [];
    seq = 0;
    players.a = { x: PAD + 80, y: H / 2, score: 0, color: DUO_COLORS.a, trail: [], target: null };
    players.b = { x: W - PAD - 80, y: H / 2, score: 0, color: DUO_COLORS.b, trail: [], target: null };
    keys.clear();
    held.clear();
    stage.querySelector('.duel-over')?.remove();
  }

  function spawnTarget(gold = false) {
    let best = null;
    let bestGap = -1;
    for (let i = 0; i < 26; i += 1) {
      const x = PAD + 40 + Math.random() * (W - PAD * 2 - 80);
      const y = PAD + 40 + Math.random() * (H - PAD * 2 - 80);
      let gap = Infinity;
      for (const p of [players.a, players.b]) gap = Math.min(gap, Math.hypot(p.x - x, p.y - y));
      for (const o of targets) gap = Math.min(gap, Math.hypot(o.x - x, o.y - y) * 0.8);
      if (gap > bestGap) { bestGap = gap; best = { x, y }; }
    }
    targets.push({
      id: ++seq, x: best.x, y: best.y,
      life: gold ? 4.2 : 2.6, max: gold ? 4.2 : 2.6,
      gold, r: gold ? TARGET_R + 4 : TARGET_R,
      born: t,
    });
  }

  function burst(x, y, color, count = 10) {
    rings.push({ x, y, r: 6, life: 1, color });
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({
        x, y, vx: Math.cos(a) * (60 + Math.random() * 140), vy: Math.sin(a) * (60 + Math.random() * 140),
        life: 1, color,
      });
    }
  }

  function grab(target, who) {
    const p = players[who];
    p.score += target.gold ? 3 : 1;
    floats.push({ x: target.x, y: target.y - 12, text: target.gold ? '+3' : '+1', life: 1, color: p.color });
    burst(target.x, target.y, target.gold ? '#ffd166' : p.color, target.gold ? 18 : 9);
    if (target.gold) { flash = 0.5; sfx.clear(); } else sfx.pop(1.15);
    targets = targets.filter((item) => item !== target);
  }

  function finish() {
    if (state === 'over') return;
    state = 'over';
    winner = players.a.score === players.b.score ? 'draw'
      : players.a.score > players.b.score ? 'a' : 'b';
    recordDuo('duel-snap', winner);
    sfx.finish(winner !== 'draw');
    setTimeout(() => {
      if (state !== 'over') return;
      showDuelOver(stage, {
        winner,
        nameA: names.a,
        nameB: names.b,
        scoreA: String(players.a.score),
        scoreB: String(players.b.score),
        labelA: '个',
        labelB: '个',
        note: winner === 'draw' ? '45 秒里谁也没甩开谁。' : '光点还会再亮，下一次记得抢金的那颗。',
        onAgain: () => reset(),
      });
    }, 500);
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    if (shake > 0) shake = Math.max(0, shake - dt * 3);

    for (let i = rings.length - 1; i >= 0; i -= 1) {
      rings[i].r += dt * 90;
      rings[i].life -= dt * 2.4;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= Math.pow(0.1, dt); s.vy *= Math.pow(0.1, dt);
      s.life -= dt * 2.1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].y -= dt * 44;
      floats[i].life -= dt * 1.4;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }

    if (state !== 'run') return;

    left = Math.max(0, left - dt);
    if (left <= 0) { finish(); return; }

    // 键盘：两套键位各自结算，同时按不会互相吃掉
    const ax = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const ay = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
    const bx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const by = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);

    const step = (who, dx, dy) => {
      const p = players[who];
      let vx = dx;
      let vy = dy;
      if (vx || vy) {
        const len = Math.hypot(vx, vy) || 1;
        vx /= len; vy /= len;
        p.x += vx * SPEED * dt;
        p.y += vy * SPEED * dt;
        p.target = null;
      } else if (p.target) {
        const tx = p.target.x - p.x;
        const ty = p.target.y - p.y;
        const dist = Math.hypot(tx, ty);
        if (dist < 6) { p.target = null; } else {
          p.x += (tx / dist) * Math.min(dist, SPEED * dt);
          p.y += (ty / dist) * Math.min(dist, SPEED * dt);
        }
      }
      p.x = Math.max(PAD + CURSOR_R, Math.min(W - PAD - CURSOR_R, p.x));
      p.y = Math.max(PAD + CURSOR_R, Math.min(H - PAD - CURSOR_R, p.y));
      p.trail.push({ x: p.x, y: p.y, life: 1 });
      if (p.trail.length > 18) p.trail.shift();
    };

    step('a', ax, ay);
    step('b', bx, by);
    for (const p of [players.a, players.b]) {
      for (const dot of p.trail) dot.life -= dt * 3.4;
      p.trail = p.trail.filter((dot) => dot.life > 0);
    }

    spawnT -= dt;
    if (spawnT <= 0 && targets.length < 4) {
      spawnTarget(false);
      spawnT = Math.max(0.34, 0.78 - (TIME - left) * 0.007);
    }
    goldT -= dt;
    if (goldT <= 0 && !targets.some((o) => o.gold) && targets.length < 4) {
      spawnTarget(true);
      goldT = 7.5;
    }

    for (const target of [...targets]) {
      target.life -= dt;
      if (target.life <= 0) {
        targets = targets.filter((item) => item !== target);
        continue;
      }
      const da = Math.hypot(players.a.x - target.x, players.a.y - target.y);
      const db = Math.hypot(players.b.x - target.x, players.b.y - target.y);
      const reach = CURSOR_R + target.r;
      if (da <= reach && db <= reach) {
        if (Math.abs(da - db) < 3) {
          // 同时贴上：算先到的那一瞬间更近的一方，平手就不给
          if (da < db) grab(target, 'a'); else if (db < da) grab(target, 'b');
        } else if (da < db) grab(target, 'a');
        else grab(target, 'b');
      } else if (da <= reach) grab(target, 'a');
      else if (db <= reach) grab(target, 'b');
    }
  }

  function drawArena() {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#061019');
    g.addColorStop(0.5, '#050a12');
    g.addColorStop(1, '#0b0714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const aGlow = ctx.createRadialGradient(PAD + 90, H - PAD, 20, PAD + 90, H - PAD, 300);
    aGlow.addColorStop(0, 'rgba(92, 225, 255, .12)');
    aGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = aGlow;
    ctx.fillRect(0, 0, W, H);

    const bGlow = ctx.createRadialGradient(W - PAD - 90, PAD, 20, W - PAD - 90, PAD, 300);
    bGlow.addColorStop(0, 'rgba(255, 122, 162, .11)');
    bGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bGlow;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(140, 190, 230, .16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(PAD, PAD, W - PAD * 2, H - PAD * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(140, 190, 230, .07)';
    ctx.lineWidth = 1;
    for (let x = PAD + 40; x < W - PAD; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, PAD);
      ctx.lineTo(x, H - PAD);
      ctx.stroke();
    }
    for (let y = PAD + 40; y < H - PAD; y += 40) {
      ctx.beginPath();
      ctx.moveTo(PAD, y);
      ctx.lineTo(W - PAD, y);
      ctx.stroke();
    }
    ctx.setLineDash([5, 9]);
    ctx.strokeStyle = 'rgba(140, 190, 230, .12)';
    ctx.beginPath();
    ctx.moveTo(W / 2, PAD);
    ctx.lineTo(W / 2, H - PAD);
    ctx.stroke();
    ctx.restore();
  }

  function drawTargets() {
    for (const target of targets) {
      const k = Math.max(0, target.life / target.max);
      const pulse = 0.5 + 0.5 * Math.sin((t - target.born) * 6);
      const color = target.gold ? '#ffd166' : '#eaf6ff';
      ctx.save();
      ctx.translate(target.x, target.y);
      ctx.rotate(target.gold ? t * 0.8 : 0);
      ctx.shadowColor = target.gold ? 'rgba(255, 209, 102, .9)' : 'rgba(190, 240, 255, .75)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = target.gold ? 'rgba(255, 226, 150, .95)' : 'rgba(222, 245, 255, .9)';
      ctx.beginPath();
      const sides = target.gold ? 6 : 4;
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const r = target.r * (0.82 + pulse * 0.1);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // 剩余时间：外圈慢慢收
      ctx.save();
      ctx.strokeStyle = target.gold ? `rgba(255, 215, 130, ${0.3 + k * 0.5})` : `rgba(190, 235, 255, ${0.22 + k * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer(who) {
    const p = players[who];
    for (let i = 0; i < p.trail.length; i += 1) {
      const dot = p.trail[i];
      const k = (i + 1) / p.trail.length;
      ctx.save();
      ctx.globalAlpha = Math.max(0, dot.life) * k * 0.35;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, CURSOR_R * (0.25 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, CURSOR_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `${p.color}22`;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = p.color;
    ctx.font = '700 12px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(who === 'a' ? 'A' : 'B', p.x, p.y + 1);
    ctx.restore();
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`A · ${names.a}`, PAD + 8, 26);
    ctx.fillStyle = DUO_COLORS.a;
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(String(players.a.score), PAD + 8, 52);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`B · ${names.b}`, W - PAD - 8, 26);
    ctx.fillStyle = DUO_COLORS.b;
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(String(players.b.score), W - PAD - 8, 52);

    ctx.textAlign = 'center';
    ctx.fillStyle = left <= 8 ? '#ff7aa2' : 'rgba(210, 240, 255, .8)';
    ctx.font = '700 30px ui-monospace, Consolas, monospace';
    ctx.fillText(`${Math.ceil(left)}`, W / 2, 46);
    ctx.fillStyle = 'rgba(150, 180, 210, .4)';
    ctx.font = '600 9px ui-monospace, Consolas, monospace';
    ctx.fillText('SECONDS', W / 2, 60);
    ctx.restore();
  }

  function drawFx() {
    for (const r of rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      ctx.restore();
    }
    for (const f of floats) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.font = '700 15px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, 0);

    drawArena();
    drawTargets();
    drawPlayer('a');
    drawPlayer('b');
    drawFx();
    drawHud();

    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = flash * 0.14;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(0, 0, W, H);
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

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (codes.includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function pointerWho(e) {
    const rect = canvas.getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? 'a' : 'b';
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const who = pointerWho(e);
    held.set(e.pointerId, who);
    canvas.setPointerCapture?.(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    players[who].target = {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  });
  canvas.addEventListener('pointermove', (e) => {
    const who = held.get(e.pointerId);
    if (!who) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    players[who].target = {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  });
  const release = (e) => held.delete(e.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());
  root.querySelector('#duo-reset').addEventListener('click', () => reset());
  root.querySelector('#duo-names')?.addEventListener('click', () => { location.hash = '#duo'; });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: '双人区 · D3',
    name: '抢光点',
    en: 'DUEL SNAP',
    tip: 'A 用 W A S D · B 用 ↑ ↓ ← →',
    accent: 'amber',
    hold: 1500,
  });
  let startTimer = 0;
  splash.done.then(() => {
    startTimer = setTimeout(() => { paused = false; last = 0; }, 800);
  });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    if (startTimer) clearTimeout(startTimer);
    stage.querySelector('.duel-over')?.remove();
  };
}
