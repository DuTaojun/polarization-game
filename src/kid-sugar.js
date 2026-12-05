// 指头上的糖霜：不管点在哪里，都从"手指落下的那一点"炸开几粒糖。
// 做法是一层 pointer-events:none 的透明画布盖在游戏画布上——
// 所以不用改任何一款游戏的绘制循环，二十款游戏自动都有。
import { createSparks } from './kid-sparks.js';

const CANDY = ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff', '#b98cff', '#ffd166'];

export function installSugar(stage) {
  if (!stage) return () => {};
  const layer = document.createElement('canvas');
  layer.className = 'sugar-layer';
  layer.setAttribute('aria-hidden', 'true');
  stage.appendChild(layer);
  const ctx = layer.getContext('2d');
  const sparks = createSparks();

  let raf = 0;
  let last = performance.now();
  let w = 0;
  let h = 0;

  const fit = () => {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = rect.width;
    h = rect.height;
    layer.width = Math.round(w * dpr);
    layer.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    ctx.clearRect(0, 0, w, h);
    sparks.step(dt);
    sparks.draw(ctx);
    // 没有粒子时停掉循环，别让每个页面都常驻一个 rAF
    if (sparks.count > 0) raf = requestAnimationFrame(frame);
    else raf = 0;
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = stage.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    sparks.burst(e.clientX - rect.left, e.clientY - rect.top, {
      count: 7,
      power: 0.95,
      color: CANDY[Math.floor(Math.random() * CANDY.length)],
    });
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  window.addEventListener('pointerdown', onDown, true);
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  fit();

  return () => {
    window.removeEventListener('pointerdown', onDown, true);
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    layer.remove();
  };
}
