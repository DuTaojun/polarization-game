// 双人区 + 班级榜实测：四款对战能开、能退、画面真的画出来了；
// 班级榜在没有云端授权（本地 127.0.0.1）时要优雅地说明连不上，而不是崩掉。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
  page.on('console', (m) => {
    const text = m.text();
    // 本地 origin 与云服务域名不一致，云端会拒绝；这是被测行为的一部分
    if (m.type() === 'error' && !/Failed to load resource|CORS|403|401/.test(text)) errors.push(text);
  });
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

  await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(500);

  const stat = (await page.locator('.hero-stats').textContent()).replace(/\s+/g, ' ');
  check('大厅统计变成 11 房间 / 29 玩法', stat.includes('29玩法') && stat.includes('11房间'), stat);
  check('大厅有四张双人卡', (await page.locator('.duo-sec .duo-card').count()) === 4);
  check('大厅有班级榜入口', (await page.locator('.board-entry[href="#board"]').count()) === 1);
  await page.screenshot({ path: path.join(SHOTS, 'v8-home.png'), fullPage: true });

  // 双人区门厅
  await page.goto(`${BASE}#duo`, { waitUntil: 'networkidle' });
  await sleep(400);
  check('双人区四张卡', (await page.locator('.duo-grid .duo-card').count()) === 4);
  check('双人区有名字输入', (await page.locator('#duo-name-a').inputValue()) === '玩家 A');

  await page.fill('#duo-name-a', '小满');
  await page.fill('#duo-name-b', '阿澈');
  await page.click('.duo-name-save');
  await sleep(300);
  check('改名后 A 位置显示新名字', (await page.locator('#duo-name-a').inputValue()) === '小满');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('playlab.duo.names.v1') || 'null'));
  check('名字写进本地存储', stored?.a === '小满' && stored?.b === '阿澈', JSON.stringify(stored));
  await page.screenshot({ path: path.join(SHOTS, 'v8-duo-hall.png'), fullPage: true });

  // 四款对战：能挂载、画面有像素、Esc 回双人区
  const DUELS = [
    ['duel-snake', '#duel-snake-canvas', '双蛇抢光'],
    ['duel-pong', '#duel-pong-canvas', '对决乒乓'],
    ['duel-snap', '#duel-snap-canvas', '抢光点'],
    ['duel-2048', '#duel-2048-canvas', '对推 2048'],
  ];

  for (const [route, canvasSel, name] of DUELS) {
    await page.goto(`${BASE}#${route}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(canvasSel);
    await sleep(2100); // 等开场动画自己退场
    const painted = await page.evaluate((sel) => {
      const c = document.querySelector(sel);
      if (!c) return 0;
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let count = 0;
      for (let i = 3; i < data.length; i += 4 * 97) if (data[i] > 0) count += 1;
      return count;
    }, canvasSel);
    check(`${name} 画布真的画了东西`, painted > 20, `采样不透明点 ${painted}`);
    check(`${name} 有回双人区按钮`, (await page.locator('.room-exit[href="#duo"]').count()) === 1);
    check(`${name} 顶部显示两位玩家`, (await page.locator('.duo-players .duo-player').count()) === 2);
    await page.screenshot({ path: path.join(SHOTS, `v8-${route}.png`) });

    await page.keyboard.press('Escape');
    await sleep(450);
    check(`${name} 按 Esc 回到双人区`, (await page.evaluate(() => location.hash)) === '#duo');
  }

  // 键盘真的能动挡板：乒乓的左挡板是青色，扫左侧一条竖带算它的中心
  await page.goto(`${BASE}#duel-pong`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#duel-pong-canvas');
  await sleep(2100);
  const paddleY = () => page.evaluate(() => {
    const c = document.querySelector('#duel-pong-canvas');
    const ctx = c.getContext('2d');
    const w = Math.round(c.width * 0.09);
    const data = ctx.getImageData(0, 0, w, c.height).data;
    let sum = 0;
    let count = 0;
    for (let y = 0; y < c.height; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * c.width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (b > 200 && g > 160 && r < 140) { sum += y; count += 1; }
      }
    }
    return count ? sum / count : -1;
  });
  const y0 = await paddleY();
  await page.keyboard.down('KeyW');
  await sleep(420);
  await page.keyboard.up('KeyW');
  await sleep(120);
  const y1 = await paddleY();
  check('按 W 会把 A 的挡板往上挪', y0 > 0 && y1 > 0 && y1 < y0 - 8, `${y0.toFixed(1)} → ${y1.toFixed(1)}`);

  // 班级榜：真实云端往返。先在本机造一条纪录，再从页面上传，最后换一个对手验证排序
  // 每轮换一个口令：固定口令会把上一轮的成绩留在榜上，断言就跟着飘
  const TEST_CLASS = `zt-${Date.now().toString(36)}`;
  await page.goto(`${BASE}#board`, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('playlab.mole.v1', JSON.stringify({ best: 321 }));
    localStorage.removeItem('playlab.board.profile.v1');
    localStorage.removeItem('playlab.board.sent.v1');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await sleep(400);
  check('班级榜先要求填口令', (await page.locator('#board-form').count()) === 1);
  await page.fill('#board-class', TEST_CLASS);
  await page.fill('#board-name', '小满');
  await page.click('.board-join');
  await sleep(2500);
  check('填完口令后进入已上榜状态', (await page.locator('.board-me').count()) === 1);

  // 换成打地鼠榜（本机刚造了 321 分）
  await page.click('.board-tabs button[data-tab="mole"]');
  await sleep(1200);
  await page.click('#board-sync');
  await sleep(2500);
  const mineText = await page.locator('#board-panel').textContent();
  check('本机成绩真的传上去了', mineText.includes('321') && mineText.includes('小满'), mineText.replace(/\s+/g, ' ').slice(0, 90));

  // 再从云端插一个更高的对手，刷新后应当排在第一
  const inserted = await page.evaluate(async (cls) => {
    const c = window.WorkBuddyCloud.createWorkBuddyCloud({
      endpoint: 'https://polarization-gate.app.workbuddy.host',
      publishableKey: 'wbpk_m30XdBHdjiinQ0LIbDffuF_r4NOd9pw7fnndm7jqjPSlJyGvAS5fcJh',
    });
    const ins = await c.database.from('class_scores').insert({ class_code: cls, player: '阿澈', game: 'mole', score: 999 });
    return ins.error ? String(ins.error.message) : 'ok';
  }, TEST_CLASS);
  check('云端能接受新成绩', inserted === 'ok', inserted);
  await page.click('#board-refresh');
  await sleep(1600);
  const rows = await page.locator('.board-row .board-name').allTextContents();
  check('刷新后按分数排序，对手在前', rows[0]?.includes('阿澈') && rows[1]?.includes('小满'), rows.join(' | '));
  const meRow = await page.locator('.board-row.me .board-score').textContent();
  check('自己的分显示在榜上', /321/.test(meRow || ''), meRow || '(空)');
  check('榜单面板没有空白', (await page.locator('#board-panel').textContent()).trim().length > 0);
  await page.screenshot({ path: path.join(SHOTS, 'v8-board.png'), fullPage: true });

  await page.click('.board-tabs button[data-tab="clap"]');
  await sleep(900);
  check('切换榜单标签不报错', (await page.locator('.board-tabs button.on').textContent()) === '拍手节奏');

  // 全能榜：只统计本班、同一个人只算一次
  await page.click('.board-tabs button[data-tab="allround"]');
  await sleep(900);
  const allText = (await page.locator('#board-panel').textContent()).replace(/\s+/g, ' ');
  check('全能榜统计上榜项目数', allText.includes('1 项'), allText.slice(0, 80));

  // 轻松区破纪录会自动上榜（kid-kit 的 saveKidBest 调 noteLocalBest）
  await page.evaluate(async () => {
    const mod = await import('/src/board.js');
    mod.noteLocalBest('mole', 1234, 'easy');
  });
  await sleep(2600);
  await page.click('.board-tabs button[data-tab="mole"]');
  await sleep(900);
  await page.click('#board-refresh');
  await sleep(1500);
  const afterKid = (await page.locator('#board-panel').textContent()).replace(/\s+/g, ' ');
  check('轻松区破纪录自动上传，同一个人只留最高', afterKid.includes('1234') && !afterKid.includes('321'), afterKid.slice(0, 100));

  // 移动端：两个新页面都不横向溢出
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  mobile.on('pageerror', (e) => errors.push(`MOBILE: ${e.message}`));
  await mobile.addInitScript(() => {
    localStorage.setItem('playlab.board.profile.v1', JSON.stringify({ classCode: '五年3班', player: '小满', auto: false }));
  });

  for (const route of ['duo', 'board', 'duel-snake']) {
    await mobile.goto(`${BASE}#${route}`, { waitUntil: 'networkidle' });
    await sleep(route === 'duel-snake' ? 2100 : 500);
    const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`移动端 #${route} 没有横向溢出`, overflow <= 1, `溢出 ${overflow}px`);
  }
  await mobile.goto(`${BASE}#board`, { waitUntil: 'networkidle' });
  await sleep(900);
  await mobile.screenshot({ path: path.join(SHOTS, 'v8-mobile-board.png'), fullPage: true });

  check('全程无脚本报错', errors.length === 0, errors.slice(0, 3).join(' ; '));
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n双人区与班级榜实测全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
