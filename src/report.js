// 成绩单：一周的练习小结。不是排行榜，是"这周练了什么、练了多久"。
// 页面本身可以打印 / 存成 PDF（浏览器自带的打印），所以不带深色背景依赖：
// 打印样式在 styles.css 的 @media print 里整块换成白纸黑字。
import { KIDS_GAMES } from './catalog.js';
import { esc } from './esc.js';
import { readKidRecord } from './kid-kit.js';
import { readProfile, avatarOf, openProfileEditor } from './kid-profile.js';
import { readStickers, stickerWallHTML, STICKERS } from './kid-stickers.js';
import { lastSeven } from './kid-daily.js';
import { readTimeLog, weekMinutes, weekSeries } from './kid-time.js';

// 和轻松区卡片同一套规则：先归一成数字，再拼单位
const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const withUnit = (value, unit) => {
  const n = num(value);
  return n ? `${n} ${unit}` : '—';
};
const leastMoves = (r) => {
  const vals = Object.entries(r || {})
    .filter(([k, v]) => k.startsWith('bestMoves') && num(v) > 0)
    .map(([, v]) => num(v));
  return vals.length ? Math.min(...vals) : 0;
};

const BEST = {
  mole: (r) => withUnit(r.best, '分'),
  catch: (r) => withUnit(r.best, '分'),
  hop: (r) => withUnit(r.best, '米'),
  match3: (r) => withUnit(r.best, '分'),
  memory: (r) => withUnit(leastMoves(r), '步'),
  slide: (r) => withUnit(leastMoves(r), '步'),
  piano: (r) => withUnit(r.bestLen, '音'),
  doodle: (r) => withUnit(r.count, '张'),
  spot: (r) => withUnit(r.best, '分'),
  clap: (r) => withUnit(r.best, '分'),
};

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function minutesFor(gameId) {
  const log = readTimeLog();
  let seconds = 0;
  for (const day of Object.values(log)) seconds += Number(day?.by?.[gameId]) || 0;
  return Math.round(seconds / 60);
}

export function renderReport(root) {
  const profile = readProfile();
  const avatar = avatarOf(profile.avatar);
  const stickers = readStickers();
  const owned = new Set(stickers.owned);
  const series = weekSeries();
  const max = Math.max(10, ...series.map((d) => d.minutes));
  const week = weekMinutes();
  const stamps = lastSeven();
  const today = new Date();

  root.innerHTML = `
    <div class="report-toolbar">
      <a class="room-exit lab" href="#kids" style="margin:0">
        <span class="room-exit-arrow" aria-hidden="true">←</span>
        <span class="room-exit-label">回轻松区</span>
      </a>
      <div class="report-toolbar-actions">
        <button type="button" class="ghost" id="report-rename">改名字</button>
        <button type="button" id="report-print">打印 / 存成 PDF</button>
      </div>
    </div>

    <div class="report">
      <header class="report-head">
        <div class="report-who">
          <span class="report-avatar" aria-hidden="true">${avatar.emoji}</span>
          <div>
            <span class="eyebrow">PLAY REPORT</span>
            <h1>${esc(profile.name) || '小玩家'} 的这周</h1>
            <p>${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日 · 日${WEEKDAYS[today.getDay()]}</p>
          </div>
        </div>
        <div class="report-stats">
          <div><b>${week}</b><span>本周分钟</span></div>
          <div><b>${owned.size}/${STICKERS.length}</b><span>贴纸</span></div>
          <div><b>${stamps.filter((d) => d.done).length}/7</b><span>每日章</span></div>
        </div>
      </header>

      <section class="report-block">
        <h2>这七天 · 每天玩了多久（分钟）</h2>
        <div class="report-bars">
          ${series.map((d) => `
            <div class="report-bar${d.minutes ? ' has' : ' empty'}">
              <span class="report-bar-value">${d.minutes || ''}</span>
              <i style="height:${d.minutes ? Math.max(6, Math.round((d.minutes / max) * 92)) : 3}%"></i>
              <span class="report-bar-label">${d.label}</span>
            </div>`).join('')}
        </div>
        <p class="report-hint">${week === 0 ? '这周还没开始玩。' : `平均每天 ${Math.round(week / 7)} 分钟。到 20 分钟会温和提醒一次，不打断。`}</p>
      </section>

      <section class="report-block">
        <h2>十款游戏，各练什么</h2>
        <table class="report-table">
          <thead>
            <tr><th>游戏</th><th>练的是</th><th>最好成绩</th><th>玩过</th></tr>
          </thead>
          <tbody>
            ${KIDS_GAMES.map((g) => `
              <tr>
                <td><b>${g.name}</b><span class="report-verb">${g.verb}</span></td>
                <td>${g.skill || '—'}</td>
                <td>${esc(BEST[g.id]?.(readKidRecord(g.id)) || '—')}</td>
                <td>${minutesFor(g.id) ? `${minutesFor(g.id)} 分钟` : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </section>

      <section class="report-block">
        <h2>贴纸墙 · ${owned.size} / ${STICKERS.length}</h2>
        ${stickerWallHTML()}
        <p class="report-hint">${owned.size === 0
          ? '还没有贴纸。刷新纪录、拼完一局、盖到每日章，都会掉一张。'
          : owned.size >= STICKERS.length
            ? '集齐了。这一墙可以打印出来贴墙上。'
            : `还差 ${STICKERS.length - owned.size} 张，每天最多掉一张。`}</p>
      </section>

      <footer class="report-foot">
        <span>${esc(profile.name) || '小玩家'} · ${avatar.name}</span>
        <span>实验场 · 轻松区</span>
      </footer>
    </div>
  `;

  root.querySelector('#report-print').addEventListener('click', () => window.print());
  root.querySelector('#report-rename').addEventListener('click', async () => {
    await openProfileEditor({ force: true });
    renderReport(root);
  });
}

