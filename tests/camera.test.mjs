// 「取景器」核心逻辑测试。
// 关键点：不信任任何写死的数字，所有读数都用 Jones 内核独立复算一遍。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  through, peakOf, measure, sweep, gradeOf, axis, nudge,
} from '../src/camera-core.js';
import { polarizer, apply, intensity } from '../src/jones.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/camera.json'), 'utf8'));
const scenes = config.scenes;

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};
const r = (x, n = 6) => Number(x.toFixed(n));

console.log('取景器 · 核心逻辑\n');

/* ---------- 数据 ---------- */
check('五个场景', scenes.length === 5, `实际 ${scenes.length}`);
check('每个场景字段齐全', scenes.every((s) => s.id && Number.isFinite(s.start) &&
  s.glare && s.subject && s.weights && Number.isFinite(s.glare.polarization) &&
  Number.isFinite(s.subject.polarization)));
check('偏振度都在 0~1', scenes.every((s) =>
  s.glare.polarization >= 0 && s.glare.polarization <= 1 &&
  s.subject.polarization >= 0 && s.subject.polarization <= 1));
check('权重加起来是 1', scenes.every((s) =>
  Math.abs(s.weights.suppress + s.weights.keep - 1) < 1e-9));
check('初始角度在 0~180', scenes.every((s) => s.start >= 0 && s.start <= 180));

/* ---------- 部分偏振光过偏振片 ---------- */
// 偏振镜转到与偏振方向平行时最大，垂直时最小
const beam = { intensity: 0.8, polarization: 0.9, angle: 30 };
check('转到平行方向时取最大值', r(through(beam, 30)) === r(peakOf(beam)), `${through(beam, 30)} / ${peakOf(beam)}`);
check('转到垂直方向时取最小值',
  r(through(beam, 120)) === r((beam.intensity / 2) * (1 - beam.polarization)),
  String(r(through(beam, 120))));
check('旋转 180° 回到原值', r(through(beam, 30)) === r(through(beam, 210)));
check('旋转 90° 与 0° 互补', Math.abs(through(beam, 0) + through(beam, 90) - beam.intensity) < 1e-9);

// 偏振度 0：自然光，与角度无关，永远只透一半
const nat = { intensity: 0.6, polarization: 0, angle: 0 };
check('自然光与角度无关', [0, 37, 90, 143].every((a) => Math.abs(through(nat, a) - 0.3) < 1e-9));

// 偏振度 1：完全偏振，垂直方向可以完全消光
const full = { intensity: 0.7, polarization: 1, angle: 12 };
check('完全偏振光可被完全消光', Math.abs(through(full, 102)) < 1e-9);

/* ---------- 与 Jones 内核交叉验算 ---------- */
// 部分偏振光 = 强度 p·I 的线偏振 + 强度 (1−p)·I 的自然光，两者非相干叠加。
// 线偏振部分用 jones 的偏振片矩阵算，自然光部分恒为一半，加起来应等于 through()。
console.log('\n用 Jones 内核独立复算：');
for (const s of scenes) {
  let worst = 0;
  for (const spec of [s.glare, s.subject]) {
    for (let a = 0; a < 180; a += 7) {
      const amp = Math.sqrt(spec.polarization * spec.intensity);
      const t = (spec.angle * Math.PI) / 180;
      const vec = [{ re: amp * Math.cos(t), im: 0 }, { re: amp * Math.sin(t), im: 0 }];
      const pol = intensity(apply(polarizer(a), vec));
      const unpolar = ((1 - spec.polarization) * spec.intensity) / 2;
      const expected = pol + unpolar;
      worst = Math.max(worst, Math.abs(expected - through(spec, a)));
    }
  }
  check(`${s.id} 的输出与 Jones 矩阵逐度一致`, worst < 1e-10, `最大偏差 ${worst.toExponential(2)}`);
}

/* ---------- 每场都有明确的最优解 ---------- */
console.log('\n场景最优解：');
for (const s of scenes) {
  const { best } = sweep(s, 0.1);
  const atBest = measure(s, best.angle);
  const atStart = measure(s, s.start);
  const startRatio = atStart.score / best.score;

  check(`${s.id} 最优角度在 0~180 内`, best.angle >= 0 && best.angle < 180, `${best.angle.toFixed(1)}°`);
  check(`${s.id} 开局离答案足够远（<70%）`, startRatio < 0.7, `开局完成度 ${(startRatio * 100).toFixed(0)}%`);
  check(`${s.id} 最优角度不是开局角度`, Math.abs(best.angle - s.start) > 8,
    `最优 ${best.angle.toFixed(1)}° vs 开局 ${s.start}°`);
  check(`${s.id} 最优时反光被压下去`, atBest.residual < 0.3, `残留 ${(atBest.residual * 100).toFixed(1)}%`);
  check(`${s.id} 最优时主体还在`, atBest.keep > 0.8, `保留 ${(atBest.keep * 100).toFixed(1)}%`);
  console.log(`       ${s.id.padEnd(7)} 最优 ${best.angle.toFixed(1).padStart(6)}° · 上限 ${best.score.toFixed(1)} 分`);
}

/* ---------- 教学设计成立性 ---------- */
const lcd = scenes.find((s) => s.id === 'lcd');
check('屏幕场景：转到底会把屏幕转黑', measure(lcd, 90).keep < 0.6,
  `90° 时屏幕只剩 ${(measure(lcd, 90).keep * 100).toFixed(0)}%`);
check('屏幕场景：最优是折中角度，不是两端',
  sweep(lcd, 0.1).best.angle > 5 && sweep(lcd, 0.1).best.angle < 175,
  `${sweep(lcd, 0.1).best.angle.toFixed(1)}°`);

const sky = scenes.find((s) => s.id === 'sky');
check('天空场景：压掉的是散射光，不是把画面弄黑', measure(sky, sweep(sky, 0.1).best.angle).keep > 0.95);

const night = scenes.find((s) => s.id === 'night');
check('车窗场景：两束光互相拉扯，最优点是内点',
  sweep(night, 0.1).best.angle > 40 && sweep(night, 0.1).best.angle < 140,
  `${sweep(night, 0.1).best.angle.toFixed(1)}°`);

/* ---------- 评级 ---------- */
console.log('\n评级：');
check('满分是 S', gradeOf(100).key === 'S');
check('97 是 S', gradeOf(97).key === 'S');
check('96.9 掉到 A', gradeOf(96.9).key === 'A');
check('90 是 A', gradeOf(90).key === 'A');
check('80 是 B', gradeOf(80).key === 'B');
check('64 是 C', gradeOf(64).key === 'C');
check('0 是 D', gradeOf(0).key === 'D');
check('负分不会崩', gradeOf(-5).key === 'D');

/* ---------- 提示方向 ---------- */
const dir = nudge(scenes[0], 20);
check('没转到最优时，提示指向右（角度要增大）', dir === 'right', dir);
check('转过最优时，提示指向左', nudge(scenes[0], 160) === 'left', nudge(scenes[0], 160));

/* ---------- 角度归一化 ---------- */
check('axis 把 180 收回 0', axis(180) === 0);
check('axis 处理负数', axis(-30) === 150);

console.log('');
if (failed) {
  console.log(`${failed} 项失败`);
  process.exit(1);
}
console.log('全部通过。');
