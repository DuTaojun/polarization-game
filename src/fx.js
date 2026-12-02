// 界面微交互：卡片跟随鼠标的高光与轻微 3D 倾斜、切页入场动画。
// 只做观感，不参与任何玩法逻辑，出错也不影响游戏。

let installed = false;

export function installFx() {
  if (installed) return;
  installed = true;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) document.documentElement.dataset.reducedMotion = '1';

  let frame = 0;
  let pending = null;
  let current = null;

  document.addEventListener('pointermove', (event) => {
    const target = event.target.closest?.('.mode-card, .run-banner');
    if (!target) return;
    pending = { target, x: event.clientX, y: event.clientY };
    current = target;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!pending) return;
      const { target: card, x, y } = pending;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${x - rect.left}px`);
      card.style.setProperty('--my', `${y - rect.top}px`);

      // 减少动态效果时只保留高光，不做倾斜
      if (reduced) return;
      const rx = -((y - rect.top) / rect.height - 0.5) * 5;
      const ry = ((x - rect.left) / rect.width - 0.5) * 7;
      card.style.transform = `translateY(-4px) perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
  }, { passive: true });

  document.addEventListener('pointerout', (event) => {
    const card = event.target.closest?.('.mode-card, .run-banner');
    if (!card || card !== current) return;
    if (card.contains(event.relatedTarget)) return;
    card.style.transform = '';
    current = null;
  }, { passive: true });
}
