// 涂鸦板：想画什么就画什么。六种颜色、三种笔粗、橡皮、撤销、清空、存成图片。
// 这一间没有输赢，也没有难度——玩就是目的。
import { openSplash } from './splash.js';
import {
  kidHead, kidNotes, localPoint, makeFit, patchKidRecord, readKidRecord,
} from './kid-kit.js';

const W = 1000;
const H = 660;
const INK_SCALE = 2;

const COLORS = ['#ff7aa2', '#ffb340', '#ffe066', '#4ee0b0', '#5cc8ff', '#b98cff', '#f4f8ff'];
const SIZES = [4, 10, 22];

export function mountDoodle(root) {
  const count0 = Number(readKidRecord('doodle').count) || 0;

  root.innerHTML = `
    ${kidHead({
      index: 'K8',
      name: '涂鸦板',
      en: 'DOODLE',
      desc: '六种颜色、三种笔粗，还有橡皮和撤销。<b>画完可以存成图片</b>，发给别人看。这里没有输赢，也没有时间。',
      record: count0 ? `${count0} 张` : '',
      recordLabel: '画过',
    })}
    <div class="play-bar doodle-bar">
      <div class="doodle-tools">
        <div class="doodle-swatches" role="group" aria-label="颜色">
          ${COLORS.map((c, i) => `<button type="button" class="doodle-swatch${i === 3 ? ' on' : ''}" style="--sw:${c}" data-color="${c}" aria-label="颜色 ${i + 1}"></button>`).join('')}
        </div>
        <div class="doodle-sizes" role="group" aria-label="笔粗">
          ${SIZES.map((s, i) => `<button type="button" class="doodle-size${i === 1 ? ' on' : ''}" data-size="${s}" aria-label="笔粗 ${s}"><i style="width:${Math.min(16, s)}px;height:${Math.min(16, s)}px"></i></button>`).join('')}
        </div>
        <button type="button" class="ghost" id="doodle-erase">橡皮</button>
      </div>
      <div class="play-actions">
        <button type="button" class="ghost" id="doodle-undo">撤销</button>
        <button type="button" class="ghost" id="doodle-clear">清空</button>
        <button type="button" class="primary" id="doodle-save">存成图片</button>
      </div>
    </div>
    <div class="stage play-stage doodle-stage" id="doodle-stage">
      <canvas id="doodle-canvas" aria-label="涂鸦板：用手指或鼠标画画"></canvas>
    </div>
    ${kidNotes([
      ['怎么画', '按住就能画，松开就停笔。手指、鼠标、触控笔都行。'],
      ['画错了', '点「撤销」退回一笔，或者换橡皮擦掉一小块。要整张重来就点「清空」。'],
      ['存下来', '画完点「存成图片」，会下载一张 PNG，可以发给爸爸妈妈或者当头像。'],
    ])}
  `;

  const canvas = root.querySelector('#doodle-canvas');
  const ctx = canvas.getContext('2d');
  const stage = root.querySelector('#doodle-stage');
  const fit = makeFit(canvas, W, H);

  const ink = document.createElement('canvas');
  ink.width = W * INK_SCALE;
  ink.height = H * INK_SCALE;
  const ictx = ink.getContext('2d');

  let color = COLORS[3];
  let size = SIZES[1];
  let erasing = false;
  let strokes = [];
  let current = null;
  let cursor = null;
  let dirty = true;
  let raf = 0;

  function drawPaper() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1222');
    g.addColorStop(1, '#070b14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(124, 168, 255, .07)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 四角的小标记，像一张真的画纸
    ctx.strokeStyle = 'rgba(124, 168, 255, .18)';
    ctx.lineWidth = 1.4;
    const m = 18;
    const l = 22;
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(x + l * dx, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + l * dy);
      ctx.stroke();
    }
  }

  function strokePath(c, stroke) {
    const pts = stroke.points;
    if (!pts.length) return;
    c.beginPath();
    if (pts.length === 1) {
      c.arc(pts[0].x, pts[0].y, stroke.size / 2, 0, Math.PI * 2);
      c.fillStyle = stroke.color;
      c.fill();
      return;
    }
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  }

  function rebuild() {
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    ictx.setTransform(INK_SCALE, 0, 0, INK_SCALE, 0, 0);
    ictx.lineCap = 'round';
    ictx.lineJoin = 'round';
    for (const stroke of strokes) {
      ictx.save();
      ictx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
      ictx.strokeStyle = stroke.color;
      ictx.fillStyle = stroke.color;
      ictx.lineWidth = stroke.size;
      strokePath(ictx, stroke);
      ictx.restore();
    }
    dirty = true;
  }

  function paintSegment(stroke, from, to) {
    ictx.save();
    ictx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    ictx.strokeStyle = stroke.color;
    ictx.lineWidth = stroke.size;
    ictx.lineCap = 'round';
    ictx.lineJoin = 'round';
    ictx.beginPath();
    ictx.moveTo(from.x, from.y);
    ictx.lineTo(to.x, to.y);
    ictx.stroke();
    ictx.restore();
    dirty = true;
  }

  function render() {
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    drawPaper();
    ctx.drawImage(ink, 0, 0, W, H);

    if (cursor) {
      ctx.save();
      ctx.strokeStyle = erasing ? 'rgba(255, 255, 255, .7)' : color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, Math.max(6, size / 2 + 2), 0, Math.PI * 2);
      ctx.stroke();
      if (erasing) {
        ctx.fillStyle = 'rgba(255, 255, 255, .12)';
        ctx.fill();
      }
      ctx.restore();
    }
    dirty = false;
  }

  function loop() {
    if (dirty) render();
    raf = requestAnimationFrame(loop);
  }

  function startDraw(p) {
    current = {
      color,
      size,
      erase: erasing,
      points: [{ x: p.x, y: p.y }],
    };
    strokes.push(current);
    dirty = true;
  }

  function extend(p) {
    if (!current) return;
    const lastPoint = current.points[current.points.length - 1];
    const d = Math.hypot(p.x - lastPoint.x, p.y - lastPoint.y);
    if (d < 1.6) return;
    current.points.push({ x: p.x, y: p.y });
    paintSegment(current, lastPoint, { x: p.x, y: p.y });
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = localPoint(canvas, e, W, H);
    cursor = p;
    startDraw(p);
    render();
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = localPoint(canvas, e, W, H);
    cursor = p;
    if (current) extend(p);
    render();
  });

  const stop = () => {
    if (!current) return;
    // 只点了一下、没有拖动：补一个点，让笔迹看得见
    if (current.points.length === 1) {
      const p = current.points[0];
      paintSegment(current, p, { x: p.x + 0.6, y: p.y + 0.6 });
    }
    current = null;
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', () => {
    if (current) stop();
    cursor = null;
    render();
  });

  // 颜色
  const swatches = root.querySelectorAll('.doodle-swatch');
  swatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      color = btn.dataset.color;
      erasing = false;
      root.querySelector('#doodle-erase').classList.remove('on');
      swatches.forEach((b) => b.classList.toggle('on', b === btn));
      render();
    });
  });

  // 笔粗
  const sizeBtns = root.querySelectorAll('.doodle-size');
  sizeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      size = Number(btn.dataset.size);
      sizeBtns.forEach((b) => b.classList.toggle('on', b === btn));
      render();
    });
  });

  // 橡皮
  const eraseBtn = root.querySelector('#doodle-erase');
  eraseBtn.addEventListener('click', () => {
    erasing = !erasing;
    eraseBtn.classList.toggle('on', erasing);
    if (erasing) swatches.forEach((b) => b.classList.remove('on'));
    else swatches.forEach((b) => b.classList.toggle('on', b.dataset.color === color));
    render();
  });

  root.querySelector('#doodle-undo').addEventListener('click', () => {
    if (!strokes.length) return;
    strokes.pop();
    rebuild();
    render();
  });

  root.querySelector('#doodle-clear').addEventListener('click', () => {
    if (!strokes.length) return;
    strokes = [];
    rebuild();
    render();
  });

  root.querySelector('#doodle-save').addEventListener('click', () => {
    // 存之前先把光标圈藏掉，别把圆圈也存进图里
    const keep = cursor;
    cursor = null;
    render();
    canvas.toBlob((blob) => {
      cursor = keep;
      if (!blob) {
        render();
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `实验场涂鸦-${stamp}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const prev = Number(readKidRecord('doodle').count) || 0;
      const rec = patchKidRecord('doodle', { count: prev + 1 });
      const el = root.querySelector('#kid-best');
      if (el) el.textContent = `${rec.count} 张`;
      render();
    }, 'image/png');
  });

  const ro = new ResizeObserver(() => { fit(); render(); });
  ro.observe(canvas);
  fit();
  rebuild();
  render();
  loop();

  const splash = openSplash(stage, {
    index: 'K8',
    name: '涂鸦板',
    en: 'DOODLE',
    tip: '按住就画 · <b>画完能存下来</b>',
    accent: 'violet',
    hold: 1300,
  });

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
