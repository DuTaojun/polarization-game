// 童趣区门厅：八款给小学生的小游戏。和街机厅同一个角色——
// 只负责把它们摆出来，顺带把「轻松 / 挑战」这一档说清楚，把本机纪录汇总一下。
import { KIDS_GAMES } from './catalog.js';
import { KID_ART } from './kid-art.js';
import { bindKidLevel, getKidLevel, readKidRecord } from './kid-kit.js';

// 每种游戏的纪录长得不一样：分数越高越好，步数越少越好，音阶是越长越好
const RECORD = {
  mole: (r) => (r.best ? `最高 ${r.best}` : '还没玩过'),
  catch: (r) => (r.best ? `最高 ${r.best}` : '还没玩过'),
  hop: (r) => (r.best ? `最远 ${r.best}` : '还没玩过'),
  match3: (r) => (r.best ? `最高 ${r.best}` : '还没玩过'),
  memory: (r) => (r.bestMoves ? `最少 ${r.bestMoves} 步` : '还没拼完'),
  slide: (r) => (r.bestMoves ? `最少 ${r.bestMoves} 步` : '还没拼完'),
  piano: (r) => (r.bestLen ? `最长 ${r.bestLen} 音` : '还没跟弹'),
  doodle: (r) => (r.count ? `画过 ${r.count} 张` : '还没画'),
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
        <span class="kid-record">${record}</span>
      </div>
    </a>`;
}

export function renderKids(root) {
  const games = KIDS_GAMES;
  const level = getKidLevel();
  const copy = LEVEL_COPY[level];

  root.innerHTML = `
    <div class="page-head room-head kids-head">
      <div class="eyebrow">Little Playroom · Eight Games</div>
      <h1>童趣区</h1>
      <p>
        八款给 <b>6 到 12 岁</b>的小游戏。每一款都只要一个动作：点、拖、跳、换、翻、推、敲、画。
        默认是<b>轻松</b>——不会输，随时可以停下；想认真刷分，切到挑战。
      </p>
      <div class="room-meta">
        <span><b>8</b> 款小游戏</span>
        <span><b>6</b> 款有难度可选</span>
        <span><b>2</b> 款没有输赢</span>
        <span class="mono">ONE VERB / NO READING</span>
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

    <div class="card manifesto kid-manifesto">
      <h3>为什么是这八款</h3>
      <div class="manifesto-rows">
        <div><b>目标要够大</b><p>地鼠有半张脸、水果有一个巴掌大、琴键铺满整块屏幕。看不清的东西，孩子不会去点第二下。</p></div>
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
}
