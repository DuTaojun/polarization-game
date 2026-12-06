// 轻松区门厅：十款不用学就会的小游戏。和街机厅同一个角色——
// 只负责把它们摆出来，顺带把「轻松 / 挑战」说清楚、把本机纪录汇总一下。
// 顶部那条面板回答三个问题：我是谁（头像+名字）、今天玩了多久、还差几张贴纸。
import { KIDS_GAMES } from './catalog.js';
import { KID_ART } from './kid-art.js';
import { bindKidLevel, getKidLevel, readKidRecord } from './kid-kit.js';
import { avatarOf, openProfileEditor, readProfile } from './kid-profile.js';
import { stickerCount, stickerWallHTML, STICKERS } from './kid-stickers.js';
import { minutesToday, weekMinutes } from './kid-time.js';
import { doneToday } from './kid-daily.js';
import { mascotHTML, setMascotMood } from './mascot.js';
import { esc } from './esc.js';

// 每种游戏的纪录长得不一样：分数越高越好，步数越少越好，音阶是越长越好
// 纪录来自 localStorage（还可能从云端合并回来），拼进卡片前先归一成数字。
// 不这么做的话，一个存成字符串的"最高分"会顶着文案的位置被当成 HTML 解析。
const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const show = (value, word, unit = '') => {
  const n = num(value);
  return n ? `${word} ${n}${unit}` : '';
};
// 翻牌和滑块按难度分开记，没有单独的 bestMoves；取三档里最少的那个
const leastMoves = (r) => {
  const vals = Object.entries(r || {})
    .filter(([k, v]) => k.startsWith('bestMoves') && num(v) > 0)
    .map(([, v]) => num(v));
  return vals.length ? Math.min(...vals) : 0;
};

const RECORD = {
  mole: (r) => show(r.best, '最高') || '还没玩过',
  catch: (r) => show(r.best, '最高') || '还没玩过',
  hop: (r) => show(r.best, '最远') || '还没玩过',
  match3: (r) => show(r.best, '最高') || '还没玩过',
  memory: (r) => show(leastMoves(r), '最少', ' 步') || '还没拼完',
  slide: (r) => show(leastMoves(r), '最少', ' 步') || '还没拼完',
  piano: (r) => show(r.bestLen, '最长', ' 音') || '还没跟弹',
  doodle: (r) => show(r.count, '画过', ' 张') || '还没画',
  spot: (r) => show(r.best, '最高') || '还没玩过',
  clap: (r) => show(r.best, '最高') || '还没玩过',
};

const LEVEL_COPY = {
  easy: {
    tag: '轻松 · 不会输',
    text: '速度慢一档，目标大一圈，没有命数也没有倒计时。时间到就结算，只看这次比上次多了多少。',
  },
  hard: {
    tag: '挑战 · 会输',
    text: '速度快一档，有命数或时限，漏了、撞了都会提前结束。最高分会被记下来，下次来超过它。',
  },
};

export function kidCard(game) {
  const record = RECORD[game.id]?.(readKidRecord(game.id)) || '还没玩过';
  return `
    <a class="kid-card ${game.accent}" href="${game.href}">
      <span class="kid-index">${game.index}</span>
      <div class="kid-art">${KID_ART[game.id] || ''}</div>
      <h2>${game.name}</h2>
      <p class="kid-line">${game.line}</p>
      <div class="kid-foot">
        <span class="kid-verb">${game.verb}</span>
        <span class="kid-record">${esc(record)}</span>
      </div>
    </a>`;
}

