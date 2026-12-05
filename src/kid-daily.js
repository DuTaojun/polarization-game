// 每日一局：每天一道固定种子的拼图，完成就盖一个章，七天连成一排。
// 种子只由日期决定，所以同一台设备、任何时间打开，今天那道题都是同一道。
import { awardSticker } from './kid-stickers.js';
import { kidToast } from './kid-toast.js';

const KEY = 'playlab.kid.daily.v1';

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 把日期哈希成一个整数：同一天永远同一道题，不联网也能"今天全站同一局"
export function dailySeed(date = new Date()) {
  const key = dayKey(date);
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 确定性随机：拼图的打乱顺序用它，别用 Math.random
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function readStamps() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const list = Array.isArray(raw?.days) ? raw.days : [];
    return list.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  } catch {
    return [];
  }
}

export function doneToday() {
  return readStamps().includes(dayKey());
}

// 盖章：一天只记一次，返回连了几天的"今天的章在心里"的份量
export function markDaily() {
  const days = readStamps();
  const today = dayKey();
  if (days.includes(today)) return { fresh: false, days: days.length };
  days.push(today);
  try {
    localStorage.setItem(KEY, JSON.stringify({ days: days.slice(-60) }));
  } catch {
    return { fresh: false, days: days.length };
  }
  awardSticker('每日一局盖章');
  kidToast({ icon: '✓', title: '今天这一局完成了', text: '明天还有一道新的', tone: 'pink' });
  return { fresh: true, days: days.length };
}

// 最近七天（含今天）的排布，周日在前、周六在后写法太绕，直接按"前六天→今天"
export function lastSeven() {
  const set = new Set(readStamps());
  const out = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000);
    const key = dayKey(d);
    out.push({
      key,
      label: '日一二三四五六'[d.getDay()],
      done: set.has(key),
      today: i === 0,
    });
  }
  return out;
}

export function stampRowHTML() {
  return `
    <div class="daily-row" role="list" aria-label="最近七天的每日一局">
      ${lastSeven().map((d) => `
        <div class="daily-dot${d.done ? ' done' : ''}${d.today ? ' today' : ''}" role="listitem"
          aria-label="${d.key}${d.done ? ' 已完成' : ' 未完成'}${d.today ? '（今天）' : ''}">
          <span class="daily-mark">${d.done ? '✓' : ''}</span>
          <span class="daily-label">${d.today ? '今天' : d.label}</span>
        </div>`).join('')}
    </div>`;
}
