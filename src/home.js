// 大厅：十个房间的入口，分成「实验区」「游乐区」「童趣区」三排。
// 上面三个是算出来的，中间六个是玩出来的，下面十款是给孩子玩的。
import { ZONES, KIDS_GAMES } from './catalog.js';
import { zoneCard } from './zone-card.js';
import { kidCard } from './kids.js';

function readBest(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playlab.${key}.v1`) || 'null');
    const n = Number(raw?.best);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function renderHome(root) {
  const stackBest = readBest('stack');
  const arcadeBests = ['rain', 'pulse', 'snap', 'snake', 'merge'].map(readBest);
  const arcadeBest = Math.max(0, ...arcadeBests);

  const labRooms = ZONES.filter((z) => z.group === 'lab');
  const arcadeRooms = ZONES.filter((z) => z.group === 'arcade');
  const pad = (n) => String(n).padStart(2, '0');

  root.innerHTML = `
    <div class="hero lab-hero">
      <div class="eyebrow">Field Lab · 十个房间，三种口味</div>
      <h1>算出来的三个，<br>玩出来的十六款。</h1>
      <p>
        上半层是实验区：偏振、引力、声呐，每个数字都真的算过。
        下面是游乐区和童趣区：叠塔、躲刀、打拍子、打地鼠、接水果、翻牌、画画——
        <b>没有公式，只有手感和再来一次</b>。孩子可以直接从童趣区开始，那里默认不会输。
      </p>

      <div class="hero-stats">
        <div><b>10</b><span>房间</span></div>
        <div><b>25</b><span>玩法</span></div>
        <div><b>${stackBest ? pad(stackBest) : '—'}</b><span>最高叠塔</span></div>
        <div><b>${arcadeBest || '—'}</b><span>街机最高分</span></div>
      </div>

      <div class="hero-visual zones" aria-hidden="true">
        <span class="hv-ring r1"></span>
        <span class="hv-ring r2"></span>
        <span class="hv-ring r3"></span>
        <span class="hv-axis"></span>
        <span class="hv-beam"></span>
        <span class="hv-chip c1">实验 ×3</span>
        <span class="hv-chip c2">游乐 ×6</span>
        <span class="hv-chip c3">童趣 ×10</span>
        <span class="hv-label">TEN ROOMS</span>
      </div>
    </div>

    <section class="zone-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag">实验区 · 算出来的</span>
        <h2>每个读数背后都有一次真的计算</h2>
        <p>你不必懂公式，但如果你想懂，这里的每一条都能一路推回论文。</p>
      </div>
      <div class="zone-grid">${labRooms.map(zoneCard).join('')}</div>
    </section>

    <section class="zone-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag arcade">游乐区 · 玩出来的</span>
        <h2>没有公式，只有手感和再来一次</h2>
        <p>一分钟一局，输了立刻重开。这六间屋子不教你任何东西，只负责让你停不下来。</p>
        <a class="zone-more" href="#arcade">进街机厅看全部六款 →</a>
      </div>
      <div class="zone-grid arcade-grid">${arcadeRooms.map(zoneCard).join('')}</div>
    </section>

    <section class="zone-sec kids-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag kids">童趣区 · 给小孩的</span>
        <h2>十款小游戏，十个动作</h2>
        <p>点、拖、跳、换、翻、推、找、拍、敲、画。默认<b>不会输</b>，六岁也能自己拿着玩；想认真刷分，进去切成挑战。</p>
        <a class="zone-more" href="#kids">进童趣区看全部十款 →</a>
      </div>
      <div class="kid-grid">${KIDS_GAMES.map(kidCard).join('')}</div>
    </section>

    <div class="card manifesto">
      <h3>十个房间的共同规矩</h3>
      <div class="manifesto-rows">
        <div><b>不写教程</b><p>第一屏就能动手。规则写在操作里，不写在弹窗里。</p></div>
        <div><b>失败不贵</b><p>撞了、飞了、走错了，只重来当前这一小局，纪录永远留着。</p></div>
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
