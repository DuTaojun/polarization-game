// 游戏集首页：一个主推跑局 + 五个模式卡片 + 每个模式的通关进度。
// 关卡总数从 data/*.json 现读；读不到时退回写死的数量，保证首页不会因为一个 404 就空掉。
import { readState } from './progress.js';

const COUNT_SOURCES = {
  training: ['./data/levels.json', (d) => d.length],
  paradox: ['./data/paradox.json', (d) => d.length],
  detective: ['./data/detective.json', (d) => d.length],
  maze: ['./data/maze.json', (d) => d.length],
  exam: ['./data/exam.json', (d) => d.questions.length],
  camera: ['./data/camera.json', (d) => d.scenes.length],
};
const FALLBACK_COUNTS = {
  training: 3, paradox: 3, detective: 3, maze: 2, exam: 10, camera: 5,
};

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

// 补考现场没有「第几关」，用最高分折算进度条；取景器按拍过的场景数；其余模式按已通关关卡数。
function meter(modeId, total, state) {
  if (modeId === 'exam') {
    const { best, grade } = state.exam;
    return {
      pct: Math.min(100, Math.round((best / 6200) * 100)),
      label: best > 0 ? `最佳 ${best}${grade ? ` · ${grade}` : ''}` : '还没考过',
      done: grade === 'S',
    };
  }
  if (modeId === 'camera') {
    const shots = state.camera?.shots || {};
    const ids = Object.keys(shots);
    const avg = ids.length ? ids.reduce((sum, id) => sum + shots[id], 0) / ids.length : 0;
    return {
      pct: total > 0 ? Math.round((ids.length / total) * 100) : 0,
      label: ids.length > 0 ? `拍过 ${ids.length}/${total} · 平均 ${avg.toFixed(0)}` : '还没按过快门',
      done: ids.length >= total && avg >= 95,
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
  const rogue = state.rogue || { best: 0, grade: null, runs: 0 };
  const rogueLine = rogue.best > 0
    ? `最佳 ${rogue.best}${rogue.grade ? ` · ${rogue.grade}` : ''}`
    : '还没开过局';

  root.innerHTML = `
    <div class="hero">
      <div class="eyebrow">Polarization Lab · 一个引擎，七种玩法</div>
      <h1>把光拧弯，<br>再让它自己说话。</h1>
      <p>
        从一片偏振片出发，走到连物理学家都觉得反直觉的地方。
        七种玩法共用同一套 Jones 向量内核——你转的每一个角度、看到的每一个读数，
        都来自真实的偏振计算，不是写死的动画。
      </p>
      <div class="formula">E' = J · E　　I = |Eₓ|² + |Eᵧ|²</div>

      <div class="hero-stats">
        <div><b>07</b><span>玩法</span></div>
        <div><b>${pad(cleared)}/${levels}</b><span>关卡通关</span></div>
        <div><b>1</b><span>物理内核</span></div>
        <div><b>0</b><span>运行依赖</span></div>
      </div>

      <div class="hero-visual" aria-hidden="true">
        <span class="hv-ring r1"></span>
        <span class="hv-ring r2"></span>
        <span class="hv-ring r3"></span>
        <span class="hv-axis"></span>
        <span class="hv-beam"></span>
        <span class="hv-chip c1">I = 0.482</span>
        <span class="hv-chip c2">×5 COMBO</span>
        <span class="hv-label">LIVE · JONES</span>
      </div>
    </div>

    <a class="run-banner" href="#rogue">
      <div class="run-copy">
        <span class="run-tag"><i></i>NEW · Roguelike 构筑</span>
        <h2>期末周</h2>
        <p>
          八道读数题，一条命。每过一题从三张「续命卡」里挑一张：
          冰美式加时间、降噪耳机压漂移、缓考申请换一次免死。
          构筑不同，同一套题会变成完全不同的难度。
        </p>
        <div class="run-meta">
          <span>8 波</span>
          <span>12 张卡</span>
          <span>每日同种子</span>
          <span class="run-best">${rogueLine}</span>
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

    <div class="page-head">
      <p>也可以从单个玩法进。想直接上手就进「补考现场」，它不要求你先懂物理。进度只存在你自己的浏览器里。</p>
    </div>

    <div class="mode-grid">
      <a class="mode-card accent-teal featured" href="#camera">
        <div class="tag teal">新 · 拍照</div>
        <h2>取景器</h2>
        <p>你举着相机站在橱窗前，玻璃上全是街灯的反光。转动偏振镜，反光会真的消失——它不是画上去的动画，是马吕斯定律在画面上算出来的。五个场景，没有实时分数，按快门才知道拍成什么样。</p>
        ${cardProgress('camera', counts.camera, state)}
        <div class="go teal">${counts.camera} 个场景 →</div>
        <div class="card-visual" aria-hidden="true">
          <span class="ring"></span>
          <span class="ring"></span>
          <span class="ring"></span>
          <b>◎</b>
        </div>
      </a>

      <a class="mode-card accent-red" href="#exam">
        <div class="tag red">街机 · 手感</div>
        <h2>补考现场</h2>
        <p>物理期末补考，每题限时。把读数停进绿框并保持住，连对加倍。后半场第一片还会慢慢转，读数自己会跑，你得跟着追。不用算公式。</p>
        ${cardProgress('exam', counts.exam, state)}
        <div class="go red">${counts.exam} 题 →</div>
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
      <h3 style="font-size:15px;margin:0 0 10px;font-weight:600">为什么这些玩法能放在一起</h3>
      <p style="margin:0;font-size:13px;color:var(--muted);line-height:1.75">
        基础训练用的是标量公式 I = 0.5·cos²(Δθ)，它是 Jones 向量在"线偏振过偏振片"这一种情况下的简化。
        解谜、侦探、迷宫需要波片、圆偏振、分束——标量公式不够用了，所以换成 Jones 向量。
        补考现场把手感单独拎出来；期末周在同样的手感上再叠一层构筑：
        卡牌只改容差、时间、保持与漂移，题目本身仍然由同一个内核算出。
        取景器换了个动词——不再"把读数挪进绿框"，而是转偏振镜、按快门：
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
