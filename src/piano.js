// 音阶琴：十二块彩色琴键，怎么敲都在调上。也可以玩「跟弹」——
// 听一遍，再照着敲回去，序列一次比一次长。这一间屋子没有输赢。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import {
  bindKidLevel, CANDY, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, readKidRecord, rrect,
} from './kid-kit.js';

const W = 980;
const H = 560;
const TOP = 104;
const BOTTOM = 24;
const SIDE = 40;
const GAP = 14;

const EASY = {
  rows: 2,
  freqs: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
  labels: ['1', '2', '3', '5', '6', '1·', '2·', '3·'],
  names: ['do', 're', 'mi', 'sol', 'la', 'do²', 're²', 'mi²'],
};

const HARD = {
  rows: 3,
  freqs: [261.63, 277.18, 293.66, 311.13, 329.63, 349.23, 369.99, 392.0, 415.3, 440.0, 466.16, 493.88],
  labels: ['1', '♯1', '2', '♯2', '3', '4', '♯4', '5', '♯5', '6', '♯6', '7'],
  names: ['do', 'di', 're', 'ri', 'mi', 'fa', 'fi', 'sol', 'si', 'la', 'li', 'ti'],
};

export function mountPiano(root) {
  const kit = () => (getKidLevel() === 'hard' ? HARD : EASY);
  const best0 = Number(readKidRecord('piano').bestLen) || 0;

  root.innerHTML = `
    ${kidHead({
      index: 'K7',
      name: '音阶琴',
      en: 'KEYS',
      desc: '十二块彩色琴键，<b>怎么敲都在调上</b>。想随便玩就自由弹；想动脑，切到「跟弹」——听一遍，再照着敲回去。',
      record: best0 ? `${best0} 音` : '',
      recordLabel: '最长跟弹',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot gentle"></i>怎么敲都好听</span>
        <span class="kid-chip"><i class="dot pair"></i>跟弹：听一遍 敲回去</span>`,
      extra: `
        <div class="kid-modes" role="group" aria-label="玩法">
          <button type="button" data-mode="free" class="on">自由弹</button>
          <button type="button" data-mode="follow">跟弹</button>
        </div>`,
    })}
    <div class="stage play-stage piano-stage" id="piano-stage">
      <canvas id="piano-canvas" aria-label="音阶琴：点击彩色琴键发声"></canvas>
    </div>
    ${kidNotes([
      ['自由弹', '每块颜色对应一个音，从低到高。乱敲也不会难听，因为它们本来就来自同一个音阶。'],
      ['跟弹怎么玩', '电脑先亮几个键、响一遍，然后轮到你照着敲回去。敲对了会再加一个音，越玩越长。'],
      ['敲错了不会结束', '跟弹里敲错只会重放一遍刚才那段，不算输，也没有次数限制。'],
    ])}
  `;

  const canvas = root.querySelector('#piano-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#piano-stage');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);

  let raf = 0;
  let last = 0;
  let paused = true;
  let t = 0;
  let mode = 'free';
  let phase = 'free';
  let phaseT = 0;
  let seq = [];
  let playI = 0;
  let inputI = 0;
  let bestLen = best0;
  let padRects = [];
  let lit = [];
  let ripples = [];
  let sparkles = [];
  let msg = '';
  let msgT = 0;

  function layout() {
    const k = kit();
    const cols = 4;
    const rows = k.rows;
    const total = k.freqs.length;
    const pw = (W - SIDE * 2 - GAP * (cols - 1)) / cols;
    const ph = (H - TOP - BOTTOM - GAP * (rows - 1)) / rows;
    padRects = [];
    for (let i = 0; i < total; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      padRects.push({
        x: SIDE + c * (pw + GAP),
        y: TOP + r * (ph + GAP),
        w: pw,
        h: ph,
        i,
      });
    }
    lit = new Array(total).fill(0);
  }

  function reset(modeNext) {
    layout();
    if (modeNext) mode = modeNext;
    phase = mode === 'follow' ? 'idle' : 'free';
    seq = [];
    playI = 0;
    inputI = 0;
    phaseT = 0;
    msg = '';
    msgT = 0;
    ripples = [];
    sparkles = [];
    lit = new Array(kit().freqs.length).fill(0);
  }

  function startFollow() {
    const k = kit();
    seq = [Math.floor(Math.random() * k.freqs.length)];
    phase = 'watch';
    playI = 0;
    phaseT = 0.7;
    msg = '听一遍';
    msgT = 1.4;
  }

  function replay(resetInput) {
    if (!seq.length) return;
    phase = 'watch';
    playI = 0;
    phaseT = 0.55;
    if (resetInput) inputI = 0;
    msg = '再听一次';
    msgT = 1.2;
  }

  function glow(pad) {
    lit[pad] = 1;
    ripples.push({ pad, t: 0 });
    const r = padRects[pad];
    for (let i = 0; i < 6; i += 1) {
      sparkles.push({
        x: r.x + r.w / 2 + (Math.random() - 0.5) * r.w * 0.5,
        y: r.y + r.h / 2 + (Math.random() - 0.5) * r.h * 0.5,
        vx: (Math.random() - 0.5) * 60,
        vy: -30 - Math.random() * 70,
        life: 1,
        color: CANDY[pad % CANDY.length],
      });
    }
  }

  function playPad(pad, gain = 0.5) {
    const k = kit();
    sfx.note(k.freqs[pad], { dur: 0.9, gain, type: 'triangle' });
    // 叠一个八度上的弱音，听起来更像琴
    sfx.note(k.freqs[pad] * 2, { dur: 0.5, gain: gain * 0.22, type: 'sine' });
    glow(pad);
  }

  function press(pad) {
    if (paused || pad == null) return;
    if (phase === 'free') {
      playPad(pad);
      return;
    }
    if (phase === 'idle') {
      playPad(pad);
      return;
    }
    if (phase !== 'input') {
      // 电脑正在演示，敲了也不打断，只给一个很轻的回应
      playPad(pad, 0.28);
      return;
    }
    playPad(pad);
    if (seq[inputI] === pad) {
      inputI += 1;
      if (inputI >= seq.length) {
        phase = 'success';
        phaseT = 0.9;
        bestLen = Math.max(bestLen, seq.length);
        try {
          const raw = readKidRecord('piano');
          localStorage.setItem('playlab.piano.v1', JSON.stringify({ ...raw, bestLen }));
        } catch {
          // 隐私模式忽略
        }
        bestEl.textContent = `${bestLen} 音`;
        sfx.clear();
        msg = `对了！${seq.length} 音`;
        msgT = 1.4;
      }
    } else {
      phase = 'fail';
      phaseT = 0.9;
      sfx.miss();
      msg = '没关系，再听一次';
      msgT = 1.6;
    }
  }

  function step(dt) {
    if (paused) return;
    t += dt;
    if (msgT > 0) msgT = Math.max(0, msgT - dt);

    for (let i = 0; i < lit.length; i += 1) {
      if (lit[i] > 0) lit[i] = Math.max(0, lit[i] - dt * 1.5);
    }
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      ripples[i].t += dt;
      if (ripples[i].t > 0.7) ripples.splice(i, 1);
    }
    for (let i = sparkles.length - 1; i >= 0; i -= 1) {
      const s = sparkles[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 60 * dt;
      s.life -= dt * 1.4;
      if (s.life <= 0) sparkles.splice(i, 1);
    }

    if (mode !== 'follow') return;

    if (phase === 'watch') {
      phaseT -= dt;
      if (phaseT <= 0) {
        if (playI < seq.length) {
          playPad(seq[playI], 0.55);
          playI += 1;
          phaseT = 0.52;
        } else {
          phase = 'input';
          inputI = 0;
          msg = '轮到你了';
          msgT = 1.3;
        }
      }
      return;
    }

    if (phase === 'success' || phase === 'fail') {
      phaseT -= dt;
      if (phaseT <= 0) {
        if (phase === 'success') {
          const k = kit();
          seq.push(Math.floor(Math.random() * k.freqs.length));
        }
        replay(true);
      }
    }
  }

  function drawPads() {
    const k = kit();
    for (const r of padRects) {
      const color = CANDY[r.i % CANDY.length];
      const on = lit[r.i] || 0;
      const dim = mode === 'follow' && phase === 'input' ? 0.55 : 1;

      ctx.save();
      const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      g.addColorStop(0, color);
      g.addColorStop(0.52, color);
      g.addColorStop(1, 'rgba(10, 14, 26, .9)');
      ctx.globalAlpha = (0.82 + on * 0.18) * dim;
      ctx.fillStyle = g;
      rrect(ctx, r.x, r.y, r.w, r.h, 18);
      ctx.fill();

      ctx.globalAlpha = 1;
      // 顶部一道高光，像琴键反光
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.18 + on * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x + 16, r.y + 4);
      ctx.lineTo(r.x + r.w - 16, r.y + 4);
      ctx.stroke();

      ctx.strokeStyle = on > 0
        ? `rgba(255, 255, 255, ${0.35 + on * 0.5})`
        : 'rgba(255, 255, 255, .12)';
      ctx.lineWidth = on > 0 ? 2.4 : 1.4;
      rrect(ctx, r.x, r.y, r.w, r.h, 18);
      ctx.stroke();

      if (on > 0) {
        ctx.save();
        ctx.globalAlpha = on * 0.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 34;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        rrect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 16);
        ctx.stroke();
        ctx.restore();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255, 255, 255, ${0.62 + on * 0.38})`;
      ctx.font = '700 30px ui-monospace, Consolas, monospace';
      ctx.fillText(k.labels[r.i], r.x + r.w / 2, r.y + r.h / 2 + 2);

      ctx.fillStyle = `rgba(235, 245, 255, ${0.34 + on * 0.45})`;
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillText(k.names[r.i], r.x + r.w / 2, r.y + r.h / 2 + 34);
      ctx.restore();
    }
    ctx.textBaseline = 'alphabetic';
  }

  function drawFx() {
    for (const rp of ripples) {
      const r = padRects[rp.pad];
      if (!r) continue;
      const p = rp.t / 0.7;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.strokeStyle = CANDY[rp.pad % CANDY.length];
      ctx.lineWidth = 2;
      rrect(ctx, r.x - p * 22, r.y - p * 22, r.w + p * 44, r.h + p * 44, 20 + p * 20);
      ctx.stroke();
      ctx.restore();
    }
    for (const s of sparkles) {
      ctx.globalAlpha = Math.max(0, s.life) * 0.8;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.6 * s.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .5)';
    ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
    ctx.fillText('LONGEST', 42, 46);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText(bestLen ? `${bestLen} 音` : '—', 42, 74);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 210, 240, .5)';
    ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
    ctx.fillText(mode === 'follow' ? '跟弹' : '自由弹', W - 42, 46);
    ctx.fillStyle = 'rgba(190, 210, 240, .45)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText(getKidLevel() === 'hard' ? '12 键 · 半音阶' : '8 键 · 五声音阶', W - 42, 72);

    if (msgT > 0 && msg) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, msgT * 3);
      ctx.fillStyle = phase === 'fail' ? '#ff9dae' : phase === 'success' ? '#7df3c4' : '#ffe4a8';
      ctx.font = '700 22px ui-monospace, Consolas, monospace';
      ctx.fillText(msg, W / 2, 62);
      ctx.globalAlpha = 1;
    }

    if (mode === 'follow' && seq.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190, 210, 240, .45)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      const done = phase === 'input' ? inputI : 0;
      ctx.fillText(`第 ${Math.min(seq.length, done + 1)} / ${seq.length} 个`, W / 2, 88);
    }
    ctx.restore();
  }

  function draw() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0c1120');
    g.addColorStop(0.6, '#0a0e1a');
    g.addColorStop(1, '#070a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 五线谱的暗示
    ctx.strokeStyle = 'rgba(140, 180, 235, .05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const y = 120 + i * 22;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    drawPads();
    drawFx();
    drawHud();
  }

  function frame(ts) {
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function padAt(x, y) {
    for (const r of padRects) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.i;
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (paused) return;
    const p = localPoint(canvas, e, W, H);
    press(padAt(p.x, p.y));
  });

  root.querySelectorAll('.kid-modes button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.mode;
      if (next === mode) return;
      root.querySelectorAll('.kid-modes button').forEach((b) => b.classList.toggle('on', b === btn));
      reset(next);
      if (next === 'follow') startFollow();
    });
  });

  function onKey(e) {
    if (e.key === 'r' || e.key === 'R') {
      reset(mode);
      if (mode === 'follow') startFollow();
    }
  }
  window.addEventListener('keydown', onKey);
  root.querySelector('#kid-reset').addEventListener('click', () => {
    reset(mode);
    if (mode === 'follow') startFollow();
  });
  bindKidLevel(root, () => {
    reset(mode);
    if (mode === 'follow') startFollow();
  });

  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  draw();

  const splash = openSplash(stage, {
    index: 'K7',
    name: '音阶琴',
    en: 'KEYS',
    tip: '随便敲 · <b>怎么敲都好听</b>',
    accent: 'amber',
    hold: 1300,
  });
  splash.done.then(() => { paused = false; last = 0; });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
  };
}
