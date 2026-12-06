// 房间 01：偏振实验室。七个模式仍然各自一个路由，这里只是它们的门厅。
import { readState } from './progress.js';
import { LAB_MODES, ROGUE_MODE, loadCounts, cardProgress } from './catalog.js';
import { esc } from './esc.js';

export async function renderLab(root) {
  const counts = await loadCounts();
  const state = readState();

  const totalLevels = LAB_MODES
    .filter((m) => m.id !== 'exam' && m.id !== 'camera')
    .reduce((sum, m) => sum + counts[m.id], 0);
  const cleared = LAB_MODES
    .filter((m) => m.id !== 'exam' && m.id !== 'camera')
    .reduce((sum, m) => sum + (state.cleared[m.id]?.length ?? 0), 0);

  const rogue = state.rogue || { best: 0, grade: null, runs: 0 };
  const rogueLine = rogue.best > 0
    ? `最佳 ${rogue.best}${rogue.grade ? ` · ${rogue.grade}` : ''}`
    : '还没开过局';

  const cards = LAB_MODES.map((m) => `
      <a class="mode-card accent-${m.accent}${m.featured ? ' featured' : ''}" href="#${m.id}">
        <div class="tag ${m.accent}">${m.tag}</div>
        <h2>${m.name}</h2>
        <p>${m.desc}</p>
        ${cardProgress(m.id, counts[m.id], state)}
        <div class="go ${m.accent}">${counts[m.id]} ${m.go} →</div>
        ${m.visual ? `<div class="card-visual" aria-hidden="true">
          <span class="ring"></span><span class="ring"></span><span class="ring"></span><b>◎</b>
        </div>` : ''}
      </a>`).join('');

  root.innerHTML = `
    <div class="page-head room-head">
      <div class="eyebrow">Room 01 · Polarization Lab</div>
      <h1>偏振实验室</h1>
      <p>
        从一片偏振片出发，走到连物理学家都觉得反直觉的地方。
        七种玩法共用同一套 Jones 向量内核——你转的每一个角度、看到的每一个读数，
        都来自真实的偏振计算，不是写死的动画。
      </p>
      <div class="room-meta">
        <span><b>${cleared}/${totalLevels}</b> 关卡通关</span>
        <span><b>7</b> 种玩法</span>
        <span><b>1</b> 物理内核</span>
        <span class="mono">E' = J · E　I = |Ex|² + |Ey|²</span>
      </div>
    </div>

    <a class="run-banner" href="#${ROGUE_MODE.id}">
      <div class="run-copy">
        <span class="run-tag"><i></i>Roguelike 构筑</span>
        <h2>${ROGUE_MODE.name}</h2>
        <p>${ROGUE_MODE.desc}</p>
        <div class="run-meta">
          <span>8 波</span>
          <span>12 张卡</span>
          <span>每日同种子</span>
          <span class="run-best">${esc(rogueLine)}</span>
        </div>
        <span class="run-cta">开始这一局 <b>→</b></span>
      </div>
      <div class="run-visual" aria-hidden="true">
        <div class="rv-cards">
          <span class="rv-card a"><b>☕</b><i>冰美式</i></span>
          <span class="rv-card b"><b>🎧</b><i>降噪耳机</i></span>
          <span class="rv-card c"><b>📄</b><i>缓考申请</i></span>
        </div>
        <div class="rv-track">
          ${Array.from({ length: 8 }, (_, i) => `<i class="${i < 3 ? 'on' : ''}"></i>`).join('')}
        </div>
        <span class="rv-note">3 / 8 · 精力 72</span>
      </div>
    </a>

    <div class="mode-grid">${cards}</div>

    <div class="card" style="margin-top:24px">
      <h3 style="font-size:15px;margin:0 0 10px;font-weight:600">为什么这些玩法能放在一起</h3>
      <p style="margin:0;font-size:13px;color:var(--muted);line-height:1.75">
        基础训练用的是标量公式 I = 0.5·cos²(Δθ)，它是 Jones 向量在“线偏振过偏振片”这一种情况下的简化。
        解谜、侦探、迷宫需要波片、圆偏振、分束——标量公式不够用了，所以换成 Jones 向量。
        补考现场把手感单独拎出来；期末周在同样的手感上再叠一层构筑：
        卡牌只改容差、时间、保持与漂移，题目本身仍然由同一个内核算出。
        取景器换了个动词——不再“把读数挪进绿框”，而是转偏振镜、按快门：
        反光按 cos²(Δθ) 衰减，画面上是真的在消失。
      </p>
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
