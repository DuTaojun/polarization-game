// 从游戏的关卡数据 + Jones 内核构建统一数据集。
// 所有读数都由 src/jones.js 现算，不抄 PROCESS.md 里的旧数字，保证数据可复算。
// 产物全部写进 dataset/，可重复运行：npm run dataset
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {
  apply, intensity, propagate, polarizer, halfWavePlate, quarterWavePlate,
  polarizingBeamSplitter, unpolarizedThrough, analyzerSweep, ELEMENTS,
} from '../src/jones.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'dataset');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const round = (x, n = 4) => Number(x.toFixed(n));

const levels = read('levels.json');
const paradox = read('paradox.json');
const detective = read('detective.json');
const maze = read('maze.json');
const exam = read('exam.json');

const PLAY_BASE = 'https://polarization-gate.app.workbuddy.host/?sharecode=PVAUQBL77X';

// ---------- 各模式的物理验算 ----------

// 基础训练：两片偏振片，读数只依赖相对夹角
function trainingReading(first, second) {
  return round(intensity(propagate([
    { type: 'polarizer', angle: first },
    { type: 'polarizer', angle: second },
  ])), 6);
}
const trainingSweep = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180]
  .map((a) => ({ angle: a, intensity: trainingReading(0, a) }));

function trainingComputed(lv) {
  const requiredDelta = round((Math.acos(Math.sqrt(lv.target / 0.5)) * 180) / Math.PI, 3);
  const second = round(lv.firstAngle + requiredDelta, 3);
  return {
    requiredRelativeAngleDeg: requiredDelta,
    exampleFirstAngleDeg: lv.firstAngle,
    exampleSecondAngleDeg: second,
    readingAtExample: trainingReading(lv.firstAngle, second),
    readingAtExampleMatchesTarget: Math.abs(trainingReading(lv.firstAngle, second) - lv.target) < 1e-6,
    sweep: trainingSweep,
    formula: 'I = 0.5 * cos²(Δθ)，Δθ 为两片透振轴的相对夹角',
  };
}

// 解谜：按 slot 顺序组装元件链
function paradoxChain(lv, placed = []) {
  return [...(lv.fixed || []), ...placed]
    .sort((a, b) => a.slot - b.slot)
    .map((el) => ({ type: el.type, angle: el.angle }));
}
function paradoxReading(chain) {
  return round(intensity(propagate(chain)), 6);
}
function paradoxComputed(lv) {
  const a = lv.answer;
  const mid = (r) => (r[0] + r[1]) / 2;
  const placed = [{ slot: a.slot, type: a.type, angle: mid(a.angleRange) }];
  if (a.slot2) placed.push({ slot: 2, type: a.slot2.type, angle: mid(a.slot2.angleRange) });
  const originalFixed = lv.fixed || [];
  const analyzerEl = originalFixed.find((el) => el.analyzer);
  const emptyChain = paradoxChain(lv);

  // 带可拖动检偏器的关卡（如第二关）：插片后还要把检偏器转到消光角。
  // 扫描 0~179°，找让读数最小的检偏角，作为解法的一部分写进数据集。
  let solvedFixed = originalFixed;
  let analyzerSolution = null;
  let beforeAnalyzerChain = null;
  if (analyzerEl) {
    beforeAnalyzerChain = [...originalFixed.filter((el) => !el.analyzer), ...placed]
      .sort((x, y) => x.slot - y.slot)
      .map((el) => ({ type: el.type, angle: el.angle }));
    const v = propagate(beforeAnalyzerChain);
    let best = { angle: 0, value: Infinity };
    for (let ang = 0; ang < 180; ang += 1) {
      const value = intensity(apply(polarizer(ang), v));
      if (value < best.value) best = { angle: ang, value };
    }
    analyzerSolution = {
      initialAngleDeg: analyzerEl.angle,
      requiredAngleDeg: best.angle,
      readingAtRequired: round(best.value, 6),
    };
    solvedFixed = originalFixed.map((el) => (el.analyzer ? { ...el, angle: best.angle } : el));
  }

  // 用解法状态下的 fixed 重新组装元件链
  const solvedChain = [...solvedFixed, ...placed]
    .sort((x, y) => x.slot - y.slot)
    .map((el) => ({ type: el.type, angle: el.angle }));
  const solvedReading = paradoxReading(solvedChain);

  return {
    emptyReading: paradoxReading(emptyChain),
    solvedReading,
    examplePlacement: placed.map((p) => ({ slot: p.slot, type: p.type, angle: round(p.angle, 2) })),
    chainAtSolution: solvedChain,
    targetMet: lv.compare === 'gte' ? solvedReading >= lv.target : solvedReading <= lv.target,
    ...(analyzerSolution ? {
      analyzerSolution,
      analyzerSweepBeforeFinal: (() => {
        const s = analyzerSweep(propagate(beforeAnalyzerChain));
        return { min: round(s.min, 6), max: round(s.max, 6), contrast: round(s.contrast, 6) };
      })(),
    } : {}),
    formula: 'Jones 向量 E 依次左乘元件矩阵，I = |Ex|² + |Ey|²',
  };
}

