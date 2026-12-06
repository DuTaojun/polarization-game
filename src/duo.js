// 双人区：四款同屏对战，一台电脑一副键盘，两个人挤在一起玩。
// 这一页只负责摆场子：名字、四张卡、本机战绩、以及"谁该按哪边"的说明。
import { duoNames, setDuoNames, readDuoStats, DUO_COLORS } from './duo-kit.js';
import { esc } from './esc.js';

export const DUO_GAMES = [
  {
    id: 'duel-snake',
    index: 'D1',
    name: '双蛇抢光',
    en: 'DUEL DEVOUR',
    line: '同一颗光，两条蛇，谁先撞谁输',
    desc: '吃光变长，抢同一颗紫核。撞墙、咬到自己、咬到对方都算输；两个人抢的是同一块地方。',
    keys: ['A · WASD', 'B · 方向键', '一局一分钟'],
    href: '#duel-snake',
    accent: 'teal',
  },
  {
    id: 'duel-pong',
    index: 'D2',
    name: '对决乒乓',
    en: 'DUEL PONG',
    line: '先到 7 分，每挡一次球更快',
    desc: '最老的双人游戏。两块挡板只能上下走，漏一个球丢一分，越打越快。手机能各按半场。',
    keys: ['A · W/S', 'B · ↑/↓', '先到 7 分'],
    href: '#duel-pong',
    accent: 'red',
  },
  {
    id: 'duel-snap',
    index: 'D3',
    name: '抢光点',
    en: 'DUEL SNAP',
    line: '两个光标，抢同一批光点',
    desc: '光点随机亮，谁先贴上谁得分，金点值三分。45 秒，跑位比手速更重要。手机能各按半场。',
    keys: ['A · WASD', 'B · 方向键', '45 秒'],
    href: '#duel-snap',
    accent: 'amber',
  },
  {
    id: 'duel-2048',
    index: 'D4',
    name: '对推 2048',
    en: 'DUEL 2048',
    line: '两块盘，同一串方块，90 秒比高分',
    desc: '左右各一块 4×4，出块完全一样。谁先合出 2048 直接赢，否则 90 秒后比分高者胜。',
    keys: ['A · WASD', 'B · 方向键', '90 秒'],
    href: '#duel-2048',
    accent: 'blue',
  },
];

