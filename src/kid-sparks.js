// 糖霜：从"手指点中的那一点"炸开的小颗粒。
// 和每个游戏自己的特效不是一回事——游戏画的是"我打中了什么"，
// 这个画的是"我的手指在这里按了一下"，所以起点永远是点击坐标。
// 八款游戏共用一份实现，各游戏只管在自己的 draw 里调 step/draw。

const CANDY = ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff', '#b98cff', '#ffd166'];

export function createSparks() {
  let bits = [];

  // power：1 是普通命中，1.8 左右是"完美"；糖霜的量跟着它走
  function burst(x, y, { color = null, count = 10, power = 1, spread = 2.9 } = {}) {
    const n = Math.round(count * Math.min(2, power));
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = (90 + Math.random() * 190) * power;
      bits.push({
        x, y,
        vx: Math.cos(a) * v * spread * 0.42,
        vy: Math.sin(a) * v * spread * 0.42 - 40,
        size: 2.2 + Math.random() * 3.4,
        life: 1,
        decay: 1.6 + Math.random() * 1.4,
        color: color || CANDY[Math.floor(Math.random() * CANDY.length)],
        spin: (Math.random() - 0.5) * 10,
        rot: Math.random() * Math.PI,
      });
    }
    if (bits.length > 260) bits = bits.slice(-260);
  }

  function step(dt) {
    for (const b of bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 620 * dt;
      b.vx *= Math.pow(0.06, dt);
      b.rot += b.spin * dt;
      b.life -= b.decay * dt;
    }
    bits = bits.filter((b) => b.life > 0);
  }

  function draw(ctx) {
    if (!bits.length) return;
    for (const b of bits) {
      const a = Math.max(0, Math.min(1, b.life));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = b.color;
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      // 小菱形比方块更像糖粒，转起来也更有"撒"的感觉
      const s = b.size * (0.7 + a * 0.5);
      ctx.fillRect(-s / 2, -s / 2, s, s * 0.72);
      ctx.restore();
    }
  }

  function clear() {
    bits = [];
  }

  return { burst, step, draw, clear, get count() { return bits.length; } };
}
