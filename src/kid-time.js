// 玩的时长：只记本机、只记童趣区，不上传。
// 目的不是限制孩子，是给家长一个"今天已经玩了多久"的把手：
// 到 20 分钟只温和提醒一次，游戏不暂停、不锁屏、不要求退出。
import { kidToast } from './kid-toast.js';

const KEY = 'playlab.kid.time.v1';
const NOTICE_KEY = 'playlab.kid.notice.v1';
const SOFT_LIMIT_MIN = 20;

const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function readTimeLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    for (const [day, rec] of Object.entries(raw)) {
      const seconds = Number(rec?.seconds);
      if (!Number.isFinite(seconds) || seconds <= 0) continue;
      out[day] = { seconds: Math.floor(seconds), by: { ...(rec.by || {}) } };
    }
    return out;
  } catch {
    return {};
  }
}

export function minutesToday() {
  const rec = readTimeLog()[dayKey()];
  return Math.round((rec?.seconds || 0) / 60);
}

export function weekMinutes() {
  const log = readTimeLog();
  const days = [];
  for (let i = 6; i >= 0; i -= 1) days.push(dayKey(new Date(Date.now() - i * 86400000)));
  return days.reduce((sum, day) => sum + Math.round((log[day]?.seconds || 0) / 60), 0);
}

export function weekSeries() {
  const log = readTimeLog();
  const out = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000);
    out.push({
      day: dayKey(d),
      label: '日一二三四五六'[d.getDay()],
      minutes: Math.round((log[dayKey(d)]?.seconds || 0) / 60),
    });
  }
  return out;
}

function addSeconds(gameId, seconds) {
  if (!(seconds > 0)) return;
  const log = readTimeLog();
  const today = dayKey();
  const rec = log[today] || { seconds: 0, by: {} };
  rec.seconds = Math.min(6 * 3600, Math.round(rec.seconds + seconds));
  rec.by[gameId] = Math.round((rec.by[gameId] || 0) + seconds);
  log[today] = rec;
  // 只留最近 30 天，别让存储长成垃圾场
  const keep = Object.keys(log).sort().slice(-30);
  const trimmed = Object.fromEntries(keep.map((k) => [k, log[k]]));
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // 写不进去就算了，本轮不影响玩
  }

  if (Math.round(rec.seconds / 60) >= SOFT_LIMIT_MIN) remindOnce(rec.seconds);
}

function remindOnce(seconds) {
  try {
    if (localStorage.getItem(NOTICE_KEY) === dayKey()) return;
    localStorage.setItem(NOTICE_KEY, dayKey());
  } catch {
    return;
  }
  kidToast({
    icon: '⏳',
    title: `今天玩了 ${Math.round(seconds / 60)} 分钟`,
    text: '要不要先喝口水，过会儿再来？玩多久都不扣分。',
    tone: 'time',
  });
}

// 按真实经过时间计（切到后台就不再累加），每 5 秒落一次盘。
export function startKidClock(gameId) {
  let last = Date.now();
  let carry = 0;
  const tick = () => {
    const now = Date.now();
    if (document.visibilityState === 'visible') {
      carry += (now - last) / 1000;
      if (carry >= 5) {
        addSeconds(gameId, carry);
        carry = 0;
      }
    }
    last = now;
  };
  const id = setInterval(tick, 5000);
  document.addEventListener('visibilitychange', tick);

  return function stop() {
    clearInterval(id);
    document.removeEventListener('visibilitychange', tick);
    tick();
    if (carry > 0) addSeconds(gameId, carry);
  };
}
