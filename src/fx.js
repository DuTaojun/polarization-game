// 界面微交互：卡片跟随鼠标的高光、切页入场动画。
// 只做观感，不参与任何玩法逻辑，出错也不影响游戏。

let installed = false;

export function installFx() {
  if (installed) return;
  installed = true;

  let frame = 0;
  let pending = null;

  document.addEventListener('pointermove', (event) => {
    const card = event.target.closest?.('.mode-card');
    if (!card) return;
    pending = { card, x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!pending) return;
      const { card: target, x, y } = pending;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${x - rect.left}px`);
      target.style.setProperty('--my', `${y - rect.top}px`);
    });
  }, { passive: true });

  // 系统开了"减少动态效果"就不做入场位移
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.reducedMotion = '1';
  }
}
