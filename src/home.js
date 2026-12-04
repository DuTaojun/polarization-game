// 大厅：五个房间的入口，分成「实验区」和「游乐区」两排。
// 上面三张是算出来的，下面两张是玩出来的——分区只是为了让口味有个分界。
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
  stack: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g stroke-linejoin="round">
        <path d="M46 82L80 65L114 82L80 99Z" fill="rgba(177,140,255,.30)"/>
        <path d="M46 82L80 99V85L46 68Z" fill="rgba(177,140,255,.12)"/>
        <path d="M49 70L80 54L111 70L80 86Z" fill="rgba(150,120,255,.44)"/>
        <path d="M49 70L80 86V73L49 57Z" fill="rgba(150,120,255,.17)"/>
        <path d="M55 58L82 43L109 58L82 73Z" fill="rgba(122,100,255,.56)"/>
        <path d="M55 58L82 73V61L55 46Z" fill="rgba(122,100,255,.22)"/>
      </g>
      <path d="M74 29L96 18L118 29L96 40Z" fill="rgba(196,168,255,.62)"/>
      <path d="M74 29L96 40V52L74 41Z" fill="rgba(140,112,255,.26)"/>
      <path d="M118 29L96 40V52L118 41Z" fill="rgba(140,112,255,.16)"/>
      <path d="M96 40V50" stroke="rgba(200,180,255,.5)" stroke-width="1" stroke-dasharray="2 4"/>
    </svg>`,
  rain: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g stroke-linecap="round">
        <path d="M38 8V34" stroke="rgba(92,225,255,.55)" stroke-width="5"/>
        <path d="M72 2V22" stroke="rgba(92,225,255,.32)" stroke-width="4"/>
        <path d="M104 14V44" stroke="rgba(255,107,138,.6)" stroke-width="6"/>
        <path d="M132 4V26" stroke="rgba(92,225,255,.4)" stroke-width="4"/>
        <path d="M56 44V62" stroke="rgba(255,107,138,.4)" stroke-width="4"/>
      </g>
      <path d="M0 82H160" stroke="rgba(92,225,255,.22)" stroke-width="1"/>
      <path d="M80 66L91 86H69Z" fill="#dff6ff"/>
      <circle cx="80" cy="82" r="17" fill="rgba(92,225,255,.16)"/>
      <circle cx="112" cy="60" r="3" fill="#ffd98a"/>
      <circle cx="112" cy="60" r="7" fill="rgba(255,179,64,.16)"/>
    </svg>`,
};

function readMini(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (Number.isFinite(raw?.best)) return Math.max(0, Math.floor(raw.best));
    return Array.isArray(raw?.cleared) ? raw.cleared.length : 0;
  } catch {
    return 0;
  }
}

function cardOf(z) {
  return `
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
      </a>`;
}

export function renderHome(root) {
  const state = readState();
  const labCleared = ['training', 'paradox', 'detective', 'maze']
    .reduce((sum, id) => sum + (state.cleared[id]?.length ?? 0), 0);
  const orbitCleared = readMini('playlab.orbit.v1');
  const echoCleared = readMini('playlab.echo.v1');
  const stackBest = readMini('playlab.stack.v1');
  const rainBest = readMini('playlab.rain.v1');
  const total = labCleared + orbitCleared + echoCleared + stackBest;

  const labRooms = ZONES.filter((z) => z.group === 'lab');
  const arcadeRooms = ZONES.filter((z) => z.group === 'arcade');
  const pad = (n) => String(n).padStart(2, '0');

  root.innerHTML = `
    <div class="hero lab-hero">
      <div class="eyebrow">Field Lab · 五个房间，两种口味</div>
      <h1>算出来的三个，<br>玩出来的两个。</h1>
      <p>
        上半层是实验区：偏振、引力、声呐，每个数字都真的算过。
        下半层是游乐区：叠塔、躲刀，没有公式，只有手感和再来一次。
        共同点只有一个——<b>第一分钟就得让人想再来一次</b>。
      </p>

      <div class="hero-stats">
        <div><b>05</b><span>房间</span></div>
        <div><b>11</b><span>玩法</span></div>
        <div><b>${stackBest ? pad(stackBest) : '—'}</b><span>最高叠塔</span></div>
        <div><b>${rainBest || '—'}</b><span>骤雨最高分</span></div>
      </div>

      <div class="hero-visual zones" aria-hidden="true">
        <span class="hv-ring r1"></span>
        <span class="hv-ring r2"></span>
        <span class="hv-ring r3"></span>
        <span class="hv-axis"></span>
        <span class="hv-beam"></span>
        <span class="hv-chip c1">实验 ×3</span>
        <span class="hv-chip c2">游乐 ×2</span>
        <span class="hv-chip c3">共 11 种</span>
        <span class="hv-label">FIVE ROOMS</span>
      </div>
    </div>

    <section class="zone-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag">实验区 · 算出来的</span>
        <h2>每个读数背后都有一次真的计算</h2>
        <p>你不必懂公式，但如果你想懂，这里的每一条都能一路推回论文。</p>
      </div>
      <div class="zone-grid">${labRooms.map(cardOf).join('')}</div>
    </section>

    <section class="zone-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag arcade">游乐区 · 玩出来的</span>
        <h2>没有公式，只有手感和再来一次</h2>
        <p>两分钟一局，输了立刻重开。这两间屋子不教你任何东西，只负责让你停不下来。</p>
      </div>
      <div class="zone-grid">${arcadeRooms.map(cardOf).join('')}</div>
    </section>

    <div class="card manifesto">
      <h3>五个房间的共同规矩</h3>
      <div class="manifesto-rows">
        <div><b>不写教程</b><p>第一屏就能动手。规则写在操作里，不写在弹窗里。</p></div>
        <div><b>失败不贵</b><p>撞了、飞了、走错了，只重来当前这一小步，进度永远不清空。</p></div>
        <div><b>手感优先</b><p>物理是真的，娱乐也是真的。不好玩的部分，再正确也砍掉。</p></div>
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
