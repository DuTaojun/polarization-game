// 版块：物理原理 —— 把游戏里的公式接回三篇复现论文
// 这一页不做玩法，只做解释：偏振的四个自由度 → 圆偏振为什么难测 → 手性 →
// 记忆 → 储备池 → 存算一体 → 器件非理想 → 回到游戏。
import { c, apply, intensity, polarizer } from './jones.js';

const PAPERS = [
  {
    key: 'p1',
    no: '论文 1',
    tag: '器件级 · 储备池',
    title: '手性突触晶体管物理储池',
    venue: '功能材料与器件学报 2026 · jfmd.2602025',
    core: '手性材料对 L / R 圆偏振的响应不同，器件的稳态电流因此成为可读的状态；180 个脉冲进来，900 维电流出去，只训练最后一层。',
    formula: 'I_ss = f( Σ wᵢ · Pᵢ )',
    result: 'L-CPL 95.91% · R-CPL 95.93%（原文 95.52 / 96.06）',
  },
  {
    key: 'p2',
    no: '论文 2',
    tag: '器件级 · 感知',
    title: '多时间尺度载流子编程的 CPL 探测器',
    venue: 'Adv. Funct. Mater. 2026 · adfm.79045',
    core: '同一器件里做两套载流子寿命：浅陷阱快衰减、深陷阱长保持。记忆的长短变成可编程的参数，快慢两条通路各自擅长不同变化率的场景。',
    formula: 'τ_fast ≪ τ_slow :  y = α·x_fast + (1−α)·x_slow',
    result: '静态 RGB 81.6% < CPL 91.0% < 融合 92.9%；慢速动态协同最优',
  },
  {
    key: 'p3',
    no: '论文 3',
    tag: '阵列级 · 显示',
    title: 'CPL 体异质结存算一体 OLED',
    venue: 'Nature Photonics 2026 · s41566-026-01966-4',
    core: '手性发光层把电流变成圆偏振光，同一层又具备记忆性；64×64 忆阻阵列直接替换 NeRF 的输出层，乘加在模拟域完成。',
    formula: 'Iᵢ = Σⱼ Gᵢⱼ · Vⱼ',
    result: '干净渲染 22.59 dB；权重级非线性 −4.80 dB 主导；5-bit 量化仅 −0.13 dB',
  },
];

const ROWS = [
  ['马吕斯定律 I = I₀·cos²Δθ', '基础训练 / 补考现场 / 期末周', '偏振选择性吸收，所有偏振器件的起点'],
  ['λ/4 波片把线偏振变成圆偏振', '不可能的光', '论文 2、3 里 CPL 的产生与探测，靠的就是这套相位延迟'],
  ['圆偏振过检偏器恒为 0.5', '不可能的光（悖论关）', '线偏振器件分不出左右手性，所以必须引入手性材料'],
  ['部分偏振 I = I₀/2·[1+p·cos2(θ−θp)]', '取景器', 'p 是偏振度；圆偏振度 S₃ 与它是同一族描述'],
  ['读数会自己漂、会抖', '期末周（漂移题）', '论文 3 的漂移与读噪声，只是被放大成了玩法'],
];

