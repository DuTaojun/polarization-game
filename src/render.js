// 共用光路渲染器。所有光路玩法用同一套绘制函数，保证视觉统一；取景器不走这里，它画的是场景。
// 画布内部坐标系固定 900 x 340，实际显示尺寸由 CSS 缩放。
// 视觉：深色实验室 + 霓虹光路，光束带辉光，元件像发光的玻璃圆盘。

export const CW = 900;
export const CH = 340;
export const BEAM_Y = 170;

const COLORS = {
  ink: '#e7edff',
  muted: '#8b97b8',
  blue: '#5aa9ff',
  blueFill: 'rgba(90, 169, 255, .12)',
  teal: '#2ee6a8',
  tealFill: 'rgba(46, 230, 168, .14)',
  amber: '#ffb340',
  amberFill: 'rgba(255, 179, 64, .12)',
  violet: '#b18cff',
  violetFill: 'rgba(177, 140, 255, .12)',
  gray: '#8391b5',
  grayFill: 'rgba(110, 124, 158, .18)',
  core: '#fff4d6',
  grid: 'rgba(110, 160, 255, .055)',
};

const FONT = '-apple-system, "Microsoft YaHei", sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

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

function text(ctx, str, x, y, color = COLORS.muted, size = 12, align = 'center', mono = false) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

// 角度小标签：深色底 + 同色描边，落在深色画布上不会糊成一团
function badge(ctx, cx, cy, str, color) {
  ctx.save();
  ctx.font = `11px ${MONO}`;
  const w = ctx.measureText(str).width + 14;
  const h = 19;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const r = 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(6, 11, 20, .88)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.globalAlpha = .55;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, cx, cy + 0.5);
  ctx.restore();
}

// 一条带辉光的光束：外晕 + 主体 + 高亮芯
function beamStroke(ctx, drawPath, value, horizontal) {
  const w = 2 + value * 15;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.shadowColor = 'rgba(255, 150, 40, .9)';
  ctx.shadowBlur = 28;
  ctx.strokeStyle = `rgba(255, 150, 40, ${0.08 + value * 0.2})`;
  ctx.lineWidth = w * 2.7;
  drawPath();
  ctx.stroke();

  ctx.shadowBlur = 14;
  ctx.strokeStyle = `rgba(255, 178, 64, ${0.5 + value * 0.45})`;
  ctx.lineWidth = w;
  drawPath();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = `rgba(255, 246, 220, ${0.3 + value * 0.7})`;
  ctx.lineWidth = Math.max(1, w * 0.34);
  drawPath();
  ctx.stroke();
  ctx.restore();
  void horizontal;
}

// 光束：亮度决定粗细与辉光强度，颜色统一用琥珀色
export function drawBeam(ctx, x1, x2, value, y = BEAM_Y) {
  if (value <= 1e-6) {
    line(ctx, x1, y, x2, y, 'rgba(124, 168, 255, .22)', 1, [4, 6]);
    return;
  }
  beamStroke(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
  }, value, true);
}

// 竖直光束：迷宫模式里 PBS 反射向上走的光路
export function drawBeamVertical(ctx, x, y1, y2, value) {
  if (value <= 1e-6) {
    line(ctx, x, y1, x, y2, 'rgba(124, 168, 255, .22)', 1, [4, 6]);
    return;
  }
  beamStroke(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
  }, value, false);
}

// 读数进区间时给末段光路叠一层绿色：不用看数字也知道"停对了"
export function tintBeam(ctx, x1, x2, rgb = '46, 230, 168', alpha = 0.32, y = BEAM_Y) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
  ctx.shadowColor = `rgba(${rgb}, .9)`;
  ctx.shadowBlur = 26;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