export function renderKids(root) {
  const games = KIDS_GAMES;
  const level = getKidLevel();
  const copy = LEVEL_COPY[level];
  const profile = readProfile();
  const avatar = avatarOf(profile.avatar);
  const minutes = minutesToday();
  const week = weekMinutes();
  const stickers = stickerCount();
  const dailyDone = doneToday();

  root.innerHTML = `
    <div class="kids-hero">
      <div class="page-head room-head kids-head">
        <div class="eyebrow">Chill Room · Ten Games</div>
        <h1>轻松区</h1>
        <p>
          十款不用学就会的小游戏。每一款都只要一个动作：点、拖、跳、换、翻、推、找、拍、敲、画。
          默认是<b>轻松</b>——不会输，随时可以停下；想认真刷分，切到挑战。
        </p>
        <div class="room-meta">
          <span><b>10</b> 款小游戏</span>
          <span><b>8</b> 款有难度可选</span>
          <span><b>2</b> 款没有输赢</span>
          <span class="mono">ONE VERB / NO READING</span>
        </div>
      </div>
      ${mascotHTML('idle', 'kids-hero-mascot')}
    </div>

    <div class="kid-me-panel">
      <div class="kid-me">
        <span class="kid-avatar" aria-hidden="true">${avatar.emoji}</span>
        <div class="kid-me-copy">
          <span class="eyebrow">THIS IS ME</span>
          <b>${esc(profile.name) || '还没起名字'}</b>
          <button type="button" class="kid-me-edit" id="kid-edit-profile">改名字</button>
        </div>
      </div>
      <div class="kid-me-stats">
        <div><b>${minutes}</b><span>今天分钟</span></div>
        <div><b>${week}</b><span>这周分钟</span></div>
        <div><b>${stickers}<i>/${STICKERS.length}</i></b><span>贴纸</span></div>
      </div>
      <div class="kid-me-actions">
        <a class="kid-daily-link" href="#daily">
          <span class="kid-daily-dot${dailyDone ? ' done' : ''}" aria-hidden="true">${dailyDone ? '✓' : '○'}</span>
          ${dailyDone ? '今天的一局已完成' : '今天的一局还没做'}
        </a>
        <a class="kid-report-link" href="#report">看成成绩单 →</a>
      </div>
    </div>

    <div class="kid-level-panel">
      <div class="kid-level-copy">
        <span class="kid-level-tag" id="kid-level-tag">${copy.tag}</span>
        <p id="kid-level-text">${copy.text}</p>
      </div>
      <div class="kid-level kid-level-lg" role="group" aria-label="难度">
        <button type="button" data-level="easy">轻松</button>
        <button type="button" data-level="hard">挑战</button>
      </div>
    </div>

    <div class="kid-grid">${games.map(kidCard).join('')}</div>

    <div class="kid-panel">
      <div class="kid-panel-head">
        <h3>贴纸墙 · ${stickers} / ${STICKERS.length}</h3>
        <a href="#report">打印出来 →</a>
      </div>
      ${stickerWallHTML()}
      <p class="kid-panel-note">每天最多掉一张：刷新纪录、拼完一局、盖到每日章，都算。</p>
    </div>

    <div class="card manifesto kid-manifesto">
      <h3>为什么是这十款</h3>
      <div class="manifesto-rows">
        <div><b>目标要够大</b><p>地鼠有半张脸、水果有一个巴掌大、琴键铺满整块屏幕。看不清的东西，没人会去点第二下。</p></div>
        <div><b>失败要够便宜</b><p>轻松档里根本没有失败：接漏了、点空了、拼错了，画面只抖一下，游戏继续。先玩得下去，才谈得上玩得好。</p></div>
        <div><b>一局要够短</b><p>三四十秒到两分钟。够短，才敢在写完作业到吃饭之间打开一次。</p></div>
      </div>
    </div>

    <a class="phys-entry kids-entry" href="#arcade">
      <div class="phys-entry-copy">
        <span class="phys-entry-tag">Arcade</span>
        <h3>想玩刺激一点的？街机厅有六款</h3>
        <p>叠塔、骤雨、脉冲、猎光、噬光、合并——同样的零门槛，但更快、更密，也更容易输。</p>
      </div>
      <span class="phys-entry-go">去街机厅 →</span>
    </a>
  `;

  bindKidLevel(root, (next) => {
    const nextCopy = LEVEL_COPY[next];
    root.querySelector('#kid-level-tag').textContent = nextCopy.tag;
    root.querySelector('#kid-level-text').textContent = nextCopy.text;
  });

  root.querySelector('#kid-edit-profile').addEventListener('click', async () => {
    setMascotMood(root, 'happy', 1800);
    await openProfileEditor({ force: true });
    renderKids(root);
  });

  // 第一次来：先问名字和头像。问完再画一遍，把名字填进面板。
  if (!readProfile().name) {
    openProfileEditor().then(() => renderKids(root));
  }
}