// 侦探：入射 0° 线偏振 → 黑盒 → 检偏器
const DETECTIVE_ANGLES = [0, 30, 45, 60, 90, 120];
function detectiveCurve(hidden) {
  return DETECTIVE_ANGLES.map((angle) => ({
    angle,
    intensity: round(intensity(propagate([
      { type: 'polarizer', angle: 0 },
      { type: hidden.type, angle: hidden.angle },
      { type: 'polarizer', angle },
    ])), 6),
  }));
}
function detectiveComputed(lv) {
  const curves = {};
  lv.choices.forEach((ch) => {
    curves[ch.type] = detectiveCurve({ type: ch.type, angle: lv.hidden.angle });
  });
  const mine = curves[lv.answer];
  return {
    analyzerAnglesDeg: DETECTIVE_ANGLES,
    hidden: lv.hidden,
    curvesByCandidate: curves,
    answerCurve: mine,
    answerMin: round(Math.min(...mine.map((p) => p.intensity)), 6),
    answerMax: round(Math.max(...mine.map((p) => p.intensity)), 6),
    distinguishable: new Set(lv.choices.map((ch) =>
      curves[ch.type].map((p) => p.intensity.toFixed(3)).join(','))).size === lv.choices.length,
  };
}

// 迷宫：自然光 → 起偏 → 可选预置元件 → PBS 分束 → 可选检偏器
const pbs = polarizingBeamSplitter();
function mazeReadings(lv, prep) {
  let v = unpolarizedThrough(lv.firstAngle);
  if (prep) v = apply(ELEMENTS[prep.type].matrix
    ? ELEMENTS[prep.type].matrix(prep.angle)
    : halfWavePlate(prep.angle), v);
  let upper = apply(pbs.reflect, v);
  let lower = apply(pbs.transmit, v);
  if (lv.upperAnalyzer !== null && lv.upperAnalyzer !== undefined) upper = apply(polarizer(lv.upperAnalyzer), upper);
  if (lv.lowerAnalyzer !== null && lv.lowerAnalyzer !== undefined) lower = apply(polarizer(lv.lowerAnalyzer), lower);
  return { upper: round(intensity(upper), 6), lower: round(intensity(lower), 6), before: round(intensity(v), 6) };
}
function mazeComputed(lv) {
  const empty = mazeReadings(lv, null);
  const solved = lv.id === 1 ? empty : mazeReadings(lv, { type: 'half', angle: 22.5 });
  return {
    empty, solved,
    solutionElement: lv.id === 1 ? null : { type: 'half', angle: 22.5 },
    targetMet: solved.upper >= lv.target && solved.lower >= lv.target,
    formula: 'PBS 透射水平偏振、反射垂直偏振；I = |Ex|² + |Ey|²',
  };
}

