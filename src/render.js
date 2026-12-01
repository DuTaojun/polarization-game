// 共用光路渲染器。三种玩法用同一套绘制函数，保证视觉统一。
// 画布内部坐标系固定 900 x 340，实际显示尺寸由 CSS 缩放。

export const CW = 900;
export const CH = 340;
export const BEAM_Y = 170;

const COLORS = {
  ink: '#3a3a36',
  muted: '#6b6a64',
  blue: '#185fa5',
  blueFill: '#e6f1fb',
  teal: '#0f6e56',
  tealFill: '#e1f5ee',
  amber: '#854f0b',
  amberFill: '#faeeda',
  violet: '#534ab7',
  violetFill: '#eeedfe',
  gray: '#b4b2a9',
  grayFill: '#f1efe8',
};

function line(ctx, x1, y1, x2, y2, color, width = 1.5, dash = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, color = COLORS.muted, size = 12, align = 'center') {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${size}px -apple-system, "Microsoft YaHei", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

// 光束：亮度决定粗细与透明度，颜色统一用琥珀色
export function drawBeam(ctx, x1, x2, value, y = BEAM_Y) {
  if (value <= 1e-6) {
    line(ctx, x1, y, x2, y, '#d8d6ce', 1, [4, 5]);
    return;
  }
  const w = 2 + value * 16;
  ctx.save();
  ctx.strokeStyle = `rgba(218, 138, 30, ${0.3 + value * 0.7})`;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

// 竖直光束：迷宫模式里 PBS 反射向上走的光路
export function drawBeamVertical(ctx, x, y1, y2, value) {
  if (value <= 1e-6) {
    line(ctx, x, y1, x, y2, '#d8d6ce', 1, [4, 5]);
    return;
  }
  const w = 2 + value * 16;
  ctx.save();
  ctx.strokeStyle = `rgba(218, 138, 30, ${0.3 + value * 0.7})`;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.restore();
}

// 元件通用绘制：type = polarizer | quarter | half | pbs | unknown
export function drawElement(ctx, x, y, type, angle = 0, opts = {}) {
  const r = opts.radius || 40;
  const locked = !!opts.locked;
  const active = !!opts.active;
  const rad = (angle * Math.PI) / 180;
  const stroke = locked ? COLORS.gray : COLORS.blue;
  const fill = locked ? COLORS.grayFill : COLORS.blueFill;

  if (type === 'pbs') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.violetFill;
    ctx.strokeStyle = COLORS.violet;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
    ctx.strokeRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
    ctx.restore();
    line(ctx, x - r * 0.55, y - r * 0.55, x + r * 0.55, y + r * 0.55, COLORS.violet, 2);
    text(ctx, 'PBS', x, y + r + 18, COLORS.violet, 11);
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = active ? COLORS.tealFill : fill;
  ctx.fill();
  ctx.strokeStyle = active ? COLORS.teal : stroke;
  ctx.lineWidth = active ? 2.5 : 1.5;
  ctx.stroke();
  ctx.restore();

  if (type === 'polarizer' || type === 'unknown') {
    const dx = Math.cos(rad) * r;
    const dy = -Math.sin(rad) * r;
    line(ctx, x - dx, y - dy, x + dx, y + dy, stroke, 3);
    const nx = -Math.sin(rad) * 8;
    const ny = -Math.cos(rad) * 8;
    for (const k of [-0.5, 0.5]) {
      line(ctx, x - dx * k + nx, y - dy * k + ny, x + dx * k + nx, y + dy * k + ny,
        locked ? COLORS.gray : '#378add', 1.5);
    }
  } else if (type === 'quarter' || type === 'half') {
    const dx = Math.cos(rad) * r;
    const dy = -Math.sin(rad) * r;
    const color = type === 'quarter' ? COLORS.violet : COLORS.amber;
    line(ctx, x - dx, y - dy, x + dx, y + dy, color, 3);
    line(ctx, x + dx * 0.6 - dy * 0.25, y + dy * 0.6 + dx * 0.25,
      x + dx * 0.6 + dy * 0.25, y + dy * 0.6 - dx * 0.25, color, 2);
    text(ctx, type === 'quarter' ? 'λ/4' : 'λ/2', x, y + r + 18, color, 11);
  }

  if (type === 'unknown') {
    ctx.save();
    ctx.fillStyle = COLORS.violet;
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y);
    ctx.restore();
  }

  if (opts.showAngle) {
    text(ctx, `${Math.round(((angle % 180) + 180) % 180)}°`, x, y - r - 16, stroke, 11);
  }
  if (opts.label) {
    text(ctx, opts.label, x, y + r + 18, COLORS.muted, 11);
  }
  if (locked) {
    text(ctx, '固定', x, y + r + 18, COLORS.muted, 11);
  }
}

// 手柄：跟随元件角度，用于拖拽
export function handlePosition(x, y, angle, radius = 62) {
  const rad = (angle * Math.PI) / 180;
  return { x: x + Math.cos(rad) * radius, y: y - Math.sin(rad) * radius };
}

export function drawHandle(ctx, x, y, angle, radius = 62) {
  const p = handlePosition(x, y, angle, radius);
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.blue;
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  return p;
}

// 探测器：矩形 + 亮度条 + 读数
export function drawDetector(ctx, x, y, value, opts = {}) {
  const w = 30;
  const h = 84;
  ctx.save();
  ctx.fillStyle = COLORS.grayFill;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = `rgba(24, 95, 165, ${0.12 + value * 0.88})`;
  ctx.fillRect(x - w / 2, y + h / 2 - h * value, w, h * value);
  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  ctx.restore();
  text(ctx, opts.label || '探测器', x, y + h / 2 + 20, COLORS.muted, 11);
  if (opts.showValue) {
    text(ctx, value.toFixed(3), x, y - h / 2 - 18, COLORS.blue, 14);
  }
}

// 光源
export function drawSource(ctx, x, y, label = '自然光') {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.amberFill;
  ctx.fill();
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x, y + 42, COLORS.amber, 11);
}

// 清空画布
export function clear(ctx) {
  ctx.clearRect(0, 0, CW, CH);
}

export const C = COLORS;
