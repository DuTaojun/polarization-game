// 童趣区共用件：难度档、纪录读写、页头与操作条。
// 八款小游戏都从这里取，保证「轻松 / 挑战」在八个页面里是同一个意思：
//   轻松 = 不会输，慢一点、目标大一点，时间到就结算；
//   挑战 = 有失败条件，快一点，分数进纪录。
// 只有五款真的分难度；音阶琴和涂鸦板没有输赢，页面上会明说。

const LEVEL_KEY = 'playlab.kids.level.v1';

export function getKidLevel() {
  try {
    return localStorage.getItem(LEVEL_KEY) === 'hard' ? 'hard' : 'easy';
  } catch {
    return 'easy';
  }
}

export function setKidLevel(level) {
  const next = level === 'hard' ? 'hard' : 'easy';
  try {
    localStorage.setItem(LEVEL_KEY, next);
  } catch {
    // 隐私模式：本次会话内有效即可
  }
  return next;
}

export function isEasy() {
  return getKidLevel() === 'easy';
}

// 纪录统一放在 playlab.<id>.v1；不同游戏用的字段不同（best / bestMoves / bestLen）
export function readKidRecord(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playlab.${id}.v1`) || 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function patchKidRecord(id, patch) {
  const next = { ...readKidRecord(id), ...patch };
  try {
    localStorage.setItem(`playlab.${id}.v1`, JSON.stringify(next));
  } catch {
    // 写不进去也不影响本局
  }
  return next;
}

export function readKidBest(id) {
  const n = Number(readKidRecord(id).best);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// 分数类：更高更好
export function saveKidBest(id, value) {
  const best = Math.max(readKidBest(id), Math.floor(value));
  patchKidRecord(id, { best });
  return best;
}

// 步数类：更少更好（0 表示还没记录）
export function saveKidLeast(id, field, value) {
  const prev = Number(readKidRecord(id)[field]) || 0;
  const next = prev > 0 ? Math.min(prev, Math.floor(value)) : Math.floor(value);
  patchKidRecord(id, { [field]: next });
  return next;
}

export const CANDY = ['#ff7aa2', '#ffb340', '#4ee0b0', '#5cc8ff', '#b98cff', '#ffd166'];

export function kidHead({ index, name, en, desc, record = '', recordLabel = '最高分' }) {
  return `
    <div class="play-head kid-head">
      <div>
        <div class="eyebrow">童趣区 · ${index} · ${en}</div>
        <h1>${name}</h1>
        <p>${desc}</p>
      </div>
      <div class="play-stat">
        <b id="kid-best">${record || '—'}</b>
        <span>${recordLabel}</span>
      </div>
    </div>`;
}

function levelToggle() {
  return `
        <div class="kid-level" role="group" aria-label="难度">
          <button type="button" data-level="easy">轻松</button>
          <button type="button" data-level="hard">挑战</button>
        </div>`;
}

export function kidBar({ legend = '', resetId = 'kid-reset', toggle = true, extra = '' } = {}) {
  return `
    <div class="play-bar">
      <div class="kid-legend">${legend}</div>
      <div class="play-actions">
        ${toggle ? levelToggle() : '<span class="kid-noluck">没有输赢，慢慢玩</span>'}
        ${extra}
        <button type="button" class="ghost" id="${resetId}">重开 <kbd>R</kbd></button>
      </div>
    </div>`;
}

export function bindKidLevel(root, onChange) {
  const box = root.querySelector('.kid-level');
  if (!box) return;
  const paint = () => {
    const level = getKidLevel();
    box.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.level === level;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };
  box.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.dataset.level === getKidLevel()) return;
    setKidLevel(btn.dataset.level);
    paint();
    if (typeof onChange === 'function') onChange(getKidLevel());
  });
  paint();
}

export function kidNotes(cells) {
  return `<div class="play-notes">${cells
    .map(([title, body]) => `<div class="note-cell"><b>${title}</b><p>${body}</p></div>`)
    .join('')}</div>`;
}

// 画布按容器宽度等比缩放，返回 fit；绘制时用 canvas.width / W 做缩放
export function makeFit(canvas, W, H) {
  return function fit() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.width * (H / W) * dpr);
  };
}

export function localPoint(canvas, e, W, H) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}

export function rrect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function rnd(a, b) {
  return a + Math.random() * (b - a);
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}