// 补考现场：第一片方向每局随机，所以标准答案不写绝对角度，写「与第一片的相对夹角」。
// 相对夹角 Δ 满足 0.5·cos²Δ = target，与第一片朝哪无关。
const EXAM_FIRST_ANGLES = [0, 45, 90, 135];
function examComputed(q) {
  const ratio = Math.max(0, Math.min(1, q.target / 0.5));
  const delta = round((Math.acos(Math.sqrt(ratio)) * 180) / Math.PI, 3);
  const samples = EXAM_FIRST_ANGLES.map((firstAngle) => {
    const angle = round(firstAngle + delta, 3);
    const reading = round(intensity(propagate([
      { type: 'polarizer', angle: firstAngle },
      { type: 'polarizer', angle },
    ])), 6);
    return {
      firstAngle,
      angle,
      reading,
      inTolerance: Math.abs(reading - q.target) <= q.tolerance + 1e-6,
    };
  });
  const drift = Number(q.drift) || 0;
  return {
    requiredRelativeAngleDeg: delta,
    alternativeRelativeAngleDeg: round(180 - delta, 3),
    firstAngle: 'runtime-random',
    driftDegPerSec: drift,
    // 相对夹角保持不变时读数恒定，所以漂移题的标准答案仍是一个相对夹角，
    // 只是玩家必须在整段时间里持续补偿第一片的转动。
    tracking: drift
      ? `第一片以 ${drift}°/s 转动，保持相对夹角 ${delta}° 即可稳住读数`
      : '静态题，第一片不动',
    checkedFirstAngles: EXAM_FIRST_ANGLES,
    samples,
    holdMs: q.holdMs,
    limitMs: q.limitMs,
    targetMet: samples.every((s) => s.inTolerance),
    formula: 'I = 0.5 * cos²(Δθ)，Δθ 为检偏器与第一片的相对夹角',
  };
}

// ---------- 游戏定义 ----------

