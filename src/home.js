// 大厅：三个房间的入口。偏振实验室只是其中一个，另外两个是独立的物理玩具。
import { readState } from './progress.js';
import { ZONES } from './catalog.js';

const ZONE_ART = {
  lab: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="80" cy="50" r="33" fill="none" stroke="rgba(92,225,255,.34)" stroke-width="1"/>
      <circle cx="80" cy="50" r="22" fill="none" stroke="rgba(92,225,255,.18)" stroke-width="1" stroke-dasharray="2 6"/>
      <path d="M42 22L118 78" stroke="#2ee6a8" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M118 22L42 78" stroke="#b18cff" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>
      <circle cx="80" cy="50" r="3.4" fill="#eaf6ff"/>
    </svg>`,
  orbit: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="82" cy="50" r="8" fill="#ffc76b"/>
      <circle cx="82" cy="50" r="20" fill="rgba(255,179,64,.14)"/>
      <ellipse cx="82" cy="50" rx="54" ry="27" fill="none" stroke="rgba(255,179,64,.28)" stroke-width="1" stroke-dasharray="3 6"/>
      <path d="M22 84C46 66 40 26 82 21c30-4 44 14 48 30" fill="none" stroke="rgba(150,210,255,.75)" stroke-width="1.4" stroke-dasharray="2 4"/>
      <circle cx="130" cy="51" r="3" fill="#9ee6ff"/>
    </svg>`,
  echo: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="62" cy="52" r="4" fill="#f2fbff"/>
      <circle cx="62" cy="52" r="16" fill="none" stroke="rgba(46,230,168,.55)" stroke-width="1.2"/>
      <circle cx="62" cy="52" r="28" fill="none" stroke="rgba(46,230,168,.34)" stroke-width="1.2"/>
      <circle cx="62" cy="52" r="41" fill="none" stroke="rgba(46,230,168,.18)" stroke-width="1.2" stroke-dasharray="2 5"/>
      <rect x="112" y="24" width="9" height="52" fill="rgba(46,230,168,.22)" stroke="rgba(46,230,168,.6)" stroke-width="1"/>
      <rect x="126" y="38" width="9" height="38" fill="rgba(46,230,168,.12)" stroke="rgba(46,230,168,.3)" stroke-width="1"/>
    </svg>`,
};

function readMini(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(raw?.cleared) ? raw.cleared.length : 0;
  } catch {
    return 0;
  }
}

export function renderHome(root) {
  const state = readState();
  const labCleared = ['training', 'paradox', 'detective', 'maze']
    .reduce((sum, id) => sum + (state.cleared[id]?.length ?? 0), 0);
  const orbitCleared = readMini('playlab.orbit.v1');
  const echoCleared = readMini('playlab.echo.v1');
  const total = labCleared + orbitCleared + echoCleared;
  const pad = (n) => String(n).padStart(2, '0');

  const cards = ZONES.map((z) => `
      <a class="zone-card ${z.accent}" href="${z.href}">
        <div class="zone-top">
          <span class="zone-index">${z.index}</span>
          <span class="zone-en">${z.en}</span>
        </div>
        <div class="zone-art">${ZONE_ART[z.id]}</div>
        <h2>${z.name}</h2>
        <p class="zone-line">${z.line}</p>
        <p class="zone-desc">${z.desc}</p>
        <div class="zone-tags">${z.tags.map((tag) => `<span>${tag}</span>`).join('')}</div>
        <div class="zone-go">进去 <b>→</b></div>
      </a>`).join('');

  root.innerHTML = `
    <div class="hero lab-hero">
      <div class="eyebrow">Field Lab · 三个房间，九种玩法</div>
      <h1>三个房间，<br>一个晚上。</h1>
      <p>
        一个用真实物理计算撑起来的小游戏集。没有教程、没有体力、没有登录——
        点进去就能动手，输了只重来这一小步。
        偏振实验室、引力场、回声，三套完全不同的机制，同一个标准：<b>第一分钟就得让人想再来一次</b>。
      </p>

      <div class="hero-stats">
        <div><b>03</b><span>房间</span></div>
        <div><b>09</b><span>玩法</span></div>
        <div><b>${pad(total)}</b><span>已通关卡</span></div>
        <div><b>0</b><span>运行依赖</span></div>
      </div>

      <div class="hero-visual zones" aria-hidden="true">
        <span class="hv-ring r1"></span>
        <span class="hv-ring r2"></span>
        <span class="hv-ring r3"></span>
        <span class="hv-axis"></span>
        <span class="hv-beam"></span>
        <span class="hv-chip c1">01 偏振</span>
        <span class="hv-chip c2">02 引力</span>
        <span class="hv-chip c3">03 回声</span>
        <span class="hv-label">THREE ROOMS</span>
      </div>
    </div>

    <div class="zone-grid">${cards}</div>

    <div class="card manifesto">
      <h3>三个房间的共同规矩</h3>
      <div class="manifesto-rows">
        <div><b>不写教程</b><p>第一屏就能动手。规则写在操作里，不写在弹窗里。</p></div>
        <div><b>失败不贵</b><p>撞了、飞了、走错了，只重来当前这一小步，进度永远不清空。</p></div>
        <div><b>数值是真的</b><p>偏振是 Jones 向量算的，轨道是引力积分出来的。没有一段是写死的动画。</p></div>
      </div>
    </div>

    <a class="phys-entry" href="#physics">
      <div class="phys-entry-copy">
        <span class="phys-entry-tag">Physics Notes</span>
        <h3>这些公式背后的物理，来自三篇论文</h3>
        <p>圆偏振为什么测不出左右手性、陷阱怎么变成记忆、电导阵列怎么做乘法——把游戏里的每条公式接回复现过的器件与论文。</p>
      </div>
      <span class="phys-entry-go">读一读 →</span>
    </a>
  `;
}
