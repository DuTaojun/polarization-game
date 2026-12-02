// 游戏集首页
export function renderHome(root) {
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
        <div><b>21</b><span>关卡</span></div>
        <div><b>1</b><span>物理内核</span></div>
        <div><b>0</b><span>运行依赖</span></div>
      </div>
    </div>

    <div class="page-head">
      <p>选一个玩法。想直接上手就进「补考现场」，它不要求你先懂物理。</p>
    </div>

    <div class="mode-grid">
      <a class="mode-card accent-red featured" href="#exam">
        <div class="tag red">街机 · 手感</div>
        <h2>补考现场</h2>
        <p>物理期末补考，每题限时。把读数停进绿框并保持住，连对加倍。不用算公式，物理忘光了也能玩。</p>
        <div class="go red">十题 →</div>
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
        <div class="go blue">三关 →</div>
      </a>

      <a class="mode-card accent-teal" href="#paradox">
        <div class="tag teal">解谜 · 反直觉</div>
        <h2>不可能的光</h2>
        <p>两片正交已经把光彻底消掉，不许碰它们，让光回来。答案是插进第三片——悖论的啊哈时刻。</p>
        <div class="go teal">三关 →</div>
      </a>

      <a class="mode-card accent-violet" href="#detective">
        <div class="tag violet">推理 · 黑盒</div>
        <h2>偏振侦探</h2>
        <p>一个看不透的元件藏在光路里。转动它、记录读数、看数值怎么变，判断它到底是谁。</p>
        <div class="go violet">三关 →</div>
      </a>

      <a class="mode-card accent-amber" href="#maze">
        <div class="tag amber">空间 · 分束</div>
        <h2>光路迷宫</h2>
        <p>在网格里摆元件，用偏振分束器把一束光劈成两路，同时点亮两个探测器。</p>
        <div class="go amber">两关 →</div>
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
