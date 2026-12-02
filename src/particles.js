// 轻量粒子：命中时在探测器上炸一圈，失手时在检偏器上散一团红光。
// 只是观感，不影响任何判定；粒子数组上限写死，避免长时间挂机涨内存。

const MAX = 140;

export function spawnBurst(list, x, y, opts = {}) {
  const count = opts.count ?? 18;
  const color = opts.color || '46, 230, 168';
  const speed = opts.speed ?? 150;
  const gravity = opts.gravity ?? 120;
  for (let i = 0; i < count; i += 1) {
    if (list.length >= MAX) list.shift();
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.9);
    list.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.25,
      life: 0,
      max: 0.45 + Math.random() * 0.5,
      size: 1.2 + Math.random() * 2.4,
      color,
      gravity,
    });
  }
}

export function stepBurst(list, dt) {
  const s = dt / 1000;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life += s;
    if (p.life >= p.max) {
      list.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * s;
    p.vx *= 0.985;
    p.x += p.vx * s;
    p.y += p.vy * s;
  }
}

export function drawBurst(ctx, list) {
  if (!list.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of list) {
    const k = 1 - p.life / p.max;
    ctx.beginPath();
    ctx.fillStyle = `rgba(${p.color}, ${0.85 * k})`;
    ctx.shadowColor = `rgba(${p.color}, ${0.9 * k})`;
    ctx.shadowBlur = 12;
    ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function clearBurst(list) {
  list.length = 0;
}
