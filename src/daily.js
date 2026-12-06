// 每日一局：门厅页。真正的题目还是滑块拼图（#slide?daily=1），
// 这里只负责"今天做没做"、七天连成什么样、以及入口。
import { doneToday, lastSeven, stampRowHTML } from './kid-daily.js';
import { esc } from './esc.js';
import { readKidRecord } from './kid-kit.js';
import { stickerWallHTML, stickerCount } from './kid-stickers.js';
import { avatarOf, readProfile } from './kid-profile.js';
import { mascotHTML } from './mascot.js';

export function renderDaily(root) {
  const done = doneToday();
  const profile = readProfile();
  const avatar = avatarOf(profile.avatar);
  const best = Number(readKidRecord('slide').bestMoves) || 0;
  const week = lastSeven();
  const streak = (() => {
    let n = 0;
    for (let i = week.length - 1; i >= 0; i -= 1) {
      if (week[i].done) n += 1; else break;
    }
    return n;
  })();

  root.innerHTML = `
    <div class="page-head room-head kids-head">
      <div class="eyebrow">One Puzzle a Day</div>
      <h1>每日一局</h1>
      <p>
        每天一道<b>固定题目</b>：同一台设备，今天什么时候打开都是同一道。
        拼完盖一个章，七天连成一排。不排名、不比对，只跟昨天的自己连起来。
      </p>
      <div class="room-meta">
        <span><b>${streak}</b> 天连着</span>
        <span><b>${week.filter((d) => d.done).length}/7</b> 这周</span>
        <span class="mono">SEEDED BY DATE</span>
      </div>
    </div>

    <div class="daily-card${done ? ' done' : ''}">
      <div class="daily-card-mark">${mascotHTML(done ? 'happy' : 'idle', 'daily-mascot')}</div>
      <div class="daily-card-copy">
        <span class="eyebrow">${done ? 'TODAY DONE' : 'TODAY'}</span>
        <h2>${done ? '今天这一局已经完成' : '今天的一局：拼图'}</h2>
        <p>${done
          ? `章已盖好。明天零点换一道新的，这几天连起来是 ${streak} 天。`
          : '把九块拼图推回原位就完成。题目每天零点换一道，同一天进来永远是同一道。'}</p>
        ${stampRowHTML()}
        <div class="daily-actions">
          <a class="btn-link" href="#slide?daily=1">${done ? '再做一遍（不重复盖章）' : '开始今天这一局'}</a>
          ${best ? `<span class="daily-best">你的最少步数 · ${best}</span>` : ''}
        </div>
      </div>
    </div>

    <div class="kid-panel">
      <div class="kid-panel-head">
        <h3>贴纸墙 · ${stickerCount()} / 12</h3>
        <a href="#report">看成成绩单 →</a>
      </div>
      ${stickerWallHTML()}
      <p class="kid-panel-note">每天最多掉一张：刷新纪录、拼完一局、盖到每日章，都算。</p>
    </div>

    <a class="phys-entry kids-entry" href="#kids">
      <div class="phys-entry-copy">
        <span class="phys-entry-tag">${avatar.emoji} ${esc(profile.name) || '小玩家'}</span>
        <h3>回轻松区，还有十款可以玩</h3>
        <p>手快的、动脑的、随便玩的，都在那边。</p>
      </div>
      <span class="phys-entry-go">回轻松区 →</span>
    </a>
  `;
}