const ART = {
  'duel-snake': `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect x="14" y="12" width="132" height="76" rx="8" fill="rgba(8,16,26,.6)" stroke="rgba(120,200,255,.14)"/>
      <path d="M14 50H146" stroke="rgba(140,190,230,.14)" stroke-dasharray="4 6"/>
      <path d="M28 34H58V58H84" fill="none" stroke="#5ce1ff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="84" cy="58" r="5" fill="#eafcff"/>
      <path d="M132 70H104V46H78" fill="none" stroke="#ff7aa2" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="78" cy="46" r="5" fill="#fff0f5"/>
      <circle cx="84" cy="42" r="4" fill="#ffcf7a"/>
      <circle cx="84" cy="42" r="8" fill="rgba(255,179,64,.18)"/>
    </svg>`,
  'duel-pong': `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect x="14" y="14" width="132" height="72" rx="6" fill="rgba(8,16,26,.6)" stroke="rgba(120,200,255,.14)"/>
      <path d="M80 14V86" stroke="rgba(140,190,230,.2)" stroke-dasharray="5 7"/>
      <rect x="22" y="36" width="7" height="30" rx="3.5" fill="#5ce1ff"/>
      <rect x="131" y="46" width="7" height="30" rx="3.5" fill="#ff7aa2"/>
      <circle cx="88" cy="42" r="5" fill="#f2feff"/>
      <path d="M70 54L84 44" stroke="rgba(240,250,255,.35)" stroke-width="2" stroke-linecap="round"/>
      <text x="58" y="30" font-family="ui-monospace, Consolas, monospace" font-size="12" fill="rgba(92,225,255,.75)" text-anchor="middle">3</text>
      <text x="102" y="30" font-family="ui-monospace, Consolas, monospace" font-size="12" fill="rgba(255,122,162,.75)" text-anchor="middle">4</text>
    </svg>`,
  'duel-snap': `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect x="14" y="12" width="132" height="76" rx="8" fill="rgba(8,16,26,.6)" stroke="rgba(120,200,255,.14)"/>
      <circle cx="46" cy="70" r="10" fill="none" stroke="#5ce1ff" stroke-width="2.4"/>
      <text x="46" y="74" font-family="ui-monospace, Consolas, monospace" font-size="9" fill="#5ce1ff" text-anchor="middle">A</text>
      <circle cx="116" cy="30" r="10" fill="none" stroke="#ff7aa2" stroke-width="2.4"/>
      <text x="116" y="34" font-family="ui-monospace, Consolas, monospace" font-size="9" fill="#ff7aa2" text-anchor="middle">B</text>
      <circle cx="76" cy="44" r="5" fill="#eaf6ff"/>
      <circle cx="76" cy="44" r="10" fill="rgba(190,240,255,.16)"/>
      <circle cx="104" cy="66" r="4" fill="#eaf6ff"/>
      <circle cx="104" cy="66" r="9" fill="rgba(190,240,255,.12)"/>
      <path d="M56 34L69 41" stroke="rgba(255,209,102,.5)" stroke-width="2" stroke-dasharray="3 4"/>
      <circle cx="86" cy="26" r="5" fill="rgba(255,226,150,.95)"/>
      <circle cx="86" cy="26" r="10" fill="rgba(255,209,102,.16)"/>
    </svg>`,
  'duel-2048': `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <rect x="16" y="24" width="56" height="52" rx="7" fill="rgba(8,16,26,.7)" stroke="rgba(92,225,255,.3)"/>
        <rect x="22" y="30" width="20" height="20" rx="4" fill="rgba(92,225,255,.28)" stroke="rgba(92,225,255,.45)"/>
        <rect x="46" y="30" width="20" height="20" rx="4" fill="rgba(92,225,255,.14)" stroke="rgba(92,225,255,.26)"/>
        <rect x="22" y="54" width="20" height="16" rx="4" fill="rgba(92,225,255,.1)" stroke="rgba(92,225,255,.2)"/>
        <rect x="46" y="54" width="20" height="16" rx="4" fill="rgba(92,225,255,.22)" stroke="rgba(92,225,255,.36)"/>
      </g>
      <g>
        <rect x="88" y="24" width="56" height="52" rx="7" fill="rgba(8,16,26,.7)" stroke="rgba(255,122,162,.3)"/>
        <rect x="94" y="30" width="20" height="20" rx="4" fill="rgba(255,122,162,.3)" stroke="rgba(255,122,162,.48)"/>
        <rect x="118" y="30" width="20" height="20" rx="4" fill="rgba(255,122,162,.14)" stroke="rgba(255,122,162,.26)"/>
        <rect x="94" y="54" width="20" height="16" rx="4" fill="rgba(255,122,162,.2)" stroke="rgba(255,122,162,.34)"/>
        <rect x="118" y="54" width="20" height="16" rx="4" fill="rgba(255,122,162,.1)" stroke="rgba(255,122,162,.2)"/>
      </g>
      <path d="M72 50H88" stroke="rgba(210,235,255,.25)" stroke-width="2" stroke-dasharray="3 4"/>
    </svg>`,
};

export function duoCard(game) {
  return `
    <a class="duo-card ${game.accent}" href="${game.href}">
      <div class="duo-card-top">
        <span class="duo-card-index">${game.index}</span>
        <span class="duo-card-en">${game.en}</span>
      </div>
      <div class="duo-card-art">${ART[game.id] || ''}</div>
      <h2>${game.name}</h2>
      <p class="duo-card-line">${game.line}</p>
      <p class="duo-card-desc">${game.desc}</p>
      <div class="duo-card-keys">${game.keys.map((k) => `<span>${k}</span>`).join('')}</div>
      <div class="duo-card-go">两个人进去 <b>→</b></div>
    </a>`;
}

