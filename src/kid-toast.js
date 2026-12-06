// 轻松区的小条幅：得到贴纸、玩够 20 分钟、每日一局盖章都用它。
// 只做一件事——从底部滑上来，停 3 秒，自己走掉。不打断操作、不弹窗。
// 标题和正文可能带着玩家昵称，所以只把这两段当文字写进去；图标是内部 SVG，照旧。
import { esc } from './esc.js';

let host = null;
let timer = 0;

export function kidToast({ icon = '★', title = '', text = '', tone = 'pink' } = {}) {
  if (typeof document === 'undefined') return;
  if (!host) {
    host = document.createElement('div');
    host.className = 'kid-toast-host';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }

  host.innerHTML = `
    <div class="kid-toast ${tone}">
      <span class="kid-toast-icon" aria-hidden="true">${icon}</span>
      <div class="kid-toast-copy">
        ${title ? `<b>${esc(title)}</b>` : ''}
        ${text ? `<span>${esc(text)}</span>` : ''}
      </div>
    </div>`;

  const el = host.firstElementChild;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));

  clearTimeout(timer);
  timer = setTimeout(() => {
    el.classList.remove('in');
    setTimeout(() => { if (host) host.innerHTML = ''; }, 320);
  }, 3200);
}
