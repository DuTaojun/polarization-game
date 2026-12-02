// 「期末周」纯逻辑校验：种子复现、八波可解、构筑生效、免死与精力归零、每日种子、分享文案。
// 不启动浏览器，全部在 Node 里跑；物理读数直接调 jones/exam-core，不抄生成结果。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRun, tick, setAngle, chooseCard, skipDraft, currentWave, solutionAngles,
  shareText, summary, gradeOf, dailySeed, todayKey, makeRng, hashSeed, draftPool,
  applyCard, cardById } from '../src/rogue-core.js';
import { readingOf, firstAngleAt } from '../src/exam-core.js';
import { intensity, propagate } from '../src/jones.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'rogue.json'), 'utf8'));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

// ---------- 种子与生成 ----------

const a = createRun(config, { seed: 'ncu-aix-2026' });
const b = createRun(config, { seed: 'ncu-aix-2026' });
check('同一种子生成同样的八道题',
  JSON.stringify(a.waves) === JSON.stringify(b.waves));
const c = createRun(config, { seed: 'another-seed' });
check('不同种子题面不同',
  JSON.stringify(a.waves) !== JSON.stringify(c.waves));
check('八波题数与配置一致', a.waves.length === config.maxWaves);
check('每题目标都在 (0, 0.5] 内',
  a.waves.every((w) => w.target > 0 && w.target <= 0.5));
check('容差沿波次收窄',
  a.waves[0].tolerance > a.waves[4].tolerance &&
  a.waves[4].tolerance > a.waves[7].tolerance);
check('前 3 题不漂移，后 5 题漂移',
  a.waves.slice(0, 3).every((w) => w.drift === 0) &&
  a.waves.slice(3).every((w) => Math.abs(w.drift) > 0));
check('漂移方向逐题交替',
  a.waves.slice(3).every((w, i, arr) => i === 0 || Math.sign(w.drift) !== Math.sign(arr[i - 1].drift)));
check('最后一题是 BOSS', a.waves[7].boss === true && a.waves[6].boss === false);

// ---------- 物理可解性 ----------

const solvable = a.waves.every((wave) => solutionAngles(wave).some((angle) => {
  const reading = readingOf(wave, angle, 0);
  return Math.abs(reading - wave.target) <= wave.tolerance + 1e-9;
}));
check('每一波都存在能命中目标的角度', solvable);

// 独立复算：解析解与 Jones 内核一致
const w0 = a.waves[0];
const [s0] = solutionAngles(w0);
const direct = intensity(propagate([
  { type: 'polarizer', angle: w0.firstAngle },
  { type: 'polarizer', angle: s0 },
]));
check('解析解与 Jones 内核逐值一致',
  Math.abs(direct - readingOf(w0, s0, 0)) < 1e-12,
  `${direct.toFixed(6)} vs ${readingOf(w0, s0, 0).toFixed(6)}`);

// ---------- 自动打一局 ----------

function autoPlay(session, { pickFirst = true } = {}) {
  let guard = 0;
  while (guard < 40000) {
    guard += 1;
    if (session.status === 'draft') {
      if (pickFirst && session.options[0]) chooseCard(session, session.options[0].id, config);
      else skipDraft(session);
      continue;
    }
    if (session.status !== 'playing') break;
    const wave = currentWave(session);
    if (!wave) break;
    // 漂移题：每帧把第二片跟着第一片一起转，保持相对夹角
    const firstNow = firstAngleAt(wave, session.questionMs);
    const delta = (Math.acos(Math.sqrt(Math.min(0.5, wave.target) / 0.5)) * 180) / Math.PI;
    setAngle(session, firstNow + delta);
    tick(session, 16, config);
  }
  return session;
}

const run = autoPlay(createRun(config, { seed: 'full-clear' }));
const runSummary = summary(run, config);
check('自动追踪可以打通八波', run.status === 'won' && run.hits === 8,
  `${run.status} / ${run.hits}`);
check('全中且精力足时评级为 S', runSummary.grade.key === 'S', runSummary.grade.key);
check('通关得分大于 0 且连击拉满', run.score > 0 && run.maxCombo === 8, `${run.score} / ${run.maxCombo}`);
check('每次通过都进入三选一', run.cards.length === 7, String(run.cards.length));
check('结算带构筑列表', runSummary.cards.length === 7);

// ---------- 失手、扣血、免死、归零 ----------

function idleUntilMiss(session) {
  let guard = 0;
  const before = session.waveIndex;
  while (session.status === 'playing' && session.waveIndex === before && guard < 5000) {
    guard += 1;
    tick(session, 32, config);
  }
  return session;
}

const hurt = createRun(config, { seed: 'hurt-test' });
const hp0 = hurt.hp;
idleUntilMiss(hurt);
check('超时扣精力并进入下一题',
  hurt.hp === hp0 - hurt.waves[0].damage && hurt.waveIndex === 1,
  `${hp0} → ${hurt.hp}`);
check('失手会断连击', hurt.combo === 0);

