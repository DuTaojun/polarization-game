// 游戏集首页
export function renderHome(root) {
  root.innerHTML = `
    <div class="hero">
      <div class="eyebrow">偏振 · 一个引擎三种玩法</div>
      <h1>偏振实验室</h1>
      <p>
        从一片偏振片出发，走到连物理学家都觉得反直觉的地方。
        四种玩法共用同一套 Jones 向量内核——你转的每一个角度、看到的每一个读数，
        都来自真实的偏振计算，不是写死的动画。
      </p>
      <div class="formula">E' = J · E　　I = |Eₓ|² + |Eᵧ|²</div>
    </div>

    <div class="page-head">
      <p>选一个玩法。建议按顺序，但直接跳进任何一个都能玩。</p>
    </div>

    <div class="mode-grid">
      <a class="mode-card" href="#training">
        <div class="tag blue">起点 · 标量公式</div>
        <h2>基础训练</h2>
        <p>两片偏振片，转到目标亮度。马吕斯定律最直观的样子：亮度只取决于两片的相对夹角。</p>
        <div class="go blue">三关 →</div>
      </a>

      <a class="mode-card" href="#paradox">
        <div class="tag teal">解谜 · 反直觉</div>
        <h2>不可能的光</h2>
        <p>两片正交已经把光彻底消掉，不许碰它们，让光回来。答案是插进第三片——悖论的啊哈时刻。</p>
        <div class="go teal">三关 →</div>
      </a>

      <a class="mode-card" href="#detective">
        <div class="tag violet">推理 · 黑盒</div>
        <h2>偏振侦探</h2>
        <p>一个看不透的元件藏在光路里。转动它、记录读数、看数值怎么变，判断它到底是谁。</p>
        <div class="go violet">三关 →</div>
      </a>

      <a class="mode-card" href="#maze">
        <div class="tag amber">空间 · 分束</div>
        <h2>光路迷宫</h2>
        <p>在网格里摆元件，用偏振分束器把一束光劈成两路，同时点亮两个探测器。</p>
        <div class="go amber">两关 →</div>
      </a>
    </div>

    <div class="card" style="margin-top:24px">
      <h3 style="font-size:15px;margin:0 0 10px;font-weight:600">为什么四种玩法能放在一起</h3>
      <p style="margin:0;font-size:13px;color:var(--muted);line-height:1.75">
        基础训练用的是标量公式 I = 0.5·cos²(Δθ)，它是 Jones 向量在"线偏振过偏振片"这一种情况下的简化。
        后三种玩法需要波片、圆偏振、分束——标量公式不够用了，所以换成 Jones 向量。
        换内核之后，旧公式作为特例被完整保留，四种玩法共享同一套物理计算。
      </p>
    </div>
  `;
}
