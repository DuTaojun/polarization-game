// 拍手节奏：跟着节拍，在拍点落下的那一下敲下去。
// 只有一块大按钮，没有组合键——这是全家里唯一一款"大人和小孩能一起拍"的游戏。
// 判定用音频时钟算，不用帧率，所以卡不卡都不会影响准头。
import { sfx } from './audio.js';
import { openSplash } from './splash.js';
import { awardSticker } from './kid-stickers.js';
import { setMascotMood } from './mascot.js';
import { createSparks } from './kid-sparks.js';
import {
  bindKidLevel, clamp, getKidLevel, kidBar, kidHead, kidNotes,
  localPoint, makeFit, readKidBest, rrect, saveKidBest,
} from './kid-kit.js';

const W = 900;
const H = 560;
const CX = W / 2;
const CY = 336;
const PAD_R = 74;

const CFG = {
  easy: { bpm: 78, beats: 16, rests: 0, lives: 0, window: 0.3, perfect: 0.09, good: 0.17 },
  hard: { bpm: 104, beats: 24, rests: 5, lives: 3, window: 0.26, perfect: 0.075, good: 0.15 },
};

const HUE = ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff'];

export function mountClap(root) {
  const cfg = () => CFG[getKidLevel()];
  const best0 = readKidBest('clap');

  root.innerHTML = `
    ${kidHead({
      index: 'K10',
      name: '拍手节奏',
      en: 'CLAP',
      desc: '圈缩到最小的时候<b>拍下去</b>。不用按键——点屏幕、拍空格都算，拍在正中间分数最高。',
      record: best0 || '',
      recordLabel: '最高分',
      skill: '节奏感 · 等一等',
    })}
    ${kidBar({
      legend: `
        <span class="kid-chip"><i class="dot mole"></i>正中间 完美</span>
        <span class="kid-chip"><i class="dot tile"></i>差一点 也算</span>
        <span class="kid-chip"><i class="dot idle"></i>空拍不扣分，慢慢跟</span>`,
    })}
    <div class="stage play-stage clap-stage" id="clap-stage">
      <canvas id="clap-canvas" aria-label="拍手节奏：圈缩到最小时点击屏幕"></canvas>
    </div>
    ${kidNotes([
      ['怎么玩', '每一拍都有一个圈从外往里收。收到最小的那一刻点一下屏幕，就拍准了。'],
      ['别抢拍', '看见圈才拍通常就晚了。跟着底鼓的"咚"声走，把点屏幕当成回声，不在前面等。'],
      ['拍歪了', '早一点晚一点都算"还行"，不会中断。整段拍完才结算，可以一段一段练。'],
    ])}
  `;

  const canvas = root.querySelector('#clap-canvas');
  const stage = root.querySelector('#clap-stage');
  const ctx = canvas.getContext('2d');
  const bestEl = root.querySelector('#kid-best');
  const fit = makeFit(canvas, W, H);
  const sparks = createSparks();

  let raf = 0;
  let last = 0;
  let t = 0;
  let paused = true;
  let state = 'run';
  let overT = 0;
  let clock = 0;
  let beatDur = 60 / 78;
  let notes = [];
  let judged = [];
  let next = 0;
  let combo = 0;
  let maxCombo = 0;
  let perfect = 0;
  let good = 0;
  let missed = 0;
  let lives = 3;
  let score = 0;
  let best = best0;
  let flash = 0;
  let judge = null;       // { text, kind, at }
  let pulses = [];
  let beatIndex = -1;

  function buildNotes() {
    const c = cfg();
    notes = [];
    judged = [];
    for (let i = 0; i < c.beats; i += 1) {
      notes.push(i);
    }
    // 挑战档挖掉几个拍子当休止：不能一直机械地拍，得听
    for (let r = 0; r < c.rests; r += 1) {
      const idx = 3 + Math.floor(Math.random() * (notes.length - 6));
      notes.splice(idx, 1);
    }
    judged = notes.map(() => null);
  }

  function reset() {
    clock = 0;
    beatDur = 60 / cfg().bpm;
    buildNotes();
    next = 0;
    combo = 0;
    maxCombo = 0;
    perfect = 0;
    good = 0;
    missed = 0;
    lives = cfg().lives || 0;
    score = 0;
    state = 'run';
    overT = 0;
    judge = null;
    pulses = [];
    flash = 0;
    beatIndex = -1;
    sparks.clear();
  }

  const noteTime = (i) => (notes[i] + 1) * beatDur;

  function tap(event) {
    if (state !== 'run') {
      if (overT > 0.6) { reset(); return; }
      return;
    }
    const p = event ? localPoint(canvas, event, W, H) : { x: CX, y: CY };
    // 找离现在最近、还没判定的拍子
    let bestI = -1;
    let bestD = Infinity;
    for (let i = 0; i < notes.length; i += 1) {
      if (judged[i]) continue;
      const d = Math.abs(clock - noteTime(i));
      if (d < bestD) { bestD = d; bestI = i; }
    }
    const c = cfg();
    if (bestI >= 0 && bestD <= c.window) {
      const kind = bestD <= c.perfect ? 'perfect' : bestD <= c.good ? 'good' : 'ok';
      judged[bestI] = kind;
      if (kind === 'perfect') { perfect += 1; score += 120; }
      else if (kind === 'good') { good += 1; score += 80; }
      else { score += 40; }
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      judge = {
        text: kind === 'perfect' ? '完美' : kind === 'good' ? '不错' : '跟上了',
        kind,
        at: clock,
      };
      pulses.push({ x: p.x, y: p.y, r: 18, life: 1, kind });
      sparks.burst(p.x, p.y, {
        color: kind === 'perfect' ? '#4ee0b0' : '#ffd166',
        count: kind === 'perfect' ? 14 : 8,
        power: kind === 'perfect' ? 1.3 : 1,
      });
      if (kind === 'perfect') sfx.ladder(Math.min(8, combo));
      else sfx.pop(1 + combo * 0.04);
      setMascotMood(root, kind === 'perfect' ? 'happy' : 'idle', 900);
      if (judged.every(Boolean)) finish();
    } else {
      // 空拍：不扣分，只是这一下不算
      judge = { text: '空拍', kind: 'miss', at: clock };
      sfx.nope();
      combo = 0;
      if (cfg().lives) {
        lives -= 1;
        if (lives <= 0) finish();
      }
    }
    flash = 1;
  }

  function finish() {
    if (state === 'over') return;
    state = 'over';
    overT = 0;
    const total = notes.length;
    const hit = perfect + good + (judged.filter((v) => v === 'ok').length);
    const acc = total ? Math.round((hit / total) * 100) : 0;
    score += Math.round(acc * 6);
    const prev = best;
    best = saveKidBest('clap', score);
    bestEl.textContent = best || '—';
    if (score > prev) awardSticker('拍手节奏破了纪录');
    sfx.finish(acc >= 70);
    setMascotMood(root, acc >= 70 ? 'happy' : 'sad', 2200);
    if (acc >= 70) {
      for (let i = 0; i < 40; i += 1) {
        sparks.burst(CX + (Math.random() - 0.5) * 360, CY + (Math.random() - 0.5) * 180, {
          count: 4, power: 1.2, color: HUE[i % 4],
        });
      }
    }
  }

  function step(dt) {
    if (state !== 'run') {
      overT += dt;
      return;
    }
    clock += dt;

    // 到点没拍：记漏
    while (next < notes.length && clock > noteTime(next) + cfg().window) {
      if (!judged[next]) {
        judged[next] = 'miss';
        missed += 1;
        combo = 0;
        if (cfg().lives) {
          lives -= 1;
          if (lives <= 0) { finish(); return; }
        }
      }
      next += 1;
    }

    const bi = Math.floor(clock / beatDur);
    if (bi !== beatIndex) {
      beatIndex = bi;
      // 底鼓只在有音符的拍子上响，空拍留白
      const idx = notes.indexOf(bi);
      if (idx >= 0 && !judged[idx]) sfx.kick();
    }
  }

  function draw() {
    // 内部按 W×H 画，画布像素按 CSS 宽度缩放
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 地面光晕
    const g = ctx.createRadialGradient(CX, CY, 10, CX, CY, 300);
    g.addColorStop(0, 'rgba(92, 225, 255, .12)');
    g.addColorStop(1, 'rgba(92, 225, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // HUD
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 210, 240, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('SCORE', 24, 34);
    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(String(score), 24, 62);
    ctx.fillStyle = 'rgba(190, 210, 240, .45)';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillText(`${cfg().bpm} BPM · ${notes.length} 拍`, 24, 84);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 210, 240, .5)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.fillText('连击', W - 24, 34);
    ctx.fillStyle = combo > 0 ? '#4ee0b0' : '#8fa4c4';
    ctx.font = '700 26px ui-monospace, Consolas, monospace';
    ctx.fillText(`×${combo}`, W - 24, 62);

    if (cfg().lives) {
      for (let i = 0; i < cfg().lives; i += 1) {
        ctx.fillStyle = i < lives ? '#ff7a8e' : 'rgba(255, 122, 142, .18)';
        ctx.beginPath();
        ctx.arc(W / 2 - (cfg().lives - 1) * 9 + i * 18, 32, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 进度条：这一局还剩多少拍
    const done = judged.filter(Boolean).length;
    const p = notes.length ? done / notes.length : 0;
    ctx.fillStyle = 'rgba(190, 210, 240, .12)';
    rrect(ctx, 24, H - 26, W - 48, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#5cc8ff';
    rrect(ctx, 24, H - 26, (W - 48) * p, 6, 3);
    ctx.fill();

    // 四个灯：下一个拍子落在第几个上，就亮哪个
    for (let i = 0; i < 4; i += 1) {
      const x = CX + (i - 1.5) * 132;
      const on = next < notes.length && notes[next] % 4 === i;
      ctx.fillStyle = on ? `rgba(92, 225, 255, .9)` : 'rgba(124, 168, 255, .16)';
      ctx.beginPath();
      ctx.arc(x, 150, on ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 主按钮
    const c = cfg();
    const pulse = state === 'run' ? 0.5 + 0.5 * Math.sin(t * (c.bpm / 60) * Math.PI) : 0.5;
    ctx.save();
    ctx.translate(CX, CY);
    ctx.fillStyle = 'rgba(10, 22, 32, .92)';
    ctx.beginPath();
    ctx.arc(0, 0, PAD_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.3 + pulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, PAD_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(180, 240, 255, ${0.7 + flash * 0.3})`;
    ctx.font = '700 40px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('拍', 0, 14);
    ctx.restore();

    // 下一个拍：一个圈从大收到小，收到按钮边缘时正好是拍点
    if (state === 'run' && next < notes.length && clock > noteTime(next) - beatDur * 1.6) {
      const dt = noteTime(next) - clock;
      const k = clamp(dt / (beatDur * 1.6), 0, 1);
      const r = PAD_R + k * 170;
      ctx.strokeStyle = `rgba(78, 224, 176, ${0.15 + (1 - k) * 0.6})`;
      ctx.lineWidth = 2 + (1 - k) * 3;
      ctx.beginPath();
      ctx.arc(CX, CY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 拍下去的水波
    for (const q of pulses) {
      ctx.strokeStyle = q.kind === 'perfect'
        ? `rgba(78, 224, 176, ${q.life * 0.7})`
        : `rgba(255, 209, 102, ${q.life * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    sparks.draw(ctx);

    // 判定字
    if (judge && clock - judge.at < 0.55) {
      const a = clamp(1 - (clock - judge.at) / 0.55, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = judge.kind === 'perfect' ? '#4ee0b0' : judge.kind === 'miss' ? '#8fa4c4' : '#ffd166';
      ctx.font = '700 22px ui-monospace, Consolas, monospace';
      ctx.fillText(judge.text, CX, CY - PAD_R - 26 - (1 - a) * 14);
      ctx.globalAlpha = 1;
    }

    if (state === 'over') {
      const a = Math.min(1, overT * 2.2);
      const total = notes.length;
      const hit = perfect + good + judged.filter((v) => v === 'ok').length;
      const acc = total ? Math.round((hit / total) * 100) : 0;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(5, 9, 18, .88)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190, 210, 240, .6)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      ctx.fillText(acc >= 85 ? 'PERFECT RUN' : acc >= 70 ? 'NICE RUN' : 'ONE MORE TIME', W / 2, H / 2 - 116);
      ctx.fillStyle = '#eef5ff';
      ctx.font = '700 64px ui-monospace, Consolas, monospace';
      ctx.fillText(String(score), W / 2, H / 2 - 40);
      ctx.fillStyle = 'rgba(190, 210, 240, .65)';
      ctx.font = '600 14px ui-monospace, Consolas, monospace';
      ctx.fillText(`准头 ${acc}% · 完美 ${perfect} · 不错 ${good} · 漏 ${missed}`, W / 2, H / 2 + 6);
      ctx.fillStyle = 'rgba(190, 210, 240, .45)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      ctx.fillText(`最高 ${best || score} · 最长连击 ×${maxCombo}`, W / 2, H / 2 + 36);
      const pl = 0.6 + 0.4 * Math.sin(t * 3.2);
      ctx.fillStyle = `rgba(78, 224, 176, ${0.55 + pl * 0.4})`;
      ctx.font = '600 15px ui-monospace, Consolas, monospace';
      ctx.fillText('点一下 再来一段', W / 2, H / 2 + 96);
      ctx.restore();
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) {
      t += dt;
      flash = Math.max(0, flash - dt * 3.4);
      for (const q of pulses) { q.r += dt * 260; q.life -= dt * 1.8; }
      pulses = pulses.filter((q) => q.life > 0);
      sparks.step(dt);
      step(dt);
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(e); });
  const keyHandler = (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      tap(null);
    } else if (e.key === 'r' || e.key === 'R') {
      reset();
    }
  };
  window.addEventListener('keydown', keyHandler);
  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);
  fit();
  reset();
  bestEl.textContent = best || '—';

  const splash = openSplash(stage, {
    index: 'K10', name: '拍手节奏', en: 'CLAP ALONG', tip: '圈收到最小时拍下去', accent: 'amber',
  });
  splash.done.then(() => { paused = false; last = performance.now(); });

  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', keyHandler);
    splash.finish();
  };
}