const shielded = createRun(config, { seed: 'shield-test' });
shielded.mods.shield = 1;
idleUntilMiss(shielded);
check('免死卡挡下一次扣血',
  shielded.hp === shielded.maxHp && shielded.mods.shield === 0 && shielded.waveIndex === 1,
  `hp ${shielded.hp} / shield ${shielded.mods.shield}`);

const dying = createRun(config, { seed: 'death-test' });
dying.hp = 5;
idleUntilMiss(dying);
check('精力归零时提前结束', dying.status === 'lost' && dying.hp === 0, dying.status);
const deadSummary = summary(dying, config);
check('提前结束的结算仍给出评级与到达题号',
  ['C', 'D'].includes(deadSummary.grade.key) && deadSummary.reached === 1,
  `${deadSummary.grade.key} / ${deadSummary.reached}`);

// ---------- 构筑 ----------

const build = createRun(config, { seed: 'build-test' });
const baseTol = currentWave(build).tolerance;
const marker = cardById(config, 'marker');
applyCard(build, marker);
check('荧光笔放宽之后题目的容差',
  currentWave(build).tolerance > baseTol,
  `${baseTol.toFixed(4)} → ${currentWave(build).tolerance.toFixed(4)}`);

const slow = createRun(config, { seed: 'build-test' });
const driftWave = slow.waves[3];
const beforeDrift = driftWave.drift;
applyCard(slow, cardById(config, 'headphone'));
slow.waveIndex = 3;
check('降噪耳机按倍率压低漂移',
  Math.abs(currentWave(slow).drift - beforeDrift * 0.55) < 1e-9,
  `${beforeDrift} → ${currentWave(slow).drift}`);

const shieldCard = createRun(config, { seed: 'draft-test' });
shieldCard.cards.push('defer');
check('传说卡拿过之后不再进牌池',
  !draftPool(config, shieldCard).some((card) => card.id === 'defer'));
check('普通卡最多叠两张',
  (() => {
    const s = createRun(config, { seed: 'stack-test' });
    s.cards.push('coffee', 'coffee');
    return !draftPool(config, s).some((card) => card.id === 'coffee');
  })());

check('所有卡牌的 effect 键都被 applyCard 识别', (() => {
  const known = new Set(['tolMul', 'timeMul', 'holdMul', 'scoreMul', 'driftMul', 'heal', 'maxHp',
    'shield', 'healOnHit', 'startAim', 'hintMs', 'keepCombo', 'pauseOnBand', 'showFirst']);
  return config.cards.every((card) => Object.keys(card.effect).every((key) => known.has(key)));
})());

check('每张卡都有名称、图标、稀有度与说明',
  config.cards.every((card) => card.name && card.icon && card.text &&
    ['common', 'rare', 'epic'].includes(card.rarity)));

// ---------- 每日挑战 ----------

check('每日种子按日期固定', dailySeed('2026-12-02') === 'daily-2026-12-02');
const d1 = createRun(config, { daily: true, dateKey: '2026-12-02' });
const d2 = createRun(config, { daily: true, dateKey: '2026-12-02' });
check('同一天两次每日挑战题面一致',
  JSON.stringify(d1.waves) === JSON.stringify(d2.waves) && d1.seed === d2.seed);
const d3 = createRun(config, { daily: true, dateKey: '2026-12-03' });
check('换一天题面就变', JSON.stringify(d1.waves) !== JSON.stringify(d3.waves));
check('日期键是 YYYY-MM-DD', /^\d{4}-\d{2}-\d{2}$/.test(todayKey()));

// ---------- 分享与评级 ----------

const text = shareText(run, config);
check('分享文案含八格结果', (text.match(/🟩|🟥|⬜/g) || []).length === 8);
check('分享文案含分数与评级', text.includes(String(run.score)) && text.includes('S'));
check('分享文案列出构筑', text.includes('构筑：') && text.includes(cardById(config, run.cards[0]).name));
check('自由开局的分享带同款种子链接', text.includes('#rogue?seed='));
const dailyText = shareText(d1, config);
check('每日挑战的分享写日期而不是种子链接',
  dailyText.includes('每日挑战') && !dailyText.includes('#rogue?seed='));

check('评级按通过比例分档',
  gradeOf(8, 8, 80) === 'S' && gradeOf(8, 8, 10) === 'A' &&
  gradeOf(7, 8, 80) === 'A' && gradeOf(5, 8, 80) === 'B' &&
  gradeOf(3, 8, 80) === 'C' && gradeOf(1, 8, 80) === 'D');

check('种子哈希稳定且为 32 位无符号数',
  hashSeed('abc') === hashSeed('abc') && hashSeed('abc') >= 0 && hashSeed('abc') <= 0xffffffff);
check('随机数落在 [0,1)', (() => {
  const rng = makeRng('range');
  return Array.from({ length: 200 }, rng).every((v) => v >= 0 && v < 1);
})());

console.log('');
console.log(failed === 0 ? '期末周逻辑校验全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
