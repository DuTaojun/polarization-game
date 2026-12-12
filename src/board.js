// 班级榜：一个班一个口令，谁都能交成绩，谁都能看排名。
//
// 后端用的是 WorkBuddy 云服务里的 class_scores 表（只允许"插入 + 读全部"，
// 没有改和删的权限）。没有账号系统：一个昵称 + 一个班级口令就能上榜，
// 同名同班同游戏的成绩按最高的一条算。
//
// 断网、CDN 没加载、后端拒绝写入，都不影响玩游戏——只是这一页会明说
// "暂时连不上"，并把成绩继续留在本机，等能连上再传。

import { cloud } from './cloud.js';
import { esc } from './esc.js';

const PROFILE_KEY = 'playlab.board.profile.v1';
const SENT_KEY = 'playlab.board.sent.v1';

// 上榜的游戏：全部是"分数越高越好"的个人最好成绩。
// 双人同屏的胜负记在本机（两个人一台机器，本来就不是个人成绩），不混进这里。
export const BOARD_GAMES = [
  { id: 'stack', name: '叠塔', zone: '街机厅', unit: '层' },
  { id: 'rain', name: '骤雨', zone: '街机厅', unit: '分' },
  { id: 'pulse', name: '脉冲', zone: '街机厅', unit: '分' },
  { id: 'snap', name: '猎光', zone: '街机厅', unit: '分' },
  { id: 'snake', name: '噬光', zone: '街机厅', unit: '分' },
  { id: 'merge', name: '合并', zone: '街机厅', unit: '分' },
  { id: 'mole', name: '打地鼠', zone: '轻松区', unit: '分' },
  { id: 'catch', name: '接水果', zone: '轻松区', unit: '分' },
  { id: 'hop', name: '跳一跳', zone: '轻松区', unit: '米' },
  { id: 'match3', name: '消消乐', zone: '轻松区', unit: '分' },
  { id: 'spot', name: '找不同', zone: '轻松区', unit: '分' },
  { id: 'clap', name: '拍手节奏', zone: '轻松区', unit: '分' },
];

const NAME = Object.fromEntries(BOARD_GAMES.map((g) => [g.id, g.name]));
const UNIT = Object.fromEntries(BOARD_GAMES.map((g) => [g.id, g.unit]));

export function normClass(raw) {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, '').slice(0, 16);
}

export function readBoardProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const classCode = normClass(raw.classCode);
    const player = String(raw.player || '').trim().slice(0, 16);
    if (!classCode || !player) return null;
    return { classCode, player, auto: raw.auto !== false };
  } catch {
    return null;
  }
}

export function saveBoardProfile(next) {
  const profile = {
    classCode: normClass(next.classCode),
    player: String(next.player || '').trim().slice(0, 16),
    auto: next.auto !== false,
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // 隐私模式：本页有效即可
  }
  return profile;
}

export function cloudReady() {
  return Boolean(cloud());
}

function friendly(error) {
  const code = error?.code;
  if (code === '42P01') return '榜单还没建好（缺数据表）';
  if (code === '42501') return '榜单拒绝了这次写入';
  if (code === '23505') return '这条成绩已经存在';
  const msg = error?.message || '';
  if (/Failed to fetch|NetworkError|Network request failed/i.test(msg)) return '连不上班级榜，检查一下网络';
  return msg ? '上传失败：' + msg.slice(0, 60) : '上传失败';
}

export async function submitScore(entry) {
  const c = cloud();
  if (!c) throw new Error('班级榜脚本没加载出来');
  const row = {
    class_code: normClass(entry.classCode),
    player: String(entry.player || '').trim().slice(0, 16),
    game: String(entry.game || '').slice(0, 32),
    score: Math.max(0, Math.min(10000000, Math.floor(Number(entry.score) || 0))),
  };
  if (entry.mode) row.mode = String(entry.mode).slice(0, 12);
  if (!row.class_code || !row.player || !row.game) throw new Error('上榜信息不完整');
  const { error } = await c.database.from('class_scores').insert(row);
  if (error) throw new Error(friendly(error));
}

// 一页取多少行。Supabase 单次上限就是 1000，取不满一页说明到头了。
const PAGE = 1000;
// 兜底：真到了两万行，说明这个口令被刷了，别让浏览器一直翻下去。
const MAX_ROWS = 20000;

