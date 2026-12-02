// 数据集校验：结构、字段、记录数，以及用 Jones 内核独立复算的物理读数。
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {
  apply, intensity, propagate, polarizer, polarizingBeamSplitter,
  unpolarizedThrough,
} from '../src/jones.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DS = path.join(ROOT, 'dataset');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DS, f), 'utf8'));
const dataset = readJson('dataset.json');
const stats = readJson('stats.json');
const schema = readJson('schema.json');
const manifest = readJson('index.json');
const shards = ['training', 'paradox', 'detective', 'maze', 'exam']
  .map((id) => JSON.parse(fs.readFileSync(path.join(DS, 'games', `${id}.json`), 'utf8')));
const records = fs.readFileSync(path.join(DS, 'records.jsonl'), 'utf8')
  .trim().split('\n').map((l) => JSON.parse(l));
const gamesCsv = fs.readFileSync(path.join(DS, 'games.csv'), 'utf8').trim().split('\n');
const levelsCsv = fs.readFileSync(path.join(DS, 'levels.csv'), 'utf8').trim().split('\n');

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};
const all = dataset.games.flatMap((g) => g.levels);
const byId = (id) => all.find((l) => l.id === id);

check('五个游戏都在数据集里', dataset.games.length === 5,
  dataset.games.map((g) => g.id).join(', '));
check('21 个关卡齐全', all.length === 21);
check('records.jsonl 行数与关卡数一致', records.length === all.length,
  `${records.length} / ${all.length}`);
check('games.csv 行数 = 1 表头 + 5 游戏', gamesCsv.length === 6);
check('levels.csv 行数 = 1 表头 + 21 关卡', levelsCsv.length === 22);
check('stats 与数据集一致', stats.gameCount === 5 && stats.levelCount === 21 && stats.verifiedCount === 21);
check('schema 文件齐全', Object.keys(schema.files).length === 10);
check('index.json 指向五个分片', manifest.gameCount === 5 &&
  manifest.games.every((g, i) => g.levelFile === `games/${dataset.games[i].id}.json`));
check('分片与合并视图逐关一致', shards.every((g, i) =>
  JSON.stringify(g.levels) === JSON.stringify(dataset.games[i].levels)));
check('每条记录都有必需字段', all.every((l) =>
  ['id', 'gameId', 'mode', 'index', 'name', 'config', 'solution', 'physics', 'verified', 'sourceFile', 'evidence'].every((k) => k in l)));
check('全部关卡通过物理验算', all.every((l) => l.verified === true));
check('关卡 id 全局唯一', new Set(all.map((l) => l.id)).size === all.length);
check('config 保留原始关卡字段', byId('training-01').config.firstAngle === 0 &&
  byId('paradox-01').config.fixed.length === 2 && byId('maze-02').config.target === 0.2);

// 独立复算：不信任生成脚本，直接调 jones.js 再算一遍
const pbs = polarizingBeamSplitter();
const r = (x) => Number(x.toFixed(6));

check('马吕斯：0°/45° = 0.25',
  r(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 45 }]))) ===
  r(byId('training-01').physics.readingAtExample));
check('三片悖论：0°/45°/90° = 0.125',
  r(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 45 }, { type: 'polarizer', angle: 90 }]))) ===
  r(byId('paradox-01').physics.solvedReading));
check('圆偏振消不掉：空手读数 0.25',
  r(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'quarter', angle: 45 }, { type: 'polarizer', angle: 0 }]))) ===
  r(byId('paradox-02').physics.emptyReading));
check('第二关加片并转检偏 90° 后消光',
  r(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'quarter', angle: 45 },
    { type: 'quarter', angle: 135 }, { type: 'polarizer', angle: 90 }]))) ===
  r(byId('paradox-02').physics.solvedReading));
check('第二关解法记录里检偏角为 90°',
  byId('paradox-02').physics.analyzerSolution.requiredAngleDeg === 90);

// 侦探：三条曲线可区分
const det = byId('detective-01');
check('侦探三条候选曲线互不相同', det.physics.distinguishable === true);
check('λ/4 黑盒读数恒定 0.25',
  det.physics.answerCurve.every((p) => r(p.intensity) === 0.25));
check('λ/2 黑盒峰值 0.5', byId('detective-03').physics.answerMax === 0.5);
check('偏振片黑盒峰值 0.125', byId('detective-02').physics.answerMax === 0.125);

// 迷宫：PBS 分束
const m2 = byId('maze-02');
const v0 = unpolarizedThrough(0);
check('迷宫第二关空手：上 0 / 下 0.5',
  r(intensity(apply(polarizer(90), apply(pbs.reflect, v0)))) === r(m2.physics.empty.upper) &&
  r(intensity(apply(polarizer(0), apply(pbs.transmit, v0)))) === r(m2.physics.empty.lower));
check('迷宫第二关正解两路均衡且达标',
  m2.physics.solved.upper >= 0.2 && m2.physics.solved.lower >= 0.2 && m2.physics.targetMet === true);

// 补考现场：第一片方向每局随机，标准答案记录的是「与第一片的相对夹角」。
const examGame = dataset.games.find((g) => g.id === 'exam');
check('补考现场十道题都标为可解',
  examGame.levels.length === 10 && examGame.levels.every((lv) => lv.physics.targetMet === true));
check('补考现场首题在四个第一片方向下复算都命中',
  byId('exam-01').physics.samples.every((s) => {
    const reading = r(intensity(propagate([
      { type: 'polarizer', angle: s.firstAngle },
      { type: 'polarizer', angle: s.angle },
    ])));
    return reading === r(s.reading) &&
      Math.abs(reading - byId('exam-01').config.target) <= byId('exam-01').config.tolerance + 1e-6;
  }));
check('补考现场标准答案是相对夹角，不是绝对角度',
  examGame.levels.every((lv) => lv.solution.relativeAngleDeg === lv.physics.requiredRelativeAngleDeg &&
    lv.physics.firstAngle === 'runtime-random'));
check('补考现场最后一题容差最窄',
  examGame.levels[9].config.tolerance === Math.min(...examGame.levels.map((lv) => lv.config.tolerance)));
check('补考现场后五题带漂移、前五题静态',
  examGame.levels.slice(0, 5).every((lv) => lv.physics.driftDegPerSec === 0) &&
  examGame.levels.slice(5).every((lv) => Math.abs(lv.physics.driftDegPerSec) > 0));
check('数据集里的漂移速率与题目配置一致',
  examGame.levels.every((lv) => lv.physics.driftDegPerSec === (Number(lv.config.drift) || 0)));
check('漂移题解法说明写的是「跟着转」',
  examGame.levels.slice(5).every((lv) => lv.physics.tracking.includes('保持相对夹角') &&
    lv.solution.driftDegPerSec === lv.physics.driftDegPerSec));

// 谜题成立：空手达不到，正解能达到
const puzzleLevels = all.filter((l) => l.physics.targetMet !== undefined && l.mode === 'paradox');
check('解谜三关都是「空手达不到、正解能达到」', puzzleLevels.every((l) => {
  const ok = l.config.compare === 'gte'
    ? l.physics.solvedReading >= l.config.target && l.physics.emptyReading < l.config.target
    : l.physics.solvedReading <= l.config.target && l.physics.emptyReading > l.config.target;
  return ok;
}));

console.log('');
console.log(failed === 0 ? '数据集校验全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