const GAMES = [
  {
    id: 'training', name: '基础训练', mode: 'target-tuning',
    coreQuestion: '转动偏振片，让亮度落进目标区间并保持 1 秒',
    interaction: ['拖动第二片偏振片的手柄改变角度', '亮度连续落在目标区间 1 秒即过关', '按 R 重开'],
    physicsFocus: '马吕斯定律：I = 0.5 × cos²(Δθ)',
    sourceFile: 'data/levels.json', module: 'src/training.js',
    route: '#training', playUrl: `${PLAY_BASE}#training`,
    raw: levels,
    build: (lv, i) => ({
      id: `training-${String(lv.id).padStart(2, '0')}`,
      name: lv.name,
      config: { ...lv },
      solution: {
        summary: `两片相对夹角调到 ${trainingComputed(lv).requiredRelativeAngleDeg}°`,
        relativeAngleDeg: trainingComputed(lv).requiredRelativeAngleDeg,
      },
      physics: trainingComputed(lv),
      evidence: ['screenshots/physics-check.txt', 'screenshots/lab-training.png'],
    }),
  },
  {
    id: 'paradox', name: '不可能的光', mode: 'paradox',
    coreQuestion: '两片正交偏振片已把光消掉，不许动它们，让光回来',
    interaction: ['从元件库选元件', '点空槽放下', '拖手柄旋转', '点验证'],
    physicsFocus: '三片悖论、圆偏振消不掉、Jones 向量逐步旋转',
    sourceFile: 'data/paradox.json', module: 'src/paradox.js',
    route: '#paradox', playUrl: `${PLAY_BASE}#paradox`,
    raw: paradox,
    build: (lv) => {
      const p = paradoxComputed(lv);
      const extra = p.analyzerSolution
        ? `，再把末端检偏器转到 ${p.analyzerSolution.requiredAngleDeg}° 消光`
        : '';
      return {
        id: `paradox-${String(lv.id).padStart(2, '0')}`,
        name: lv.name,
        story: lv.story, goal: lv.goal, hint: lv.hint,
        config: { ...lv },
        solution: {
          summary: (lv.answer.slot2
            ? '在两个空槽各插一片偏振片，角度分别落在给定区间'
            : `在空槽 ${lv.answer.slot} 插入 ${ELEMENTS[lv.answer.type].label}，角度落在 ${lv.answer.angleRange.join('~')}°`) + extra,
          answer: lv.answer,
          ...(p.analyzerSolution ? { analyzer: p.analyzerSolution } : {}),
        },
        physics: p,
        evidence: ['screenshots/lab-paradox.png', 'screenshots/lab-paradox-solved.png'],
      };
    },
  },
  {
    id: 'detective', name: '偏振侦探', mode: 'detective',
    coreQuestion: '只靠检偏器读数曲线，猜出黑盒里藏的是哪种元件',
    interaction: ['转动检偏器', '记录不同角度的读数', '从三个选项里选黑盒元件'],
    physicsFocus: '偏振片损耗光强、λ/4 波片产生圆偏振、λ/2 波片旋转偏振方向',
    sourceFile: 'data/detective.json', module: 'src/detective.js',
    route: '#detective', playUrl: `${PLAY_BASE}#detective`,
    raw: detective,
    build: (lv) => ({
      id: `detective-${String(lv.id).padStart(2, '0')}`,
      name: lv.name,
      story: lv.story, task: lv.task, hint: lv.hint,
      config: { ...lv },
      solution: {
        summary: `黑盒是 ${ELEMENTS[lv.answer].label}（${lv.hidden.angle}°）`,
        answer: lv.answer, hidden: lv.hidden,
      },
      physics: detectiveComputed(lv),
      evidence: ['screenshots/lab-detective.png'],
    }),
  },
  {
    id: 'maze', name: '光路迷宫', mode: 'beam-splitting',
    coreQuestion: '用 PBS 把一束光劈成两路，让两个探测器同时达标',
    interaction: ['选元件', '放进入射段', '拖手柄旋转', '点验证'],
    physicsFocus: 'PBS 分束、半波片旋转偏振方向、两路独立检偏',
    sourceFile: 'data/maze.json', module: 'src/maze.js',
    route: '#maze', playUrl: `${PLAY_BASE}#maze`,
    raw: maze,
    build: (lv) => ({
      id: `maze-${String(lv.id).padStart(2, '0')}`,
      name: lv.name,
      story: lv.story, goal: lv.goal, hint: lv.hint,
      config: { ...lv },
      solution: {
        summary: lv.id === 1 ? '什么都不放，直接验证' : '在入射段放一片 λ/2 波片并转到 22.5°',
        element: lv.id === 1 ? null : { type: 'half', angle: 22.5 },
      },
      physics: mazeComputed(lv),
      evidence: ['screenshots/lab-maze.png', 'screenshots/lab-maze-solved.png', 'demos/demo.webm'],
    }),
  },
  {
    id: 'exam', name: '补考现场', mode: 'reflex',
    coreQuestion: '在每题倒计时归零前，把读数停进目标区间并保持住；后五题第一片会漂移，必须跟着追',
    interaction: ['拖动检偏器手柄', '读数进绿框后保持住', '方向键微调，Shift 更精细', '按 R 重开'],
    physicsFocus: '马吕斯定律的手感版：只调亮度，不算角度',
    sourceFile: 'data/exam.json', module: 'src/exam.js',
    route: '#exam', playUrl: `${PLAY_BASE}#exam`,
    raw: exam.questions.map((q, i) => ({ ...q, id: i + 1 })),
    build: (q) => {
      const p = examComputed(q);
      return {
        id: `exam-${String(q.id).padStart(2, '0')}`,
        name: `第 ${q.id} 题`,
        hint: q.hint,
        config: { ...q },
        solution: {
          summary: p.driftDegPerSec
            ? `把检偏器保持在「第一片方向 + ${p.requiredRelativeAngleDeg}°」，全程跟着第一片转`
            : `把检偏器转到与第一片夹角 ${p.requiredRelativeAngleDeg}°（或 ${p.alternativeRelativeAngleDeg}°）`,
          relativeAngleDeg: p.requiredRelativeAngleDeg,
          driftDegPerSec: p.driftDegPerSec,
        },
        physics: p,
        evidence: ['screenshots/exam-play.png', 'screenshots/exam-drift.png', 'screenshots/exam-result.png'],
      };
    },
  },
];

const games = GAMES.map((g) => ({
  id: g.id,
  name: g.name,
  mode: g.mode,
  coreQuestion: g.coreQuestion,
  interaction: g.interaction,
  physicsFocus: g.physicsFocus,
  levelCount: g.raw.length,
  sourceFile: g.sourceFile,
  module: g.module,
  route: g.route,
  playUrl: g.playUrl,
  levels: g.raw.map((lv) => {
    const built = g.build(lv);
    const p = built.physics;
    const verified = p.targetMet ?? p.readingAtExampleMatchesTarget ?? p.distinguishable ?? false;
    return {
      ...built,
      gameId: g.id,
      gameName: g.name,
      mode: g.mode,
      index: lv.id,
      verified,
      sourceFile: g.sourceFile,
    };
  }),
}));

const allLevels = games.flatMap((g) => g.levels);

