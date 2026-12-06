// 双人区共用件：两位玩家的名字、本机对战战绩、页头、结算面板。
//
// 这一区的共同前提是"一台电脑、一副键盘、两个人挤在一起"：
//   A 用 W A S D，B 用方向键；屏幕上永远同时显示两边。
// 所以这里没有"轮到你"的提示，也没有暂停——两个人都在场，谁也不该被弹窗挡住。
//
// 胜负只记在本机（playlab.duo.v1）。两个人共用一台机器，本来就分不清"谁的成绩"，
// 个人最好成绩那条线归班级榜，这条线留在双人区。

import { esc } from './esc.js';

const NAMES_KEY = 'playlab.duo.names.v1';
const STATS_KEY = 'playlab.duo.v1';

export const DUO_COLORS = {
  a: '#5ce1ff',
  b: '#ff7aa2',
};

export function duoNames() {
  try {
    const raw = JSON.parse(localStorage.getItem(NAMES_KEY) || 'null');
    const a = String(raw?.a || '').trim().slice(0, 10) || '玩家 A';
    const b = String(raw?.b || '').trim().slice(0, 10) || '玩家 B';
    return { a, b };
  } catch {
    return { a: '玩家 A', b: '玩家 B' };
  }
}

export function setDuoNames(a, b) {
  const next = {
    a: String(a || '').trim().slice(0, 10) || '玩家 A',
    b: String(b || '').trim().slice(0, 10) || '玩家 B',
  };
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式：本次会话内有效
  }
  return next;
}

export function readDuoStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
    return {
      matches: Number(raw?.matches) || 0,
      aWins: Number(raw?.aWins) || 0,
      bWins: Number(raw?.bWins) || 0,
      draws: Number(raw?.draws) || 0,
      games: raw?.games && typeof raw.games === 'object' ? raw.games : {},
    };
  } catch {
    return { matches: 0, aWins: 0, bWins: 0, draws: 0, games: {} };
  }
}

// winner: 'a' | 'b' | 'draw'。games 里按游戏存 a/b 的胜场。
export function recordDuo(gameId, winner) {
  const stats = readDuoStats();
  stats.matches += 1;
  if (winner === 'a') stats.aWins += 1;
  else if (winner === 'b') stats.bWins += 1;
  else stats.draws += 1;
  const slot = stats.games[gameId] || { a: 0, b: 0, draw: 0 };
  if (winner === 'a' || winner === 'b') slot[winner] += 1;
  else slot.draw += 1;
  stats.games[gameId] = slot;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // 写不进去也不影响这一局
  }
  return stats;
}

export function duoHead({ index, name, en, desc, aKeys = 'W A S D', bKeys = '↑ ↓ ← →' }) {
  const names = duoNames();
  return `
    <div class="play-head duo-head">
      <div class="duo-head-copy">
        <div class="eyebrow">双人区 · ${index} · ${en}</div>
        <h1>${name}</h1>
        <p>${desc}</p>
        <span class="kid-skill">一台电脑 · 一副键盘 · 两个人</span>
      </div>
      <div class="duo-players">
        <div class="duo-player a">
          <b>A</b>
          <span>${esc(names.a)}</span>
          <small>${aKeys}</small>
        </div>
        <span class="duo-vs">VS</span>
        <div class="duo-player b">
          <b>B</b>
          <span>${esc(names.b)}</span>
          <small>${bKeys}</small>
        </div>
      </div>
    </div>`;
}

// 需要键盘的两款（双蛇 / 2048）在触屏上给一句实话：这台设备玩不了，
// 不如换乒乓或抢光点。桌面端用 CSS 藏起来，不占地方。
export function duoTouchNote() {
  return `
    <p class="duo-touch-note">
      <b>这款需要键盘。</b>手机上建议回双人区玩「对决乒乓」或「抢光点」，那两款各按半场就能玩。
    </p>`;
}

export function duoBar({ legend = '', extra = '' } = {}) {  const stats = readDuoStats();
  const names = duoNames();
  return `
    <div class="play-bar">
      <div class="kid-legend">${legend}</div>
      <div class="play-actions">
        <span class="duo-score-tally" title="本机累计战绩">
          <b class="a">${stats.aWins}</b><i>:</i><b class="b">${stats.bWins}</b>
          <small>${esc(names.a)} · ${esc(names.b)}</small>
        </span>
        ${extra}
        <button type="button" class="ghost" id="duo-reset">重开 <kbd>R</kbd></button>
      </div>
    </div>`;
}

// 结算面板：DOM 覆盖层，避免四个游戏各写一套画布文字，也方便手机点。
// onAgain 由游戏传入；点「再来」或按空格都会调它。
export function showDuelOver(stage, {
  winner = 'draw',
  nameA = '玩家 A',
  nameB = '玩家 B',
  scoreA = '',
  scoreB = '',
  labelA = 'A',
  labelB = 'B',
  note = '',
  onAgain = null,
} = {}) {
  if (!stage) return () => {};
  const prev = stage.querySelector('.duel-over');
  if (prev) prev.remove();

  const title = winner === 'a' ? `${esc(nameA)} 赢` : winner === 'b' ? `${esc(nameB)} 赢` : '这一局平了';
  const tone = winner === 'a' ? 'a' : winner === 'b' ? 'b' : 'draw';

  const el = document.createElement('div');
  el.className = `duel-over ${tone}`;
  el.innerHTML = `
    <div class="duel-over-panel">
      <div class="duel-over-tag">${winner === 'draw' ? 'DRAW' : 'WINNER'}</div>
      <h3>${title}</h3>
      <div class="duel-over-scores">
        <div class="a ${winner === 'a' ? 'win' : ''}"><span>${labelA}</span><b>${scoreA}</b><small>${esc(nameA)}</small></div>
        <i>:</i>
        <div class="b ${winner === 'b' ? 'win' : ''}"><span>${labelB}</span><b>${scoreB}</b><small>${esc(nameB)}</small></div>
      </div>
      ${note ? `<p class="duel-over-note">${esc(note)}</p>` : ''}
      <div class="duel-over-actions">
        <button type="button" class="duel-again">再来一局 <kbd>空格</kbd></button>
        <a class="ghost" href="#duo">回双人区</a>
      </div>
    </div>`;
  stage.appendChild(el);

  let done = false;
  const again = () => {
    if (done) return;
    done = true;
    cleanup();
    if (typeof onAgain === 'function') onAgain();
  };
  const onKey = (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      again();
    }
  };
  const cleanup = () => {
    window.removeEventListener('keydown', onKey);
    el.remove();
  };
  el.querySelector('.duel-again').addEventListener('click', again);
  window.addEventListener('keydown', onKey);

  // 入场动画
  requestAnimationFrame(() => el.classList.add('in'));
  return cleanup;
}
