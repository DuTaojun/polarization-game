// 「补考现场」核心逻辑测试：可解性、命中判定、连击计分、超时、评级。
// 物理读数直接调 src/jones.js，不信任任何写死的数字。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSession, currentQuestion, tick, setAngle, readingOf, inBand,
  multiplier, solveAngle, grade, summary, takeEvent, normalizeAxis,
  firstAngleAt, isDrifting,
} from '../src/exam-core.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exam.json'), 'utf8'));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};
const r = (x, n = 6) => Number(x.toFixed(n));

console.log('补考现场 · 核心逻辑\n');

check('题库十道题', config.questions.length === 10, `实际 ${config.questions.length}`);
check('每题都有目标、容差、保持时间、时限',
  config.questions.every((q) => Number.isFinite(q.target) && Number.isFinite(q.tolerance) &&
    Number.isFinite(q.holdMs) && Number.isFinite(q.limitMs)));
check('目标亮度都在 0~0.5 之间',
  config.questions.every((q) => q.target >= 0 && q.target <= 0.5));

// 可解性：换几个第一片方向，每题都要存在能命中容差的角度。
let unsolvable = 0;
const worst = [];
for (const firstAngle of [0, 45, 90, 135]) {
  for (const question of config.questions) {
    const best = solveAngle({ ...question, firstAngle }, 360);
    if (best.diff > question.tolerance) {
      unsolvable += 1;
      worst.push(`first=${firstAngle} target=${question.target} diff=${r(best.diff, 4)}`);
    }
  }
}
check('十道题在四个第一片方向下都可解', unsolvable === 0, unsolvable ? worst.join('; ') : '40 组全部有解');

// 读数仍由 Jones 内核现算，和旧版马吕斯定律逐值一致。
check('马吕斯：0°/45° = 0.25', r(readingOf({ firstAngle: 0 }, 45)) === 0.25);
check('马吕斯：0°/90° 消光', r(readingOf({ firstAngle: 0 }, 90)) === 0);
check('只看相对夹角：30°/75° = 0.25', r(readingOf({ firstAngle: 30 }, 75)) === 0.25);
check('第一片方向不同，同角度读数不同',
  r(readingOf({ firstAngle: 0 }, 20)) !== r(readingOf({ firstAngle: 70 }, 20)));

// 命中判定边界
const band = { firstAngle: 0, target: 0.25, tolerance: 0.05 };
check('容差边界内算命中', inBand(band, 45) === true);
check('容差边界外不算命中', inBand(band, 70) === false);

// 漂移题：第一片自己转，读数随时间变化。
// 关键性质是「相对夹角不变则读数不变」，所以跟着转的人能稳住，站着不动的人一定掉出区间。
const driftQ = { firstAngle: 10, target: 0.25, tolerance: 0.02, holdMs: 400, limitMs: 8000, drift: 2 };
check('漂移速率改变第一片方向', Math.abs(firstAngleAt(driftQ, 1000) - 12) < 1e-9,
  `${firstAngleAt(driftQ, 1000)}`);
check('非漂移题第一片不随时间变', firstAngleAt({ firstAngle: 10, drift: 0 }, 5000) === 10);
check('漂移题读数随时间变化',
  r(readingOf(driftQ, 55, 0)) !== r(readingOf(driftQ, 55, 1500)),
  `${r(readingOf(driftQ, 55, 0))} → ${r(readingOf(driftQ, 55, 1500))}`);
check('非漂移题读数不随时间变',
  r(readingOf({ firstAngle: 10 }, 55, 1500)) === r(readingOf({ firstAngle: 10 }, 55)));
check('isDrifting 判定', isDrifting(driftQ) === true && isDrifting({ drift: 0 }) === false);

const scoring = { baseScore: 100, speedBonus: 100, maxMultiplier: 5 };

// 跟踪者：每帧把检偏器保持在「当前第一片 + 45°」，读数应恒定在 0.25。
const tracker = createSession({ ...scoring, questions: [{ ...driftQ, hint: '' }] }, { random: () => 0.5 });
for (let t = 0; t < 2000 && tracker.index === 0; t += 16) {
  const q = currentQuestion(tracker);
  setAngle(tracker, firstAngleAt(q, tracker.questionMs) + 45);
  tick(tracker, 16, scoring);
}
check('漂移题：跟着转能答对', tracker.index === 1 && tracker.correct === 1,
  `index=${tracker.index} score=${tracker.score}`);

// 不动的人：角度固定，第一片却转了 15°，一定保持不住。
const frozen = createSession({ ...scoring, questions: [{ ...driftQ, drift: 6, tolerance: 0.01, hint: '' }] }, { random: () => 0.5 });
const frozenQ = currentQuestion(frozen);
setAngle(frozen, frozenQ.firstAngle + 45);
let frozenPassed = false;
for (let t = 0; t < 2400 && frozen.index === 0; t += 16) {
  tick(frozen, 16, scoring);
  if (frozen.index === 1) frozenPassed = true;
}
check('漂移题：不跟着转保持不住', !frozenPassed && frozen.index === 0, `hold=${Math.round(frozen.hold)}ms`);

