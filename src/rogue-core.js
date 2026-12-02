// 「期末周」Roguelike 核心逻辑：八波读数题 + 精力值 + 局内构筑。
// 纯函数 + 普通对象，不碰 DOM，可以直接在 Node 里跑。
//
// 设计要点：
// 1) 开局用种子一次性生成八道题的「基础参数」，卡牌只改之后波次的倍率。
//    这样同一个种子下，所有人拿到的题面完全一致，差异只来自选卡顺序。
// 2) 物理仍然走 exam-core 的 readingOf（底层是 Jones 向量），没有第二套公式。
// 3) 失手不一定结束：扣精力继续，精力归零才提前收场。给了「撑住」的余地。

import {
  clamp, normalizeAxis, readingOf, inBand, multiplier, isDrifting, firstAngleAt,
} from './exam-core.js';

export const RUN_STATUS = ['playing', 'draft', 'won', 'lost'];
export const RARITY_WEIGHT = { common: 60, rare: 30, epic: 12 };
export const RARITY_LABEL = { common: '常见', rare: '稀有', epic: '传说' };

// ---------- 种子随机 ----------

// FNV-1a：把任意字符串压成 32 位种子，跨浏览器结果一致。
export function hashSeed(input) {
  const str = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// mulberry32：小、快、可复现，足够做关卡生成。
export function makeRng(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const dailySeed = (dateKey = todayKey()) => `daily-${dateKey}`;

// ---------- 开局 ----------

const pick = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

export function tierFor(config, waveIndex) {
  const tiers = config.tiers || [];
  return tiers.find((t) => waveIndex >= t.from && waveIndex <= t.to) || tiers[tiers.length - 1] || {
    tolerance: 0.05, holdMs: 450, limitMs: 9000, drift: 0, damage: 18, targets: [0.25], scenes: [{ name: '加时赛', line: '' }],
  };
}

function makeWave(config, index, rng) {
  const tier = tierFor(config, index);
  const scene = pick(rng, tier.scenes || [{ name: `第 ${index + 1} 题`, line: '' }]);
  const target = pick(rng, tier.targets || [0.25]);
  // 漂移方向逐题交替，读题时能感觉到「这次往哪边跑」，但仍要自己追。
  const sign = index % 2 === 0 ? 1 : -1;
  const drift = tier.drift ? Number((tier.drift * sign * (0.85 + rng() * 0.3)).toFixed(1)) : 0;
  return {
    index,
    name: scene.name,
    line: scene.line || '',
    tier: tier.label || '',
    target,
    // 基础值，实际生效值 = 基础值 × 当前构筑倍率
    tolerance: tier.tolerance,
    holdMs: tier.holdMs,
    limitMs: tier.limitMs,
    drift,
    damage: tier.damage,
    // 每局每题的固定片方向都不同，背角度没用
    firstAngle: Math.round(rng() * 1800) / 10,
    boss: index === (config.maxWaves || 8) - 1,
  };
}

export function emptyMods() {
  return {
    tolMul: 1,
    timeMul: 1,
    holdMul: 1,
    scoreMul: 1,
    driftMul: 1,
    healOnHit: 0,
    shield: 0,
    startAim: 0,
    hintMs: 0,
    keepCombo: false,
    pauseOnBand: false,
    showFirst: false,
  };
}

export function createRun(config, opts = {}) {
  const daily = Boolean(opts.daily);
  const dateKey = opts.dateKey || todayKey();
  const seed = opts.seed !== undefined && opts.seed !== null
    ? opts.seed
    : (daily ? dailySeed(dateKey) : `run-${Math.random().toString(36).slice(2, 10)}`);
  const rng = makeRng(seed);
  const total = Number(config.maxWaves) || 8;

  const waves = [];
  for (let i = 0; i < total; i += 1) waves.push(makeWave(config, i, rng));

  const maxHp = Number(config.startHp) || 100;
  const first = waves[0];
  const session = {
    seed: String(seed),
    daily,
    dateKey,
    waves,
    waveIndex: 0,
    maxHp,
    hp: maxHp,
    angle: 40 + rng() * 100,
    hold: 0,
    questionMs: 0,
    moved: false,
    pauseBudget: 700,
    paused: false,
    combo: 0,
    maxCombo: 0,
    score: 0,
    hits: 0,
    misses: 0,
    status: 'playing',
    mods: emptyMods(),
    cards: [],
    options: [],
    results: [],
    lastEvent: null,
    lastGain: 0,
    lastDamage: 0,
    shieldFlash: false,
    rng,
  };

  session.angle = startAngle(session, first, true);
  session.timeLeftMs = effectiveWave(session, first).limitMs;
  return session;
}

// 卡牌只影响之后的波次：把基础参数乘上当前构筑，就是这一题真正生效的数值。
export function effectiveWave(session, wave) {
  const m = session.mods;
  return {
    ...wave,
    tolerance: Math.max(0.006, wave.tolerance * m.tolMul),
    holdMs: Math.max(200, Math.round(wave.holdMs * m.holdMul)),
    limitMs: Math.max(2600, Math.round(wave.limitMs * m.timeMul)),
    drift: wave.drift * m.driftMul,
  };
}

export const currentWave = (session) => {
  const wave = session.waves[session.waveIndex];
  return wave ? effectiveWave(session, wave) : null;
};

// 目标亮度的两个解析解（相对第一片 ±Δ），Δ = arccos(sqrt(2I))
export function solutionAngles(wave) {
  const target = clamp(Number(wave.target) || 0, 0, 0.5);
  const delta = (Math.acos(Math.sqrt(clamp(target / 0.5, 0, 1))) * 180) / Math.PI;
  return [
    normalizeAxis(wave.firstAngle + delta),
    normalizeAxis(wave.firstAngle - delta),
  ];
}

// 开局角度：默认随机；有「室友的笔记」时落在某个解附近，少转半圈。
export function startAngle(session, wave, first = false) {
  const aim = session.mods.startAim;
  if (!aim) return first ? session.angle : 30 + session.rng() * 120;
  const [a, b] = solutionAngles(wave);
  const base = session.rng() < 0.5 ? a : b;
  return normalizeAxis(base + (session.rng() * 2 - 1) * aim);
}

export const readingNow = (session) => {
  const wave = currentWave(session);
  return wave ? readingOf(wave, session.angle, session.questionMs) : 0;
};

export function setAngle(session, deg) {
  session.angle = normalizeAxis(deg);
  session.moved = true;
  return session.angle;
}

export function takeEvent(session) {
  const event = session.lastEvent;
  session.lastEvent = null;
  return event;
}

// ---------- 结算 ----------

export const gradeOf = (hits, total, hp) => {
  const ratio = total > 0 ? hits / total : 0;
  if (ratio >= 1 && hp >= 55) return 'S';
  if (ratio >= 0.85) return 'A';
  if (ratio >= 0.6) return 'B';
  if (ratio >= 0.35) return 'C';
  return 'D';
};

const GRADE_TEXT = {
  S: { title: '准时放假', text: '八题全中，还留着半条命。这个暑假你配。' },
  A: { title: '稳稳落地', text: '该拿的分都拿到了，行李箱可以拉出来了。' },
  B: { title: '低空飞过', text: '惊险，但成绩单上不会写过程。' },
  C: { title: '补考见', text: '至少你学会了：转一转，读数真的会变。' },
  D: { title: '建议重修', text: '没关系，下个学期这门课还在。' },
};

export const gradeInfo = (key) => ({ key, ...(GRADE_TEXT[key] || GRADE_TEXT.D) });

// ---------- 卡牌 ----------

export function cardById(config, id) {
  return (config.cards || []).find((c) => c.id === id) || null;
}

function countCard(session, id) {
  return session.cards.filter((c) => c === id).length;
}

// 传说卡整局唯一；普通/稀有最多叠两张，避免一路只堆同一个数值。
export function draftPool(config, session) {
  return (config.cards || []).filter((card) => {
    const owned = countCard(session, card.id);
    if (card.unique) return owned === 0;
    return owned < 2;
  });
}

function weightedPick(rng, cards) {
  const total = cards.reduce((sum, c) => sum + (RARITY_WEIGHT[c.rarity] || 10), 0);
  let roll = rng() * total;
  for (const card of cards) {
    roll -= RARITY_WEIGHT[card.rarity] || 10;
    if (roll <= 0) return card;
  }
  return cards[cards.length - 1];
}

export function drawDraft(config, session, count = 3) {
  let pool = draftPool(config, session);
  // 牌池不够三张时放宽叠加上限，保证每次都能选
  if (pool.length < count) pool = (config.cards || []).filter((c) => !c.unique || countCard(session, c.id) === 0);
  const picked = [];
  const used = new Set();
  while (picked.length < count && used.size < pool.length) {
    const card = weightedPick(session.rng, pool.filter((c) => !used.has(c.id)));
    if (!card) break;
    used.add(card.id);
    picked.push(card);
  }
  return picked;
}

export function applyCard(session, card) {
  if (!card) return session;
  const effect = card.effect || {};
  for (const [key, value] of Object.entries(effect)) {
    if (key.endsWith('Mul')) {
      session.mods[key] = (session.mods[key] ?? 1) * value;
    } else if (key === 'heal') {
      session.hp = Math.min(session.maxHp, session.hp + value);
    } else if (key === 'maxHp') {
      session.maxHp += value;
      session.hp += value;
    } else if (key === 'shield') {
      session.mods.shield += value;
    } else if (key === 'healOnHit') {
      session.mods.healOnHit += value;
    } else if (key === 'startAim') {
      session.mods.startAim = Math.min(24, session.mods.startAim + value);
    } else if (key === 'hintMs') {
      session.mods.hintMs += value;
    } else if (key === 'keepCombo') {
      session.mods.keepCombo = true;
    } else if (key === 'pauseOnBand') {
      session.mods.pauseOnBand = true;
    } else if (key === 'showFirst') {
      session.mods.showFirst = true;
    }
  }
  return session;
}

// ---------- 回合推进 ----------

function record(session, wave, ok) {
  session.results.push({
    index: session.waveIndex,
    name: wave.name,
    target: wave.target,
    tolerance: wave.tolerance,
    reading: readingOf(wave, session.angle, session.questionMs),
    angle: session.angle,
    ok,
  });
}

function advance(session) {
  session.waveIndex += 1;
  session.hold = 0;
  session.questionMs = 0;
  session.moved = false;
  session.pauseBudget = 700;
  session.paused = false;

  if (session.waveIndex >= session.waves.length) {
    session.status = 'won';
    return;
  }
  const wave = currentWave(session);
  session.timeLeftMs = wave.limitMs;
  session.angle = startAngle(session, wave);
}

function clearWave(session, config) {
  const wave = currentWave(session);
  record(session, wave, true);
  session.hits += 1;
  session.combo += 1;
  session.maxCombo = Math.max(session.maxCombo, session.combo);

  const speed = wave.limitMs > 0 ? clamp(session.timeLeftMs / wave.limitMs, 0, 1) : 0;
  const gain = Math.round(
    (config.baseScore + config.speedBonus * speed)
    * multiplier(session.combo, config.maxMultiplier)
    * session.mods.scoreMul,
  );
  session.score += gain;
  session.lastGain = gain;

  if (session.mods.healOnHit) {
    session.hp = Math.min(session.maxHp, session.hp + session.mods.healOnHit);
  }

  session.lastEvent = 'clear';

  if (session.waveIndex >= session.waves.length - 1) {
    session.status = 'won';
    return;
  }
  session.options = drawDraft(config, session);
  session.status = session.options.length ? 'draft' : 'playing';
  if (session.status === 'playing') advance(session);
}

function missWave(session) {
  const wave = currentWave(session);
  record(session, wave, false);
  session.misses += 1;

  if (session.mods.shield > 0) {
    session.mods.shield -= 1;
    session.shieldFlash = true;
    session.lastEvent = 'shield';
  } else {
    session.hp = Math.max(0, session.hp - wave.damage);
    session.lastDamage = wave.damage;
    session.lastEvent = 'miss';
  }

  session.combo = session.mods.keepCombo ? Math.floor(session.combo / 2) : 0;

  if (session.hp <= 0) {
    session.status = 'lost';
    session.lastEvent = 'dead';
    return;
  }
  advance(session);
}

export function tick(session, dtMs, config) {
  if (session.status !== 'playing') return session;
  const wave = currentWave(session);
  if (!wave) {
    session.status = 'won';
    return session;
  }

  session.questionMs += dtMs;
  const nowInBand = session.moved && inBand(wave, session.angle, session.questionMs);

  // 「时间暂停」：进绿框的那一下，倒计时最多省 0.7 秒。
  if (nowInBand && session.mods.pauseOnBand && session.pauseBudget > 0) {
    const saved = Math.min(session.pauseBudget, dtMs);
    session.pauseBudget -= saved;
    session.paused = saved > 0;
    session.timeLeftMs = Math.max(0, session.timeLeftMs - (dtMs - saved));
  } else {
    session.paused = false;
    session.timeLeftMs = Math.max(0, session.timeLeftMs - dtMs);
  }

  if (nowInBand) {
    session.hold += dtMs;
    if (session.hold >= wave.holdMs) {
      clearWave(session, config);
      return session;
    }
  } else {
    session.hold = 0;
  }

  if (session.timeLeftMs <= 0) missWave(session);
  return session;
}

export function chooseCard(session, cardId, config) {
  if (session.status !== 'draft') return false;
  const card = session.options.find((c) => c.id === cardId);
  if (!card) return false;
  applyCard(session, card);
  session.cards.push(card.id);
  session.options = [];
  session.status = 'playing';
  advance(session);
  session.lastEvent = 'card';
  void config;
  return true;
}

export function skipDraft(session) {
  if (session.status !== 'draft') return false;
  session.score += 60;
  session.options = [];
  session.status = 'playing';
  session.lastEvent = 'skip';
  advance(session);
  return true;
}

// ---------- 汇总与分享 ----------

export function summary(session, config) {
  const total = session.waves.length;
  const grade = gradeOf(session.hits, total, session.hp);
  return {
    total,
    hits: session.hits,
    misses: session.misses,
    score: session.score,
    hp: session.hp,
    maxHp: session.maxHp,
    maxCombo: session.maxCombo,
    reached: Math.min(total, session.waveIndex + 1),
    status: session.status,
    grade: gradeInfo(grade),
    cards: session.cards.map((id) => cardById(config, id)).filter(Boolean),
  };
}

export function shareText(session, config) {
  const data = summary(session, config);
  const marks = session.results.map((r) => (r.ok ? '🟩' : '🟥'));
  while (marks.length < data.total) marks.push('⬜');
  const title = session.daily ? `每日挑战 ${session.dateKey}` : `种子 ${session.seed}`;
  const cards = data.cards.length
    ? `构筑：${data.cards.map((c) => c.name).join(' → ')}`
    : '构筑：一张卡都没拿';
  const lines = [
    `偏振实验室 · 期末周｜${title}`,
    marks.join(''),
    `${data.hits}/${data.total} 题 · ${data.score} 分 · ${data.grade.key} ${data.grade.title}`,
    cards,
  ];
  if (!session.daily) lines.push(`同款题面：#rogue?seed=${encodeURIComponent(session.seed)}`);
  return lines.join('\n');
}

// 给 UI 用：当前该往上还是往下。押题卷、状态提示都靠它。
export function directionOf(reading, target) {
  if (Math.abs(reading - target) < 1e-9) return 'hold';
  return reading < target ? 'up' : 'down';
}

export { isDrifting, firstAngleAt };