// 元件通用绘制：type = polarizer | quarter | half | pbs | unknown
export function drawElement(ctx, x, y, type, angle = 0, opts = {}) {
  const r = opts.radius || 40;
  const locked = !!opts.locked;
  const active = !!opts.active;
  const rad = (angle * Math.PI) / 180;
  const accent = type === 'unknown' ? COLORS.violet : (locked ? COLORS.gray : COLORS.blue);
  const glow = type === 'unknown'
    ? 'rgba(177, 140, 255, .95)'
    : (locked ? 'rgba(91, 103, 132, .55)' : 'rgba(90, 169, 255, .85)');
  const stateColor = active ? COLORS.teal : accent;
  const stateGlow = active ? 'rgba(46, 230, 168, .95)' : glow;

  if (type === 'pbs') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, 'rgba(177, 140, 255, .34)');
    g.addColorStop(1, 'rgba(70, 60, 140, .12)');
    ctx.fillStyle = g;
    ctx.strokeStyle = COLORS.violet;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = 'rgba(177, 140, 255, .95)';
    ctx.shadowBlur = 20;
    const s = r * 0.8;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(177, 140, 255, .9)';
    ctx.shadowBlur = 14;
    line(ctx, x - r * 0.55, y - r * 0.55, x + r * 0.55, y + r * 0.55, COLORS.violet, 2);
    ctx.restore();
    text(ctx, 'PBS', x, y + r + 18, COLORS.violet, 11);
    return;
  }

  // 玻璃圆盘：径向渐变 + 外发光
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  if (active) {
    grad.addColorStop(0, 'rgba(46, 230, 168, .26)');
    grad.addColorStop(1, 'rgba(10, 40, 34, .35)');
  } else if (type === 'unknown') {
    grad.addColorStop(0, 'rgba(177, 140, 255, .3)');
    grad.addColorStop(1, 'rgba(26, 16, 48, .6)');
  } else if (locked) {
    grad.addColorStop(0, 'rgba(120, 136, 168, .2)');
    grad.addColorStop(1, 'rgba(18, 24, 38, .55)');
  } else {
    grad.addColorStop(0, 'rgba(90, 169, 255, .26)');
    grad.addColorStop(1, 'rgba(10, 24, 46, .5)');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = stateColor;
  ctx.lineWidth = active ? 2.4 : 1.4;
  ctx.shadowColor = stateGlow;
  ctx.shadowBlur = active ? 26 : 16;
  ctx.stroke();
  ctx.restore();

  // 内圈装饰
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r - 6, 0, Math.PI * 2);
  ctx.strokeStyle = active ? 'rgba(46, 230, 168, .28)' : 'rgba(124, 168, 255, .2)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 5]);
  ctx.stroke();
  ctx.restore();

  if (type === 'polarizer') {
    // 偏振片：透振轴方向一条粗线 + 两侧平行细线
    const dx = Math.cos(rad) * r;
    const dy = -Math.sin(rad) * r;
    ctx.save();
    ctx.shadowColor = stateGlow;
    ctx.shadowBlur = 14;
    line(ctx, x - dx, y - dy, x + dx, y + dy, stateColor, 3);
    ctx.restore();

    const nx = -Math.sin(rad) * 8;
    const ny = -Math.cos(rad) * 8;
    for (const k of [-0.5, 0.5]) {
      line(ctx, x - dx * k + nx, y - dy * k + ny, x + dx * k + nx, y + dy * k + ny,
        locked ? 'rgba(120, 136, 168, .5)' : 'rgba(120, 196, 255, .6)', 1.4);
    }
  } else if (type === 'quarter' || type === 'half') {
    // 波片：快轴一条线 + 标明相位延迟
    const dx = Math.cos(rad) * r;
    const dy = -Math.sin(rad) * r;
    const color = type === 'quarter' ? COLORS.violet : COLORS.amber;
    ctx.save();
    ctx.shadowColor = type === 'quarter' ? 'rgba(177, 140, 255, .95)' : 'rgba(255, 179, 64, .95)';
    ctx.shadowBlur = 16;
    line(ctx, x - dx, y - dy, x + dx, y + dy, color, 3);
    line(ctx, x + dx * 0.6 - dy * 0.25, y + dy * 0.6 + dx * 0.25,
      x + dx * 0.6 + dy * 0.25, y + dy * 0.6 - dx * 0.25, color, 2);
    ctx.restore();
    text(ctx, type === 'quarter' ? 'λ/4' : 'λ/2', x, y + r + 18, color, 11);
  }

  if (type === 'unknown') {
    // 黑盒：不暴露快轴方向，只留一个问号和一圈虚线
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 13, 0, Math.PI * 2);
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = 'rgba(177, 140, 255, .6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.violet;
    ctx.shadowColor = 'rgba(177, 140, 255, 1)';
    ctx.shadowBlur = 24;
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y + 1);
    ctx.restore();
  }

  if (opts.showAngle) {
    // 锁定的元件没有手柄，标签放上方；可拖动的放手柄正对面，避免被圆点盖住
    const bx = locked ? x : x - Math.cos(rad) * (r + 34);
    const by = locked ? y - r - 20 : y + Math.sin(rad) * (r + 34);
    badge(ctx, bx, by, `${Math.round(((angle % 180) + 180) % 180)}°`,
      active ? COLORS.teal : (locked ? COLORS.gray : COLORS.blue));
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
  // 外圈脉冲
  ctx.beginPath();
  ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(92, 225, 255, .16)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(p.x - 2, p.y - 3, 1, p.x, p.y, 9);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, '#9ee9ff');
  g.addColorStop(1, '#2b9fe0');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(92, 225, 255, .95)';
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 250, 255, .9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  return p;
}