export function mountPhysicsNotes(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">Physics Notes · 三篇论文的物理内核</div>
      <h1>偏振为什么能被计算</h1>
      <p>这台实验室里所有读数都来自一个 Jones 向量内核。它背后的物理，正是我们复现的福州大学陈惠鹏课题组三篇论文在做的事：把「光的偏振」从成像参数，变成可存储、可运算的信号。这一页把游戏里的每一条公式，逐条接回器件与论文。</p>
    </div>

    <div class="card phys-lead">
      <div class="phys-lead-main">
        <p class="phys-kicker">一条主线</p>
        <p class="phys-lead-text">强度只告诉你「多亮」。偏振多出来的自由度，才让光能携带方向和手性——<b>能被区分的方向，就能被编码；能被记住的编码，就能被计算</b>。三篇论文分别停在这条链的三个位置：分辨、记住、算完。</p>
      </div>
      <div class="phys-chain" aria-label="从物理量到计算的三步">
        <div class="phys-chain-item"><b>分辨</b><span>手性 → 不同的光电流</span></div>
        <div class="phys-chain-arrow" aria-hidden="true">→</div>
        <div class="phys-chain-item"><b>记住</b><span>陷阱 → 不同的时间常数</span></div>
        <div class="phys-chain-arrow" aria-hidden="true">→</div>
        <div class="phys-chain-item"><b>算完</b><span>电导阵列 → 一次读出完成乘加</span></div>
      </div>
    </div>

    <section class="phys-sec">
      <h2><span class="phys-no">01</span>偏振是四个数，游戏只用了其中两个</h2>
      <p>描述一束光的偏振，标准做法是四个 Stokes 参数：<b>S₀</b> 是总强度，<b>S₁ / S₂</b> 描述线偏振（0°/90° 与 ±45° 两组基），<b>S₃</b> 描述圆偏振——也就是左旋还是右旋。</p>
      <div class="phys-stokes" role="list">
        <div class="phys-stoke" role="listitem"><b>S₀</b><span>强度</span><i>游戏用</i></div>
        <div class="phys-stoke" role="listitem"><b>S₁</b><span>0° / 90° 线偏振</span><i>游戏用</i></div>
        <div class="phys-stoke" role="listitem"><b>S₂</b><span>±45° 线偏振</span><i>游戏用</i></div>
        <div class="phys-stoke is-paper" role="listitem"><b>S₃</b><span>左旋 / 右旋圆偏振</span><i>论文用</i></div>
      </div>
      <p class="phys-note">你在游戏里转的每一个角度，都是在 (S₁, S₂) 这个平面上移动。三篇论文真正吃到红利的，是第四个分量 S₃。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">02</span>圆偏振的尴尬：线偏振器件根本测不出来</h2>
      <p>圆偏振的两个分量模长相等、相位差 90°。写成 Jones 向量，左旋是 <code>1/√2 · (1, i)</code>，右旋是 <code>1/√2 · (1, −i)</code>。把它送进任意角度的检偏器：</p>
      <div class="phys-formula-line">I(θ) = |⟨θ|L⟩|² = ½　（对任意 θ 成立）</div>
      <p>下面这块画布里的读数是内核现算的，不是写死的。你可以拖着转检偏器——<b>读数一直是 0.500</b>。</p>

      <div class="phys-demo">
        <div class="phys-demo-canvas"><canvas id="ph-canvas" width="680" height="240" aria-label="圆偏振通过检偏器的读数演示"></canvas></div>
        <div class="phys-demo-bar">
          <label class="phys-slider">
            <span>检偏器角度</span>
            <input id="ph-angle" type="range" min="0" max="180" step="0.5" value="0">
            <b id="ph-angle-val">0.0°</b>
          </label>
          <span class="phys-demo-read">I / I₀ = <b id="ph-read">0.500</b></span>
          <label class="phys-check"><input id="ph-auto" type="checkbox" checked> 自动旋转</label>
        </div>
      </div>

      <p class="phys-note">这不是游戏设定，是数学结论：<b>任何线偏振测量对圆偏振都是「瞎」的</b>。想区分左右旋，只能让器件自己分得清左右——也就是引入手性。这就是三篇论文都从手性材料出发的原因。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">03</span>手性：把「分不清」变成两个不同的电流</h2>
      <p>手性介质对左、右旋光的吸收（或发射）不相等，这个差异叫圆二色性。工程上用不对称因子 <code>g</code> 描述：</p>
      <div class="phys-formula-line">g = 2·(I<sub>L</sub> − I<sub>R</sub>) / (I<sub>L</sub> + I<sub>R</sub>)</div>
      <p>g = 0 就是普通材料，左右一样；g 越大，左右分得越开。器件层面，这个差异直接变成一个可测的电流差——于是「手性」从化学结构变成了电信号。</p>
      <div class="phys-duo">
        <div class="phys-duo-card">
          <b>光 → 电</b>
          <span>论文 1 用同一颗晶体管，分别在 L-CPL 与 R-CPL 下读出不同的稳态电流，等于免费得到两个输入通道；复现识别率 95.91% 与 95.93%。论文 2 把 CPL 通道并进 RGB，做成第四路输入。</span>
        </div>
        <div class="phys-duo-card">
          <b>电 → 光</b>
          <span>论文 3 反过来：手性发光层让电流发出圆偏振光。g 决定左眼和右眼能拿到多少差异，这正是立体显示与 NeRF 视差渲染的物理前提。</span>
        </div>
      </div>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">04</span>记忆：陷阱把「刚才的光」留下来</h2>
      <p>光电导不会随光照立刻消失。光生载流子被缺陷态捕获，撤光后仍缓慢释放，电导要过一段时间才回落——这叫持续光电导。陷阱越深，释放越慢，时间常数 τ 越长。</p>
      <div class="phys-timeline">
        <div class="phys-tl-item"><b>τ ~ ms</b><span>浅陷阱：快响应，适合追变化</span></div>
        <div class="phys-tl-item"><b>τ ~ s</b><span>深陷阱：长保持，相当于短期记忆</span></div>
        <div class="phys-tl-item"><b>τ 可编程</b><span>论文 2：同一器件里做两套寿命，构成协同记忆</span></div>
      </div>
      <p class="phys-note">关键一步：<b>时间常数不只是「性能指标」，它本身就是计算资源</b>。一个 τ 就是一个记忆窗口；一组不同的 τ，等于同时用几个不同长度的窗口在看同一段视频。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">05</span>储备池：让物理替你做升维</h2>
      <p>储备池计算的分工很干脆：前面一坨固定的、非线性的动力学系统负责「把输入摊开」，只有最后一层读出网络需要训练。器件不学，它只负责记忆和混合。</p>
      <div class="phys-flow">
        <div class="phys-flow-step"><b>28×28</b><span>手写数字</span></div>
        <div class="phys-flow-arrow" aria-hidden="true">→</div>
        <div class="phys-flow-step"><b>180</b><span>脉冲（6 组 × 5 bit）</span></div>
        <div class="phys-flow-arrow" aria-hidden="true">→</div>
        <div class="phys-flow-step is-phys"><b>900</b><span>稳态电流特征</span></div>
        <div class="phys-flow-arrow" aria-hidden="true">→</div>
        <div class="phys-flow-step"><b>MLP</b><span>只有这一层被训练</span></div>
      </div>
      <p>为什么一颗晶体管也能识别数字？因为数字的笔画顺序被「摊」进了电流的时间轨迹里：先来的笔画衰减得多，后来的衰减得少，同一时刻的电流读出来就是一段带顺序的历史。这要求系统具备<b>衰落记忆</b>——记得最近一段，忘掉更早的。</p>
      <p class="phys-note">复现时踩的坑也很物理：稳态电流特征的方差极小，直接套批归一化会把浮点误差当信号放大，准确率崩到 10%–30%。改成按训练集统计量标准化并设标准差下限，四组指标才同时回到原文区间。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">06</span>存算一体：欧姆定律就是乘法</h2>
      <p>把电导做成矩阵，电压做成向量，一条位线上的电流自动就是加权和：</p>
      <div class="phys-formula-line">Iᵢ = Σⱼ Gᵢⱼ · Vⱼ　　（欧姆定律逐支路 + 基尔霍夫电流定律求和）</div>
      <p>这意味着一次读出就完成了一次矩阵—向量乘，不需要把权重搬来搬去。论文 3 把 NeRF 的输出层换成 64×64 忆阻阵列（192 个差分权重），64 维输出直接在模拟域算完。</p>
      <p>NeRF 本身不是器件物理，它是体积渲染：沿视线积分透过率与辐射亮度，<code>C = Σᵢ Tᵢ(1 − e<sup>−σᵢδᵢ</sup>)·cᵢ</code>。它之所以出现在这篇论文里，是因为它把「每个像素要算几十维输出」变成了硬需求——正好是阵列擅长的事。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">07</span>器件不理想时，哪里最先坏</h2>
      <p>复现里最反直觉的一条结论：<b>同一个「非线性」参数，加在输出端几乎无害，加在权重上却成了主导退化源。</b>作用位置决定结论。</p>
      <div class="phys-bars">
        <div class="phys-bar"><span>权重级非线性（系数 1.0）</span><i style="--w:100%"><b>−4.80 dB</b></i></div>
        <div class="phys-bar"><span>读噪声（σ = 0.05）</span><i style="--w:65%"><b>−3.11 dB</b></i></div>
        <div class="phys-bar"><span>5-bit 量化（32 级）</span><i style="--w:3%"><b>−0.13 dB</b></i></div>
        <div class="phys-bar"><span>电导漂移</span><i style="--w:1%"><b>−0.04 dB</b></i></div>
      </div>
      <p class="phys-note">所以「提高位数」并不能救画质：5-bit 只损失 0.13 dB，2-bit 才崩到 −6.09 dB。真正的瓶颈是权重的幂律响应——这也解释了原文为什么选 5-bit。</p>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">08</span>回到游戏：每条公式的出处</h2>
      <div class="phys-table-wrap">
        <table class="phys-table">
          <thead><tr><th>你在游戏里看到的现象</th><th>出现在</th><th>背后的物理</th></tr></thead>
          <tbody>
            ${ROWS.map(([a, b, d]) => `<tr><td>${a}</td><td>${b}</td><td>${d}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">09</span>三篇论文，各停在哪一步</h2>
      <div class="phys-papers">
        ${PAPERS.map((p) => `
          <article class="phys-paper">
            <div class="phys-paper-head">
              <span class="phys-paper-no">${p.no}</span>
              <span class="phys-paper-tag">${p.tag}</span>
            </div>
            <h3>${p.title}</h3>
            <p class="phys-paper-venue">${p.venue}</p>
            <p class="phys-paper-core">${p.core}</p>
            <div class="phys-paper-formula">${p.formula}</div>
            <p class="phys-paper-result">${p.result}</p>
          </article>
        `).join('')}
      </div>
    </section>

    <section class="phys-sec">
      <h2><span class="phys-no">10</span>这一页没有说的部分</h2>
      <ul class="phys-limits">
        <li>复现停在信息编码与算法层。器件物理用的是按论文数据标定的代理模型，不是我们自己长出来的材料。</li>
        <li>论文 3 的 5-bit 量化与权重级非线性，是按论文描述自行补写的实现（幂律近似），趋势用 8-bit 到 2-bit 的完整扫描交叉验证过。</li>
        <li>论文 2 的动态实验受训练随机性影响（同一配置两轮可差 2–4 个百分点），所以只主张排序一致，不主张绝对数值。</li>
        <li>游戏里是理想元件：偏振片无吸收、光单色、无噪声。唯一的「不理想」是期末周刻意加的漂移与计时。</li>
      </ul>
      <p class="phys-ref">参考：林昶安, 陈惠鹏. 功能材料与器件学报, 2026(4), 10.3724/jfmd.2602025；Ma et al., Adv. Funct. Mater. 36:e79045 (2026)；Liu et al., Nat. Photonics 20:1182–1192 (2026)。</p>
    </section>
  `;

  const canvas = root.querySelector('#ph-canvas');
  const ctx = canvas.getContext('2d');
  const angleInput = root.querySelector('#ph-angle');
  const angleLabel = root.querySelector('#ph-angle-val');
  const readLabel = root.querySelector('#ph-read');
  const autoBox = root.querySelector('#ph-auto');

  // 圆偏振光：两个分量模长相等、相位差 90°，总强度 1
  const a = Math.SQRT1_2;
  const LIGHT_L = [c(a), c(0, a)];

  let angle = 0;
  let auto = true;
  let raf = 0;
  let dragging = false;
  let last = performance.now();

  // 真读数：交给 Jones 内核。检偏器转多少度，圆偏振都该是 0.5。
  const reading = () => intensity(apply(polarizer(angle), LIGHT_L));

  function drawCircle(cx, cy, radius, dir, label, tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(124, 168, 255, .28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // 螺旋：用椭圆投影暗示「沿传播方向转」
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = tint;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i <= 60; i += 1) {
      const t = (i / 60) * Math.PI * 4;
      const x = cx + Math.cos(dir * t) * radius * 0.62;
      const y = cy - Math.sin(dir * t) * radius * 0.62 + (i / 60 - 0.5) * 12;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 当前的 E 矢量箭头
    const t = (performance.now() / 700) * dir;
    const ex = cx + Math.cos(t) * radius * 0.62;
    const ey = cy - Math.sin(t) * radius * 0.62;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = tint;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9fb2d6';
    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + radius + 22);
    ctx.restore();
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    drawCircle(96, 92, 46, 1, '左旋 L', 'rgba(92, 225, 255, .9)');
    drawCircle(238, 92, 46, -1, '右旋 R', 'rgba(255, 140, 190, .9)');

    ctx.save();
    ctx.fillStyle = '#8b97b8';
    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('两种旋向：模长一样，只差 90° 相位', 40, 214);
    ctx.restore();

    // 把两束光"送进"检偏器：视觉上说明右边那一步是在这些光上做的
    ctx.save();
    ctx.strokeStyle = 'rgba(124, 168, 255, .4)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(310, 92);
    ctx.lineTo(396, 92);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(404, 92);
    ctx.lineTo(394, 87);
    ctx.lineTo(394, 97);
    ctx.closePath();
    ctx.fillStyle = 'rgba(124, 168, 255, .75)';
    ctx.fill();
    ctx.fillStyle = '#6f7c9b';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('过检偏器', 356, 82);
    ctx.restore();

    // 检偏器
    const ox = 478;
    const oy = 92;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate((-angle * Math.PI) / 180);
    const grad = ctx.createLinearGradient(-70, 0, 70, 0);
    grad.addColorStop(0, 'rgba(92, 225, 255, .1)');
    grad.addColorStop(0.5, 'rgba(92, 225, 255, .95)');
    grad.addColorStop(1, 'rgba(92, 225, 255, .1)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(92, 225, 255, .8)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(-70, 0);
    ctx.lineTo(70, 0);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(ox, oy, 58, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(124, 168, 255, .22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#7f8dad';
    ctx.font = '10.5px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('检偏器', ox, oy + 82);
    ctx.restore();

    // 读数条：永远 50%
    const value = reading();
    const barX = 40;
    const barY = 232;
    const barW = 600;
    ctx.save();
    ctx.fillStyle = 'rgba(124, 168, 255, .12)';
    ctx.fillRect(barX, barY - 4, barW, 8);
    ctx.fillStyle = 'rgba(46, 230, 168, .9)';
    ctx.shadowColor = 'rgba(46, 230, 168, .7)';
    ctx.shadowBlur = 12;
    ctx.fillRect(barX, barY - 4, barW * value, 8);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#e7edff';
    ctx.font = '600 15px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`I / I₀ = ${value.toFixed(3)}`, 640, 196);
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(60, now - last);
    last = now;
    if (auto && !dragging) {
      angle = (angle + dt * 0.018) % 180;
      angleInput.value = angle.toFixed(1);
    }
    angleLabel.textContent = `${Number(angleInput.value).toFixed(1)}°`;
    readLabel.textContent = reading().toFixed(3);
    draw();
    raf = requestAnimationFrame(frame);
  }

  angleInput.addEventListener('input', () => {
    dragging = true;
    auto = false;
    autoBox.checked = false;
    angle = Number(angleInput.value);
    angleLabel.textContent = `${angle.toFixed(1)}°`;
  });
  angleInput.addEventListener('change', () => {
    dragging = false;
  });
  autoBox.addEventListener('change', () => {
    auto = autoBox.checked;
  });

  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