const dataset = {
  name: 'polarization-lab-games',
  title: '偏振实验室 · 游戏关卡与物理解数据集',
  version: '1.0.0',
  description: '五个偏振物理小游戏的完整关卡配置、标准答案与由 Jones 向量内核现算的物理读数。可用于复现游戏、校验谜题是否成立、或作为偏振物理教学样本。',
  generatedBy: 'scripts/build-dataset.mjs',
  physicsKernel: 'src/jones.js',
  conventions: {
    intensity: 'I = |Ex|² + |Ey|²，入射自然光强度记为 1，过第一片偏振片后为 0.5',
    angleUnit: '度（°），透振轴/快轴 0° 沿 x 方向，偏振片轴以 180° 为周期',
    elements: {
      polarizer: '线偏振片，透振轴 θ 的投影矩阵',
      quarter: '1/4 波片，两分量相位差 π/2',
      half: '1/2 波片，两分量相位差 π，线偏振方向旋转 2θ',
      pbs: '偏振分束器，透射水平偏振、反射垂直偏振',
    },
  },
  playground: PLAY_BASE,
  repository: 'https://github.com/DuTaojun/polarization-game',
  games,
};

// ---------- 输出 ----------
fs.mkdirSync(OUT, { recursive: true });
const write = (name, content) => fs.writeFileSync(path.join(OUT, name), content, 'utf8');
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

write('dataset.json', JSON.stringify(dataset, null, 2) + '\n');

// 按游戏分片：每个游戏一个独立文件，可单独取用；浏览页从分片加载，
// dataset.json 保留为完整合并视图（由 npm run dataset 重建）。
fs.mkdirSync(path.join(OUT, 'games'), { recursive: true });
const manifest = {
  name: dataset.name,
  title: dataset.title,
  version: dataset.version,
  description: dataset.description,
  generatedBy: dataset.generatedBy,
  physicsKernel: dataset.physicsKernel,
  conventions: dataset.conventions,
  playground: dataset.playground,
  repository: dataset.repository,
  gameCount: games.length,
  games: games.map((g) => ({ ...g, levels: undefined, levelFile: `games/${g.id}.json` })),
};
write('index.json', JSON.stringify(manifest, null, 2) + '\n');
games.forEach((g) => {
  fs.writeFileSync(path.join(OUT, 'games', `${g.id}.json`),
    JSON.stringify(g, null, 2) + '\n', 'utf8');
});

// 扁平记录：每关一行，便于逐条加载
const records = allLevels.map((lv) => ({
  id: lv.id, gameId: lv.gameId, gameName: lv.gameName, mode: lv.mode,
  index: lv.index, name: lv.name,
  target: lv.config.target ?? null,
  hint: lv.config.hint ?? null,
  solution: lv.solution.summary,
  verified: lv.verified,
  physics: lv.physics,
  sourceFile: lv.sourceFile,
  evidence: lv.evidence,
}));
write('records.jsonl', jsonl(records));

