// 游戏集首页：五个模式卡片 + 每个模式的通关进度。
// 关卡总数从 data/*.json 现读；读不到时退回写死的数量，保证首页不会因为一个 404 就空掉。
import { readState } from './progress.js';

const COUNT_SOURCES = {
  training: ['./data/levels.json', (d) => d.length],
  paradox: ['./data/paradox.json', (d) => d.length],
  detective: ['./data/detective.json', (d) => d.length],
  maze: ['./data/maze.json', (d) => d.length],
  exam: ['./data/exam.json', (d) => d.questions.length],
};
const FALLBACK_COUNTS = { training: 3, paradox: 3, detective: 3, maze: 2, exam: 10 };

async function loadCounts() {
  const rows = await Promise.all(Object.entries(COUNT_SOURCES).map(async ([id, [url, pick]]) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const count = pick(data);
      return [id, Number.isInteger(count) && count > 0 ? count : FALLBACK_COUNTS[id]];
    } catch {
      return [id, FALLBACK_COUNTS[id]];
    }
  }));
  return Object.fromEntries(rows);
}

// 补考现场没有「第几关」，用最高分折算进度条；其余模式按已通关关卡数。
function meter(modeId, total, state) {
  if (modeId === 'exam') {
    const { best, grade } = state.exam;
    return {
      pct: Math.min(100, Math.round((best / 6200) * 100)),
      label: best > 0 ? `最佳 ${best}${grade ? ` · ${grade}` : ''}` : '还没考过',
      done: grade === 'S',
    };
  }
  const cleared = state.cleared[modeId]?.length ?? 0;
  return {
    pct: total > 0 ? Math.round((cleared / total) * 100) : 0,
    label: `${cleared}/${total} 通关`,
    done: total > 0 && cleared >= total,
  };
}

const cardProgress = (modeId, total, state) => {
  const data = meter(modeId, total, state);
  return `<div class="card-progress">
      <span class="card-bar"><i style="width:${data.pct}%"></i></span>
      <span class="card-meter${data.done ? ' done' : ''}">${data.label}</span>
    </div>`;
};

export async function renderHome(root) {
  const counts = await loadCounts();
  const state = readState();
  const levels = counts.training + counts.paradox + counts.detective + counts.maze;
  const cleared = ['training', 'paradox', 'detective', 'maze']
    .reduce((sum, id) => sum + (state.cleared[id]?.length ?? 0), 0);
  const pad = (n) => String(n).padStart(2, '0');

  root.innerHTML = `
    <div class="hero">
      <div class="eyebrow">Polarization Lab · 一个引擎，五种玩法</div>
      <h1>把光拧弯，<br>再让它自己说话。</h1>
      <p>
        从一片偏振片出发，走到连物理学家都觉得反直觉的地方。
        五种玩法共用同一套 Jones 向量内核——你转的每一个角度、看到的每一个读数，
        都来自真实的偏振计算，不是写死的动画。
      </p>
      <div class="formula">E' = J · E　　I = |Eₓ|² + |Eᵧ|²</div>

      <div class="hero-stats">
        <div><b>05</b><span>玩法</span></div>
        <div><b>${pad(cleared)}/${levels}</b><span>关卡通关</span></div>
        <div><b>1</b><span>物理内核</span></div>
        <div><b>0</b><span>运行依赖</span></div>
      </div>
    </div>

    <div class="page-head">
      <p>选一个玩法。想直接上手就进「补考现场」，它不要求你先懂物理。进度只存在你自己的浏览器里。</p>
    </div>

    <div class="mode-grid">
      <a class="mode-card accent-red featured" href="#exam">
        <div class="tag red">街机 · 手感</div>
        <h2>补考现场</h2>
        <p>物理期末补考，每题限时。把读数停进绿框并保持住，连对加倍。后半场第一片还会慢慢转，读数自己会跑，你得跟着追。不用算公式。</p>
        ${cardProgress('exam', counts.exam, state)}
        <div class="go red">${counts.exam} 题 →</div>
        <div class="card-visual" aria-hidden="true">
          <span class="ring"></span>
          <span class="ring"></span>
          <span class="ring"></span>
          <b>S</b>
        </div>
      </a>

      <a class="mode-card accent-blue" href="#training">
        <div class="tag blue">起点 · 标量公式</div>
        <h2>基础训练</h2>
        <p>两片偏振片，转到目标亮度。马吕斯定律最直观的样子：亮度只取决于两片的相对夹角。</p>
        ${cardProgress('training', counts.training, state)}
        <div class="go blue">${counts.training} 关 →</div>
      </a>

      <a class="mode-card accent-teal" href="#paradox">
        <div class="tag teal">解谜 · 反直觉</div>
        <h2>不可能的光</h2>
        <p>两片正交已经把光彻底消掉，不许碰它们，让光回来。答案是插进第三片——悖论的啊哈时刻。</p>
        ${cardProgress('paradox', counts.paradox, state)}
        <div class="go teal">${counts.paradox} 关 →</div>
      </a>

      <a class="mode-card accent-violet" href="#detective">
        <div class="tag violet">推理 · 黑盒</div>
        <h2>偏振侦探</h2>
        <p>一个看不透的元件藏在光路里。转动它、记录读数、看数值怎么变，判断它到底是谁。</p>
        ${cardProgress('detective', counts.detective, state)}
        <div class="go violet">${counts.detective} 关 →</div>
      </a>

      <a class="mode-card accent-amber" href="#maze">
        <div class="tag amber">空间 · 分束</div>
        <h2>光路迷宫</h2>
        <p>在网格里摆元件，用偏振分束器把一束光劈成两路，同时点亮两个探测器。</p>
        ${cardProgress('maze', counts.maze, state)}
        <div class="go amber">${counts.maze} 关 →</div>
      </a>
    </div>

    <div class="card" style="margin-top:24px">
      <h3 style="font-size:15px;margin:0 0 10px;font-weight:600">为什么五种玩法能放在一起</h3>
      <p style="margin:0;font-size:13px;color:var(--muted);line-height:1.75">
        基础训练用的是标量公式 I = 0.5·cos²(Δθ)，它是 Jones 向量在"线偏振过偏振片"这一种情况下的简化。
        解谜、侦探、迷宫需要波片、圆偏振、分束——标量公式不够用了，所以换成 Jones 向量。
        补考现场把手感单独拎出来：题目照样由 Jones 内核现算，但玩家只需要看读数，不必理解公式。
      </p>
    </div>
  `;
}
