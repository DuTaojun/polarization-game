// 取景器里的五个场景，全部用 Canvas 程序化绘制，没有一张图片资源。
//
// 每个场景预渲染成三层，运行时只做 2~3 次 drawImage：
//   base  静态底图
//   glare 反光层（偏白/偏亮），按「反光残留比例」调 globalAlpha 叠上去
//   dim   压暗层（纯黑），按「主体丢失比例」叠上去——液晶屏那种会被转黑的就在这层
//
// 这样转偏振镜时画面是"连续变亮/变暗"，而不是换一张图。

export const CW = 900;
export const CH = 600;

function layer() {
  const el = document.createElement('canvas');
  el.width = CW;
  el.height = CH;
  return el;
}

// 固定种子：同一场景每次生成的散景位置一致，截图和数据才可复现
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function bokeh(g, x, y, r, rgb, a) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${rgb},${a})`);
  grad.addColorStop(0.55, `rgba(${rgb},${a * 0.45})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* ---------------- 橱窗 ---------------- */
const WIN = { x: 92, y: 96, w: 716, h: 372 };

function windowBase(g) {
  const rnd = seeded(11);

  const sky = g.createLinearGradient(0, 0, 0, CH);
  sky.addColorStop(0, '#06080f');
  sky.addColorStop(0.38, '#111a2c');
  sky.addColorStop(0.64, '#2a1d29');
  sky.addColorStop(1, '#09080d');
  g.fillStyle = sky;
  g.fillRect(0, 0, CW, CH);

  for (let i = 0; i < 16; i += 1) {
    const w = 34 + rnd() * 84;
    const h = 80 + rnd() * 190;
    g.fillStyle = `rgba(5,7,13,${0.6 + rnd() * 0.32})`;
    g.fillRect(i * 58 - 14, 300 - h, w, h + 70);
  }

  for (let i = 0; i < 9; i += 1) {
    bokeh(g, rnd() * CW, 110 + rnd() * 200, 16 + rnd() * 30,
      rnd() > 0.5 ? '255,196,120' : '150,190,255', 0.1 + rnd() * 0.14);
  }

  const { x, y, w, h } = WIN;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  const inner = g.createLinearGradient(x, y, x + w, y + h);
  inner.addColorStop(0, '#33200f');
  inner.addColorStop(0.45, '#5a3319');
  inner.addColorStop(1, '#1d1209');
  g.fillStyle = inner;
  g.fillRect(x, y, w, h);

  bokeh(g, x + w * 0.72, y + h * 0.16, 220, '255,186,110', 0.3);

  g.fillStyle = 'rgba(20,10,4,.4)';
  for (let i = 1; i <= 3; i += 1) g.fillRect(x, y + (h / 4) * i, w, 4);

  const props = [
    { cx: x + 168, cy: y + 262, w: 118, h: 60, col: '#d8455f' },
    { cx: x + 358, cy: y + 254, w: 130, h: 70, col: '#e8b23c' },
    { cx: x + 556, cy: y + 264, w: 110, h: 52, col: '#3fb6a8' },
  ];
  for (const p of props) {
    g.save();
    g.shadowColor = 'rgba(255,180,90,.4)';
    g.shadowBlur = 26;
    g.fillStyle = p.col;
    roundRect(g, p.cx - p.w / 2, p.cy - p.h / 2, p.w, p.h, 9);
    g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.16)';
    roundRect(g, p.cx - p.w / 2 + 6, p.cy - p.h / 2 + 6, p.w - 12, p.h * 0.3, 5);
    g.fill();
  }

  const vig = g.createRadialGradient(x + w / 2, y + h / 2, 80, x + w / 2, y + h / 2, w * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.48)');
  g.fillStyle = vig;
  g.fillRect(x, y, w, h);
  g.restore();

  g.strokeStyle = '#0a0c13';
  g.lineWidth = 18;
  g.strokeRect(x, y, w, h);
  g.fillStyle = '#0a0c13';
  g.fillRect(x + w / 2 - 5, y, 10, h);
  g.strokeStyle = 'rgba(180,200,240,.1)';
  g.lineWidth = 1.5;
  g.strokeRect(x - 9, y - 9, w + 18, h + 18);

  const walk = g.createLinearGradient(0, 470, 0, CH);
  walk.addColorStop(0, '#141018');
  walk.addColorStop(1, '#07070b');
  g.fillStyle = walk;
  g.fillRect(0, 470, CW, CH - 470);

  for (let i = 0; i < 7; i += 1) {
    bokeh(g, 80 + rnd() * 740, 496 + rnd() * 74, 30 + rnd() * 40, '255,170,110', 0.08);
  }
}

