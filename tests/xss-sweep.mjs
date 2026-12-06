// 存储型 XSS 的广谱扫描。
//
// 前面的测试是"知道哪里有洞，专打那里"。这个相反：把本站读过的每一个
// localStorage 键都塞进带标签的值，然后逐页打开，看有没有哪一页真的把它
// 当标签解析。宁可多扫一遍，也不要靠"我记得改过了"。
//
// 判据只有两条：注入的脚本有没有执行、页面上有没有多出图片标签。
import { chromium } from 'playwright-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8000/index.html';
const X = '<img src=x onerror=window.__x=(window.__x||0)+1>';
const ROUTES = [
  'home', 'lab', 'arcade', 'kids', 'duo', 'board', 'account',
  'orbit', 'echo', 'stack', 'rain', 'pulse', 'snap', 'snake', 'merge',
  'mole', 'catch', 'hop', 'match3', 'memory', 'slide', 'piano', 'doodle',
  'spot', 'clap', 'duel-snake', 'duel-pong', 'duel-snap', 'duel-2048',
  'daily', 'report', 'training', 'paradox', 'detective', 'maze',
  'exam', 'rogue', 'camera', 'physics',
];

const RECORD_KEYS = ['stack', 'rain', 'pulse', 'snap', 'snake', 'merge',
  'mole', 'catch', 'hop', 'match3', 'spot', 'clap', 'piano', 'doodle',
  'memory', 'slide'];

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const hits = [];
let pass = 0;

for (const route of ROUTES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 110)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 110)); });

  await page.addInitScript((payload) => {
    const set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    set('playlab.kid.profile.v1', { name: payload, avatar: 'fox' });
    set('playlab.duo.names.v1', { a: payload, b: payload });
    set('playlab.board.profile.v1', { classCode: payload, player: payload, auto: false });
    set('playlab.account.v1', { code: payload, name: payload });
    set('playlab.account.synced.v1', { [payload]: { stack: payload } });
    set('playlab.board.sent.v1', { [payload]: { stack: payload } });
    for (const id of ['stack', 'rain', 'pulse', 'snap', 'snake', 'merge',
      'mole', 'catch', 'hop', 'match3', 'spot', 'clap', 'piano', 'doodle',
      'memory', 'slide']) {
      set(`playlab.${id}.v1`, { best: payload, bestLen: payload, count: payload, bestMoves: payload, bestMovesEasy: payload, bestMovesHard: payload, evil: payload });
    }
    set('polarization.progress.v1', {
      v: 1,
      cleared: { training: [payload], paradox: [payload], detective: [payload], maze: [payload] },
      exam: { best: payload, grade: payload, plays: payload },
      rogue: { best: payload, grade: payload, runs: payload, bestHits: payload, daily: { [payload]: payload } },
      camera: { shots: { [payload]: payload }, taken: payload },
    });
    set('playlab.music.v1', { on: false, track: payload, vol: 0.5, auto: false });
    set('playlab.kid.daily.v1', { days: [payload] });
    set('playlab.kid.time.v1', { day: payload, seconds: payload });
    set('playlab.kid.stickers.v1', { owned: [payload], seen: payload });
    set('playlab.duo.v1', { [payload]: payload });
  }, X);

  await page.goto(`${BASE}#${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const state = await page.evaluate((payload) => {
    const injected = window.__x || 0;
    // 只看"值来自存储"的位置：正常站点没有远程图片
    const imgs = [...document.images].filter((im) => (im.getAttribute('src') || '') === 'x');
    return {
      injected,
      evilImgs: imgs.length,
      // 顺便看看有没有把 payload 原样当文本显示（那是正确行为，只做记录）
      shown: document.body.innerText.includes(payload.slice(0, 6)),
    };
  }, X);

  if (state.injected || state.evilImgs || errs.length) {
    hits.push({ route, injected: state.injected, imgs: state.evilImgs, errs: [...new Set(errs)].slice(0, 2) });
  } else {
    pass += 1;
  }
  await page.close();
}

for (const h of hits) {
  console.log(`失败 | ${h.route.padEnd(12)} 执行 ${h.injected} · 图片 ${h.imgs} · 报错 ${h.errs.join(' | ') || '无'}`);
}
console.log(`\n${hits.length === 0 ? '全部干净' : '有可疑页'}：${pass} / ${ROUTES.length} 页没有被解析成标签`);
await browser.close();
process.exit(hits.length ? 1 : 0);
