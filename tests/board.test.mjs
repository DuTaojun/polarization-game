// 班级榜取数的单元测试（不需要浏览器、不连云）。
//
// 守的是一件事：全能榜不能"先按分数截断再聚合"。
// 二十款游戏的量纲差得很远——叠塔能到几百层，音阶琴只有十几音。
// 如果只取"分数最高的 400 行"，低分项目的行会先被切掉，
// 于是"玩了几款"和"总分"都少算，一个玩了二十款的人可能显示成三款。
//
// 这里拿一个假的云客户端演 1200 行：真实实现必须翻页取全，
// 按 name 聚合之后每个人都该是二十款。
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

/* ---------------------------- 假数据 ---------------------------- */

// 量纲故意拉开：stack 100–900、piano 1–20、snap 0–50
const GAMES = [
  { id: 'stack', lo: 100, hi: 900 },
  { id: 'rain', lo: 200, hi: 800 },
  { id: 'pulse', lo: 150, hi: 700 },
  { id: 'snap', lo: 0, hi: 50 },
  { id: 'snake', lo: 100, hi: 600 },
  { id: 'merge', lo: 200, hi: 900 },
  { id: 'mole', lo: 80, hi: 400 },
  { id: 'catch', lo: 60, hi: 300 },
  { id: 'hop', lo: 20, hi: 200 },
  { id: 'match3', lo: 300, hi: 1200 },
  { id: 'spot', lo: 10, hi: 60 },
  { id: 'clap', lo: 20, hi: 90 },
];

const PLAYERS = 90; // 90 × 12 = 1080 行，正好越过一页（1000）
const rows = [];
for (let p = 0; p < PLAYERS; p += 1) {
  GAMES.forEach((g, i) => {
    const span = g.hi - g.lo;
    rows.push({
      class_code: 'class1',  // normClass 会把口令压成小写
      player: `玩家${String(p).padStart(2, '0')}`,
      game: g.id,
      score: g.lo + ((p * 37 + i * 13) % (span + 1)),
      mode: null,
      created_at: new Date(Date.UTC(2026, 11, 1, 0, 0, p * 16 + i)).toISOString(),
    });
  });
}

/* ---------------------- 假的 supabase 客户端 ---------------------- */

function makeClient(all) {
  return {
    database: {
      from() {
        const q = {
          filters: [],
          orders: [],
          from: 0,
          to: null,
          select() { return q; },
          eq(key, value) { q.filters.push([key, value]); return q; },
          order(key, { ascending } = {}) { q.orders.push([key, ascending]); return q; },
          range(from, to) { q.from = from; q.to = to; return q; },
          then(resolve) {
            let out = all.filter((row) => q.filters.every(([k, v]) => row[k] === v));
            for (const [key, asc] of [...q.orders].reverse()) {
              out = [...out].sort((a, b) => {
                if (a[key] === b[key]) return 0;
                return (a[key] < b[key] ? -1 : 1) * (asc ? 1 : -1);
              });
            }
            const end = q.to === null ? out.length : q.to + 1;
            resolve({ data: out.slice(q.from, end), error: null });
          },
        };
        return q;
      },
    },
  };
}

// 只在导入前装好 window，cloud.js 里那句 window.WorkBuddyCloud 才拿得到
globalThis.window = {
  WorkBuddyCloud: {
    createWorkBuddyCloud: () => makeClient(rows),
  },
};

const { fetchScores, allRound, BOARD_GAMES } = await import('../src/board.js');

console.log('班级榜 · 翻页取全\n');

check('测试数据超过一页', rows.length > 1000, `${rows.length} 行`);
check('榜单游戏表与假数据对齐',
  GAMES.every((g) => BOARD_GAMES.some((b) => b.id === g.id)),
  `${BOARD_GAMES.length} 款`);

/* ------------------------- 取数：翻页 ------------------------- */

const all = await fetchScores('CLASS1', null);
check('翻页取满全部行', all.length === rows.length, `实际 ${all.length} / ${rows.length}`);
check('没有重复行',
  new Set(all.map((r) => `${r.player}/${r.game}`)).size === all.length);

const single = await fetchScores('CLASS1', 'spot');
check('单游戏页只返回该游戏', single.length === PLAYERS && single.every((r) => r.game === 'spot'),
  `实际 ${single.length}`);

const empty = await fetchScores('NOCLASS', null);
check('不存在的班返回空数组', Array.isArray(empty) && empty.length === 0);

/* ---------------------- 聚合：不许被分数截断 ---------------------- */

const board = allRound(all);
check(`每个玩家都算满 ${GAMES.length} 款`, board.length === PLAYERS && board.every((p) => p.count === GAMES.length),
  `人数 ${board.length}，最少款数 ${Math.min(...board.map((p) => p.count))}`);

// 反证：如果按老做法"先按分数取前 1000 行再聚合"，会掉多少
const truncated = [...all].sort((a, b) => b.score - a.score).slice(0, 1000);
const biased = allRound(truncated);
const lost = biased.filter((p) => p.count < GAMES.length).length;
check('先截断再聚合确实会算错（证明这条测试有意义）', lost > 0,
  `${lost} 人被少算款数，最低只剩 ${Math.min(...biased.map((p) => p.count))} 款`);
const slim = 'spot'; // 几十分的那款：最先被分数排序挤出去
const slimLeft = truncated.filter((r) => r.game === slim).length;
check('分数最小的那一款被切掉大半', slimLeft < PLAYERS,
  `${slim} 只剩 ${slimLeft}/${PLAYERS} 行`);

console.log('');
if (failed) {
  console.log(`${failed} 项失败`);
  process.exit(1);
}
console.log('全部通过。');
