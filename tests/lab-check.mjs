// 游戏集浏览器实测：逐个模式打开、抓控制台错误、模拟操作、截图。
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const URL = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1000 }, deviceScaleFactor: 2 });
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

async function go(hash) {
  await page.goto(`${URL}#${hash}`, { waitUntil: 'networkidle' });
  await sleep(400);
}

try {
  // 首页
  await go('home');
  check('首页标题出现', (await page.title()).includes('实验场') &&
    (await page.locator('.hero h1').textContent()).trim().length > 0);
  check('首页九张房间卡片 + 童趣区八张小卡', (await page.locator('.zone-card').count()) === 9 &&
    (await page.locator('.kids-sec .kid-card').count()) === 10);
  await page.screenshot({ path: path.join(SHOTS, 'lab-home.png') });

  // 实验室门厅
  await go('lab');
  check('实验室门厅六张模式卡片（期末周走横幅）', (await page.locator('.mode-card').count()) === 6);
  await page.screenshot({ path: path.join(SHOTS, 'lab-lobby.png') });

  // 基础训练
  await go('training');
  await page.waitForSelector('#t-value');
  await sleep(300);
  const tval = await page.locator('#t-value').textContent();
  check('基础训练读数正常显示', !Number.isNaN(parseFloat(tval)), `读数=${tval}`);
  await page.screenshot({ path: path.join(SHOTS, 'lab-training.png') });

  // 不可能的光
  await go('paradox');
  await page.waitForSelector('#p-value');
  await sleep(300);
  const p1 = await page.locator('#p-value').textContent();
  check('解谜模式第一关初始消光（读数0）', parseFloat(p1) === 0, `读数=${p1}`);
  check('解谜模式元件库出现', (await page.locator('#p-palette button').count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, 'lab-paradox.png') });

  // 偏振侦探
  await go('detective');
  await page.waitForSelector('#d-value');
  await sleep(300);
  const dval = await page.locator('#d-value').textContent();
  check('侦探模式读数正常显示', !Number.isNaN(parseFloat(dval)), `读数=${dval}`);
  check('侦探模式三个选项', (await page.locator('#d-choices button').count()) === 3);
  await page.screenshot({ path: path.join(SHOTS, 'lab-detective.png') });

  // 光路迷宫
  await go('maze');
  await page.waitForSelector('#m-upper');
  await sleep(300);
  const mUp = parseFloat(await page.locator('#m-upper').textContent());
  const mLo = parseFloat(await page.locator('#m-lower').textContent());
  check('迷宫第一关两路都有光（各0.25）', mUp > 0.2 && mLo > 0.2, `上=${mUp} 下=${mLo}`);
  await page.screenshot({ path: path.join(SHOTS, 'lab-maze.png') });

  // 控制台错误
  check('浏览器控制台无错误', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (error) {
  console.error('浏览器验证出错：', error.message);
  failed += 1;
} finally {
  await browser.close();
}

console.log('');
console.log(failed === 0 ? '游戏集浏览器实测全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
