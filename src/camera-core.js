// 偏振摄影的物理内核。
//
// 现实里一束「部分偏振光」过偏振镜后的强度，用 Stokes 参数展开后可以写成：
//
//     I(θ) = I₀/2 · [ 1 + p · cos(2(θ − θp)) ]
//
// I₀ 是入射强度，p ∈ [0,1] 是偏振度，θp 是偏振方向。
//   p = 1（完全偏振）→ 转到垂直方向可以完全消光，这就是偏振镜消反光的原理；
//   p = 0（自然光）  → 与角度无关，永远只透一半。
// p 取 0.94 时最小残留 ≈ (1−0.94)/(1+0.94) ≈ 3%，所以现实里反光消不干净。
//
// 一个场景看成两束光叠加：要压制的 glare，和要保住的主体 subject。
// 相机只给一个旋钮（偏振镜角度 θ），所以「转」这一个动作同时改变两者——
// 当两束光的偏振方向不平行时，最优角度就会落在中间，玩家必须做取舍。

const rad = (deg) => (deg * Math.PI) / 180;

/** 角度归一化到 [0, 180)：偏振片轴每 180° 重复 */
export const axis = (deg) => ((deg % 180) + 180) % 180;

/** 部分偏振光过角度 theta 的偏振镜后的强度 */
export function through(beam, theta) {
  const { intensity = 0, polarization = 0, angle = 0 } = beam;
  return (intensity / 2) * (1 + polarization * Math.cos(2 * rad(theta - angle)));
}

/** 该束光在此场景下能达到的最大强度（偏振镜转到与它平行时） */
export function peakOf(beam) {
  const { intensity = 0, polarization = 0 } = beam;
  return (intensity / 2) * (1 + polarization);
}

/**
 * 当前角度下这个场景的成像质量。
 * residual：反光残留比例（0 = 压干净，1 = 一点没压）
 * keep：主体保留比例（1 = 全留，0 = 全黑）
 * score：加权综合分，越大越好
 */
export function measure(scene, theta) {
  const glare = through(scene.glare, theta);
  const subject = through(scene.subject, theta);

  const glarePeak = peakOf(scene.glare);
  const subjectPeak = peakOf(scene.subject);

  const residual = glarePeak > 1e-9 ? glare / glarePeak : 0;
  const keep = subjectPeak > 1e-9 ? Math.min(1, subject / subjectPeak) : 1;

  const w = scene.weights;
  const score = 100 * (w.suppress * (1 - residual) + w.keep * keep);

  return { glare, subject, residual, keep, score };
}

/**
 * 扫一遍 0~180 找这个场景的理论最优角度。
 * 评级用「相对本场上限的百分比」，因为有的场景物理上就压不干净（比如天空），
 * 用绝对分数会让人误以为没拍好。
 */
export function sweep(scene, step = 0.25) {
  let best = { angle: 0, score: -Infinity };
  const curve = [];
  for (let a = 0; a < 180; a += step) {
    const m = measure(scene, a);
    curve.push({ angle: a, score: m.score });
    if (m.score > best.score) best = { angle: a, score: m.score };
  }
  return { best, curve };
}

/** 相对最优的完成度，0~100 */
export function ratingOf(scene, theta, bestScore) {
  const { score } = measure(scene, theta);
  if (!(bestScore > 0)) return 0;
  return Math.max(0, Math.min(100, (score / bestScore) * 100));
}

export const GRADES = [
  { key: 'S', min: 97, title: '样片', note: '这一张可以直接交。' },
  { key: 'A', min: 90, title: '可用', note: '已经干净了，差一点点就完美。' },
  { key: 'B', min: 80, title: '能看', note: '方向对了，还能再收一点。' },
  { key: 'C', min: 64, title: '凑合', note: '反光还在抢戏。' },
  { key: 'D', min: 0, title: '废片', note: '这一张基本等于没装偏振镜。' },
];

export function gradeOf(rating) {
  for (const g of GRADES) if (rating >= g.min) return g;
  return GRADES[GRADES.length - 1];
}

/**
 * 给一句"往哪边转"的提示。
 * 用数值差分判断当前是上升还是下降，再比较两端强度决定是否该反向。
 */
export function nudge(scene, theta) {
  const eps = 0.6;
  const here = measure(scene, theta).score;
  const up = measure(scene, theta + eps).score;
  const down = measure(scene, theta - eps).score;
  if (Math.abs(up - here) < 0.01 && Math.abs(down - here) < 0.01) return 'stay';
  return up > down ? 'right' : 'left';
}
