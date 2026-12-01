import { readFileSync } from 'node:fs';
import {
  createGame, currentLevel, intensity, inTarget, setSecondAngle,
  setFirstAngle, tick, resetLevel, nextLevel,
} from '../src/game.js';

const levels = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf-8'));
let failed = 0;

function check(label, ok) {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}`);
}

check('关卡数据里有三关', levels.length === 3);

const state = createGame(levels);
check('第一关目标 0.25 对应两片夹角 45°', (() => {
  setSecondAngle(state, 45);
  return Math.abs(intensity(state) - 0.25) < 1e-9;
})());

check('第二关目标 0.125 对应夹角 60°', (() => {
  nextLevel(state);
  setSecondAngle(state, 60);
  return inTarget(state);
})());

check('第三关两片都能转，且 30°/101.565° 能达标', (() => {
  nextLevel(state);
  if (!currentLevel(state).rotateFirst) return false;
  setFirstAngle(state, 30);
  setSecondAngle(state, 30 + (Math.acos(Math.sqrt(0.1)) * 180) / Math.PI);
  return inTarget(state);
})());

check('负角度归一化到等价的 0~180 角度，亮度不变', (() => {
  setSecondAngle(state, 135);
  const equivalent = intensity(state);
  setSecondAngle(state, -45);
  const angleOk = state.secondAngle === 135;
  return angleOk && Math.abs(intensity(state) - equivalent) < 1e-9;
})());

check('亮度落在目标区间并保持足够时间才过关', (() => {
  const fresh = createGame(levels);
  const level = currentLevel(fresh);
  setSecondAngle(fresh, 45);
  tick(fresh, level.holdMs - 100);
  const early = fresh.completed;
  tick(fresh, 200);
  return !early && fresh.completed;
})());

check('提示文案和判定值都来自同一份 json', (() => {
  const copy = structuredClone(levels);
  copy[0].target = 0.22;
  copy[0].hint = '目标改成 0.22 了';
  const s = createGame(copy);
  setSecondAngle(s, 0);
  return currentLevel(s).hint === '目标改成 0.22 了' && !inTarget(s);
})());

console.log('');
console.log(failed === 0 ? '全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
