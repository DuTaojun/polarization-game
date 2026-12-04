// 玩法目录：偏振实验室七个模式的元信息 + 关卡数读取 + 进度折算。
// 大厅（home）和实验室页（lab）都从这里取，避免两边各写一份描述。

export const LAB_MODES = [
  {
    id: 'camera',
    name: '取景器',
    tag: '拍照 · 真实光学',
    accent: 'teal',
    featured: true,
    desc: '你举着相机站在橱窗前，玻璃上全是街灯的反光。转动偏振镜，反光会真的消失——它不是画上去的动画，是马吕斯定律在画面上算出来的。五个场景，按快门才知道拍成什么样。',
    go: '个场景',
    count: ['./data/camera.json', (d) => d.scenes.length],
    fallback: 5,
    visual: true,
  },
  {
    id: 'exam',
    name: '补考现场',
    tag: '街机 · 手感',
    accent: 'red',
    desc: '物理期末补考，每题限时。把读数停进绿框并保持住，连对加倍。后半场第一片还会慢慢转，读数自己会跑，你得跟着追。不用算公式。',
    go: '题',
    count: ['./data/exam.json', (d) => d.questions.length],
    fallback: 10,
  },
  {
    id: 'training',
    name: '基础训练',
    tag: '起点 · 标量公式',
    accent: 'blue',
    desc: '两片偏振片，转到目标亮度。马吕斯定律最直观的样子：亮度只取决于两片的相对夹角。',
    go: '关',
    count: ['./data/levels.json', (d) => d.length],
    fallback: 3,
  },
  {
    id: 'paradox',
    name: '不可能的光',
    tag: '解谜 · 反直觉',
    accent: 'teal',
    desc: '两片正交已经把光彻底消掉，不许碰它们，让光回来。答案是插进第三片——悖论的啊哈时刻。',
    go: '关',
    count: ['./data/paradox.json', (d) => d.length],
    fallback: 3,
  },
  {
    id: 'detective',
    name: '偏振侦探',
    tag: '推理 · 黑盒',
    accent: 'violet',
    desc: '一个看不透的元件藏在光路里。转动它、记录读数、看数值怎么变，判断它到底是谁。',
    go: '关',
    count: ['./data/detective.json', (d) => d.length],
    fallback: 3,
  },
  {
    id: 'maze',
    name: '光路迷宫',
    tag: '空间 · 分束',
    accent: 'amber',
    desc: '在网格里摆元件，用偏振分束器把一束光劈成两路，同时点亮两个探测器。',
    go: '关',
    count: ['./data/maze.json', (d) => d.length],
    fallback: 2,
  },
];

export const ROGUE_MODE = {
  id: 'rogue',
  name: '期末周',
  tag: 'Roguelike · 构筑',
  accent: 'violet',
  desc: '八道读数题，一条命。每过一题从三张「续命卡」里挑一张：冰美式加时间、降噪耳机压漂移、缓考申请换一次免死。构筑不同，同一套题会变成完全不同的难度。',
};

// 三张实验卡 + 两张游乐卡。分区只为让大厅有个"口味"上的分界：
// 上面是算出来的，下面是玩出来的。
export const ZONES = [
  {
    id: 'lab',
    index: '01',
    accent: 'cyan',
    group: 'lab',
    name: '偏振实验室',
    en: 'POLARIZATION LAB',
    line: '七种玩法，一套 Jones 向量内核',
    desc: '从一片偏振片出发，走到连物理学家都觉得反直觉的地方。转的每个角度、看到的每个读数，都来自真实的偏振计算。',
    tags: ['7 种玩法', '真实物理内核', '可读完的推导'],
    href: '#lab',
  },
  {
    id: 'orbit',
    index: '02',
    accent: 'amber',
    group: 'lab',
    name: '引力场',
    en: 'GRAVITY WELL',
    line: '三个关卡，一颗恒星，一根随时会弯的线',
    desc: '拖住探测器往后拉，松手，它就飞出去。但这里没有直线——恒星会把你的轨迹一点点掰弯，你只能提前想好它该从哪里绕。',
    tags: ['3 关', '实时轨道预测', '不需要物理基础'],
    href: '#orbit',
  },
  {
    id: 'echo',
    index: '03',
    accent: 'teal',
    group: 'lab',
    name: '回声',
    en: 'ECHO CHAMBER',
    line: '看不见的房间，只能用声音摸出来',
    desc: '全黑的房间，你什么都看不见。按下发声，一圈波扫过去，墙才会亮一下——然后你又忘了。靠记忆和听觉找钥匙、找门。',
    tags: ['3 关', '声呐机制', '越安静越好'],
    href: '#echo',
  },
  {
    id: 'stack',
    index: '04',
    accent: 'violet',
    group: 'arcade',
    name: '叠塔',
    en: 'STACK',
    line: '一根手指，一座越叠越细的塔',
    desc: '方块在顶上左右滑，点一下就落。对齐得越准，塔就越细；前面每一次偷懒，都会在后面变成一截更窄的塔。没有终点，只有你叠到第几层。',
    tags: ['一局一分钟', '单键操作', '能一直刷分'],
    href: '#stack',
  },
  {
    id: 'rain',
    index: '05',
    accent: 'red',
    group: 'arcade',
    name: '骤雨',
    en: 'DOWNPOUR',
    line: '天上下刀，贴着刀锋擦过去才加分',
    desc: '三条命，越躲越快。离刀锋越近分越多，所以真正的玩法不是躲得远，是敢贴着走。一局通常不到两分钟。',
    tags: ['街机', '3 条命', '擦身加分'],
    href: '#rain',
  },
];

// 关卡总数从 data/*.json 现读；读不到时退回写死的数量，保证首页不会因为一个 404 就空掉
export async function loadCounts() {
  const rows = await Promise.all(LAB_MODES.map(async (mode) => {
    const [url, pick] = mode.count;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const count = pick(data);
      return [mode.id, Number.isInteger(count) && count > 0 ? count : mode.fallback];
    } catch {
      return [mode.id, mode.fallback];
    }
  }));
  return Object.fromEntries(rows);
}

// 补考现场没有「第几关」，用最高分折算进度条；取景器按拍过的场景数；其余模式按已通关关卡数。
export function meter(modeId, total, state) {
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

export function cardProgress(modeId, total, state) {
  const data = meter(modeId, total, state);
  return `<div class="card-progress">
      <span class="card-bar"><i style="width:${data.pct}%"></i></span>
      <span class="card-meter${data.done ? ' done' : ''}">${data.label}</span>
    </div>`;
}
