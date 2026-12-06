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

// 三个实验房间 + 六个游乐房间。分区只为让大厅有个"口味"上的分界：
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
  {
    id: 'pulse',
    index: '06',
    accent: 'cyan',
    group: 'arcade',
    name: '脉冲',
    en: 'PULSE',
    line: '四条轨道，只在正确的瞬间按下去',
    desc: '光块顺着节拍往下掉，按 D F J K 打掉它。谱面是现场生成的，一小节比一小节快；连击一断，倍率就归零。四条命。',
    tags: ['节奏', '4 条轨道', '越打越快'],
    href: '#pulse',
  },
  {
    id: 'snap',
    index: '07',
    accent: 'amber',
    group: 'arcade',
    name: '猎光',
    en: 'SNAP',
    line: '光点只亮一瞬间，手慢就没有',
    desc: '黑暗里随机亮起光点，点得越快、越准，分越高。点空和漏掉都要扣时间，四十秒能被你续到多久？',
    tags: ['反应', '点哪打哪', '40 秒一局'],
    href: '#snap',
  },
  {
    id: 'snake',
    index: '08',
    accent: 'teal',
    group: 'arcade',
    name: '噬光',
    en: 'DEVOUR',
    line: '一条越吃越长的光，别咬到自己',
    desc: '经典贪吃蛇，只是把食物换成了光。吃一节长一节、快一档，每四节多刷一个只亮七秒的紫核。撞墙或咬到自己就结束。',
    tags: ['方向键 / 滑动', '越长越快', '一局三分钟'],
    href: '#snake',
  },
  {
    id: 'merge',
    index: '09',
    accent: 'blue',
    group: 'arcade',
    name: '合并',
    en: 'MERGE',
    line: '推一下，同数的两块并成一块',
    desc: '4×4 的格子，方向键一推全部往那边挤。没有时间限制，可以推一步停三秒——它考的是耐心，和愿不愿意为下一步留位置。',
    tags: ['2048', '慢慢想', '没有倒计时'],
    href: '#merge',
  },
];

// 轻松区：十款不用学就会的小游戏。和上面九间屋子不同，这一区的默认难度是「轻松」——
// 不会输，只是把分数攒起来。切到「挑战」才有失败条件和纪录。
export const KIDS_GAMES = [
  {
    id: 'mole',
    index: 'K1',
    name: '打地鼠',
    en: 'WHACK',
    verb: '点',
    accent: 'red',
    line: '洞里冒头，点下去',
    desc: '九个小洞，地鼠一只只往上钻。点得越快分越高，偶尔会冒出不能打的炸弹鼠。',
    tags: ['点一下', '60 秒'],
    skill: '注意力 · 手眼',
    href: '#mole',
  },
  {
    id: 'catch',
    index: 'K2',
    name: '接水果',
    en: 'CATCH',
    verb: '拖',
    accent: 'amber',
    line: '拖着小篮子，接住掉下来的水果',
    desc: '水果从天上落下来，把篮子拖到下面接住，别接到炸弹。越接越快，连击会加分。',
    tags: ['拖动', '躲炸弹'],
    skill: '反应 · 预判',
    href: '#catch',
  },
  {
    id: 'hop',
    index: 'K3',
    name: '跳一跳',
    en: 'HOP',
    verb: '跳',
    accent: 'teal',
    line: '一个键，跳过所有尖刺',
    desc: '按住跳得更高，松开就落下来。跑得越远分越高，尖刺会越来越密。',
    tags: ['单键', '越跑越快'],
    skill: '时机 · 节奏',
    href: '#hop',
  },
  {
    id: 'match3',
    index: 'K4',
    name: '消消乐',
    en: 'MATCH',
    verb: '换',
    accent: 'violet',
    line: '换两个相邻的，凑成三个一样的',
    desc: '六种颜色的宝石，交换相邻两块，三个连在一起就消掉。消完上面的会掉下来，可能连着消好几轮。',
    tags: ['交换', '连消加倍'],
    skill: '观察 · 规划',
    href: '#match3',
  },
  {
    id: 'memory',
    index: 'K5',
    name: '翻牌配对',
    en: 'PAIRS',
    verb: '翻',
    accent: 'blue',
    line: '翻两张，找出一模一样的图案',
    desc: '牌都扣着，一次翻两张。一样就留在桌上，不一样就翻回去。步数越少越厉害。',
    tags: ['记忆', '没有倒计时'],
    skill: '短时记忆',
    href: '#memory',
  },
  {
    id: 'slide',
    index: 'K6',
    name: '滑块拼图',
    en: 'SLIDE',
    verb: '推',
    accent: 'cyan',
    line: '把一块块方块推回原位',
    desc: '九块拼图少了一块，只能往空格里推。把整张画拼回来就赢，步数越少越好。',
    tags: ['华容道', '看图提示'],
    skill: '空间推理',
    href: '#slide',
  },
  {
    id: 'piano',
    index: 'K7',
    name: '音阶琴',
    en: 'KEYS',
    verb: '敲',
    accent: 'amber',
    line: '随便敲，声音不会难听',
    desc: '十二块彩色琴键，怎么敲都在调上。也可以玩「跟弹」：听一遍，再照着敲回去。',
    tags: ['随便玩', '跟弹记忆'],
    skill: '听音 · 记忆',
    href: '#piano',
  },
  {
    id: 'doodle',
    index: 'K8',
    name: '涂鸦板',
    en: 'DOODLE',
    verb: '画',
    accent: 'violet',
    line: '想画什么就画什么，画完能存下来',
    desc: '六种颜色、三种笔粗，还有橡皮和撤销。画好可以存成图片，发给别人看。',
    tags: ['画画', '可保存'],
    skill: '想象 · 精细动作',
    href: '#doodle',
  },
  {
    id: 'spot',
    index: 'K9',
    name: '找不同',
    en: 'SPOT',
    verb: '找',
    accent: 'teal',
    line: '两张画，找出藏起来的几处不一样',
    desc: '左右两张画几乎一样，藏着几处不同。点中就圈出来，点错只抖一下，不扣分。',
    tags: ['观察', '点错不罚'],
    skill: '观察力 · 比细节',
    href: '#spot',
  },
  {
    id: 'clap',
    index: 'K10',
    name: '拍手节奏',
    en: 'CLAP',
    verb: '拍',
    accent: 'amber',
    line: '圈收到最小的时候，拍下去',
    desc: '跟着底鼓一拍一拍地拍。拍在正中间是完美，差一点也算跟上，整段拍完才结算。',
    tags: ['节奏', '全家能一起拍'],
    skill: '节奏感 · 等一等',
    href: '#clap',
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
