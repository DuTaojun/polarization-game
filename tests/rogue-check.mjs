// 「期末周」真实浏览器实测：开局、命中一题、抽卡、构筑上墙、每日种子复现、移动端布局。
// 用画布指针拖拽真的转手柄，走的是玩家同一条路径。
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

// 在画布上把第二片转到指定角度：按下即设角，不需要真的拖
async function setAngle(page, angleDeg) {
  const box = await page.locator('#r-canvas').boundingBox();
  const scaleX = box.width / 900;
  const scaleY = box.height / 340;
  const rad = (angleDeg * Math.PI) / 180;
  const x = box.x + (560 + Math.cos(rad) * 78) * scaleX;
  const y = box.y + (170 - Math.sin(rad) * 78) * scaleY;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

async function solveCurrent(page) {
  const peek = await page.evaluate(() => window.__rogue?.peek());
  if (!peek) return null;
  return peek.solutions;
}

try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1200 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

  await page.goto(`${BASE}#rogue`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#r-start');
  await sleep(400);

  check('菜单有开始与每日挑战两个入口',
    (await page.locator('#r-start').count()) === 1 && (await page.locator('#r-daily').count()) === 1);
  await page.screenshot({ path: path.join(SHOTS, 'rogue-menu.png'), fullPage: true });

  await page.click('#r-start');
  await page.waitForSelector('#r-canvas');
  await sleep(600);
  check('开局进入第一题', (await page.locator('#r-no').textContent()) === '1');
  check('精力初始为 100', (await page.locator('#r-hpnum').textContent()) === '100');
  check('画布暴露了本局第一片方向',
    Number(await page.locator('#r-canvas').getAttribute('data-first-angle')) >= 0);

  await page.screenshot({ path: path.join(SHOTS, 'rogue-play.png') });

  // 转到解析解，等保持时间走完
  const solutions = await solveCurrent(page);
  check('测试入口给出了两个解', Array.isArray(solutions) && solutions.length === 2);
  await setAngle(page, solutions[0]);
  // 保持时间 380ms：先截一张"进绿框"的画面，确认末段光束变绿、进度环出现
  await sleep(220);
  await page.screenshot({ path: path.join(SHOTS, 'rogue-hold.png') });
  const holding = await page.locator('#r-status').textContent();
  check('进区间时状态提示保持中', holding.includes('保持住'), holding.trim());
  await sleep(700);

  const draftVisible = await page.locator('#r-draft').isVisible();
  check('命中后弹出三选一', draftVisible, `status=${await page.evaluate(() => window.__rogue.peek().status)}`);
  const cards = await page.locator('.draft-card').count();
  check('抽卡面板正好三张', cards === 3, String(cards));
  await page.screenshot({ path: path.join(SHOTS, 'rogue-draft.png') });

  const firstName = await page.locator('.draft-card strong').first().textContent();
  await page.locator('.draft-card').first().click();
  await sleep(500);
  check('选卡后进入第二题', (await page.locator('#r-no').textContent()) === '2');
  const build = await page.locator('#r-build').textContent();
  check('构筑栏出现刚选的卡', build.includes(firstName), build.trim());
  check('抽卡面板已关闭', !(await page.locator('#r-draft').isVisible()));

  // 每日挑战：同一天两次开局，第一片方向必须一致
  await page.keyboard.press('r');
  await sleep(200);
  await page.click('#r-daily');
  await page.waitForSelector('#r-canvas');
  await sleep(300);
  const dailyFirst = await page.locator('#r-canvas').getAttribute('data-first-angle');
  await page.keyboard.press('r');
  await sleep(150);
  await page.click('#r-daily');
  await page.waitForSelector('#r-canvas');
  await sleep(300);
  const dailyAgain = await page.locator('#r-canvas').getAttribute('data-first-angle');
  check('每日挑战同一天题面可复现', dailyFirst === dailyAgain, `${dailyFirst} / ${dailyAgain}`);

  // 种子链接：打开好友那一局
  await page.goto(`${BASE}#rogue?seed=ncu-2026`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#r-canvas');
  await sleep(400);
  const seedPill = await page.locator('#r-seedcode').textContent();
  const seededFirst = await page.locator('#r-canvas').getAttribute('data-first-angle');
  check('种子链接直接开局并显示种子', seedPill.includes('ncu-2026'), seedPill);
  await page.goto(`${BASE}#rogue?seed=ncu-2026`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#r-canvas');
  await sleep(300);
  const seededAgain = await page.locator('#r-canvas').getAttribute('data-first-angle');
  check('同一种子链接复现同一题面', seededFirst === seededAgain, `${seededFirst} / ${seededAgain}`);

  // 移动端
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await mobile.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
  mobile.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  mobile.on('pageerror', (e) => errors.push(`MOBILE: ${e.message}`));
  await mobile.goto(`${BASE}#rogue`, { waitUntil: 'networkidle' });
  await mobile.waitForSelector('#r-start');
  await sleep(300);
  const overflowMenu = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端期末周菜单没有横向溢出', overflowMenu <= 1, `溢出 ${overflowMenu}px`);
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-rogue-menu.png'), fullPage: true });

  await mobile.click('#r-start');
  await mobile.waitForSelector('#r-canvas');
  await sleep(500);
  const overflowRun = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端期末周对局没有横向溢出', overflowRun <= 1, `溢出 ${overflowRun}px`);
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-rogue.png'), fullPage: true });

  check('全程无控制台错误', errors.length === 0, errors.join(' ; '));
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n期末周浏览器实测全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
