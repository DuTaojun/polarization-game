// 物理原理版块的浏览器实测：
// 1) 页面能开、没有脚本错误；2) 圆偏振演示的读数在任何角度都是 0.5；
// 3) 版块结构与论文卡片齐全；4) 手机端不横向溢出。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { c, apply, intensity, polarizer } from '../src/jones.js';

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
const page = await browser.newPage({ viewport: { width: 1180, height: 1100 }, deviceScaleFactor: 2 });
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

try {
  await page.goto(`${BASE}#physics`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#ph-canvas');
  await sleep(400);

  check('标题正确', (await page.locator('.page-head h1').textContent()).includes('偏振为什么能被计算'));
  check('导航高亮在物理原理', await page.locator('.nav a[data-route="physics"].active').count() === 1);
  check('十个版块齐全', (await page.locator('.phys-sec').count()) === 10, String(await page.locator('.phys-sec').count()));
  check('三篇论文卡片', (await page.locator('.phys-paper').count()) === 3);
  check('Stokes 四个分量', (await page.locator('.phys-stoke').count()) === 4);
  check('只有 S3 标为论文用', (await page.locator('.phys-stoke.is-paper').count()) === 1);
  check('对照表五行', (await page.locator('.phys-table tbody tr').count()) === 5);

  // 动画：自动旋转时角度在走，读数轨迹逐点累积
  const a0 = await page.evaluate(() => window.__physics.angle);
  await sleep(1200);
  const a1 = await page.evaluate(() => window.__physics.angle);
  const pts = await page.evaluate(() => window.__physics.points);
  const delta = (((a1 - a0) % 180) + 180) % 180;
  check('演示在自动旋转', delta > 2 && delta < 178, `${a0.toFixed(1)}° → ${a1.toFixed(1)}°`);
  check('读数轨迹在逐点绘制', pts > 20, `${pts} 点`);

  // 关掉自动旋转，逐角度验证读数恒为 0.5
  await page.uncheck('#ph-auto');
  await sleep(120);
  const readings = [];
  for (const deg of [0, 22.5, 37, 90, 135, 180]) {
    await page.evaluate((d) => {
      const el = document.querySelector('#ph-angle');
      el.value = String(d);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, deg);
    await sleep(110);
    readings.push((await page.locator('#ph-read').textContent()).trim());
  }
  check('任何角度读数都是 0.500', readings.every((v) => v === '0.500'), readings.join(' / '));

  // 内核侧复核：1800 个角度，读数起伏应小于 1e-12
  const a = Math.SQRT1_2;
  const LIGHT = [c(a), c(0, a)];
  let min = Infinity;
  let max = -Infinity;
  for (let d = 0; d < 180; d += 0.1) {
    const v = intensity(apply(polarizer(d), LIGHT));
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  check('内核 1800 个角度读数无起伏', max - min < 1e-12, `min ${min.toFixed(6)} / max ${max.toFixed(6)}`);

  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);
  await page.screenshot({ path: path.join(SHOTS, 'physics-page.png'), fullPage: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('桌面端无横向溢出', overflow <= 0, `溢出 ${overflow}px`);

  // 手机端
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await mobile.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
  mobile.on('pageerror', (e) => errors.push(`PAGEERROR(mobile): ${e.message}`));
  await mobile.goto(`${BASE}#physics`, { waitUntil: 'networkidle' });
  await mobile.waitForSelector('#ph-canvas');
  await sleep(500);
  const mOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('手机端无横向溢出', mOverflow <= 0, `溢出 ${mOverflow}px`);
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-physics.png'), fullPage: true });

  check('无控制台错误', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (error) {
  failed += 1;
  console.log(`失败 | 脚本异常 | ${error.message}`);
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n全部通过' : `\n${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
