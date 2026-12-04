// 开机流程：遮罩 + 标志逐笔描出 + 标题落位 + 淡出露出菜单。
// 任意点击/按键/右上 SKIP 都能立刻结束；同一会话只播一次。
import { bootMark } from './boot-mark.js';

const SESSION_KEY = 'pl.boot.played.v1';

const CSS = `
body.is-booting { overflow: hidden; }

.boot {
  position: fixed; inset: 0; z-index: 9999;
  display: grid; place-items: center;
  background: radial-gradient(78% 62% at 50% 42%, #071411 0%, #04070c 64%);
  opacity: 1;
  transition: opacity .55s ease;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.boot::before {
  content: ''; position: absolute; inset: 0;
  background-image:
    linear-gradient(rgba(46, 230, 168, .055) 1px, transparent 1px),
    linear-gradient(90deg, rgba(46, 230, 168, .055) 1px, transparent 1px);
  background-size: 48px 48px;
  -webkit-mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 66%);
  mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 66%);
}
.boot-glow {
  position: absolute; width: 118vmin; height: 118vmin; border-radius: 50%;
  background: radial-gradient(circle, rgba(46, 230, 168, .17), rgba(15, 168, 220, .05) 44%, transparent 66%);
  filter: blur(26px);
  pointer-events: none;
  opacity: .7;
  animation: boot-pulse 4.2s ease-in-out infinite;
}
@keyframes boot-pulse {
  0%, 100% { opacity: .55; transform: scale(.97); }
  46% { opacity: 1; transform: scale(1.03); }
}
.boot-body {
  position: relative;
  display: grid; justify-items: center; gap: 18px;
  transform: scale(.94); opacity: 0;
  transition: opacity .8s ease, transform .9s cubic-bezier(.2, .7, .3, 1);
}
.boot.is-in .boot-body { opacity: 1; transform: none; }
.boot-mark { width: min(462px, 78vw); }
.boot-mark svg { width: 100%; height: auto; display: block; }

.boot-title { text-align: center; opacity: 0; transition: opacity .9s ease; }
.boot.is-title .boot-title { opacity: 1; }
.boot-title h1 {
  margin: 0; font-size: clamp(19px, 3vw, 27px); font-weight: 600;
  letter-spacing: .22em; text-indent: .22em; color: #ecfff9;
}
.boot-title h1 span {
  display: inline-block; opacity: 0; transform: translateY(10px);
  transition: opacity .7s ease, transform .7s cubic-bezier(.2, .7, .3, 1);
}
.boot.is-title h1 span { opacity: 1; transform: none; }
.boot-title h1 span:nth-child(1) { transition-delay: .04s; }
.boot-title h1 span:nth-child(2) { transition-delay: .12s; }
.boot-title h1 span:nth-child(3) { transition-delay: .2s; }
.boot-title h1 span:nth-child(4) { transition-delay: .28s; }
.boot-title h1 span:nth-child(5) { transition-delay: .36s; }
.boot-title p {
  margin: 12px 0 0;
  font: 9.5px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
  letter-spacing: .46em; text-indent: .46em; color: #3f7b6c;
}

.boot-skip {
  position: absolute; top: calc(22px + env(safe-area-inset-top, 0px)); right: 24px;
  padding: 8px 15px; border-radius: 999px;
  border: 1px solid rgba(46, 230, 168, .22);
  background: rgba(6, 14, 12, .6);
  color: #7fd8bd;
  font: 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
  letter-spacing: .28em; text-indent: .28em;
  cursor: pointer; transition: border-color .25s, color .25s;
}
.boot-skip:hover { border-color: rgba(46, 230, 168, .5); color: #b8ffee; }

.boot-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(46, 230, 168, .1); }
.boot-bar i {
  display: block; height: 100%; width: 0;
  background: linear-gradient(90deg, rgba(46, 230, 168, 0), #2ee6a8 58%, #a9ffe4);
  animation: boot-bar 3.15s cubic-bezier(.25, .6, .2, 1) forwards;
}
@keyframes boot-bar { to { width: 100%; } }

/* 左下角的自检清单：像一台老游戏机在报自己的房间号 */
.boot-sys {
  position: absolute; left: 26px; bottom: 26px;
  display: grid; gap: 5px;
  font: 9px/1.4 ui-monospace, SFMono-Regular, Consolas, monospace;
  letter-spacing: .12em; color: #3d6d62;
}
.boot-sys span {
  opacity: 0; transform: translateX(-6px);
  animation: boot-sys-in .5s ease forwards;
}
.boot-sys span:nth-child(1) { animation-delay: .55s; }
.boot-sys span:nth-child(2) { animation-delay: .85s; }
.boot-sys span:nth-child(3) { animation-delay: 1.15s; }
.boot-sys span:nth-child(4) { animation-delay: 1.45s; }
.boot-sys span:nth-child(5) { animation-delay: 1.9s; }
.boot-sys i {
  font-style: normal; display: inline-block; width: 24px;
  color: #2ee6a8; opacity: .65;
}
.boot-sys .ok { color: #8fe6c9; }
.boot-sys .ok i { opacity: 1; }
@keyframes boot-sys-in { to { opacity: 1; transform: none; } }

/* 收尾的一下曝光：不是闪光弹，只把画面提亮 120ms */
.boot-burst {
  position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(circle at 50% 46%, rgba(226, 255, 250, .55), transparent 58%);
  animation: boot-burst 1s ease-out 2.3s 1 both;
}
@keyframes boot-burst {
  0% { opacity: 0; }
  22% { opacity: .85; }
  100% { opacity: 0; }
}

.boot-hint {
  position: absolute; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%);
  font: 9.5px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
  letter-spacing: .32em; text-indent: .32em; color: #5b9a8a;
}

.boot.is-out {
  opacity: 0; pointer-events: none;
  transition: opacity var(--out-dur, .42s) cubic-bezier(.6, 0, .8, .35) var(--out-delay, .18s);
}
.boot.is-out .boot-body {
  opacity: 0; transform: scale(1.05);
  transition: opacity .2s ease, transform .5s ease;
}
.boot.is-out .boot-bar,
.boot.is-out .boot-hint,
.boot.is-out .boot-skip { opacity: 0; transition: opacity .18s ease; }
.boot.is-fast { --out-delay: .06s; --out-dur: .3s; }

.bm-scanbar { animation: bm-scan 3.4s ease-in-out 1.7s infinite; }
@keyframes bm-scan {
  0% { transform: translateY(-50px); }
  55%, 100% { transform: translateY(420px); }
}
@media (max-width: 480px) {
  .boot-title h1 { letter-spacing: .16em; text-indent: .16em; }
  .boot-mark { width: min(462px, 84vw); }
  .boot-sys { left: 18px; bottom: 44px; font-size: 8px; gap: 4px; }
  .boot-sys i { width: 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .bm-scanbar { animation: none; }
}
`;

