// 存档码：一个六位码就是账号。
//
// 为什么不走邮箱/微信：这个站的主力是学生，注册这一步越短越好——码不用记密码、
// 不用收验证码，换台电脑把码输进去就认回来了。代价是"码等于密码"，
// 谁看见谁就能用，所以页面上反复提醒别往群里公开发，页面上也留了换码的余地。
//
// 云端两张表：
//   players(code, name)            —— 码和昵称
//   player_saves(code, game, score, extra) —— 每个游戏一行，只增不改
// 只增不改意味着"删不掉的旧纪录"，所以合并靠取优（分数取大、步数取小），
// 客户端不需要 UPDATE 权限，云端也不给。

import { cloud, reason } from './cloud.js';
import { esc } from './esc.js';
import { readState as readLab } from './progress.js';

const KEY = 'playlab.account.v1';
const SYNC_KEY = 'playlab.account.synced.v1';
const LAB_KEY = 'polarization.progress.v1';
const LOOK = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 去掉 0O1I：念出来不会听混

// 要跟着账号走的十六项纪录。dir 决定"哪个更好"——翻牌和滑块比的是步数，越少越好。
export const SAVE_GAMES = [
  { id: 'stack', name: '叠塔', unit: '层', dir: 'max', field: 'best' },
  { id: 'rain', name: '骤雨', unit: '分', dir: 'max', field: 'best' },
  { id: 'pulse', name: '脉冲', unit: '分', dir: 'max', field: 'best' },
  { id: 'snap', name: '猎光', unit: '分', dir: 'max', field: 'best' },
  { id: 'snake', name: '噬光', unit: '分', dir: 'max', field: 'best' },
  { id: 'merge', name: '合并', unit: '分', dir: 'max', field: 'best' },
  { id: 'mole', name: '打地鼠', unit: '分', dir: 'max', field: 'best' },
  { id: 'catch', name: '接水果', unit: '分', dir: 'max', field: 'best' },
  { id: 'hop', name: '跳一跳', unit: '米', dir: 'max', field: 'best' },
  { id: 'match3', name: '消消乐', unit: '分', dir: 'max', field: 'best' },
  { id: 'spot', name: '找不同', unit: '分', dir: 'max', field: 'best' },
  { id: 'clap', name: '拍手节奏', unit: '分', dir: 'max', field: 'best' },
  { id: 'piano', name: '音阶琴', unit: '音', dir: 'max', field: 'bestLen' },
  { id: 'doodle', name: '涂鸦', unit: '张', dir: 'max', field: 'count' },
  { id: 'memory', name: '翻牌配对', unit: '步', dir: 'min', field: 'bestMoves' },
  { id: 'slide', name: '数字华容道', unit: '步', dir: 'min', field: 'bestMoves' },
];

const LAB_ROW = { game: 'lab', name: '偏振实验室', unit: '关' };

/* ------------------------------ 本机状态 ------------------------------ */

export function readAccount() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const code = String(raw.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = String(raw.name || '').trim().slice(0, 12);
    return code.length === 6 ? { code, name, at: raw.at || '' } : null;
  } catch {
    return null;
  }
}

function saveAccount(code, name, at = new Date().toISOString()) {
  const acct = { code, name, at };
  try {
    localStorage.setItem(KEY, JSON.stringify(acct));
  } catch {
    // 隐私模式：这次会话有效即可
  }
  return acct;
}

