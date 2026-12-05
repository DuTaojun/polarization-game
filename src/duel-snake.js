// D1 双蛇抢光：两条蛇在同一张格子里抢同一颗光，撞墙、咬到自己、咬到对方都算输。
// A 用 WASD，B 用方向键；两个人共用一副键盘，谁也不用等谁。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { duoHead, duoBar, duoTouchNote, duoNames, recordDuo, showDuelOver, DUO_COLORS } from './duo-kit.js';
import { rrect } from './kid-kit.js';

const CELL = 40;
const COLS = 21;
const ROWS = 12;
const W = COLS * CELL + 80;
const H = ROWS * CELL + 116;
const X0 = 40;
const Y0 = 84;

export function mountDuelSnake(root) {
  const names = duoNames();
  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let scale = 1;
  let overTimer = 0;

  let snakes = [];
  let orb = { x: 10, y: 6 };
  let gold = null;
  let interval = 0.14;
  let stepAcc = 0;
  let state = 'run';
  let overAt = 0;
  let flash = 0;
  let shake = 0;
  let sparks = [];
  let floats = [];
  let rings = [];
  let result = null;
  let tally = { a: 0, b: 0 };

  root.innerHTML = `
    ${duoHead({
      index: 'D1',
      name: '双蛇抢光',
      en: 'DUEL DEVOUR',
      desc: '同一颗光，两条蛇。吃一节长一节，撞墙、咬到自己、或者咬到对方，这一局就结束。<b>光和空间都是抢来的</b>，谁贪谁先死。',
    })}
    ${duoBar({
      legend: '<span><i class="dot orb"></i>光点 +10</span><span><i class="dot perfect"></i>紫核 +60</span><span><i class="dot life"></i>谁先撞谁输</span>',
      extra: '<button type="button" class="ghost" id="duo-names">改名字</button>',
    })}

    ${duoTouchNote()}
    <div class="stage play-stage duel-stage" id="duel-snake-stage">
      <canvas id="duel-snake-canvas" aria-label="双蛇抢光：A 用 WASD，B 用方向键"></canvas>
    </div>

    <div class="play-notes">
      <div class="note-cell"><b>怎么赢</b><p>不用比分数，活下来就赢。撞墙、咬自己的身子、或者把头伸进对方身上，都算输；两颗头同时撞上算平局。</p></div>
      <div class="note-cell"><b>空间会越来越小</b><p>每吃四个光点，场上会多一颗只亮七秒的紫核。它值六倍分，也最值得为它冒险——但两个人都会去抢。</p></div>
      <div class="note-cell"><b>键盘分区</b><p>A 在左：W A S D。B 在右：↑ ↓ ← →。两个人的手别越过键盘中线，不然容易按错。</p></div>
    </div>
  `;

  const stage = root.querySelector('#duel-snake-stage');
  const canvas = root.querySelector('#duel-snake-canvas');
  const ctx = canvas.getContext('2d');

  const SNAKE_SPEC = [
    { who: 'a', x: 4, y: 4, dir: { x: 1, y: 0 }, len: 4, color: DUO_COLORS.a },
    { who: 'b', x: COLS - 5, y: ROWS - 5, dir: { x: -1, y: 0 }, len: 4, color: DUO_COLORS.b },
  ];

  function occupied(x, y, extra = []) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
    if (snakes.some((s) => s.body.some((c) => c.x === x && c.y === y))) return true;
    if (extra.some((c) => c.x === x && c.y === y)) return true;
    if (orb.x === x && orb.y === y) return true;
    if (gold && gold.x === x && gold.y === y) return true;
    return false;
  }

  function freeCell() {
    for (let i = 0; i < 500; i += 1) {
      const x = Math.floor(Math.random() * COLS);
      const y = Math.floor(Math.random() * ROWS);
      if (!occupied(x, y)) return { x, y };
    }
    return { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) };
  }

  function reset() {
    if (overTimer) { clearTimeout(overTimer); overTimer = 0; }
    snakes = SNAKE_SPEC.map((spec) => {
      const body = [];
      for (let i = 0; i < spec.len; i += 1) {
        body.push({ x: spec.x + spec.dir.x * (spec.len - 1 - i), y: spec.y, px: 0, py: 0 });
      }
      body.forEach((c) => { c.px = c.x; c.py = c.y; });
      return {
        who: spec.who, dir: { ...spec.dir }, pending: [], body, eaten: 0, score: 0,
        color: spec.color, alive: true, flash: 0,
      };
    });
    orb = freeCell();
    gold = null;
    interval = 0.14;
    stepAcc = 0;
    state = 'run';
    overAt = 0;
    flash = 0;
    shake = 0;
    sparks = [];
    floats = [];
    rings = [];
    result = null;
    tally = { a: 0, b: 0 };
    t = 0;
    last = 0;
  }

  function setDir(who, nx, ny) {
    if (state !== 'run' || paused) return;
    const s = snakes.find((sn) => sn.who === who);
    if (!s || !s.alive) return;
    const base = s.pending.length ? s.pending[s.pending.length - 1] : s.dir;
    if (nx === -base.x && ny === -base.y) return;
    if (nx === base.x && ny === base.y) return;
    if (s.pending.length < 2) s.pending.push({ x: nx, y: ny });
  }

  function willEat(s, nx, ny) {
    return (nx === orb.x && ny === orb.y) || (gold && nx === gold.x && ny === gold.y);
  }

  function step() {
    // 先把两边这一拍的目标格算出来，再一起判定，避免"先动的人占便宜"
    const moves = snakes.map((s) => {
      if (!s.alive) return null;
      if (s.pending.length) s.dir = s.pending.shift();
      return { x: s.body[0].x + s.dir.x, y: s.body[0].y + s.dir.y };
    });

    const nextBodies = snakes.map((s, i) => {
      const head = moves[i];
      if (!head) return s.body;
      const eat = willEat(s, head.x, head.y);
      const body = [];
      body.push({ x: head.x, y: head.y, px: s.body[0].x, py: s.body[0].y });
      const keep = eat ? s.body.length : s.body.length - 1;
      for (let k = 0; k < keep; k += 1) {
        const c = s.body[k];
        body.push({ x: c.x, y: c.y, px: c.x, py: c.y });
      }
      return body;
    });

    const dead = snakes.map((s, i) => {
      if (!s.alive) return true;
      const head = moves[i];
      if (!head) return true;
      if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) return true;
      const other = nextBodies[1 - i];
      // 自己的身子：吃到了的那一拍尾巴会缩，可以撞正在离开的尾格
      const eat = willEat(s, head.x, head.y);
      const selfBody = eat ? s.body : s.body.slice(0, -1);
      if (selfBody.some((c) => c.x === head.x && c.y === head.y)) return true;
      if (other.some((c) => c.x === head.x && c.y === head.y)) return true;
      return false;
    });

    snakes.forEach((s, i) => {
      if (dead[i]) {
        s.alive = false;
        s.flash = 1;
        return;
      }
      s.body = nextBodies[i];
      const head = moves[i];
      const hx = X0 + head.x * CELL + CELL / 2;
      const hy = Y0 + head.y * CELL + CELL / 2;

      if (head.x === orb.x && head.y === orb.y) {
        s.eaten += 1;
        const gain = 10 + s.eaten * 2;
        s.score += gain;
        burst(hx, hy, 44, 8);
        floats.push({ x: hx, y: hy - 10, text: `+${gain}`, life: 1, color: s.color });
        sfx.hit(Math.min(8, 1 + s.eaten));
        interval = Math.max(0.072, interval - 0.0022);
        if ((snakes[0].eaten + snakes[1].eaten) % 4 === 0 && !gold) {
          gold = { ...freeCell(), ttl: 7, max: 7 };
        }
        orb = freeCell();
      }
      if (gold && head.x === gold.x && head.y === gold.y) {
        s.score += 60;
        s.eaten += 1;
        burst(hx, hy, 268, 16);
        floats.push({ x: hx, y: hy - 10, text: '+60', life: 1, color: '#d9c6ff' });
        flash = Math.max(flash, 0.45);
        sfx.clear();
        gold = null;
        interval = Math.max(0.072, interval - 0.0022);
        orb = freeCell();
      }
    });

    tally = { a: snakes[0].score, b: snakes[1].score };

    if (dead.some(Boolean)) {
      state = 'over';
      overAt = 0;
      flash = 1;
      shake = 1;
      sfx.miss();
      const both = dead.every(Boolean);
      const winner = both ? 'draw' : dead[0] ? 'b' : 'a';
      result = winner;
      recordDuo('duel-snake', winner);
      overTimer = setTimeout(showResult, 700);
    }
  }

  function showResult() {
    if (state !== 'over') return;
    const a = snakes[0];
    const b = snakes[1];
    showDuelOver(stage, {
      winner: result || 'draw',
      nameA: names.a,
      nameB: names.b,
      scoreA: `${a.score}`,
      scoreB: `${b.score}`,
      labelA: `长 ${a.body.length}`,
      labelB: `长 ${b.body.length}`,
      note: result === 'draw' ? '两颗头在同一拍撞上，谁也没占到便宜。' : '吃了多少光，都写在上面；下一局那些光重新长出来。',
      onAgain: () => reset(),
    });
    sfx.grade(result === 'draw' ? 'B' : 'A');
  }

  function burst(x, y, hue, count) {
    rings.push({ x, y, r: 8, life: 1, color: `hsl(${hue} 90% 70%)` });
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      sparks.push({
        x, y, vx: Math.cos(a) * (70 + Math.random() * 90), vy: Math.sin(a) * (70 + Math.random() * 90),
        life: 1, color: `hsl(${hue + Math.random() * 24 - 12} 92% 76%)`,
      });
    }
  }

  function update(dt) {
    if (paused) return;
    t += dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 2.6);
    if (shake > 0) shake = Math.max(0, shake - dt * 2.4);
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= Math.pow(0.12, dt); s.vy *= Math.pow(0.12, dt);
      s.life -= dt * 2;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      rings[i].r += dt * 78;
      rings[i].life -= dt * 2.2;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].y -= dt * 38;
      floats[i].life -= dt * 1.2;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
    if (state === 'over') { overAt += dt; return; }

    if (gold) {
      gold.ttl -= dt;
      if (gold.ttl <= 0) gold = null;
    }

    stepAcc += dt;
    if (stepAcc >= interval) {
      stepAcc -= interval;
      step();
    }
  }

  function cellCenter(x, y) {
    return [X0 + x * CELL + CELL / 2, Y0 + y * CELL + CELL / 2];
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#071019');
    g.addColorStop(0.55, '#05090f');
    g.addColorStop(1, '#080714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const aGlow = ctx.createRadialGradient(X0, Y0 + ROWS * CELL, 20, X0, Y0 + ROWS * CELL, 320);
    aGlow.addColorStop(0, 'rgba(92, 225, 255, .11)');
    aGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = aGlow;
    ctx.fillRect(0, 0, W / 2, H);

    const bGlow = ctx.createRadialGradient(X0 + COLS * CELL, Y0, 20, X0 + COLS * CELL, Y0, 320);
    bGlow.addColorStop(0, 'rgba(255, 122, 162, .1)');
    bGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bGlow;
    ctx.fillRect(W / 2, 0, W / 2, H);

    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 26, .78)';
    rrect(ctx, X0, Y0, COLS * CELL, ROWS * CELL, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 200, 255, .11)';
    ctx.lineWidth = 1;
    rrect(ctx, X0 + 0.5, Y0 + 0.5, COLS * CELL - 1, ROWS * CELL - 1, 12);
    ctx.stroke();
    ctx.restore();

    // 中线：让两个人一眼看出自己那一半
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 190, 230, .12)';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(X0 + COLS * CELL / 2, Y0 + 6);
    ctx.lineTo(X0 + COLS * CELL / 2, Y0 + ROWS * CELL - 6);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(120, 200, 220, .1)';
    for (let x = 0; x < COLS; x += 1) {
      for (let y = 0; y < ROWS; y += 1) {
        ctx.beginPath();
        ctx.arc(X0 + x * CELL + CELL / 2, Y0 + y * CELL + CELL / 2, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawOrbs() {
    const [ox, oy] = cellCenter(orb.x, orb.y);
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, 16);
    g.addColorStop(0, 'rgba(255, 250, 226, 1)');
    g.addColorStop(0.42, 'rgba(255, 200, 110, .9)');
    g.addColorStop(1, 'rgba(255, 179, 64, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 210, 130, ${0.3 + pulse * 0.4})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox, oy, 12 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();

    if (gold) {
      const [gx, gy] = cellCenter(gold.x, gold.y);
      const k = Math.max(0, gold.ttl / gold.max);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(t * 1.1);
      ctx.shadowColor = 'rgba(190, 160, 255, .95)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(206, 180, 255, .96)';
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(12, 0); ctx.lineTo(0, 12); ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      ctx.strokeStyle = `rgba(225, 205, 255, ${0.28 + k * 0.6})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(gx, gy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
    }
  }

  function drawSnake(s) {
    const p = state === 'over' ? 1 : Math.min(1, stepAcc / interval);
    for (let i = s.body.length - 1; i >= 0; i -= 1) {
      const c = s.body[i];
      const x = X0 + (c.px + (c.x - c.px) * p) * CELL + CELL / 2;
      const y = Y0 + (c.py + (c.y - c.py) * p) * CELL + CELL / 2;
      const k = i / Math.max(1, s.body.length - 1);
      const size = CELL * (0.8 - k * 0.24);
      ctx.save();
      if (!s.alive && s.flash > 0) ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 9));
      if (i === 0) {
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = s.color;
      ctx.globalAlpha *= i === 0 ? 1 : 0.35 + (1 - k) * 0.55;
      rrect(ctx, x - size / 2, y - size / 2, size, size, size * 0.3);
      ctx.fill();
      if (i === 0) {
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(255, 255, 255, .9)';
        rrect(ctx, x - size * 0.17, y - size * 0.17, size * 0.34, size * 0.34, size * 0.12);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    const a = snakes[0];
    const b = snakes[1];
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('A · ' + names.a, X0, 30);
    ctx.fillStyle = DUO_COLORS.a;
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(a.score), X0, 58);
    ctx.fillStyle = 'rgba(150, 180, 210, .45)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`长度 ${a.body.length}`, X0 + 74, 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150, 180, 210, .55)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('B · ' + names.b, X0 + COLS * CELL, 30);
    ctx.fillStyle = DUO_COLORS.b;
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(b.score), X0 + COLS * CELL, 58);
    ctx.fillStyle = 'rgba(150, 180, 210, .45)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(`长度 ${b.body.length}`, X0 + COLS * CELL - 74, 56);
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
      ctx.font = '700 14px ui-monospace, Consolas, monospace';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);

    drawBackground();
    drawOrbs();
    snakes.forEach(drawSnake);
    drawFx();
    drawHud();

    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = flash * 0.22;
      ctx.fillStyle = '#ff7aa2';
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

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { reset(); return; }
    const A = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
    const B = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (A[e.code]) {
      e.preventDefault();
      setDir('a', A[e.code][0], A[e.code][1]);
      return;
    }
    if (B[e.code]) {
      e.preventDefault();
      setDir('b', B[e.code][0], B[e.code][1]);
    }
  }

  window.addEventListener('keydown', onKey);
  root.querySelector('#duo-reset').addEventListener('click', () => reset());
  root.querySelector('#duo-names')?.addEventListener('click', () => { location.hash = '#duo'; });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: '双人区 · D1',
    name: '双蛇抢光',
    en: 'DUEL DEVOUR',
    tip: 'A 用 W A S D · B 用 ↑ ↓ ← →',
    accent: 'cyan',
    hold: 1600,
  });
  // 闪屏退场后再留 0.7 秒：两个人得先把手放到自己的键位上
  let startTimer = 0;
  splash.done.then(() => {
    startTimer = setTimeout(() => { paused = false; last = 0; }, 700);
  });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    if (overTimer) clearTimeout(overTimer);
    if (startTimer) clearTimeout(startTimer);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    stage.querySelector('.duel-over')?.remove();
  };
}