// 探测器：矩形 + 亮度条 + 读数
export function drawDetector(ctx, x, y, value, opts = {}) {
  const w = 32;
  const h = opts.height || 86;
  const left = x - w / 2;
  const top = y - h / 2;

  ctx.save();
  // 外壳
  ctx.fillStyle = 'rgba(8, 14, 26, .92)';
  ctx.shadowColor = 'rgba(92, 225, 255, .35)';
  ctx.shadowBlur = 18;
  ctx.fillRect(left, top, w, h);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(124, 168, 255, .38)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(left, top, w, h);

  // 亮度填充
  if (value > 0.001) {
    const fh = h * Math.min(1, value);
    const g = ctx.createLinearGradient(0, top + h - fh, 0, top + h);
    g.addColorStop(0, 'rgba(200, 255, 245, .95)');
    g.addColorStop(0.5, 'rgba(92, 225, 255, .85)');
    g.addColorStop(1, 'rgba(46, 230, 168, .75)');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(92, 225, 255, .9)';
    ctx.shadowBlur = 16;
    ctx.fillRect(left + 3, top + h - fh, w - 6, fh);
    ctx.shadowBlur = 0;
  }

  // 刻度
  ctx.strokeStyle = 'rgba(124, 168, 255, .22)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const ty = top + (h / 4) * i;
    ctx.beginPath();
    ctx.moveTo(left + 3, ty);
    ctx.lineTo(left + 9, ty);
    ctx.stroke();
  }

  // 内发光边
  ctx.strokeStyle = 'rgba(92, 225, 255, .3)';
  ctx.strokeRect(left + 2.5, top + 2.5, w - 5, h - 5);
  ctx.restore();

  if (opts.labelRight) {
    text(ctx, opts.label || '探测器', x + w / 2 + 9, y, COLORS.muted, 11, 'left');
  } else {
    text(ctx, opts.label || '探测器', x, y + h / 2 + 20, COLORS.muted, 11);
  }
  if (opts.showValue) {
    ctx.save();
    ctx.fillStyle = '#eaf7ff';
    ctx.font = `13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(92, 225, 255, .9)';
    ctx.shadowBlur = 14;
    ctx.fillText(value.toFixed(3), x, y - h / 2 - 18);
    ctx.restore();
  }
}

// 光源
export function drawSource(ctx, x, y, label = '自然光') {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 2, x, y, 44);
  g.addColorStop(0, 'rgba(255, 235, 190, .95)');
  g.addColorStop(0.35, 'rgba(255, 179, 64, .45)');
  g.addColorStop(1, 'rgba(255, 179, 64, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, 20, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40, 28, 12, .9)';
  ctx.fill();
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 1.5;
  ctx.shadowColor = 'rgba(255, 179, 64, .95)';
  ctx.shadowBlur = 22;
  ctx.stroke();
  ctx.restore();

  // 中心高光
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#fff6dc';
  ctx.shadowColor = 'rgba(255, 240, 200, 1)';
  ctx.shadowBlur = 26;
  ctx.fill();
  ctx.restore();

  text(ctx, label, x, y + 48, COLORS.amber, 11);
}

// 清屏：铺深色实验室底 + 网格 + 地平线辉光
// t 给了就加一层随时间流动的扫描光带和悬浮光尘；不给则保持完全静态（老调用不用改）。
export function clear(ctx, t = 0) {
  ctx.clearRect(0, 0, CW, CH);

  const g = ctx.createLinearGradient(0, 0, 0, CH);
  g.addColorStop(0, '#0b1424');
  g.addColorStop(0.55, '#070d18');
  g.addColorStop(1, '#05080f');
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CW, CH);

  // 网格
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x <= CW; x += 45) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, CH);
    ctx.stroke();
  }
  for (let y = 0; y <= CH; y += 45) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(CW, y + 0.5);
    ctx.stroke();
  }

  // 缓慢横移的扫描光带：让画布"活着"，但不抢光束的注意力
  if (t > 0) {
    const span = CW + 320;
    const sx = ((t * 46) % span) - 160;
    const sweep = ctx.createLinearGradient(sx - 110, 0, sx + 110, 0);
    sweep.addColorStop(0, 'rgba(92, 225, 255, 0)');
    sweep.addColorStop(0.5, 'rgba(92, 225, 255, .055)');
    sweep.addColorStop(1, 'rgba(92, 225, 255, 0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(sx - 110, 0, 220, CH);
  }

  // 光束所在的水平带，像实验台的一条灯带
  const band = ctx.createLinearGradient(0, BEAM_Y - 70, 0, BEAM_Y + 70);
  band.addColorStop(0, 'rgba(92, 225, 255, 0)');
  band.addColorStop(0.5, 'rgba(92, 225, 255, .05)');
  band.addColorStop(1, 'rgba(92, 225, 255, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, BEAM_Y - 70, CW, 140);

  // 悬浮光尘：位置由固定序列算出，不占随机数，重绘也不会闪
  if (t > 0) {
    for (let i = 0; i < MOTES.length; i += 1) {
      const m = MOTES[i];
      const x = (m.x + t * m.sp * 9) % CW;
      const y = m.y + Math.sin(t * 0.6 + i) * 7;
      const a = 0.1 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7));
      ctx.beginPath();
      ctx.fillStyle = `rgba(160, 220, 255, ${a})`;
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 四角取景框，给画布一点仪器取景器的感觉
  ctx.strokeStyle = 'rgba(92, 225, 255, .16)';
  ctx.lineWidth = 1.5;
  const pad = 14;
  const len = 20;
  const corners = [
    [pad, pad, 1, 1],
    [CW - pad, pad, -1, 1],
    [pad, CH - pad, 1, -1],
    [CW - pad, CH - pad, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }

  // 四角暗角
  const vig = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.2, CW / 2, CH / 2, CW * 0.62);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, .45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, CW, CH);
  ctx.restore();
}

const MOTES = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 137.5) % CW,
  y: 34 + ((i * 91) % (CH - 68)),
  sp: 0.2 + ((i * 37) % 100) / 220,
  r: 0.7 + ((i * 53) % 10) / 9,
}));

// 目标读数线：探测器旁边一条绿色虚线，告诉玩家"停在这"
export function drawTargetLine(ctx, x, target, height = 84) {
  const y = BEAM_Y + height / 2 - height * target;
  ctx.save();
  // 先铺一条暗色底线：目标线常常落在光束上，没有底衬会被辉光吃掉
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(4, 8, 14, .72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 44, y);
  ctx.lineTo(x + 44, y);
  ctx.stroke();

  ctx.strokeStyle = '#2ee6a8';
  ctx.shadowColor = 'rgba(46, 230, 168, .9)';
  ctx.shadowBlur = 12;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 42, y);
  ctx.lineTo(x + 42, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 左端一个小三角指向目标线：读数条和题面已经写了「目标」，这里不再重复文字，
  // 避免标签贴着探测器或压在光束上。
  ctx.beginPath();
  ctx.moveTo(x - 56, y - 5);
  ctx.lineTo(x - 44, y);
  ctx.lineTo(x - 56, y + 5);
  ctx.closePath();
  ctx.fillStyle = '#7dffd4';
  ctx.shadowColor = 'rgba(46, 230, 168, .9)';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.restore();
}

// 保持进度环：绕元件画一圈，玩家能直接看到"还差多久"
export function drawHoldRing(ctx, x, y, progress, radius = 52, color = '#2ee6a8') {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, progress)));
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

export const C = COLORS;