function readRecord(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playlab.${id}.v1`) || 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeRecord(id, record) {
  try {
    localStorage.setItem(`playlab.${id}.v1`, JSON.stringify(record));
  } catch {
    // 写不进去不影响游戏
  }
}

// 翻牌和滑块把成绩拆在 bestMovesEasy/Hard/Daily 三个字段里，取最小的那个当"最好"
function scoreOf(game, record) {
  if (game.dir === 'min') {
    const vals = Object.entries(record || {})
      .filter(([k, v]) => k.startsWith('bestMoves') && Number(v) > 0)
      .map(([, v]) => Math.floor(Number(v)));
    return vals.length ? Math.min(...vals) : 0;
  }
  const n = Math.floor(Number(record?.[game.field]) || 0);
  return n > 0 ? n : 0;
}

// 指纹按码分开存：同一台电脑换另一个码认领时，不能因为"这局我已经传过"
// 就跳过上传——那是另一个账号，云端一行都还没有。
function readSyncedAll() {
  try {
    const raw = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function readSynced(code = readAccount()?.code) {
  if (!code) return {};
  const slot = readSyncedAll()[code];
  return slot && typeof slot === 'object' ? slot : {};
}

function writeSynced(code, map) {
  if (!code) return;
  const all = readSyncedAll();
  all[code] = map;
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(all));
  } catch {
    // 写不进去最多重传一次
  }
}

// 稳定的指纹：对象键顺序变了也不该被当成"新纪录"
function stable(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
}

/* ------------------------------ 云端编码 ------------------------------ */

export function newCode() {
  const buf = new Uint32Array(6);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(buf);
  else for (let i = 0; i < 6; i += 1) buf[i] = Math.floor(Math.random() * 0xffffffff);
  // 2^32 正好是 32 的整数倍，取模没有偏差
  return Array.from(buf, (n) => LOOK[n % LOOK.length]).join('');
}

export function normCode(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.slice(0, 6);
}

/* ------------------------------ 云端编码 ------------------------------ */

function client() {
  const c = cloud();
  if (!c) throw new Error('云端的脚本没加载出来，检查网络后刷新一次');
  return c;
}

/* ------------------------------ 领码 / 认领 ------------------------------ */

export async function claim(rawName) {
  const name = String(rawName || '').trim().slice(0, 12);
  if (!name) throw new Error('先给这个存档起个昵称');
  const c = client();
  for (let i = 0; i < 5; i += 1) {
    const code = newCode();
    const { error } = await c.database.from('players').insert({ code, name });
    if (!error) {
      saveAccount(code, name);
      // 领码本身已经成功，上传旧纪录失败不该把它变成一个错误
      const pushed = await pushAll().catch(() => ({ sent: 0, failed: true }));
      return { code, name, pushed };
    }
    if (error.code !== '23505') throw new Error(reason(error));
  }
  throw new Error('连着撞了几次号，再试一次就好');
}

export async function adopt(rawCode) {
  const code = normCode(rawCode);
  if (code.length !== 6) throw new Error('存档码是六位，只含数字和大写字母');
  const c = client();
  const { data, error } = await c.database.from('players').select('code, name').eq('code', code).limit(1);
  if (error) throw new Error(reason(error));
  if (!Array.isArray(data) || data.length === 0) throw new Error('没有这个存档码，检查一下有没有输错');
  const name = String(data[0].name || '');
  saveAccount(code, name);
  // 认领成功之后的两步都可能因为网络失败，分开兜住，避免"账号认了但页面报错"
  const pulled = await pullAll(code).catch(() => ({ restored: 0, failed: true }));
  const pushed = await pushAll().catch(() => ({ sent: 0, failed: true }));
  return { code, name, pulled, pushed };
}

export function signOut() {
  try {
    localStorage.removeItem(KEY);
    // 同步指纹留着：同一个码再认领回来时，已经传过的那些不必重传。
    // 指纹是按码分开存的，换个码互不影响。
  } catch {
    // 清不掉也不影响
  }
}

/* ------------------------------ 上传 / 拉回 ------------------------------ */

async function insertRow(row) {
  const c = client();
  const { error } = await c.database.from('player_saves').insert(row);
  if (error) throw new Error(reason(error));
}

// 把"这台设备上还没传过"的纪录传上去。
// 判断依据是内容指纹：同一个分数被 A 设备传过，B 设备再传就会多一行，
// 所以只传内容真的变了的那几条。
export async function pushAll() {
  const acct = readAccount();
  if (!acct) return { sent: 0 };
  const synced = readSynced(acct.code);
  const next = { ...synced };
  let sent = 0;

  for (const game of SAVE_GAMES) {
    const record = readRecord(game.id);
    const fp = stable(record);
    if (fp === '{}') continue;
    if (synced[game.id] === fp) continue;
    await insertRow({ code: acct.code, game: game.id, score: scoreOf(game, record), extra: record });
    next[game.id] = fp;
    sent += 1;
  }

  const lab = readLab();
  const labFp = stable(lab);
  if (synced.lab !== labFp && labFp !== stable(emptyLab())) {
    const cleared = ['training', 'paradox', 'detective', 'maze']
      .reduce((n, mode) => n + (lab.cleared?.[mode]?.length || 0), 0);
    await insertRow({ code: acct.code, game: LAB_ROW.game, score: cleared, extra: lab });
    next.lab = labFp;
    sent += 1;
  }

  writeSynced(acct.code, next);
  return { sent };
}

// 本机这条比云端好多少算"还没传上去"？这里必须看方向：
// 翻牌和滑块比的是步数，越少越好。早先这里一律用 ">"，于是本机 32 步
// 对云端 40 步会被判成"不比云端好"，直接标成已同步——那台设备从此再也
// 不会把它传上去，换台机器看还以为自己没进步。
export function isBetter(game, mine, cloudScore) {
  const a = Math.floor(Number(mine) || 0);
  const b = Math.floor(Number(cloudScore) || 0);
  if (a <= 0) return false;      // 本机没成绩，谈不上更好
  if (b <= 0) return true;       // 云端还没有这一局
  return game.dir === 'min' ? a < b : a > b;
}

function emptyLab() {
  return { v: 1, cleared: { training: [], paradox: [], detective: [], maze: [] }, exam: {}, rogue: {}, camera: {} };
}

function mergeNumber(a, b, dir) {
  const x = Number(a);
  const y = Number(b);
  const okX = Number.isFinite(x) && x > 0;
  const okY = Number.isFinite(y) && y > 0;
  if (!okX && !okY) return Number.isFinite(x) ? x : (Number.isFinite(y) ? y : 0);
  if (!okX) return y;
  if (!okY) return x;
  return dir === 'min' ? Math.min(x, y) : Math.max(x, y);
}

// 云端那一行谁都能写：插入只校验"存在这个码"，不校验内容。
// 所以合并时不能把云端的键整片抄进本机——那等于让陌生人的字符串
// 住进 localStorage，再由某个页面渲染出来。只收这个游戏认识的数字字段。
function mergeRecord(game, mine, theirs) {
  const out = { ...(mine || {}) };
  if (!theirs || typeof theirs !== 'object') return out;
  const keys = new Set([game.field]);
  for (const key of Object.keys(theirs)) {
    if (/^bestMoves[A-Za-z]*$/.test(key)) keys.add(key);
  }
  for (const key of keys) {
    const b = theirs[key];
    if (typeof b !== 'number' || !Number.isFinite(b)) continue;
    out[key] = mergeNumber(mine?.[key], b, game.dir);
  }
  return out;
}

// 等级只有这几个字母，别的都不认
const GRADE_OK = /^[SABCD]$/;
const cleanGrade = (value) => (typeof value === 'string' && GRADE_OK.test(value) ? value : null);
// 关卡编号是整数；拍照成绩是 0–100 的数字，键名是场景 id
const cleanCleared = (list) => (Array.isArray(list) ? list : [])
  .filter((x) => Number.isInteger(x) && x >= 0);
const cleanShots = (shots) => {
  const out = {};
  if (!shots || typeof shots !== 'object') return out;
  for (const [key, value] of Object.entries(shots)) {
    if (!/^[a-z0-9_-]{1,32}$/i.test(key)) continue;
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0 && n <= 100) out[key] = Math.round(n);
  }
  return out;
};

function mergeLab(mine, theirs) {
  if (!theirs || typeof theirs !== 'object') return mine;
  const out = JSON.parse(JSON.stringify(mine));
  for (const mode of ['training', 'paradox', 'detective', 'maze']) {
    const a = cleanCleared(mine.cleared?.[mode]);
    const b = cleanCleared(theirs.cleared?.[mode]);
    out.cleared[mode] = [...new Set([...a, ...b])].sort((x, y) => x - y);
  }
  const examBest = mergeNumber(mine.exam?.best, theirs.exam?.best, 'max');
  out.exam = {
    best: examBest,
    grade: examBest === Number(mine.exam?.best) ? mine.exam?.grade : (cleanGrade(theirs.exam?.grade) || mine.exam?.grade),
    plays: Math.max(Number(mine.exam?.plays) || 0, Number(theirs.exam?.plays) || 0),
  };
  const rogueBest = mergeNumber(mine.rogue?.best, theirs.rogue?.best, 'max');
  const daily = {};
  for (const [day, score] of Object.entries({ ...(theirs.rogue?.daily || {}), ...(mine.rogue?.daily || {}) })) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    daily[day] = Math.max(Number(theirs.rogue?.daily?.[day]) || 0, Number(score) || 0);
  }
  out.rogue = {
    best: rogueBest,
    grade: rogueBest === Number(mine.rogue?.best) ? mine.rogue?.grade : (cleanGrade(theirs.rogue?.grade) || mine.rogue?.grade),
    runs: Math.max(Number(mine.rogue?.runs) || 0, Number(theirs.rogue?.runs) || 0),
    bestHits: Math.max(Number(mine.rogue?.bestHits) || 0, Number(theirs.rogue?.bestHits) || 0),
    daily,
  };
  out.camera = {
    shots: { ...cleanShots(theirs.camera?.shots), ...cleanShots(mine.camera?.shots) },
    taken: Math.max(Number(mine.camera?.taken) || 0, Number(theirs.camera?.taken) || 0),
  };
  return out;
}

// 从云端把这条码的纪录全拉下来，和本机比，只升不降
export async function pullAll(code) {
  const c = client();
  const { data, error } = await c.database
    .from('player_saves')
    .select('game, score, extra, created_at')
    .eq('code', code)
    .order('created_at', { ascending: false })
    .limit(400);
  if (error) throw new Error(reason(error));
  const rows = Array.isArray(data) ? data : [];

  // 同一个游戏可能有多行（只增不改），按"哪个更好"挑一行
  const best = new Map();
  for (const row of rows) {
    const game = SAVE_GAMES.find((g) => g.id === row.game);
    if (!game) continue;
    const prev = best.get(row.game);
    if (!prev) { best.set(row.game, row); continue; }
    const win = mergeNumber(row.score, prev.score, game.dir) === Number(row.score);
    if (win) best.set(row.game, row);
  }

  let restored = 0;
  // 拉回来的东西标成"已同步"，否则会被当成新纪录再传一遍；但本机比云端更好的
  // 那几条不能标——它们是还没传上去的，得留给下面的 pushAll 补。
  const next = { ...readSynced(code) };

  for (const game of SAVE_GAMES) {
    const row = best.get(game.id);
    if (!row?.extra) continue;
    const mine = readRecord(game.id);
    const merged = mergeRecord(game, mine, row.extra);
    if (stable(merged) !== stable(mine)) {
      writeRecord(game.id, merged);
      restored += 1;
    }
    if (isBetter(game, scoreOf(game, mine), Number(row.score) || 0)) delete next[game.id];
    else next[game.id] = stable(merged);
  }

  const labRow = rows.find((r) => r.game === LAB_ROW.game);
  if (labRow?.extra) {
    const mine = readLab();
    const merged = mergeLab(mine, labRow.extra);
    if (stable(merged) !== stable(mine)) {
      try {
        localStorage.setItem(LAB_KEY, JSON.stringify(merged));
      } catch {
        // 同上
      }
      restored += 1;
    }
    const mineCleared = ['training', 'paradox', 'detective', 'maze']
      .reduce((n, mode) => n + (mine.cleared?.[mode]?.length || 0), 0);
    if (mineCleared > (Number(labRow.score) || 0)) delete next.lab;
    else next.lab = stable(merged);
  }

  writeSynced(code, next);

  return { restored, rows: rows.length };
}

/* ------------------------------ 自动同步 ------------------------------ */

let lastTry = 0;
let running = null;

// 每 25 秒最多一次，切页面 / 切回标签页时顺手调。失败静默，不打断玩。
export function tick() {
  if (!readAccount()) return;
  if (running) return;
  if (Date.now() - lastTry < 25000) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  lastTry = Date.now();
  running = pushAll().catch(() => {}).finally(() => { running = null; });
}

export function savedCount() {
  return SAVE_GAMES.filter((g) => scoreOf(g, readRecord(g.id)) > 0).length;
}

/* ------------------------------- 页面 ------------------------------- */

function rowsHTML() {
  const acct = readAccount();
  return SAVE_GAMES.map((g) => {
    const record = readRecord(g.id);
    const score = scoreOf(g, record);
    const synced = Boolean(readSynced()[g.id]);
    return `<li class="${score > 0 ? 'has' : ''}">
      <span class="acct-game">${g.name}</span>
      <b>${score > 0 ? `${score} <em>${g.unit}</em>` : '—'}</b>
      <i>${score > 0 ? (synced ? '已存档' : '待同步') : '还没成绩'}</i>
    </li>`;
  }).join('') + (acct ? `<li class="lab">
      <span class="acct-game">偏振实验室</span>
      <b>${['training', 'paradox', 'detective', 'maze'].reduce((n, m) => n + (readLab().cleared?.[m]?.length || 0), 0)} <em>关</em></b>
      <i>${readSynced().lab ? '已存档' : '待同步'}</i>
    </li>` : '');
}

export function renderAccount(root) {
  const acct = readAccount();
  const nameGuess = (() => {
    try {
      const kid = JSON.parse(localStorage.getItem('playlab.kid.profile.v1') || 'null');
      if (kid?.name) return String(kid.name).slice(0, 12);
      const board = JSON.parse(localStorage.getItem('playlab.board.profile.v1') || 'null');
      if (board?.player) return String(board.player).slice(0, 12);
    } catch {
      // 没有就用空
    }
    return '';
  })();

  root.innerHTML = `
    <div class="hero lab-hero acct-hero">
      <div class="eyebrow">Save Code · 换个设备也认得你</div>
      <h1>一个六位码，<br>把成绩带走。</h1>
      <p>
        成绩默认只存在这台电脑的浏览器里，清缓存、换机房、换手机就没了。
        领一个存档码之后，十六项分数纪录和实验室的进度会存在云端，
        <b>在别的设备上把码输进去，全都回来</b>。
      </p>
    </div>

    ${acct ? `
    <div class="card acct-card">
      <div class="acct-head">
        <span class="acct-tag">我的存档码</span>
        <b id="acct-code">${esc(acct.code.slice(0, 3))}-${esc(acct.code.slice(3))}</b>
        <button type="button" class="acct-btn ghost" id="acct-copy">复制</button>
      </div>
      <p class="acct-sub">昵称 <b>${esc(acct.name) || '未填'}</b> · 已存 ${savedCount()} 项纪录 · 换设备打开本站，输这个码就能认回来。</p>
      <div class="acct-actions">
        <button type="button" class="acct-btn" id="acct-sync">立即同步</button>
        <button type="button" class="acct-btn ghost" id="acct-signout">在本机退出</button>
      </div>
      <p class="acct-status" id="acct-status" hidden></p>
      <p class="acct-warn">码就是你唯一的钥匙：别发到群里、别截进图里。丢了只能重新领一个，旧纪录会留在云端但找不回来。</p>
    </div>
    <div class="card acct-list-card">
      <h3>我的纪录</h3>
      <ul class="acct-list" id="acct-list">${rowsHTML()}</ul>
    </div>
    ` : `
    <div class="acct-grid">
      <div class="card acct-card">
        <span class="acct-tag">第一次用</span>
        <h3>领一个存档码</h3>
        <p class="acct-sub">码是随机生成的，和你的昵称一起存到云端。不用手机号，不用邮箱，不用密码。</p>
        <label class="acct-field">
          <span>给自己起个昵称</span>
          <input type="text" id="acct-name" maxlength="12" placeholder="例如 小满" value="${esc(nameGuess)}">
        </label>
        <button type="button" class="acct-btn wide" id="acct-claim">生成我的存档码</button>
        <p class="acct-status" id="acct-status" hidden></p>
      </div>
      <div class="card acct-card alt">
        <span class="acct-tag">换设备 / 换回来</span>
        <h3>我已有存档码</h3>
        <p class="acct-sub">把这台设备上的成绩和云端合并，同一个游戏取更好的那一个，不会把好成绩覆盖掉。</p>
        <label class="acct-field">
          <span>输入六位码</span>
          <input type="text" id="acct-code-input" maxlength="7" inputmode="latin" autocapitalize="characters" spellcheck="false" placeholder="例如 K7M-2Q9">
        </label>
        <button type="button" class="acct-btn wide" id="acct-adopt">认领我的存档</button>
        <p class="acct-status" id="acct-status2" hidden></p>
      </div>
    </div>
    `}

    <div class="card manifesto acct-notes">
      <h3>关于这个码的几件事</h3>
      <div class="manifesto-rows">
        <div><b>它不联网也能玩</b><p>连不上云端时，成绩照常记在本机，页面会写"待同步"，下次联网自动补传。</p></div>
        <div><b>它不碰班级榜</b><p>存档码管"我是谁"，班级口令管"在哪个班"，两件事分开，换班不影响个人纪录。</p></div>
        <div><b>它只存成绩</b><p>昵称、分数、通关进度。没有手机号、没有邮箱、没有位置，也没有任何设备信息。</p></div>
      </div>
    </div>
  `;

  const status = (el, text, tone = '') => {
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    el.dataset.tone = tone;
  };

  if (acct) {
    const el = root.querySelector('#acct-status');
    root.querySelector('#acct-copy')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(acct.code);
        button.textContent = '已复制';
        setTimeout(() => { button.textContent = '复制'; }, 1600);
      } catch {
        status(el, `复制失败，手动记一下：${acct.code}`, 'warn');
      }
    });
    root.querySelector('#acct-sync')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      status(el, '正在同步…');
      try {
        const { sent } = await pushAll();
        status(el, sent ? `传上去 ${sent} 项，云端已经是最新的` : '本机没有可传的纪录', 'ok');
        root.querySelector('#acct-list').innerHTML = rowsHTML();
      } catch (error) {
        status(el, `没传成功：${error.message}`, 'warn');
      } finally {
        button.disabled = false;
      }
    });
    root.querySelector('#acct-signout')?.addEventListener('click', () => {
      signOut();
      renderAccount(root);
    });
    tick();
  } else {
    const el = root.querySelector('#acct-status');
    root.querySelector('#acct-claim')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const name = root.querySelector('#acct-name')?.value || '';
      button.disabled = true;
      status(el, '正在生成…');
      try {
        const { code } = await claim(name);
        renderAccount(root);
        const fresh = root.querySelector('#acct-status');
        status(fresh, `好了，你的码是 ${code}。记下来，换设备靠它。`, 'ok');
      } catch (error) {
        status(el, error.message, 'warn');
        button.disabled = false;
      }
    });

    const el2 = root.querySelector('#acct-status2');
    const input = root.querySelector('#acct-code-input');
    input?.addEventListener('input', () => {
      input.value = normCode(input.value);
    });
    root.querySelector('#acct-adopt')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      status(el2, '正在找回…');
      try {
        const { pulled, pushed } = await adopt(input?.value || '');
        status(el2, `找回来了：恢复 ${pulled.restored} 项，本机补传 ${pushed.sent} 项`, 'ok');
        renderAccount(root);
        const fresh = root.querySelector('#acct-status');
        status(fresh, `已认领，换设备也能接着玩`, 'ok');
      } catch (error) {
        status(el2, error.message, 'warn');
        button.disabled = false;
      }
    });
  }

  return () => {};
}

// 切回标签页时补一次，避免"玩完直接关页面"漏掉最后一局
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') tick();
  });
}