function windowGlare(q) {
  const { x, y, w, h } = WIN;
  const rnd = seeded(13);
  q.save();
  q.beginPath();
  q.rect(x, y, w, h);
  q.clip();

  // 1) 整片天空倒影：大面积柔和渐变，玻璃整体泛白
  const sky = q.createLinearGradient(x, y, x + w * 0.34, y + h);
  sky.addColorStop(0, 'rgba(198,218,248,.64)');
  sky.addColorStop(0.45, 'rgba(140,168,214,.34)');
  sky.addColorStop(1, 'rgba(96,124,176,.1)');
  q.fillStyle = sky;
  q.fillRect(x, y, w, h);

  // 2) 对面楼的窗户：模糊的亮块。真实的玻璃倒影是虚的，不是硬条纹
  q.filter = 'blur(9px)';
  for (let i = 0; i < 7; i += 1) {
    const bw = 34 + rnd() * 46;
    const bh = 58 + rnd() * 120;
    const bx = x + 18 + rnd() * (w - 86);
    const by = y + 8 + rnd() * (h * 0.72);
    q.fillStyle = `rgba(236,244,255,${0.14 + rnd() * 0.2})`;
    q.fillRect(bx, by, bw, bh);
  }
  q.filter = 'none';

  // 3) 整块玻璃的一道柔光（镜面高光），斜着扫过
  q.save();
  q.translate(x + w * 0.5, y + h * 0.5);
  q.rotate(-0.36);
  const sheen = q.createLinearGradient(0, -h, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.44, 'rgba(255,255,255,.16)');
  sheen.addColorStop(0.56, 'rgba(255,255,255,.2)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = sheen;
  q.fillRect(-w, -h, w * 2, h * 2);
  q.restore();

  // 4) 街灯的暖色散景，混在反光里
  q.filter = 'blur(3px)';
  for (let i = 0; i < 6; i += 1) {
    bokeh(q, x + rnd() * w, y + rnd() * h, 22 + rnd() * 26, '255,192,120', 0.2);
  }
  q.filter = 'none';

  // 5) 顶部那道最强的反射（天空贴边）
  const top = q.createLinearGradient(0, y, 0, y + 130);
  top.addColorStop(0, 'rgba(226,238,255,.5)');
  top.addColorStop(1, 'rgba(226,238,255,0)');
  q.fillStyle = top;
  q.fillRect(x, y, w, 130);

  q.restore();
}

/* ---------------- 湖面 ---------------- */
const HORIZON = 336;
const SUN_X = 610;

function lakeBase(g) {
  const rnd = seeded(29);

  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#16233f');
  sky.addColorStop(0.42, '#3b4a6d');
  sky.addColorStop(0.72, '#a35a4a');
  sky.addColorStop(0.92, '#e08a4e');
  sky.addColorStop(1, '#f6c273');
  g.fillStyle = sky;
  g.fillRect(0, 0, CW, HORIZON);

  bokeh(g, SUN_X, HORIZON - 34, 150, '255,206,130', 0.46);
  g.fillStyle = '#ffe6b0';
  g.beginPath();
  g.arc(SUN_X, HORIZON - 34, 26, 0, Math.PI * 2);
  g.fill();

  for (let i = 0; i < 7; i += 1) {
    g.fillStyle = `rgba(255,190,150,${0.05 + rnd() * 0.08})`;
    roundRect(g, rnd() * CW - 60, 60 + rnd() * 190, 160 + rnd() * 260, 10 + rnd() * 12, 10);
    g.fill();
  }

  g.fillStyle = '#1b2438';
  g.beginPath();
  g.moveTo(0, HORIZON);
  g.lineTo(0, HORIZON - 46);
  g.lineTo(120, HORIZON - 78);
  g.lineTo(250, HORIZON - 40);
  g.lineTo(360, HORIZON - 66);
  g.lineTo(470, HORIZON - 30);
  g.lineTo(600, HORIZON - 58);
  g.lineTo(760, HORIZON - 34);
  g.lineTo(CW, HORIZON - 62);
  g.lineTo(CW, HORIZON);
  g.closePath();
  g.fill();

  const water = g.createLinearGradient(0, HORIZON, 0, CH);
  water.addColorStop(0, '#293f57');
  water.addColorStop(0.35, '#1d3145');
  water.addColorStop(1, '#0c1622');
  g.fillStyle = water;
  g.fillRect(0, HORIZON, CW, CH - HORIZON);

  g.strokeStyle = 'rgba(150,190,220,.09)';
  g.lineWidth = 1;
  for (let i = 0; i < 26; i += 1) {
    const yy = HORIZON + 8 + i * 10 + rnd() * 6;
    const spread = 40 + i * 26;
    g.beginPath();
    g.moveTo(SUN_X - spread + rnd() * 40, yy);
    g.lineTo(SUN_X + spread, yy + rnd() * 2);
    g.stroke();
  }

  g.fillStyle = 'rgba(96,116,116,.5)';
  for (let i = 0; i < 5; i += 1) {
    g.beginPath();
    g.ellipse(180 + rnd() * 520, 486 + rnd() * 78, 30 + rnd() * 46, 13 + rnd() * 16, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = '#0a1018';
  g.lineWidth = 3;
  for (let i = 0; i < 22; i += 1) {
    const bx = rnd() < 0.5 ? rnd() * 130 : 770 + rnd() * 120;
    const bh = 90 + rnd() * 150;
    g.beginPath();
    g.moveTo(bx, CH);
    g.quadraticCurveTo(bx + rnd() * 30 - 15, CH - bh * 0.6, bx + rnd() * 46 - 23, CH - bh);
    g.stroke();
  }
}

function lakeGlare(q) {
  const rnd = seeded(31);

  const col = q.createLinearGradient(SUN_X - 90, 0, SUN_X + 90, 0);
  col.addColorStop(0, 'rgba(255,214,150,0)');
  col.addColorStop(0.5, 'rgba(255,222,166,.72)');
  col.addColorStop(1, 'rgba(255,214,150,0)');
  q.fillStyle = col;
  q.beginPath();
  q.moveTo(SUN_X - 26, HORIZON);
  q.lineTo(SUN_X + 26, HORIZON);
  q.lineTo(SUN_X + 150, CH);
  q.lineTo(SUN_X - 150, CH);
  q.closePath();
  q.fill();

  for (let i = 0; i < 34; i += 1) {
    const t = i / 34;
    const yy = HORIZON + 6 + t * (CH - HORIZON);
    const half = 20 + t * 150;
    const jitter = (rnd() - 0.5) * 40;
    q.fillStyle = `rgba(255,236,196,${0.72 - t * 0.42})`;
    q.fillRect(SUN_X - half + jitter, yy, half * 2, 2 + t * 4);
  }
}

/* ---------------- 天空 ---------------- */
function skyBase(g) {
  const rnd = seeded(43);

  const grad = g.createLinearGradient(0, 0, 0, 470);
  grad.addColorStop(0, '#1d5fa8');
  grad.addColorStop(0.5, '#4b8fd0');
  grad.addColorStop(1, '#a8d4ef');
  g.fillStyle = grad;
  g.fillRect(0, 0, CW, 470);

  const clouds = [
    { cx: 210, cy: 132, s: 1.15 },
    { cx: 520, cy: 92, s: 0.85 },
    { cx: 720, cy: 190, s: 1.05 },
    { cx: 380, cy: 236, s: 0.7 },
    { cx: 90, cy: 272, s: 0.6 },
  ];
  for (const c of clouds) {
    for (let i = 0; i < 9; i += 1) {
      const dx = (i - 4.5) * 26 * c.s + (rnd() - 0.5) * 12;
      const dy = (rnd() - 0.5) * 20 * c.s;
      const r = (26 + rnd() * 22) * c.s;
      const gg = g.createRadialGradient(c.cx + dx, c.cy + dy, 0, c.cx + dx, c.cy + dy, r);
      gg.addColorStop(0, 'rgba(255,255,255,.97)');
      gg.addColorStop(0.62, 'rgba(238,246,255,.82)');
      gg.addColorStop(1, 'rgba(200,220,240,0)');
      g.fillStyle = gg;
      g.beginPath();
      g.arc(c.cx + dx, c.cy + dy, r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(110,142,176,.18)';
    g.beginPath();
    g.ellipse(c.cx, c.cy + 24 * c.s, 80 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.fillStyle = '#0d1b26';
  g.fillRect(0, 470, CW, CH - 470);

  const rndB = seeded(47);
  for (let i = 0; i < 12; i += 1) {
    const bw = 46 + rndB() * 70;
    const bh = 40 + rndB() * 130;
    const bx = i * 78;
    g.fillStyle = '#101f2b';
    g.fillRect(bx, 470 - bh, bw, bh);
    g.fillStyle = 'rgba(255,214,140,.45)';
    for (let r = 0; r < Math.floor(bh / 22); r += 1) {
      for (let c = 0; c < Math.floor(bw / 26); c += 1) {
        if (rndB() > 0.58) g.fillRect(bx + 8 + c * 24, 470 - bh + 10 + r * 20, 8, 9);
      }
    }
  }

  g.fillStyle = '#08141c';
  g.beginPath();
  g.ellipse(70, 472, 92, 54, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(842, 478, 78, 46, 0, 0, Math.PI * 2);
  g.fill();
}

function skyGlare(q) {
  // 天空散射是一整片雾，转对了才会退成深蓝
  const grad = q.createLinearGradient(0, 0, 0, 470);
  grad.addColorStop(0, 'rgba(214,232,248,.62)');
  grad.addColorStop(0.55, 'rgba(206,226,244,.74)');
  grad.addColorStop(1, 'rgba(190,214,236,.86)');
  q.fillStyle = grad;
  q.fillRect(0, 0, CW, 470);
}

/* ---------------- 屏幕 ---------------- */
const SCR = { x: 176, y: 104, w: 548, h: 336 };

function lcdBase(g) {
  const wall = g.createLinearGradient(0, 0, 0, CH);
  wall.addColorStop(0, '#0a0d14');
  wall.addColorStop(0.7, '#11161f');
  wall.addColorStop(1, '#080a0f');
  g.fillStyle = wall;
  g.fillRect(0, 0, CW, CH);

  const desk = g.createLinearGradient(0, 470, 0, CH);
  desk.addColorStop(0, '#1a1b20');
  desk.addColorStop(1, '#0c0d11');
  g.fillStyle = desk;
  g.fillRect(0, 470, CW, CH - 470);

  g.save();
  g.shadowColor = 'rgba(90,150,255,.26)';
  g.shadowBlur = 60;
  g.fillStyle = '#14161c';
  roundRect(g, SCR.x - 22, SCR.y - 22, SCR.w + 44, SCR.h + 44, 14);
  g.fill();
  g.restore();

  const { x, y, w, h } = SCR;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  const sc = g.createLinearGradient(x, y, x, y + h);
  sc.addColorStop(0, '#2f6fb8');
  sc.addColorStop(0.55, '#e6a05a');
  sc.addColorStop(1, '#2a1a2e');
  g.fillStyle = sc;
  g.fillRect(x, y, w, h);

  g.fillStyle = '#1b2333';
  g.beginPath();
  g.moveTo(x, y + h * 0.72);
  g.lineTo(x + w * 0.22, y + h * 0.5);
  g.lineTo(x + w * 0.44, y + h * 0.7);
  g.lineTo(x + w * 0.66, y + h * 0.46);
  g.lineTo(x + w, y + h * 0.68);
  g.lineTo(x + w, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fill();

  g.fillStyle = 'rgba(255,232,180,.88)';
  g.beginPath();
  g.arc(x + w * 0.72, y + h * 0.36, 26, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(255,255,255,.2)';
  roundRect(g, x + 28, y + h - 52, 180, 10, 5);
  g.fill();
  roundRect(g, x + 28, y + h - 32, 110, 8, 4);
  g.fill();
  g.restore();
}

function lcdGlare(q) {
  const { x, y, w, h } = SCR;
  q.save();
  q.beginPath();
  q.rect(x, y, w, h);
  q.clip();

  q.save();
  q.translate(x + w * 0.42, y + h * 0.34);
  q.rotate(-0.5);
  const bar = q.createLinearGradient(0, -46, 0, 46);
  bar.addColorStop(0, 'rgba(255,255,255,0)');
  bar.addColorStop(0.4, 'rgba(246,250,255,.9)');
  bar.addColorStop(0.5, 'rgba(255,255,255,.98)');
  bar.addColorStop(0.6, 'rgba(246,250,255,.88)');
  bar.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = bar;
  q.fillRect(-w, -48, w * 2, 96);
  q.restore();

  q.restore();
}

function lcdDim(k) {
  const { x, y, w, h } = SCR;
  k.fillStyle = '#000';
  k.fillRect(x, y, w, h);
}

/* ---------------- 车窗 ---------------- */
const GLASS = { x: 58, y: 44, w: CW - 110, h: CH - 96 };

function nightBase(g) {
  const rnd = seeded(61);

  const sky = g.createLinearGradient(0, 0, 0, CH);
  sky.addColorStop(0, '#0a0f1e');
  sky.addColorStop(0.55, '#161a2b');
  sky.addColorStop(1, '#080a12');
  g.fillStyle = sky;
  g.fillRect(0, 0, CW, CH);

  for (let i = 0; i < 12; i += 1) {
    const bw = 60 + rnd() * 80;
    const bh = 120 + rnd() * 220;
    g.fillStyle = 'rgba(10,14,24,.92)';
    g.fillRect(i * 82 - 10, CH - bh - 60, bw, bh);
  }

  const cols = ['255,64,120', '80,200,255', '255,190,80', '150,110,255'];
  for (let i = 0; i < 22; i += 1) {
    bokeh(g, rnd() * CW, 110 + rnd() * 330, 10 + rnd() * 34,
      cols[Math.floor(rnd() * 4)], 0.16 + rnd() * 0.2);
  }

  const road = g.createLinearGradient(0, 450, 0, CH);
  road.addColorStop(0, '#101018');
  road.addColorStop(1, '#05060a');
  g.fillStyle = road;
  g.fillRect(0, 450, CW, CH - 450);

  for (let i = 0; i < 5; i += 1) {
    const y = 478 + i * 24;
    const gr = g.createLinearGradient(0, y, CW, y);
    gr.addColorStop(0, 'rgba(255,80,80,0)');
    gr.addColorStop(0.4 + rnd() * 0.2, 'rgba(255,90,90,.45)');
    gr.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = gr;
    g.fillRect(0, y, CW, 3);
  }

  g.fillStyle = '#05060a';
  g.fillRect(0, 0, CW, 44);
  g.fillRect(0, CH - 52, CW, 52);
  g.fillRect(0, 0, 58, CH);
  g.fillRect(CW - 52, 0, 52, CH);

  g.fillStyle = '#0a0b10';
  g.beginPath();
  g.moveTo(58, 0);
  g.lineTo(152, 0);
  g.lineTo(58, 300);
  g.closePath();
  g.fill();

  g.fillStyle = 'rgba(160,190,220,.04)';
  g.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
}

function nightGlare(q) {
  const rnd = seeded(67);
  q.save();
  q.beginPath();
  q.rect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
  q.clip();

  for (let i = 0; i < 14; i += 1) {
    bokeh(q, 90 + rnd() * 740, 150 + rnd() * 380, 18 + rnd() * 42, '255,170,90', 0.15 + rnd() * 0.18);
  }

  q.strokeStyle = 'rgba(255,180,90,.45)';
  q.lineWidth = 3;
  q.beginPath();
  q.arc(300, 520, 120, Math.PI * 1.15, Math.PI * 1.85);
  q.stroke();

  q.fillStyle = 'rgba(255,200,150,.09)';
  q.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
  q.restore();
}

function nightDim(k) {
  k.fillStyle = '#04060d';
  k.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
}

/* ---------------- 组装 ---------------- */

const BUILDERS = {
  window: { base: windowBase, glare: windowGlare, dim: null },
  lake: { base: lakeBase, glare: lakeGlare, dim: null },
  sky: { base: skyBase, glare: skyGlare, dim: null },
  lcd: { base: lcdBase, glare: lcdGlare, dim: lcdDim },
  night: { base: nightBase, glare: nightGlare, dim: nightDim },
};

/** 按场景 id 生成三层离屏画布；id 不认识时退回橱窗，避免整页崩掉 */
export function buildScene(id) {
  const spec = BUILDERS[id] || BUILDERS.window;

  const base = layer();
  spec.base(base.getContext('2d'));

  const glare = layer();
  spec.glare(glare.getContext('2d'));

  let dim = null;
  if (spec.dim) {
    dim = layer();
    spec.dim(dim.getContext('2d'));
  }

  return { base, glare, dim };
}
