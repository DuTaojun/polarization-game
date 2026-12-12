// 存档码合并方向的单元测试（不需要浏览器、不连云）。
//
// 这条规则很窄，但错了会静默丢成绩：翻牌配对和数字华容道比的是步数，
// 越少越好；其余十四项越大越好。评审就是在 `pullAll` 里抓到这一处：
// "本机这条比云端好吗"一律用 `>`，于是本机 32 步对云端 40 步被判成
// "不比云端好"，标成已同步，那台设备从此不再上传它。
import { isBetter, SAVE_GAMES } from '../src/account.js';

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const game = (id) => SAVE_GAMES.find((g) => g.id === id);
const memory = game('memory');   // 翻牌配对：步数，越少越好
const stack = game('stack');     // 叠塔：层数，越多越好

console.log('存档码 · 合并方向\n');

check('方向表里有且只有两项「越少越好」',
  SAVE_GAMES.filter((g) => g.dir === 'min').map((g) => g.id).sort().join(',') === 'memory,slide',
  SAVE_GAMES.filter((g) => g.dir === 'min').map((g) => g.id).join(','));
check('其余十四项都是越大越好', SAVE_GAMES.filter((g) => g.dir === 'max').length === 14);

/* ---------- 步数类：越小越好 ---------- */
check('本机 32 步 vs 云端 40 步 → 本机更好（要补传）', isBetter(memory, 32, 40));
check('本机 48 步 vs 云端 40 步 → 云端更好（不要覆盖标记）', !isBetter(memory, 48, 40));
check('步数相同不算更好', !isBetter(memory, 40, 40));
check('云端还没有这局 → 本机算更好', isBetter(memory, 40, 0));

/* ---------- 分数类：越大越好 ---------- */
check('本机 9 层 vs 云端 7 层 → 本机更好', isBetter(stack, 9, 7));
check('本机 5 层 vs 云端 7 层 → 云端更好', !isBetter(stack, 5, 7));
check('本机 0 分不参与比较', !isBetter(stack, 0, 7) && !isBetter(memory, 0, 40));

/* ---------- 坏数据 ---------- */
check('云端给负数（脏数据）时本机算更好', isBetter(stack, 3, -1));
check('本机给 NaN 时不算更好', !isBetter(stack, NaN, 5));

console.log('');
if (failed) {
  console.log(`${failed} 项失败`);
  process.exit(1);
}
console.log('全部通过。');
