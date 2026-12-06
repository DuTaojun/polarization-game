// 首页进度、音效开关与移动端布局实测。
// 用预置的 localStorage 存档进入，验证卡片徽章、英雄区统计、静音开关和窄屏滚动。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SEED = {
  v: 1,
  cleared: { training: [0, 1, 2], paradox: [0], detective: [], maze: [0] },
  exam: { best: 6127, grade: 'S', plays: 3 },
  camera: { shots: { window: 98, lake: 91 }, taken: 4 },
};

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1200 }, deviceScaleFactor: 2 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));
  await page.addInitScript((seed) => {
    localStorage.setItem('polarization.progress.v1', JSON.stringify(seed));
    localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', avatar: 'fox' }));
  }, SEED);

  // 进度徽章在偏振实验室门厅；大厅只放房间卡与总计
  await page.goto(`${BASE}#lab`, { waitUntil: 'networkidle' });
  await sleep(400);

  const meters = await page.locator('.card-meter').allTextContents();
  check('六张有进度的卡片都在', meters.length === 6, meters.join(' | '));
  check('取景器卡片显示拍过几张', meters[0] === '拍过 2/5 · 平均 95', meters[0]);
  check('补考卡片显示最佳分与评级', meters[1] === '最佳 6127 · S', meters[1]);
  check('全清的关卡显示 3/3', meters[2] === '3/3 通关', meters[2]);
  check('部分通关显示 1/3', meters[3] === '1/3 通关', meters[3]);
  check('未通关显示 0/3', meters[4] === '0/3 通关', meters[4]);
  check('实验室门厅有期末周跑局入口', (await page.locator('.run-banner').count()) === 1);
  await page.screenshot({ path: path.join(SHOTS, 'lab-progress.png') });

  await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(400);

  const stat = (await page.locator('.hero-stats').textContent()).replace(/\s+/g, ' ');
  check('英雄区统计房间与玩法数', stat.includes('29玩法') && stat.includes('11房间'), stat);
  await page.screenshot({ path: path.join(SHOTS, 'home-progress.png') });

  // 音效开关：点击静音、写进 localStorage、M 键恢复
  const sound = page.locator('#sound-toggle');
  await sound.click();
  await sleep(150);
  check('点击后进入静音态', (await sound.getAttribute('aria-pressed')) === 'true' &&
    (await sound.getAttribute('class')).includes('is-muted'));
  check('静音写入本地存储',
    (await page.evaluate(() => localStorage.getItem('polarization.audio.muted'))) === '1');
  await page.keyboard.press('m');
  await sleep(150);
  check('M 键恢复音效', (await sound.getAttribute('aria-pressed')) === 'false');
  await page.screenshot({
    path: path.join(SHOTS, 'home-sound-toggle.png'),
    clip: { x: 860, y: 0, width: 220, height: 56 },
  });

  await page.reload({ waitUntil: 'networkidle' });
  await sleep(300);
  check('刷新后状态保持', (await page.locator('#sound-toggle').getAttribute('aria-pressed')) === 'false');

  // 移动端：首页不横向溢出，光路画布按最小宽度可滚动
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  mobile.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  mobile.on('pageerror', (e) => errors.push(`MOBILE: ${e.message}`));
  await mobile.addInitScript((seed) => {
    localStorage.setItem('polarization.progress.v1', JSON.stringify(seed));
    localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', avatar: 'fox' }));
  }, SEED);

  await mobile.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(500);
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端首页没有横向溢出', overflow <= 1, `溢出 ${overflow}px`);
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-home.png'), fullPage: true });

  await mobile.goto(`${BASE}#exam`, { waitUntil: 'networkidle' });
  await mobile.waitForSelector('#e-canvas');
  await sleep(600);
  const overflowExam = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端补考现场没有横向溢出', overflowExam <= 1, `溢出 ${overflowExam}px`);
  const canvasScroll = await mobile.evaluate(() => {
    const wrap = document.querySelector('.canvas-scroll');
    return { client: wrap.clientWidth, scroll: wrap.scrollWidth };
  });
  check('移动端光路画布可横向滚动且比容器宽',
    canvasScroll.scroll > canvasScroll.client,
    `${canvasScroll.client} → ${canvasScroll.scroll}`);
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-exam.png'), fullPage: true });

  // 退出口：每款游戏都要能一键回到自己的房间，Esc 也算
  await page.goto(`${BASE}#mole`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#mole-canvas');
  await sleep(1900);   // 启动闪屏会吃掉第一个按键，等它自己退场
  check('轻松区游戏有回轻松区的按钮',
    (await page.locator('.room-exit[href="#kids"]').count()) === 1);
  await page.keyboard.press('Escape');
  await sleep(500);
  check('Esc 从游戏回到轻松区', (await page.evaluate(() => location.hash)) === '#kids');

  await page.goto(`${BASE}#stack`, { waitUntil: 'networkidle' });
  // 启动闪屏会吃掉第一个按键，等它整块消失再按
  await page.waitForSelector('.ss', { state: 'detached', timeout: 5000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await sleep(500);
  check('Esc 从街机游戏回到街机厅', (await page.evaluate(() => location.hash)) === '#arcade');

  await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(400);
  check('大厅这种门厅页没有退出口', (await page.locator('.room-exit').count()) === 0);

  check('全程无控制台错误', errors.length === 0, errors.join(' ; '));
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n首页、音效与移动端实测全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
