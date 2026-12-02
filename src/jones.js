// Jones 向量物理内核。
// 用复数二维向量表示完全偏振光，用 2x2 复数矩阵表示光学元件。
// 旧版只用了马吕斯定律（线偏振过偏振片的特例），这里推广到波片、圆偏振。
//
// 约定：
//   - 复数用 { re, im }
//   - 向量 [Ex, Ey]，矩阵 [[a,b],[c,d]]，元素是复数
//   - 角度单位是「度」，透振轴/快轴 0° 表示沿 x 方向
//   - 强度 = |Ex|² + |Ey|²，入射自然光 I0 = 1

const TAU = Math.PI * 2;

export const c = (re = 0, im = 0) => ({ re, im });
export const cScale = (z, k) => c(z.re * k, z.im * k);
export const cAdd = (a, b) => c(a.re + b.re, a.im + b.im);
export const cMul = (a, b) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const cAbs2 = (z) => z.re * z.re + z.im * z.im;
const I = () => c(0, 1);

const rad = (deg) => (deg * Math.PI) / 180;
// 角度归一化到 0~180：偏振片轴与波片快轴都每 180° 重复
export const normalizeAxis = (deg) => ((deg % 180) + 180) % 180;

// 矩阵 × 向量
export function apply(matrix, vector) {
  return [
    cAdd(cMul(matrix[0][0], vector[0]), cMul(matrix[0][1], vector[1])),
    cAdd(cMul(matrix[1][0], vector[0]), cMul(matrix[1][1], vector[1])),
  ];
}

// 强度 = |Ex|² + |Ey|²
export function intensity(vector) {
  const value = cAbs2(vector[0]) + cAbs2(vector[1]);
  return Math.abs(value) < 1e-12 ? 0 : value;
}

// 旋转矩阵 R(θ)
function rotation(deg) {
  const t = rad(deg);
  const co = Math.cos(t);
  const si = Math.sin(t);
  return [[c(co), c(-si)], [c(si), c(co)]];
}

// 把「轴上对角矩阵」转到快轴/透振轴为 theta 的方向：R(θ)·M·R(-θ)
function inAxis(theta, m11, m22) {
  const r = rotation(theta);
  const rt = rotation(-theta);
  const diag = [[m11, c(0)], [c(0), m22]];
  const mid = [
    [cAdd(cMul(diag[0][0], rt[0][0]), cMul(diag[0][1], rt[1][0])),
     cAdd(cMul(diag[0][0], rt[0][1]), cMul(diag[0][1], rt[1][1]))],
    [cAdd(cMul(diag[1][0], rt[0][0]), cMul(diag[1][1], rt[1][0])),
     cAdd(cMul(diag[1][0], rt[0][1]), cMul(diag[1][1], rt[1][1]))],
  ];
  return [
    [cAdd(cMul(r[0][0], mid[0][0]), cMul(r[0][1], mid[1][0])),
     cAdd(cMul(r[0][0], mid[0][1]), cMul(r[0][1], mid[1][1]))],
    [cAdd(cMul(r[1][0], mid[0][0]), cMul(r[1][1], mid[1][0])),
     cAdd(cMul(r[1][0], mid[0][1]), cMul(r[1][1], mid[1][1]))],
  ];
}

// 线偏振片：透振轴 theta 度
export function polarizer(theta) {
  return inAxis(normalizeAxis(theta), c(1), c(0));
}

// 1/4 波片：快轴 theta 度，慢轴相对快轴延迟 π/2
export function quarterWavePlate(theta) {
  return inAxis(normalizeAxis(theta), c(1), I());
}

// 1/2 波片：快轴 theta 度，慢轴相对快轴延迟 π
export function halfWavePlate(theta) {
  return inAxis(normalizeAxis(theta), c(1), c(-1));
}

// 偏振分束器 PBS：透射沿 x 的线偏振，反射沿 y 的线偏振
export function polarizingBeamSplitter() {
  return { transmit: polarizer(0), reflect: polarizer(90) };
}

export const ELEMENTS = {
  polarizer: { label: '偏振片', matrix: polarizer },
  quarter: { label: '1/4 波片', matrix: quarterWavePlate },
  half: { label: '1/2 波片', matrix: halfWavePlate },
};

// 自然光过第一片理想偏振片：强度减半，出来是沿该轴的线偏振光。
// 振幅取 √0.5，使 |Ex|²+|Ey|² = 0.5，与旧版的 I1 = 0.5 一致。
export function unpolarizedThrough(theta) {
  const t = rad(normalizeAxis(theta));
  const a = Math.sqrt(0.5);
  return [c(a * Math.cos(t)), c(a * Math.sin(t))];
}

// 让光依次经过一串元件。第一个元件默认对自然光起偏。
// elements: [{ type: 'polarizer'|'quarter'|'half', angle: number }]
export function propagate(elements) {
  if (!elements.length) return [c(Math.sqrt(0.5)), c(0)];
  let vector = unpolarizedThrough(elements[0].angle);
  for (let i = 1; i < elements.length; i += 1) {
    const el = elements[i];
    vector = apply(ELEMENTS[el.type].matrix(el.angle), vector);
  }
  return vector;
}

// 判断Jones 向量是否近似圆偏振：两分量模长相等、相位差 ±90°
export function isCircular(vector, tol = 1e-6) {
  const [x, y] = vector;
  const mx = cAbs2(x);
  const my = cAbs2(y);
  const phaseGap = Math.abs(Math.atan2(x.im, x.re) - Math.atan2(y.im, y.re));
  const quarter = Math.PI / 2;
  const gapOk = Math.abs(phaseGap - quarter) < tol ||
                Math.abs(phaseGap - 3 * quarter) < tol ||
                Math.abs(phaseGap + quarter) < tol;
  return Math.abs(mx - my) < tol && gapOk && mx > tol;
}

// 线性度：在角度 theta 的检偏器后的强度，最大值与最小值之比
// 完全线偏振 → 可到 0；圆偏振 → 恒定；椭圆 → 介于两者之间
export function analyzerSweep(vector, samples = 72) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < samples; i += 1) {
    const value = intensity(apply(polarizer((i / samples) * 180), vector));
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max, contrast: max - min };
}
