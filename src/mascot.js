// 吉祥物：从 logo 那个圆脸变出来的小家伙，跟着玩家在童趣区里走。
// 它不说话（六岁不认字），只换表情：平常眯眼笑，破了纪录转个圈，
// 没接住就趴一下再起来。表情用 data-mood 切 CSS，不改 SVG 结构。

export function mascotHTML(mood = 'idle', extraClass = '') {
  return `
    <div class="mascot ${extraClass}" data-mood="${mood}" aria-hidden="true">
      <svg viewBox="0 0 72 72">
        <ellipse class="m-shadow" cx="36" cy="66" rx="17" ry="3.2"/>
        <path class="m-body" d="M36 6c15 0 25 9.6 25 24 0 16.4-11 30-25 30S11 46.4 11 30C11 15.6 21 6 36 6z"/>
        <g class="m-face">
          <g class="m-eyes-open">
            <ellipse cx="27" cy="31" rx="4.4" ry="5.2"/>
            <ellipse cx="45" cy="31" rx="4.4" ry="5.2"/>
          </g>
          <g class="m-eyes-happy">
            <path d="M21 32q6-7 12 0" fill="none" stroke-width="3.4" stroke-linecap="round"/>
            <path d="M39 32q6-7 12 0" fill="none" stroke-width="3.4" stroke-linecap="round"/>
          </g>
          <g class="m-eyes-sad">
            <path d="M22 29l10 4M50 29l-10 4" fill="none" stroke-width="3.2" stroke-linecap="round"/>
          </g>
          <path class="m-mouth m-mouth-idle" d="M30 42q6 5 12 0" fill="none" stroke-width="3" stroke-linecap="round"/>
          <path class="m-mouth m-mouth-happy" d="M26 40q10 12 20 0z"/>
          <path class="m-mouth m-mouth-sad" d="M30 46q6-5 12 0" fill="none" stroke-width="3" stroke-linecap="round"/>
        </g>
        <circle class="m-cheek" cx="19" cy="40" r="4"/>
        <circle class="m-cheek" cx="53" cy="40" r="4"/>
      </svg>
    </div>`;
}

// 换表情，happy/sad 会自动在 1.6 秒后回到 idle
const timers = new WeakMap();

export function setMascotMood(root, mood = 'idle', hold = 1600) {
  const el = root?.querySelector?.('.mascot') || root;
  if (!el || !el.dataset) return;
  el.dataset.mood = mood;
  clearTimeout(timers.get(el));
  if (mood === 'idle') return;
  timers.set(el, setTimeout(() => { el.dataset.mood = 'idle'; }, hold));
}
