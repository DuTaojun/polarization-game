// 大厅：十个房间的入口，分成「实验区」「游乐区」「轻松区」三排。
// 上面三个是算出来的，中间六个是玩出来的，下面十款是不用学就会的。
import { ZONES, KIDS_GAMES } from './catalog.js';
import { zoneCard } from './zone-card.js';
import { kidCard } from './kids.js';
import { DUO_GAMES, duoCard } from './duo.js';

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
      <div class="eyebrow">Field Lab · 十一个房间，四种口味</div>
      <h1>算出来的三个，<br>玩出来的二十款。</h1>
      <p>
        上半层是实验区：偏振、引力、声呐，每个数字都真的算过。
        下面是游乐区、轻松区和双人区：叠塔、躲刀、打拍子、打地鼠、接水果、翻牌、画画、两个人抢光点——
        <b>没有公式，只有手感和再来一次</b>。不想较劲就去轻松区，那里默认不会输；两个人来，就去双人区挤一副键盘。
      </p>

      <div class="hero-stats">
        <div><b>11</b><span>房间</span></div>
        <div><b>29</b><span>玩法</span></div>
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
        <span class="hv-chip c3">轻松 ×10</span>
        <span class="hv-chip c4">双人 ×4</span>
        <span class="hv-label">ELEVEN ROOMS</span>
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
        <span class="zone-sec-tag kids">轻松区 · 不会输</span>
        <h2>十款小游戏，十个动作</h2>
        <p>点、拖、跳、换、翻、推、找、拍、敲、画。默认<b>不会输</b>，随时可以停下；想认真刷分，进去切成挑战。</p>
        <a class="zone-more" href="#kids">进轻松区看全部十款 →</a>
      </div>
      <div class="kid-grid">${KIDS_GAMES.map(kidCard).join('')}</div>
    </section>

    <section class="zone-sec duo-sec">
      <div class="zone-sec-head">
        <span class="zone-sec-tag duo">双人区 · 两个人一起</span>
        <h2>一台电脑，一副键盘，四场对战</h2>
        <p>A 在左边按 WASD，B 在右边按方向键。<b>不用联网、不用登录</b>，两个人挤在屏幕前就能开局，输了按空格再来。</p>
        <a class="zone-more" href="#duo">进双人区看全部四款 →</a>
      </div>
      <div class="duo-grid">${DUO_GAMES.map(duoCard).join('')}</div>
      <a class="board-entry acct-entry" href="#account">
        <span class="board-entry-tag">Save Code</span>
        <b>换设备也保住纪录？</b>
        <span>领一个六位存档码：十六项分数纪录和实验室进度跟着你走 —— 不用手机号，不用密码。</span>
        <i>领存档码 →</i>
      </a>
      <a class="board-entry" href="#board">
        <span class="board-entry-tag">Class Board</span>
        <b>跟全班比一比？</b>
        <span>填一个班级口令，把个人最好成绩交上去 —— 看谁在叠塔、噬光和打地鼠上最强。</span>
        <i>进班级榜 →</i>
      </a>
    </section>

    <div class="card manifesto">
      <h3>十一个房间的共同规矩</h3>
      <div class="manifesto-rows">
        <div><b>不写教程</b><p>第一屏就能动手。规则写在操作里，不写在弹窗里。</p></div>
        <div><b>失败不贵</b><p>撞了、飞了、走错了，只重来当前这一小局，纪录永远留着。</p></div>
        <div><b>手感优先</b><p>物理是真的，娱乐也是真的。不好玩的部分，再正确也砍掉。</p></div>
      </div>
    </div>


    <a class="film-entry" href="#film">
      <img class="film-entry-poster" src="./media/film-poster.jpg" alt="" loading="lazy" decoding="async">
      <div class="film-entry-copy">
        <span class="film-entry-tag">Backstage · 2′33″</span>
        <h3>「多一片，反而亮了？」</h3>
        <p>两分半的竖屏漫剧：一个大一新生被一片偏振片难住，一个学长负责告诉他为什么。片子里每个数字，都是这台实验室真的算出来的。</p>
      </div>
      <span class="film-entry-go">看片子 →</span>
    </a>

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
