// 「补考现场」核心逻辑：每题独立倒计时、命中判定、连击计分、评级。
// 只用纯函数和普通对象，不碰 DOM，可以直接在 Node 里测。
import { propagate, intensity } from './jones.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const normalizeAxis = (deg) => ((deg % 180) + 180) % 180;

// 漂移题：第一片按固定角速度自己转，读数会随时间跑。
// 非漂移题的 drift 为 0，这里退化成常量，老逻辑完全不变。
export function firstAngleAt(question, elapsedMs = 0) {
  const drift = Number(question.drift) || 0;
  if (!drift) return normalizeAxis(question.firstAngle);
  return normalizeAxis(question.firstAngle + (drift * elapsedMs) / 1000);
}

export const isDrifting = (question) => Math.abs(Number(question?.drift) || 0) > 1e-9;

// 读数：第一片方向由题目给定（每局随机），第二片是玩家转的检偏器。
// 两片夹角 Δ 时 I = 0.5·cos²Δ，与马吕斯定律逐值一致。
export function readingOf(question, angleDeg, elapsedMs = 0) {
  return intensity(propagate([
    { type: 'polarizer', angle: firstAngleAt(question, elapsedMs) },
    { type: 'polarizer', angle: angleDeg },
  ]));
}

export function inBand(question, angleDeg, elapsedMs = 0) {
  return Math.abs(readingOf(question, angleDeg, elapsedMs) - question.target) <= question.tolerance;
}

// 连击倍率：第 1 次 ×1，第 2~3 次 ×2，第 4~5 次 ×3，第 6~7 次 ×4，第 8 次起 ×5。
export function multiplier(combo, max = 5) {
  if (combo <= 0) return 1;
  return Math.min(max, 1 + Math.floor(combo / 2));
}

// 找一个能让读数尽量接近目标的角度。用于测试可解性、结算时的错题回顾。
export function solveAngle(question, samples = 720) {
  let best = null;
  for (let i = 0; i < samples; i += 1) {
    const angle = (i / samples) * 180;
    const reading = readingOf(question, angle);
    const diff = Math.abs(reading - question.target);
    if (!best || diff < best.diff) best = { angle, diff, reading };
  }
  return best;
}

export function createSession(config, { random = Math.random } = {}) {
  const questions = config.questions.map((q) => ({
    target: q.target,
    tolerance: q.tolerance,
    holdMs: q.holdMs,
    limitMs: q.limitMs,
    hint: q.hint || '',
    // 角速度，度/秒。正数往一个方向转，负数往另一个方向，0 表示这道题是静态的。
    drift: Number(q.drift) || 0,
    // 每局重新掷一次第一片方向：玩家没法背角度，只能看读数试。
    firstAngle: Math.round(random() * 1800) / 10,
  }));

  return {
    questions,
    index: 0,
    angle: 90,
    hold: 0,
    // 本题已经过了多少毫秒，漂移题用它算第一片当前位置。
    questionMs: 0,
    // 本题里玩家是否动过手柄。切题时角度会保留，如果不要求「动过」，
    // 上一题的角度可能恰好落在下一题的目标区间，玩家一题没碰就自动过关。
    moved: false,
    combo: 0,
    maxCombo: 0,
    score: 0,
    correct: 0,
    timeLeftMs: questions[0]?.limitMs ?? 0,
    status: 'playing',
    results: [],
    lastEvent: null,
    lastGain: 0,
  };
}

export const currentQuestion = (session) => session.questions[session.index] ?? null;

export function setAngle(session, deg) {
  session.angle = normalizeAxis(deg);
  session.moved = true;
  return session.angle;
}

// 每帧由 UI 取一次，取完就清空，避免动画重复播放。
export function takeEvent(session) {
  const event = session.lastEvent;
  session.lastEvent = null;
  return event;
}

function record(session, question, ok) {
  session.results.push({
    index: session.index,
    target: question.target,
    tolerance: question.tolerance,
    firstAngle: question.firstAngle,
    drift: question.drift,
    reading: readingOf(question, session.angle, session.questionMs),
    ok,
  });
}

function advance(session, config, ok) {
  const question = currentQuestion(session);
  record(session, question, ok);

  if (ok) {
    session.combo += 1;
    session.maxCombo = Math.max(session.maxCombo, session.combo);
    session.correct += 1;
    const speed = question.limitMs > 0 ? clamp(session.timeLeftMs / question.limitMs, 0, 1) : 0;
    const gain = Math.round(
      (config.baseScore + config.speedBonus * speed) * multiplier(session.combo, config.maxMultiplier),
    );
    session.score += gain;
    session.lastGain = gain;
    session.lastEvent = 'hit';
  } else {
    session.combo = 0;
    session.lastGain = 0;
    session.lastEvent = 'miss';
  }

  session.index += 1;
  session.hold = 0;
  session.questionMs = 0;
  session.moved = false;
  const next = currentQuestion(session);
  if (next) {
    session.timeLeftMs = next.limitMs;
  } else {
    session.status = 'done';
  }
}

export function tick(session, dtMs, config) {
  if (session.status !== 'playing') return session;
  const question = currentQuestion(session);
  if (!question) {
    session.status = 'done';
    return session;
  }

  session.timeLeftMs = Math.max(0, session.timeLeftMs - dtMs);
  session.questionMs += dtMs;

  if (session.moved && inBand(question, session.angle, session.questionMs)) {
    session.hold += dtMs;
    if (session.hold >= question.holdMs) {
      advance(session, config, true);
      return session;
    }
  } else {
    session.hold = 0;
  }

  if (session.timeLeftMs <= 0) {
    advance(session, config, false);
  }
  return session;
}

// 评级看答对题数占比，不看分数——分数受连击影响，答对数更能说明"功力恢复了几成"。
export function grade(correct, total) {
  const ratio = total > 0 ? correct / total : 0;
  if (ratio >= 1) return { key: 'S', title: '功力尽复', text: '老师盯着你的答卷，怀疑你偷偷重修过。' };
  if (ratio >= 0.8) return { key: 'A', title: '稳过', text: '暑假可以安心了。偏振片没白转。' };
  if (ratio >= 0.6) return { key: 'B', title: '低空飘过', text: '谢谢老师手下留情。' };
  if (ratio >= 0.4) return { key: 'C', title: '补考再见', text: '至少你知道了：转一转，读数会变。' };
  return { key: 'D', title: '建议重修', text: '但你现在至少会转偏振片了，比开考时强。' };
}

// 结算面板需要的汇总，集中算一次，避免 UI 里散落。
export function summary(session) {
  const total = session.questions.length;
  return {
    total,
    correct: session.correct,
    score: session.score,
    maxCombo: session.maxCombo,
    accuracy: total > 0 ? session.correct / total : 0,
    wrong: session.results.filter((r) => !r.ok),
    grade: grade(session.correct, total),
  };
}
