// 每个游戏的启动闪屏：标志亮起 → 房间名落位 → 一条扫描线扫过 → 自动开始。
// 点一下、按任意键都能提前开始；返回的 promise 一 resolve，游戏才真正开始计时。
import { bootMark } from './boot-mark.js';

const CSS = `
.ss {
  position: absolute; inset: 0; z-index: 8;
  display: grid; place-items: center;
  border-radius: 10px; overflow: hidden;
  background:
    radial-gradient(70% 60% at 50% 44%, rgba(10, 30, 40, .86), rgba(4, 7, 12, .97) 68%),
    #04070c;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: opacity .34s ease, transform .42s cubic-bezier(.4, 0, .7, .3);
}
.ss::before {
  content: ''; position: absolute; inset: 0;
  background-image:
    linear-gradient(rgba(120, 220, 255, .05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(120, 220, 255, .05) 1px, transparent 1px);
  background-size: 42px 42px;
  -webkit-mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 68%);
  mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 68%);
}
.ss.is-out { opacity: 0; transform: scale(1.035); pointer-events: none; }

.ss-glow {
  position: absolute; width: 74%; aspect-ratio: 1; border-radius: 50%;
  background: radial-gradient(circle, var(--ss-glow, rgba(46, 230, 168, .18)), transparent 62%);
  filter: blur(18px); opacity: .8;
  animation: ss-breathe 2.6s ease-in-out infinite;
}
@keyframes ss-breathe {
  0%, 100% { opacity: .5; transform: scale(.94); }
  50% { opacity: 1; transform: scale(1.04); }
}

.ss-body { position: relative; display: grid; justify-items: center; gap: 12px; padding: 18px; }
.ss-mark {
  width: 124px; height: 124px;
  opacity: 0; transform: scale(.86); filter: blur(7px);
  transition: opacity .5s ease, transform .65s cubic-bezier(.2, .7, .3, 1), filter .5s ease;
}
.ss.is-in .ss-mark { opacity: 1; transform: none; filter: blur(0); }
.ss-mark svg { width: 100%; height: 100%; display: block; }
.ss .bm-scanbar { animation: ss-scan 2.6s ease-in-out .5s infinite; }
@keyframes ss-scan {
  0% { transform: translateY(-40px); }
  55%, 100% { transform: translateY(300px); }
}

.ss-index {
  font-family: var(--mono); font-size: 9.5px; letter-spacing: .34em;
  color: var(--ss-accent, #5ce1ff); opacity: 0;
  transition: opacity .45s ease .14s;
}
.ss.is-in .ss-index { opacity: .8; }

.ss-name {
  margin: 0; font-size: clamp(30px, 6vw, 44px); font-weight: 700;
  letter-spacing: .28em; text-indent: .28em; color: #f2feff;
  opacity: 0; transform: translateY(14px);
  transition: opacity .5s ease .16s, transform .6s cubic-bezier(.2, .7, .3, 1) .16s;
}
.ss.is-in .ss-name { opacity: 1; transform: none; }
.ss-en {
  margin: 0; font-family: var(--mono); font-size: 9.5px;
  letter-spacing: .46em; text-indent: .46em; color: #6d8ba8;
  opacity: 0; transition: opacity .5s ease .3s;
}
.ss.is-in .ss-en { opacity: 1; }

.ss-rule {
  width: 0; height: 1px; margin: 6px 0 2px;
  background: linear-gradient(90deg, transparent, var(--ss-accent, #5ce1ff), transparent);
  transition: width .7s cubic-bezier(.2, .7, .3, 1) .28s;
}
.ss.is-in .ss-rule { width: 230px; }

.ss-tip {
  font-size: 12px; color: #93a6c2; letter-spacing: .04em;
  opacity: 0; transition: opacity .5s ease .42s;
}
.ss.is-in .ss-tip { opacity: 1; }
.ss-tip b { color: #d8ecff; font-weight: 600; }

.ss-go {
  margin-top: 8px; display: inline-flex; align-items: center; gap: 8px;
  font-family: var(--mono); font-size: 10px; letter-spacing: .24em;
  color: var(--ss-accent, #5ce1ff); opacity: 0;
  transition: opacity .4s ease .55s;
}
.ss.is-in .ss-go { opacity: .82; }
.ss-go i {
  width: 6px; height: 6px; border-radius: 50%;
  background: currentColor; box-shadow: 0 0 10px currentColor;
  animation: ss-pulse 1.1s ease-in-out infinite;
}
@keyframes ss-pulse { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }

.ss-bar {
  position: absolute; left: 0; bottom: 0; height: 2px; width: 100%;
  background: rgba(120, 200, 255, .08);
}
.ss-bar i {
  display: block; height: 100%; width: 0;
  background: linear-gradient(90deg, transparent, var(--ss-accent, #5ce1ff));
  box-shadow: 0 0 14px var(--ss-accent, #5ce1ff);
  transition: width var(--ss-hold, 1500ms) linear;
}

/* 退场时一道白光扫过，接上游戏画面 */
.ss-flash {
  position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: linear-gradient(180deg, transparent 30%, rgba(226, 255, 252, .5) 50%, transparent 70%);
}
.ss.is-out .ss-flash { animation: ss-flash .38s ease-out forwards; }
@keyframes ss-flash {
  0% { opacity: 0; transform: translateY(-40%); }
  40% { opacity: .8; }
  100% { opacity: 0; transform: translateY(40%); }
}
`;

