// 自动演示：在真实 Chrome 里玩一遍迷宫，再逐张展示 PROCESS.md 里的五个 bug。
// 产物：demos/demo.webm（Playwright 原生录制，无需 ffmpeg）
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(ROOT, 'demos');
const W = 900, H = 340; // 画布内部坐标，与 tests/lab-playthrough.mjs 一致
const VIEW_W = 1080, VIEW_H = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({
  viewport: { width: VIEW_W, height: VIEW_H },
  deviceScaleFactor: 1,
  recordVideo: { dir: OUT, size: { width: VIEW_W, height: VIEW_H } },
});
const page = await ctx.newPage();
const video = page.video();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const steps = [];
const step = (text) => { steps.push(text); console.log('· ' + text); };

async function dragHandle(canvasId, cx, cy, targetDeg) {
  const box = await page.locator(canvasId).boundingBox();
  const toPage = (ix, iy) => ({ x: box.x + (ix / W) * box.width, y: box.y + (iy / H) * box.height });
  const rad = (targetDeg * Math.PI) / 180;
  const R = 54;
  const center = toPage(cx, cy);
  const handle = toPage(cx + Math.cos(rad) * R, cy - Math.sin(rad) * R);
  await page.mouse.move(center.x, center.y);
  await sleep(180);
  await page.mouse.down();
  await page.mouse.move(handle.x, handle.y, { steps: 24 });
  await page.mouse.up();
  await sleep(500);
}

const txt = async (sel) => (await page.locator(sel).textContent()).trim();

try {
  // ---- 封面 ----
  await page.goto(`${BASE}/demo/story.html?slide=1`, { waitUntil: 'networkidle' });
  await sleep(2200);
  step('封面：从单调三关到四个物理玩法');

  // ---- 迷宫：第一关 ----
  await page.goto(`${BASE}/index.html#maze`, { waitUntil: 'networkidle' });
  await sleep(1400);
  step('进入光路迷宫，第一关空手两路各 0.25');
  await page.locator('#m-check').click();
  await sleep(1200);
  step('第一关验证成功：' + (await txt('#m-status')));
  await page.locator('#m-next').click();
  await sleep(900);

  // ---- 迷宫：第二关 ----
  step('第二关：选半波片，放进入射段');
  await page.locator('#m-palette button[data-type="half"]').click();
  await sleep(600);
  await dragHandle('#m-canvas', 205, 210, 22.5);
  const up = parseFloat(await txt('#m-upper'));
  const lo = parseFloat(await txt('#m-lower'));
  step(`半波片转到 22.5°，上 ${up} / 下 ${lo} 两路均衡`);
  await page.locator('#m-check').click();
  await sleep(1600);
  step('第二关验证成功：' + (await txt('#m-status')));
  await page.screenshot({ path: path.join(ROOT, 'screenshots', 'demo-maze-final.png') });

  // ---- 五个 bug 复盘 ----
  await page.goto(`${BASE}/demo/story.html?slide=2`, { waitUntil: 'networkidle' });
  await sleep(600);
  for (let n = 2; n <= 7; n += 1) {
    await page.evaluate((k) => window.showSlide(k - 1), n);
    await sleep(n === 2 ? 1600 : 3000);
    step(`复盘第 ${n - 1} 张：bug ${n - 1} / 验收`);
  }
} catch (error) {
  console.error('录制出错：', error.message);
  process.exitCode = 1;
} finally {
  await page.waitForTimeout(300);
  await ctx.close();
  const tmp = await video.path();
  const dest = path.join(OUT, 'demo.webm');
  fs.copyFileSync(tmp, dest);
  await browser.close();
  console.log(`\n视频已保存：${dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`页面错误：${errors.length ? errors.slice(0, 3).join(' | ') : '无'}`);
  fs.writeFileSync(path.join(OUT, 'demo-steps.txt'),
    ['自动演示分镜（真实 Chrome 录制）', '', ...steps.map((s, i) => `${i + 1}. ${s}`), '',
     `页面错误：${errors.length ? errors.join(' | ') : '无'}`, ''].join('\n'));
}
