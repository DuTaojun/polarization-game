// 核对：母版时间轴 ↔ 配音排布表，逐条对死。
//
// dub-film.py 里的 SEGMENTS 是从 drama/player.html 的 `S` 数组手抄的。
// 改字幕时如果只动母版、忘了改 SEGMENTS，配音不会报错——它只会少配一句，
// 或者把某句排到错的时间上，而 check-dub.py 拿排布表当基准去比，自己也发现不了。
// 所以必须回到源头核一次。
//
// 只在测：数量、时间、说话人、字幕原文、字幕显示时长，五项。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML = path.join(ROOT, 'drama', 'player.html');
const SCHED = path.join(ROOT, 'drama', 'voice', 'schedule.json');

if (!fs.existsSync(SCHED)) {
  console.error('缺少 drama/voice/schedule.json，先跑 npm run dub');
  process.exit(1);
}

const html = fs.readFileSync(HTML, 'utf8');
const anchor = html.indexOf('const S = [');
if (anchor < 0) {
  console.error('在 player.html 里找不到 const S = [');
  process.exit(1);
}
const open = html.indexOf('[', anchor);
let depth = 0;
let close = -1;
for (let i = open; i < html.length; i++) {
  if (html[i] === '[') depth++;
  else if (html[i] === ']') {
    depth--;
    if (depth === 0) { close = i; break; }
  }
}
if (close < 0) {
  console.error('S 数组没有闭合，检查 player.html');
  process.exit(1);
}

// 只求值一个数组字面量，不碰文件里的其他脚本
const S = new Function(`return ${html.slice(open, close + 1)}`)();

// 母版是相对累加：每段的起点 = 前面所有 dur 之和
const fromMaster = [];
let cursor = 0;
for (const shot of S) {
  for (const [rel, who, sub, capdur] of shot.caps || []) {
    fromMaster.push({
      at: +(cursor + rel).toFixed(3),
      who,
      sub,
      cap: +capdur.toFixed(3),
      shot: shot.img,
    });
  }
  cursor += shot.dur;
}

const sched = JSON.parse(fs.readFileSync(SCHED, 'utf8'));
const OFFSET = sched.offset;
const fromPlan = sched.cues.map((c) => ({
  at: +(c.earliest - OFFSET).toFixed(3),   // 排布表存的是加过偏移的绝对时间
  who: c.who,
  sub: c.sub,
  cap: +(c.cap_end - c.earliest).toFixed(3),
}));

console.log(`母版 ${S.length} 个镜头，${fromMaster.length} 条字幕，总长 ${cursor}s`);
console.log(`排布表 ${fromPlan.length} 条，偏移 ${OFFSET}s\n`);

const bad = [];
const n = Math.max(fromMaster.length, fromPlan.length);
for (let i = 0; i < n; i++) {
  const a = fromMaster[i];
  const b = fromPlan[i];
  if (!a) { bad.push(`第 ${i + 1} 条：排布表多出「${b.sub}」`); continue; }
  if (!b) { bad.push(`第 ${i + 1} 条：排布表漏了「${a.sub}」（${a.shot} ${a.at}s）`); continue; }
  const diff = [];
  if (Math.abs(a.at - b.at) > 0.011) diff.push(`时间 ${a.at} vs ${b.at}`);
  if (a.who !== b.who) diff.push(`说话人 ${a.who} vs ${b.who}`);
  if (a.sub !== b.sub) diff.push(`字幕「${a.sub}」vs「${b.sub}」`);
  if (Math.abs(a.cap - b.cap) > 0.011) diff.push(`显示时长 ${a.cap} vs ${b.cap}`);
  if (diff.length) bad.push(`第 ${i + 1} 条「${a.sub.slice(0, 16)}」：${diff.join('；')}`);
}

if (bad.length) {
  console.log(`✗ ${bad.length} 处对不上`);
  for (const line of bad) console.log('  · ' + line);
  process.exit(1);
}
console.log(`✓ ${fromPlan.length} 条逐条一致（时间、说话人、字幕、显示时长）`);
