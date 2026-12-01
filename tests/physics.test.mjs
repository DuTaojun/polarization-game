import { transmittedIntensity, firstPolarizerIntensity } from '../src/physics.js';

const EPSILON = 1e-9;

const cases = [
  { first: 0, second: 0, expected: 0.5, note: '自然光过第一片要减半' },
  { first: 0, second: 45, expected: 0.25, note: '马吕斯定律' },
  { first: 0, second: 90, expected: 0, note: '消光' },
  { first: 30, second: 75, expected: 0.25, note: '只看相对夹角 45°，不是第二片的绝对角度' },
];

console.log('第一片后的强度 I1 =', firstPolarizerIntensity());
console.log('');
console.log('两片角度 | 期望 | 实际 | 结果 | 检验什么');
console.log('---------|------|------|------|--------');

let failed = 0;
for (const { first, second, expected, note } of cases) {
  const actual = transmittedIntensity(first, second);
  const ok = Math.abs(actual - expected) < EPSILON;
  if (!ok) failed += 1;
  console.log(
    `${String(first).padStart(3)}° / ${String(second).padStart(3)}° | ` +
      `${expected.toFixed(3)} | ${actual.toFixed(3)} | ${ok ? '通过' : '失败'} | ${note}`
  );
}

console.log('');
console.log(failed === 0 ? '四组全部通过。' : `有 ${failed} 组没过，先别写画面。`);
process.exitCode = failed === 0 ? 0 : 1;