// 自检清单：开机画面左边那几行小字。数字跟大厅的统计保持一致。
const SYS_LINES = [
  ['01', 'OPTICS · JONES CORE'],
  ['02', 'GRAVITY · 3 STAGES'],
  ['03', 'SONAR · 3 MAZES'],
  ['04', 'ARCADE · 6 GAMES'],
  ['OK', '15 GAMES READY'],
];

export function playBoot() {
  const noop = { ready() {}, skip() {}, done: Promise.resolve() };

  let seen = false;
  try { seen = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { seen = false; }
  const force = new URLSearchParams(location.search).has('boot');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 已经在本次会话里放过、或者用户要求减少动态效果，就完全不插这一层
  if (reduce || (seen && !force)) return noop;
  try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* 隐私模式忽略 */ }

  const styleEl = document.createElement('style');
  styleEl.id = 'boot-style';
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'boot';
  root.innerHTML = `
    <div class="boot-glow" aria-hidden="true"></div>
    <div class="boot-burst" aria-hidden="true"></div>
    <div class="boot-body">
      <div class="boot-mark">${bootMark()}</div>
      <div class="boot-title">
        <h1>${[...'实验场'].map((c) => `<span>${c}</span>`).join('')}</h1>
        <p>FIELD LAB · 09 ROOMS / 15 GAMES</p>
      </div>
    </div>
    <div class="boot-sys" aria-hidden="true">
      ${SYS_LINES.map(([i, text]) => `<span${i === 'OK' ? ' class="ok"' : ''}><i>${i}</i>${text}</span>`).join('')}
    </div>
    <div class="boot-bar"><i></i></div>
    <button class="boot-skip" type="button">SKIP</button>
    <div class="boot-hint">点击任意处跳过</div>
  `;
  document.body.appendChild(root);
  document.body.classList.add('is-booting');

  const anims = [];
  const timers = [];
  const at = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

  // 逐笔描出：每一层的四条子路径共用同一套笔顺延迟
  root.querySelectorAll('[data-draw]').forEach((el) => {
    const [delay, duration] = (el.dataset.draw || '0,900').split(',').map(Number);
    let len = 0;
    try { len = el.getTotalLength(); } catch (e) { len = 0; }
    if (!len) return;
    el.style.strokeDasharray = `${len} ${len}`;
    el.style.strokeDashoffset = `${len}`;
    const anim = el.animate(
      [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
      { duration, delay, easing: 'cubic-bezier(.42, .05, .28, 1)', fill: 'both' }
    );
    anim.finished.then(() => {
      el.style.strokeDasharray = '';
      el.style.strokeDashoffset = '';
    }).catch(() => {});
    anims.push(anim);
  });

  root.querySelectorAll('[data-fade]').forEach((el) => {
    const [delay, duration] = (el.dataset.fade || '0,600').split(',').map(Number);
    el.style.opacity = '0';
    const anim = el.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration, delay, easing: 'ease-out', fill: 'both' }
    );
    anim.finished.then(() => { el.style.opacity = ''; }).catch(() => {});
    anims.push(anim);
  });

  let readyFlag = false;
  let skipping = false;
  let closed = false;
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });

  const teardown = () => {
    root.remove();
    styleEl.remove();
    document.body.classList.remove('is-booting');
    window.removeEventListener('keydown', onKey);
    resolveDone();
  };

  const fadeOut = (fast) => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey);
    if (fast) root.classList.add('is-fast');
    root.classList.add('is-out');
    setTimeout(teardown, fast ? 400 : 660);
  };

  function skip() {
    if (skipping || closed) return;
    skipping = true;
    anims.forEach((a) => { try { a.finish(); } catch (e) { /* 已结束 */ } });
    timers.forEach(clearTimeout);
    timers.length = 0;
    root.classList.add('is-title', 'is-in');
    // 背后的首页还没渲染完就先等着，避免露出一片空白
    if (readyFlag) {
      fadeOut(true);
    } else {
      // 首页万一加载失败，也不要把人永远关在开机画面里
      timers.push(setTimeout(() => fadeOut(true), 1600));
    }
  }

  function onKey() { skip(); }

  root.addEventListener('pointerdown', skip);
  root.addEventListener('click', skip);
  window.addEventListener('keydown', onKey);

  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-in')));

  at(2150, () => root.classList.add('is-title'));
  at(3060, () => { if (!skipping) fadeOut(false); });

  return {
    ready() {
      readyFlag = true;
      if (skipping) fadeOut(true);
    },
    skip,
    done,
  };
}
