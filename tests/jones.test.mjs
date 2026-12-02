import {
  propagate, intensity, apply, polarizer, quarterWavePlate, halfWavePlate,
  unpolarizedThrough, analyzerSweep, isCircular,
} from '../src/jones.js';

let failed = 0;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;
function check(label, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
}

// 事实 1：旧版马吕斯定律是 Jones 内核的特例
check('两片 0°/0° 输出 0.5（自然光减半）',
  near(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 0 }])), 0.5));
check('两片 0°/45° 输出 0.25',
  near(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 45 }])), 0.25));
check('两片 0°/90° 消光为 0',
  near(intensity(propagate([{ type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 90 }])), 0));
check('两片 30°/75° 输出 0.25（相对夹角）',
  near(intensity(propagate([{ type: 'polarizer', angle: 30 }, { type: 'polarizer', angle: 75 }])), 0.25));

// 事实 2：三片悖论——两片正交本已消光，中间插 45° 反而有光
check('三片 0°/90°（无中间片）消光',
  near(intensity(propagate([
    { type: 'polarizer', angle: 0 }, { type: 'polarizer', angle: 90 },
  ])), 0));
check('三片 0°/45°/90° 中间插片后输出 0.125',
  near(intensity(propagate([
    { type: 'polarizer', angle: 0 },
    { type: 'polarizer', angle: 45 },
    { type: 'polarizer', angle: 90 },
  ])), 0.125));

// 事实 3：圆偏振消不掉——线偏振过 1/4 波片（快轴 45°）变圆偏振
const circular = apply(quarterWavePlate(45), unpolarizedThrough(0));
check('1/4 波片 45° 把线偏振变成圆偏振', isCircular(circular));
const sweep = analyzerSweep(circular);
check('圆偏振转检偏器读数恒定（对比度≈0）', near(sweep.contrast, 0, 1e-9),
  `min=${sweep.min.toFixed(4)} max=${sweep.max.toFixed(4)}`);

// 事实 4：再加一片 1/4 波片转回线偏振，就能被消光
const restored = apply(quarterWavePlate(-45), circular);
const restoredSweep = analyzerSweep(restored);
check('再过一片 1/4 波片后变回线偏振（对比度>0.4）',
  restoredSweep.contrast > 0.4,
  `min=${restoredSweep.min.toFixed(4)} max=${restoredSweep.max.toFixed(4)}`);

// 事实 5：1/2 波片旋转线偏振方向 2θ
const halfRotated = apply(halfWavePlate(30), unpolarizedThrough(0));
const afterCross = intensity(apply(polarizer(90), halfRotated));
check('1/2 波片 30° 把 0° 线偏振转到 60°，过 90° 检偏器不为 0',
  afterCross > 0.1, `强度=${afterCross.toFixed(4)}`);

console.log('');
console.log(failed === 0 ? 'Jones 内核全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