let styleReady = false;
function ensureStyle() {
  if (styleReady) return;
  styleReady = true;
  const el = document.createElement('style');
  el.id = 'splash-style';
  el.textContent = CSS;
  document.head.appendChild(el);
}

const ACCENTS = {
  cyan: '#5ce1ff',
  teal: '#2ee6a8',
  amber: '#ffb340',
  violet: '#b18cff',
  red: '#ff5c7a',
  blue: '#5aa9ff',
};

// 返回 { done, finish }。done 在玩家开始（点击/按键/自动）时 resolve。
export function openSplash(stage, { index = '', name = '', en = '', tip = '', accent = 'cyan', hold = 1600 } = {}) {
  if (!stage) return { done: Promise.resolve(), finish() {} };
  ensureStyle();

  const color = ACCENTS[accent] || accent;
  const el = document.createElement('div');
  el.className = 'ss';
  el.style.setProperty('--ss-accent', color);
  el.style.setProperty('--ss-glow', `${color}2e`);
  el.style.setProperty('--ss-hold', `${hold}ms`);
  el.innerHTML = `
    <div class="ss-glow" aria-hidden="true"></div>
    <div class="ss-body">
      <div class="ss-mark" aria-hidden="true">${bootMark()}</div>
      <span class="ss-index">${index}</span>
      <h2 class="ss-name">${name}</h2>
      <p class="ss-en">${en}</p>
      <span class="ss-rule" aria-hidden="true"></span>
      ${tip ? `<p class="ss-tip">${tip}</p>` : ''}
      <span class="ss-go"><i></i>点击开始</span>
    </div>
    <div class="ss-bar"><i></i></div>
    <div class="ss-flash" aria-hidden="true"></div>
  `;
  stage.appendChild(el);

  let settled = false;
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });

  const finish = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    window.removeEventListener('keydown', onKey);
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 460);
    resolveDone();
  };

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    finish();
  }

  const timer = setTimeout(finish, hold);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); finish(); });
  window.addEventListener('keydown', onKey);

  // 进度条先走到 0 再开始填，避免和入场动画抢注意力
  requestAnimationFrame(() => {
    requestAnimationFrame(() => el.classList.add('is-in'));
  });
  requestAnimationFrame(() => {
    const bar = el.querySelector('.ss-bar i');
    setTimeout(() => { if (bar) bar.style.width = '100%'; }, 120);
  });

  return { done, finish };
}