// CSV：游戏清单 + 关卡清单
const esc = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (header, rows) => [header.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n';

write('games.csv', csv(
  ['id', 'name', 'mode', 'coreQuestion', 'levelCount', 'physicsFocus', 'sourceFile', 'module', 'playUrl'],
  games.map((g) => [g.id, g.name, g.mode, g.coreQuestion, g.levelCount, g.physicsFocus, g.sourceFile, g.module, g.playUrl]),
));

write('levels.csv', csv(
  ['id', 'gameId', 'gameName', 'mode', 'index', 'name', 'target', 'compare', 'solution', 'verified', 'sourceFile'],
  allLevels.map((lv) => [lv.id, lv.gameId, lv.gameName, lv.mode, lv.index, lv.name,
    lv.config.target ?? '', lv.config.compare ?? '', lv.solution.summary, lv.verified, lv.sourceFile]),
));

// schema
const schema = {
  datasetJson: {
    type: 'object',
    required: ['name', 'version', 'games'],
    fields: {
      name: 'string — 数据集标识',
      version: 'string — 语义化版本',
      description: 'string',
      generatedBy: 'string — 生成脚本路径',
      physicsKernel: 'string — 物理内核源码路径',
      conventions: 'object — 强度、角度、元件约定',
      playground: 'string — 在线试玩地址',
      repository: 'string — 代码仓库',
      games: 'array<Game>',
    },
  },
  Game: {
    required: ['id', 'name', 'mode', 'levelCount', 'levels'],
    fields: {
      id: 'string — training | paradox | detective | maze | exam',
      name: 'string — 游戏中英文名',
      mode: 'enum — target-tuning | paradox | detective | beam-splitting | reflex',
      coreQuestion: 'string — 这个玩法要回答的核心问题',
      interaction: 'array<string> — 玩家动作序列',
      physicsFocus: 'string — 涉及的物理事实',
      levelCount: 'number — 关卡数',
      sourceFile: 'string — 原始关卡 JSON',
      module: 'string — 实现模块',
      route: 'string — 站内 hash 路由',
      playUrl: 'string — 在线直达地址',
      levels: 'array<Level>',
    },
  },
  Level: {
    required: ['id', 'gameId', 'mode', 'index', 'name', 'config', 'solution', 'physics', 'verified'],
    fields: {
      id: 'string — 全局唯一，如 paradox-01',
      gameId: 'string', gameName: 'string', mode: 'string',
      index: 'number — 原关卡序号', name: 'string',
      story: 'string? — 情境描述', goal: 'string? — 目标文案',
      task: 'string? — 侦探模式任务', hint: 'string — 游戏内提示',
      config: 'object — 原始关卡 JSON 全量字段，未做删改',
      solution: 'object — 标准答案与文字解法',
      physics: 'object — 由 src/jones.js 现算的读数与验算结果',
      verified: 'boolean — 是否通过物理验算',
      sourceFile: 'string', evidence: 'array<string> — 证据文件路径',
    },
  },
  physicsByMode: {
    'target-tuning': 'requiredRelativeAngleDeg / exampleFirstAngleDeg / exampleSecondAngleDeg / readingAtExample / sweep[] / formula',
    paradox: 'emptyReading / solvedReading / examplePlacement[] / chainAtSolution[] / targetMet / analyzerSweepBeforeFinal? / formula',
    detective: 'analyzerAnglesDeg[] / hidden / curvesByCandidate / answerCurve / answerMin / answerMax / distinguishable',
    'beam-splitting': 'empty{upper,lower,before} / solved{...} / solutionElement / targetMet / formula',
    reflex: 'requiredRelativeAngleDeg / alternativeRelativeAngleDeg / firstAngle=runtime-random / driftDegPerSec / tracking / checkedFirstAngles[] / samples[] / holdMs / limitMs / targetMet / formula',
  },
  files: {
    'index.json': '数据集清单：元信息 + 五个游戏的分片路径',
    'games/<id>.json': '按游戏分片，每个文件含该游戏全部关卡',
    'dataset.json': '完整合并视图，含全部字段（由脚本生成）',
    'records.jsonl': '扁平记录，每关一行，便于逐条读取',
    'games.csv': '五个游戏的清单',
    'levels.csv': '全部关卡的扁平表格',
    'schema.json': '本文件',
    'stats.json': '统计信息',
    'index.html': '浏览器可视化浏览页',
    'README.md': '数据集说明',
  },
};
write('schema.json', JSON.stringify(schema, null, 2) + '\n');

// stats
const stats = {
  gameCount: games.length,
  levelCount: allLevels.length,
  levelsByMode: Object.fromEntries(games.map((g) => [g.mode, g.levelCount])),
  verifiedCount: allLevels.filter((l) => l.verified).length,
  elementTypes: ['polarizer', 'quarter', 'half', 'pbs'],
  targetRange: {
    min: Math.min(...allLevels.map((l) => l.config.target ?? Infinity)),
    max: Math.max(...allLevels.map((l) => l.config.target ?? -Infinity)),
  },
  evidenceFiles: [...new Set(allLevels.flatMap((l) => l.evidence))].sort(),
  generatedAt: new Date().toISOString(),
};
write('stats.json', JSON.stringify(stats, null, 2) + '\n');

console.log(`数据集已生成：${OUT}`);
console.log(`  游戏 ${stats.gameCount} 个 / 关卡 ${stats.levelCount} 关 / 已验算 ${stats.verifiedCount} 关`);
console.log(`  模式分布 ${JSON.stringify(stats.levelsByMode)}`);
games.forEach((g) => {
  const lv = g.levels[0];
  const p = lv.physics;
  const brief = p.readingAtExample ?? p.solvedReading ?? p.solved?.upper ?? p.answerMax ?? p.samples?.[0]?.reading;
  console.log(`  ${g.name.padEnd(6)} ${g.levelCount} 关  首关参考读数 ${brief}`);
});