check('前五题静态、后五题带漂移',
  config.questions.slice(0, 5).every((q) => !q.drift) &&
  config.questions.slice(5).every((q) => Number(q.drift) !== 0));
check('漂移速率都在 0~6°/s 之间',
  config.questions.every((q) => Math.abs(Number(q.drift) || 0) <= 6));

// 连击倍率
const multipliers = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12].map((c) => multiplier(c));
check('连击倍率序列 ×1,×1,×2,×2,×3,×3,×4,×4,×5,×5',
  multipliers.join(',') === '1,1,2,2,3,3,4,4,5,5', multipliers.join(','));

// 保持时间：差一点不给分，够了才给
const hold = createSession(config, { random: () => 0.5 }); // firstAngle=90
setAngle(hold, 45); // 读数 0.25，命中第一题
tick(hold, 100, config);
tick(hold, 100, config);
check('保持时间没到不得分', hold.score === 0 && hold.index === 0, `hold=${hold.hold}ms`);
tick(hold, 200, config);
check('保持够 350ms 答对', hold.index === 1 && hold.score > 0, `得分 ${hold.score}`);

// 得分含速度奖励，且连击递增
const firstGain = hold.results.length ? hold.score : 0;
check('答对得分落在 100~200 之间（基础分 + 速度奖励）',
  firstGain >= config.baseScore && firstGain <= config.baseScore + config.speedBonus, `${firstGain}`);
check('答对后连击为 1', hold.combo === 1 && hold.maxCombo === 1);
check('切题后要求重新动手', hold.moved === false);

// 不能白捡：读数恰好命中，但玩家没碰过手柄，不该自动过关。
const idle = createSession(config, { random: () => 0.25 }); // firstAngle = 45°
const idleQuestion = currentQuestion(idle);
check('初始 90° 恰好落在第一题区间内', inBand(idleQuestion, idle.angle) === true,
  `读数 ${readingOf(idleQuestion, idle.angle).toFixed(3)}`);
tick(idle, 2000, config);
check('读数命中但没动过手柄，不算过关', idle.index === 0 && idle.score === 0,
  `index=${idle.index} score=${idle.score}`);
setAngle(idle, 90.2);
tick(idle, 400, config);
check('动一下手柄后才开始累计', idle.index === 1 && idle.score > 0, `得分 ${idle.score}`);

// 超时：记错、断连击、进入下一题
const miss = createSession(config, { random: () => 0.5 });
tick(miss, 10000, config);
check('超时记错并进入下一题', miss.index === 1 && miss.correct === 0, `index=${miss.index}`);
check('超时后连击归零', miss.combo === 0);
check('超时结果被记进错题', miss.results.length === 1 && miss.results[0].ok === false);

const missAfterHit = createSession(config, { random: () => 0.5 });
setAngle(missAfterHit, 45);
tick(missAfterHit, 400, config); // 第一题答对
tick(missAfterHit, 10000, config); // 第二题超时
check('答对后再超时，连击从头算', missAfterHit.combo === 0 && missAfterHit.correct === 1);

// 十题全答对：状态收尾、评级、汇总
const perfect = createSession(config, { random: () => 0.25 });
let guard = 0;
while (perfect.status === 'playing' && guard < 100) {
  const question = currentQuestion(perfect);
  setAngle(perfect, solveAngle(question, 360).angle);
  tick(perfect, question.holdMs, config);
  guard += 1;
}
check('十题全答对后本局结束', perfect.status === 'done' && perfect.correct === 10,
  `correct=${perfect.correct} status=${perfect.status}`);
check('单题得分不超过 (基础分 + 速度奖励) × 最高倍率',
  perfect.results.length === 10 &&
  perfect.score <= 10 * (config.baseScore + config.speedBonus) * config.maxMultiplier,
  `总分 ${perfect.score}`);

const data = summary(perfect);
check('结算汇总正确', data.correct === 10 && data.wrong.length === 0 && data.grade.key === 'S',
  `${data.correct}/${data.total} ${data.grade.key}`);

// 评级边界
check('评级 S/A/B/C/D 边界',
  grade(10, 10).key === 'S' && grade(9, 10).key === 'A' && grade(8, 10).key === 'A' &&
  grade(7, 10).key === 'B' && grade(6, 10).key === 'B' &&
  grade(5, 10).key === 'C' && grade(4, 10).key === 'C' &&
  grade(3, 10).key === 'D');

// 事件只消费一次
const once = createSession(config, { random: () => 0.5 });
setAngle(once, 45);
tick(once, 400, config);
check('命中事件只被消费一次', takeEvent(once) === 'hit' && takeEvent(once) === null);

// 随机第一片方向
const zero = createSession(config, { random: () => 0 });
const high = createSession(config, { random: () => 0.999 });
check('第一片方向落在 0~180',
  zero.questions.every((q) => q.firstAngle >= 0 && q.firstAngle < 180));
check('随机源不同则第一片方向不同',
  zero.questions[0].firstAngle !== high.questions[0].firstAngle,
  `${zero.questions[0].firstAngle} vs ${high.questions[0].firstAngle}`);

check('角度归一化', normalizeAxis(-10) === 170 && normalizeAxis(190) === 10 && normalizeAxis(180) === 0);

console.log(failed === 0 ? '\n补考现场核心逻辑全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