export function renderDuo(root) {
  const names = duoNames();
  const stats = readDuoStats();
  const played = DUO_GAMES.filter((g) => stats.games[g.id] && (stats.games[g.id].a || stats.games[g.id].b)).length;

  root.innerHTML = `
    <div class="page-head room-head duo-hall-head">
      <div class="eyebrow">Duo · One Screen, Two Players</div>
      <h1>双人区</h1>
      <p>
        四款<b>一台电脑、一副键盘</b>就能玩的对抗游戏。A 在左边用 W A S D，B 在右边用方向键，
        屏幕上永远同时显示两边——没有"轮到你"，也没有暂停。输了不用等，按空格就再来一局。
      </p>
      <div class="room-meta">
        <span><b>4</b> 款对战</span>
        <span><b>${stats.matches}</b> 局已打</span>
        <span><b class="duo-meta-a">${stats.aWins}</b> : <b class="duo-meta-b">${stats.bWins}</b> 本机战绩</span>
        <span class="mono">NO ONLINE / SAME KEYBOARD</span>
      </div>
    </div>

    <div class="duo-setup card">
      <div class="duo-setup-copy">
        <h3>先给两个人起个名字</h3>
        <p>名字只存在这台电脑上，用来显示比分。换成谁上场，改一下就行。</p>
      </div>
      <form class="duo-name-form" id="duo-name-form">
        <label class="duo-name-field a">
          <span>A</span>
          <input id="duo-name-a" maxlength="10" value="${esc(names.a)}" aria-label="玩家 A 的名字">
        </label>
        <label class="duo-name-field b">
          <span>B</span>
          <input id="duo-name-b" maxlength="10" value="${esc(names.b)}" aria-label="玩家 B 的名字">
        </label>
        <button type="submit" class="duo-name-save">保存</button>
      </form>
    </div>

    <div class="duo-grid">${DUO_GAMES.map(duoCard).join('')}</div>

    <div class="card duo-record">
      <h3>这台电脑上的战绩</h3>
      <div class="duo-record-grid">
        <div class="duo-record-total">
          <b><span class="a">${stats.aWins}</span><i>:</i><span class="b">${stats.bWins}</span></b>
          <p>${esc(names.a)} 与 ${esc(names.b)} 一共打了 ${stats.matches} 局${stats.draws ? `，平了 ${stats.draws} 局` : ''}</p>
        </div>
        <div class="duo-record-list">
          ${DUO_GAMES.map((g) => {
            const s = stats.games[g.id] || { a: 0, b: 0 };
            return `<div><span>${g.name}</span><b><i class="a">${s.a || 0}</i> : <i class="b">${s.b || 0}</i></b></div>`;
          }).join('')}
        </div>
      </div>
      <p class="duo-record-note">${played === 0 ? '还没开过局。随便挑一张卡进去，两个人挤在屏幕前就能玩。' : '换人玩的时候记得先改名字，别把战绩算到上一个人头上。'}</p>
    </div>

    <div class="duo-notes">
      <div><b>键盘怎么分</b><p>A 用左手边的 W A S D，B 用右下角的方向键。两个人的手别越过键盘中线。</p></div>
      <div><b>手机 / 平板</b><p>乒乓和抢光点各按住自己那半边就能玩；贪吃蛇和 2048 需要键盘，手机上打不开。</p></div>
      <div><b>个人成绩去哪了</b><p>这里只记谁赢了几局。想跟全班比个人最好成绩，去 <a href="#board">班级榜</a>。</p></div>
    </div>
  `;

  root.querySelector('#duo-name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const a = root.querySelector('#duo-name-a').value;
    const b = root.querySelector('#duo-name-b').value;
    const next = setDuoNames(a, b);
    root.querySelector('#duo-name-a').value = next.a;
    root.querySelector('#duo-name-b').value = next.b;
    renderDuo(root);
  });
}