// 翻页取全量，而不是"按分数取前 400 行"。
// 全能榜算的是"玩过几款 + 各款最好成绩之和"，如果先按单条分数截断再聚合，
// 低分项目（音阶琴十几音、叠塔几百层）的行会先被切掉，人数和总分都少算。
// 排序里补一个 created_at，并列分翻页时不会把某行翻重或翻漏。
export async function fetchScores(classCode, game, page = PAGE) {
  const c = cloud();
  if (!c) throw new Error('班级榜脚本没加载出来');
  const rows = [];
  for (let from = 0; from < MAX_ROWS; from += page) {
    let query = c.database
      .from('class_scores')
      .select('player, game, score, mode, created_at')
      .eq('class_code', normClass(classCode))
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .range(from, from + page - 1);
    if (game) query = query.eq('game', game);
    const { data, error } = await query;
    if (error) throw new Error(friendly(error));
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < page) break;
  }
  return rows;
}

// 本机纪录：街机厅和轻松区都写在 playlab.<id>.v1 的 best 字段里
export function readLocalBest(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playlab.${id}.v1`) || 'null');
    const n = Number(raw?.best);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function readSent() {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) || 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function markSent(classCode, player, id, score) {
  const all = readSent();
  const slot = `${classCode}|${player}`;
  all[slot] = { ...(all[slot] || {}), [id]: score };
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(all));
  } catch {
    // 写不进去最多重复上传一条，不影响
  }
}

function sentScore(classCode, player, id) {
  return Number(readSent()[`${classCode}|${player}`]?.[id]) || 0;
}

// 把本机所有"比上次传上去更高"的成绩传一遍。返回 { sent, failed, skipped }。
export async function syncLocalBests(profile, { force = false } = {}) {
  if (!profile?.classCode || !profile?.player) return { sent: 0, failed: 0, skipped: 0, empty: 0 };
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let empty = 0;
  for (const game of BOARD_GAMES) {
    const best = readLocalBest(game.id);
    if (best <= 0) { empty += 1; continue; }
    if (!force && best <= sentScore(profile.classCode, profile.player, game.id)) { skipped += 1; continue; }
    try {
      await submitScore({ ...profile, game: game.id, score: best });
      markSent(profile.classCode, profile.player, game.id, best);
      sent += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed, skipped, empty };
}

// 轻松区破纪录时顺手带一条上去（不阻塞游戏，失败也不提示）。
// kid-kit 的 saveKidBest 里调用；同分不重复传。
export function noteLocalBest(id, score, mode) {
  const profile = readBoardProfile();
  if (!profile?.auto) return;
  const value = Math.floor(Number(score) || 0);
  if (value <= 0) return;
  if (value <= sentScore(profile.classCode, profile.player, id)) return;
  submitScore({ ...profile, game: id, score: value, mode })
    .then(() => markSent(profile.classCode, profile.player, id, value))
    .catch(() => {});
}

/* ------------------------------- 页面 ------------------------------- */

const RANK_MARK = ['①', '②', '③'];

function timeAgo(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  return day < 30 ? `${day} 天前` : `${Math.floor(day / 30)} 个月前`;
}

// 同一班同一游戏里，每个昵称只留最高的一条
function collapse(rows) {
  const best = new Map();
  for (const row of rows) {
    const player = String(row.player || '').slice(0, 16);
    if (!player) continue;
    const score = Number(row.score) || 0;
    const prev = best.get(player);
    if (!prev) {
      best.set(player, { player, score, at: row.created_at, games: new Set([row.game]) });
    } else {
      prev.games.add(row.game);
      if (score > prev.score) {
        prev.score = score;
        prev.at = row.created_at;
      }
    }
  }
  return [...best.values()];
}

// 全能榜：一个人玩了几款、各款最好成绩之和。
// 导出是为了让 tests/board.test.mjs 直接拿假数据验"翻页取全"这件事——
// 先按单条分数截断再聚合，低分项目的行会被切掉，人数和总分都少算。
export function allRound(rows) {
  const map = new Map();
  for (const row of rows) {
    const player = String(row.player || '').slice(0, 16);
    if (!player) continue;
    const cur = map.get(player) || { player, games: new Map(), at: row.created_at };
    const prev = cur.games.get(row.game);
    const score = Number(row.score) || 0;
    // 0 分也算"玩过这一款"：只写 0 分的人，不该从"玩了几款"里消失
    if (prev === undefined || score > prev) cur.games.set(row.game, score);
    if (row.created_at && row.created_at > (cur.at || '')) cur.at = row.created_at;
    map.set(player, cur);
  }
  return [...map.values()]
    .map((p) => ({
      player: p.player,
      count: p.games.size,
      total: [...p.games.values()].reduce((a, b) => a + b, 0),
      at: p.at,
    }))
    .sort((a, b) => b.count - a.count || b.total - a.total);
}

export function renderBoard(root) {
  let profile = readBoardProfile();
  let tab = 'allround';
  let rows = [];
  let loading = false;
  let status = '';
  let statusTone = 'info';
  let reqToken = 0;

  root.innerHTML = `
    <div class="page-head board-head">
      <div class="eyebrow">Class Board · 一个班一张榜</div>
      <h1>班级榜</h1>
      <p>
        全班用同一个班级口令，谁都能交成绩、谁都能看排名。
        交的是<b>昵称 + 分数</b>，没有账号、不要手机号；同名同班只显示最高的一条。
      </p>
      <div class="room-meta" id="board-meta">
        <span><b id="board-count">—</b> 人上榜</span>
        <span><b id="board-items">—</b> 条成绩</span>
        <span class="mono">NO LOGIN / NO PASSWORD</span>
      </div>
    </div>

    <div class="board-setup" id="board-setup"></div>

    <div class="board-bar">
      <div class="board-tabs" id="board-tabs" role="tablist" aria-label="榜单"></div>
      <div class="play-actions">
        <button type="button" class="ghost" id="board-sync">上传本机成绩</button>
        <button type="button" class="ghost" id="board-refresh">刷新</button>
      </div>
    </div>

    <div class="board-panel" id="board-panel" aria-live="polite"></div>
    <p class="board-status" id="board-status"></p>

    <div class="play-notes">
      <div class="note-cell"><b>怎么用</b><p>老师在黑板上写一个口令（比如「五年3班」），全班填同一个。填一次就记住，之后破纪录会自动上传。</p></div>
      <div class="note-cell"><b>榜上有什么</b><p>只看个人最好成绩，分游戏排。双人同屏的胜负记在那台电脑上，不进这张榜——那本来就不是一个人的成绩。</p></div>
      <div class="note-cell"><b>关于隐私</b><p>只存昵称、班级口令、游戏和分数，没有账号、设备号或位置。昵称建议用化名，别写真实姓名。</p></div>
    </div>
  `;

  const setupEl = root.querySelector('#board-setup');
  const tabsEl = root.querySelector('#board-tabs');
  const panelEl = root.querySelector('#board-panel');
  const statusEl = root.querySelector('#board-status');
  const metaCount = root.querySelector('#board-count');
  const metaItems = root.querySelector('#board-items');

  const setStatus = (text, tone = 'info') => {
    status = text;
    statusTone = tone;
    statusEl.textContent = text;
    statusEl.className = `board-status ${tone}`;
  };

  function paintSetup() {
    if (!profile) {
      setupEl.innerHTML = `
        <form class="board-form" id="board-form" novalidate>
          <div class="board-form-field">
            <label for="board-class">班级口令</label>
            <input id="board-class" name="classCode" maxlength="16" autocomplete="off"
              placeholder="例如 五年3班" value="">
          </div>
          <div class="board-form-field">
            <label for="board-name">你的昵称</label>
            <input id="board-name" name="player" maxlength="16" autocomplete="off"
              placeholder="例如 小满" value="">
          </div>
          <button type="submit" class="board-join">上榜</button>
          <p class="board-hint">口令是全班约定的名字，不用注册；昵称只用来显示，随时能改。</p>
        </form>`;
      setupEl.querySelector('#board-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const next = saveBoardProfile({ classCode: fd.get('classCode'), player: fd.get('player') });
        if (!next.classCode || !next.player) {
          setStatus('班级口令和昵称都要填。', 'warn');
          return;
        }
        profile = next;
        paintSetup();
        setStatus('已上榜，正在把本机成绩传上去…');
        await runSync();
        await load();
      });
      return;
    }

    setupEl.innerHTML = `
      <div class="board-me">
        <span class="board-me-badge">${esc(profile.player.slice(0, 1))}</span>
        <div class="board-me-copy">
          <b>${esc(profile.player)}</b>
          <span class="board-me-class">${esc(profile.classCode)}</span>
        </div>
        <label class="board-auto">
          <input type="checkbox" id="board-auto" ${profile.auto ? 'checked' : ''}>
          <span>破纪录自动上传</span>
        </label>
        <button type="button" class="ghost" id="board-change">换班级 / 改名</button>
      </div>`;

    setupEl.querySelector('#board-auto').addEventListener('change', (e) => {
      profile = saveBoardProfile({ ...profile, auto: e.target.checked });
    });
    setupEl.querySelector('#board-change').addEventListener('click', () => {
      profile = null;
      rows = [];
      metaCount.textContent = '—';
      metaItems.textContent = '—';
      paintSetup();
      paintTabs();
      paintPanel();
      setStatus('');
    });
  }

  function paintTabs() {
    const list = [{ id: 'allround', name: '全能榜' }, ...BOARD_GAMES];
    tabsEl.innerHTML = list.map((g) => `
      <button type="button" role="tab" data-tab="${g.id}"
        aria-selected="${g.id === tab}" class="${g.id === tab ? 'on' : ''}">${g.name}</button>`).join('');
  }

  function paintPanel() {
    if (!profile) {
      panelEl.innerHTML = `<div class="board-empty"><b>先填班级口令</b><p>填完就能看到全班成绩，也能把自己的纪录交上去。</p></div>`;
      return;
    }
    if (loading) {
      panelEl.innerHTML = `<div class="board-empty"><b>正在取榜…</b><p>从云端把 ${esc(profile.classCode)} 的成绩拉下来。</p></div>`;
      return;
    }
    if (!rows.length) {
      panelEl.innerHTML = `<div class="board-empty"><b>这个班还没有人上榜</b>
        <p>你会是第一个。点上面的「上传本机成绩」，或者直接去玩一局再来。</p></div>`;
      return;
    }

    const isAll = tab === 'allround';
    const list = isAll ? allRound(rows) : collapse(rows.filter((r) => r.game === tab));
    if (!list.length) {
      panelEl.innerHTML = `<div class="board-empty"><b>这一项还没人交成绩</b><p>去玩一局，回来就有人了。</p></div>`;
      return;
    }
    const mine = list.findIndex((r) => r.player === profile.player);
    const unit = isAll ? '' : (UNIT[tab] || '分');

    const rowHTML = (item, i) => {
      const rank = i + 1;
      const me = item.player === profile.player;
      const scoreText = isAll
        ? `${item.count} 项`
        : `${item.score}${unit ? ` <i>${unit}</i>` : ''}`;
      const sub = isAll
        ? `合计 ${item.total} 分`
        : `${item.games.size > 1 ? '' : ''}${timeAgo(item.at)}`;
      return `
        <div class="board-row${me ? ' me' : ''}${rank <= 3 ? ' top' : ''}">
          <span class="board-rank">${RANK_MARK[rank - 1] || rank}</span>
          <span class="board-name">${esc(item.player)}${me ? '<em>你</em>' : ''}</span>
          <span class="board-score">${scoreText}</span>
          <span class="board-time">${sub}</span>
        </div>`;
    };

    const visible = list.slice(0, 20);
    panelEl.innerHTML = `
      <div class="board-list-head">
        <span>名次</span><span>昵称</span><span>${isAll ? '上榜项目' : (NAME[tab] || '')}</span><span>${isAll ? '合计' : '时间'}</span>
      </div>
      <div class="board-list">${visible.map(rowHTML).join('')}</div>
      ${mine >= 20 ? `<div class="board-mine">${rowHTML(list[mine], mine)}</div>` : ''}
      <p class="board-size">共 ${list.length} 人上榜${list.length > 20 ? '，这里只显示前 20 名' : ''}</p>
    `;
  }

  async function load() {
    if (!profile) return;
    const my = ++reqToken;
    loading = true;
    paintPanel();
    try {
      const data = await fetchScores(profile.classCode, tab === 'allround' ? null : tab);
      if (my !== reqToken) return;
      rows = data;
      const people = new Set(rows.map((r) => r.player));
      metaCount.textContent = people.size ? people.size : '0';
      metaItems.textContent = rows.length ? rows.length : '0';
      // 空榜时面板里已经说了"还没有人上榜"，这里不再重复一句
      setStatus('');
    } catch (error) {
      if (my !== reqToken) return;
      rows = [];
      metaCount.textContent = '—';
      metaItems.textContent = '—';
      setStatus(`${error.message}。成绩还在本机，等能连上再点「上传本机成绩」。`, 'warn');
    } finally {
      if (my === reqToken) {
        loading = false;
        paintPanel();
      }
    }
  }

  async function runSync({ force = false, quiet = false } = {}) {
    if (!profile) return;
    if (!quiet) setStatus('正在上传…');
    const result = await syncLocalBests(profile, { force });
    if (result.sent > 0) {
      setStatus(`已上传 ${result.sent} 项本机成绩${result.failed ? `，${result.failed} 项失败` : ''}。`, result.failed ? 'warn' : 'ok');
    } else if (result.failed > 0) {
      setStatus('连不上班级榜，成绩先留在本机。', 'warn');
    } else if (!quiet) {
      setStatus(result.empty >= BOARD_GAMES.length
        ? '这台设备还没有成绩，先去玩一局再来。'
        : '本机成绩都已经在榜上了。');
    }
    return result;
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn || btn.dataset.tab === tab) return;
    tab = btn.dataset.tab;
    paintTabs();
    load();
  });
  root.querySelector('#board-refresh').addEventListener('click', () => load());
  root.querySelector('#board-sync').addEventListener('click', async () => {
    await runSync({ force: true });
    await load();
  });

  paintSetup();
  paintTabs();
  if (profile) {
    load();
    // 打开页面时顺手把涨了的成绩补传一次；失败不打扰
    syncLocalBests(profile).then((r) => { if (r.sent > 0) load(); }).catch(() => {});
  } else {
    paintPanel();
  }
}
