// 街机厅：六款纯娱乐游戏的门厅。和偏振实验室的门厅同一个角色——
// 各自一个路由，这里只负责把它们摆在一起，顺带把本机纪录汇总一下。
import { ZONES } from './catalog.js';
import { zoneCard } from './zone-card.js';

const KEYS = ['stack', 'rain', 'pulse', 'snap', 'snake', 'merge'];

function readBest(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playlab.${key}.v1`) || 'null');
    const n = Number(raw?.best);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function renderArcade(root) {
  const rooms = ZONES.filter((z) => z.group === 'arcade');
  const bests = KEYS.map((key) => ({ key, value: readBest(key) }));
  const top = bests.reduce((a, b) => (b.value > a.value ? b : a), { key: '', value: 0 });
  const played = bests.filter((b) => b.value > 0).length;
  const topName = rooms.find((z) => z.id === top.key)?.name;

  root.innerHTML = `
    <div class="page-head room-head arcade-head">
      <div class="eyebrow">Arcade · Six Rooms</div>
      <h1>街机厅</h1>
      <p>
        六款不需要任何物理知识的游戏。它们只有一个共同点：
        <b>一分钟就能上手，一局一两分钟，输了立刻想再来一次</b>。
        纪录存在本机，没人看得到，只有你自己知道上次差多少。
      </p>
      <div class="room-meta">
        <span><b>6</b> 款游戏</span>
        <span><b>${played}/6</b> 已留下纪录</span>
        <span><b>${top.value || '—'}</b> 最高分${topName ? ` · ${topName}` : ''}</span>
        <span class="mono">1 VERB / 1 RUN / AGAIN</span>
      </div>
    </div>

    <div class="zone-grid arcade-grid">${rooms.map(zoneCard).join('')}</div>

    <div class="card manifesto arcade-manifesto">
      <h3>为什么是这六款</h3>
      <div class="manifesto-rows">
        <div><b>每款只教一个动词</b><p>点一下、按一下、划一下、推一下。没有组合键，没有连招表，第一秒就能开始。</p></div>
        <div><b>一局短到输得起</b><p>最长的一局也就三分钟。失败的成本足够低，你才愿意试第二次、第三次。</p></div>
        <div><b>分数只跟自己比</b><p>没有排行榜，没有体力，没有每日任务。唯一的对手是上一次的自己。</p></div>
      </div>
    </div>

    <a class="phys-entry" href="#lab">
      <div class="phys-entry-copy">
        <span class="phys-entry-tag">Polarization Lab</span>
        <h3>想玩点有出处的？偏振实验室有七种</h3>
        <p>同样是一分钟上手，但每一个读数都来自真实的 Jones 向量计算——从两片偏振片一直走到量子擦除。</p>
      </div>
      <span class="phys-entry-go">去看看 →</span>
    </a>
  `;
}
