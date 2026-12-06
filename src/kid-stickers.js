// 贴纸墙：十二张，攒不是打分。
// 规则只有一条：**每天最多掉一张**，而且得是"今天比昨天好"（刷新纪录、拼完一局、
// 盖到每日章）。所以它不是排行榜，是一个"还会再来十二天"的理由。
// 全部攒齐之后不再重复掉，墙上会出现一张拼好的海报。
import { kidToast } from './kid-toast.js';

const KEY = 'playlab.kid.stickers.v1';

// 十二张全部是纯 SVG，不引外部图片；颜色沿用轻松区的糖果色
export const STICKERS = [
  {
    id: 'star', name: '小星星',
    svg: '<svg viewBox="0 0 48 48"><path d="M24 5l5.4 12.1 13.1 1.3-9.8 8.8 2.7 12.9L24 33.4 12.6 40.1l2.7-12.9-9.8-8.8 13.1-1.3z" fill="#ffd166"/></svg>',
  },
  {
    id: 'rainbow', name: '彩虹',
    svg: '<svg viewBox="0 0 48 48"><g fill="none" stroke-width="5" stroke-linecap="round"><path d="M8 38a16 16 0 0 1 32 0" stroke="#ff7aa2"/><path d="M14 38a10 10 0 0 1 20 0" stroke="#ffb340"/><path d="M20 38a4 4 0 0 1 8 0" stroke="#4ee0b0"/></g></svg>',
  },
  {
    id: 'rocket', name: '小火箭',
    svg: '<svg viewBox="0 0 48 48"><path d="M24 4c6 5 9 12 9 20l-9 6-9-6c0-8 3-15 9-20z" fill="#e8f2ff"/><circle cx="24" cy="19" r="4" fill="#5cc8ff"/><path d="M15 30l-5 8 7-2zM33 30l5 8-7-2z" fill="#ff7aa2"/><path d="M21 36h6l-3 8z" fill="#ffb340"/></svg>',
  },
  {
    id: 'cat', name: '小猫',
    svg: '<svg viewBox="0 0 48 48"><path d="M12 16l4 8h16l4-8-9 4h-6z" fill="#ffb340"/><circle cx="24" cy="27" r="12" fill="#ffc86b"/><circle cx="20" cy="26" r="1.8" fill="#3a2a24"/><circle cx="28" cy="26" r="1.8" fill="#3a2a24"/><path d="M22 31h4l-2 2z" fill="#ff7aa2"/></svg>',
  },
  {
    id: 'flower', name: '小花',
    svg: '<svg viewBox="0 0 48 48"><g fill="#ff7aa2"><circle cx="24" cy="14" r="6"/><circle cx="24" cy="34" r="6"/><circle cx="14" cy="24" r="6"/><circle cx="34" cy="24" r="6"/></g><circle cx="24" cy="24" r="5.5" fill="#ffd166"/></svg>',
  },
  {
    id: 'moon', name: '月亮',
    svg: '<svg viewBox="0 0 48 48"><path d="M30 6a18 18 0 1 0 12 30A15 15 0 0 1 30 6z" fill="#ffe9a8"/><circle cx="38" cy="12" r="2" fill="#fff6d6"/><circle cx="42" cy="20" r="1.4" fill="#fff6d6"/></svg>',
  },
  {
    id: 'fish', name: '小鱼',
    svg: '<svg viewBox="0 0 48 48"><path d="M8 24c6-9 16-13 25-10 5 2 8 6 8 10s-3 8-8 10c-9 3-19-1-25-10z" fill="#5cc8ff"/><path d="M8 24l-4-8v16z" fill="#4ee0b0"/><circle cx="33" cy="21" r="2" fill="#0b1220"/></svg>',
  },
  {
    id: 'cloud', name: '云朵',
    svg: '<svg viewBox="0 0 48 48"><path d="M14 32a7 7 0 0 1 0-14 10 10 0 0 1 19-2 8 8 0 0 1 3 16z" fill="#dbeaff"/></svg>',
  },
  {
    id: 'crown', name: '小皇冠',
    svg: '<svg viewBox="0 0 48 48"><path d="M8 34l-2-18 11 8 7-13 7 13 11-8-2 18z" fill="#ffd166"/><rect x="8" y="34" width="32" height="6" rx="3" fill="#ffb340"/></svg>',
  },
  {
    id: 'leaf', name: '小叶子',
    svg: '<svg viewBox="0 0 48 48"><path d="M38 8C20 8 10 18 10 32c0 4 2 8 4 8 14 0 24-10 24-28z" fill="#4ee0b0"/><path d="M14 40C20 30 26 22 34 14" stroke="#0f6b52" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    id: 'gem', name: '宝石',
    svg: '<svg viewBox="0 0 48 48"><path d="M14 8h20l8 12-18 22L6 20z" fill="#b98cff"/><path d="M6 20h36L24 42z" fill="#a273f5"/><path d="M14 8l10 12L34 8" fill="none" stroke="#e7d9ff" stroke-width="2"/></svg>',
  },
  {
    id: 'heart', name: '爱心',
    svg: '<svg viewBox="0 0 48 48"><path d="M24 42S6 30 6 18a9 9 0 0 1 18-4 9 9 0 0 1 18 4c0 12-18 24-18 24z" fill="#ff7aa2"/></svg>',
  },
];

export const STICKER_BY_ID = Object.fromEntries(STICKERS.map((s) => [s.id, s]));

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function readStickers() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const owned = Array.isArray(raw?.owned) ? raw.owned.filter((id) => STICKER_BY_ID[id]) : [];
    return { owned: [...new Set(owned)], last: typeof raw?.last === 'string' ? raw.last : '' };
  } catch {
    return { owned: [], last: '' };
  }
}

export function stickerCount() {
  return readStickers().owned.length;
}

export function ownedToday() {
  const s = readStickers();
  return s.last === todayKey();
}

// 今天还没掉过、而且还有没集齐的，就掉一张。返回 { id, name } 或 null。
// 这里自己弹条幅，调用方不需要再管提示。
export function awardSticker(reason = '') {
  const state = readStickers();
  if (state.owned.length >= STICKERS.length) return null;
  if (state.last === todayKey()) return null;

  const left = STICKERS.filter((s) => !state.owned.includes(s.id));
  const gift = left[Math.floor(Math.random() * left.length)];
  const next = { owned: [...state.owned, gift.id], last: todayKey() };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return null;
  }

  kidToast({
    icon: gift.svg,
    title: `得到一张贴纸：${gift.name}`,
    text: reason || `已经集到 ${next.owned.length} / ${STICKERS.length} 张`,
    tone: 'sticker',
  });
  return gift;
}

export function stickerWallHTML() {
  const { owned } = readStickers();
  const set = new Set(owned);
  return `
    <div class="sticker-wall" role="list" aria-label="贴纸墙，已集 ${owned.length} / ${STICKERS.length}">
      ${STICKERS.map((s) => {
        const got = set.has(s.id);
        return `<div class="sticker-slot${got ? ' got' : ''}" role="listitem" aria-label="${got ? s.name : '还没得到'}">
          ${got ? s.svg : '<span class="sticker-lock" aria-hidden="true">?</span>'}
        </div>`;
      }).join('')}
    </div>`;
}
