// 取景器浏览器实测：真实 Chrome 里转偏振镜、看画面变化、按快门出片。
// 最优角度从数据现算，不读页面上的任何提示文字。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { sweep } from '../src/camera-core.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/camera.json'), 'utf8'));
const scenes = config.scenes;
const bestOf = (id) => sweep(scenes.find((s) => s.id === id), 0.1).best;

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1180, height: 1000 }, deviceScaleFactor: 2 });
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

const setAngle = async (deg) => {
  await page.evaluate((a) => window.__camera.set(a), deg);
  await sleep(90);
};
const shutter = async () => {
  await page.click('#cam-shutter');
  await page.waitForSelector('.shot', { timeout: 3000 });
  await sleep(200);
};

try {
  await page.goto(`${BASE}#camera`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#cam-canvas');
  await sleep(350);

  check('取景器画布已挂载', await page.locator('#cam-canvas').isVisible());
  check('五个场景的路标都在', (await page.locator('.cam-dot').count()) === 5);
  check('开局停在第 1 张', (await page.locator('.cam-dot.on').textContent()).includes('橱窗'));

  // ---- 橱窗：转到底，反光应该真的退掉 ----
  await setAngle(0);
  const before = await page.evaluate(() => window.__camera.reading());
  await page.screenshot({ path: path.join(SHOTS, 'camera-before.png') });

  await setAngle(90);
  const after = await page.evaluate(() => window.__camera.reading());
  check('转到 90° 反光残留确实降下来', after.residual < 0.05 && before.residual > 0.95,
    `${(before.residual * 100).toFixed(0)}% → ${(after.residual * 100).toFixed(1)}%`);
  check('压反光没有牺牲主体', after.keep > 0.99, `${(after.keep * 100).toFixed(0)}%`);

  const angleText = await page.locator('#cam-angle').textContent();
  check('旋钮读数跟着转', angleText.startsWith('90.0'), angleText);
  const resText = await page.locator('#cam-res-txt').textContent();
  check('残留读数同步', resText === '3%', resText);

  await page.screenshot({ path: path.join(SHOTS, 'camera-aim.png') });

  // ---- 按快门出片 ----
  await shutter();
  const grade = (await page.locator('.shot-grade').textContent()).trim();
  const rating = Number((await page.locator('.shot-num b').textContent()).trim());
  check('拍出 S 级', grade === 'S', `评级 ${grade}`);
  check('完成度接近满分', rating >= 97, `${rating}`);
  check('成绩卡带这一张的照片', await page.locator('.shot-photo img').isVisible());
  await page.screenshot({ path: path.join(SHOTS, 'camera-result.png') });

  // ---- 下一张 ----
  await page.click('#shot-next');
  await sleep(260);
  check('进到第 2 张（湖面）', (await page.locator('.cam-dot.on').textContent()).includes('湖面'));

  // ---- 液晶屏：转到 90° 会把屏幕转黑，成绩应该很差 ----
  await page.click('.cam-dot[data-i="3"]');
  await sleep(220);
  check('能直接跳到屏幕场景', (await page.evaluate(() => window.__camera.scene())) === 'lcd');

  await setAngle(90);
  const darkKeep = await page.evaluate(() => window.__camera.reading());
  check('转到 90° 屏幕确实被压暗', darkKeep.keep < 0.55, `屏幕只剩 ${(darkKeep.keep * 100).toFixed(0)}%`);
  await page.screenshot({ path: path.join(SHOTS, 'camera-lcd-dark.png') });

  await shutter();
  const badGrade = (await page.locator('.shot-grade').textContent()).trim();
  check('转到底拿不到 S', badGrade !== 'S', `评级 ${badGrade}`);
  await page.click('#shot-retake');

  // 回到折中角度才应该是满分
  await setAngle(bestOf('lcd').angle);
  const goodLcd = await page.evaluate(() => window.__camera.reading());
  check('折中角度两边都照顾到', goodLcd.residual < 0.25 && goodLcd.keep > 0.8,
    `残留 ${(goodLcd.residual * 100).toFixed(0)}% · 保留 ${(goodLcd.keep * 100).toFixed(0)}%`);
  await page.screenshot({ path: path.join(SHOTS, 'camera-lcd.png') });

  await shutter();
  check('折中角度能拿 S', (await page.locator('.shot-grade').textContent()).trim() === 'S');
  await page.click('#shot-next');

  // ---- 键盘与滚轮 ----
  await page.click('#cam-canvas', { position: { x: 30, y: 30 } });
  const a0 = await page.evaluate(() => window.__camera.angle());
  await page.keyboard.press('ArrowRight');
  const a1 = await page.evaluate(() => window.__camera.angle());
  check('方向键微调 1°', Math.abs(a1 - a0 - 1) < 0.01, `${a0} → ${a1}`);

  await page.keyboard.down('Shift');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.up('Shift');
  const a2 = await page.evaluate(() => window.__camera.angle());
  check('Shift + 方向键微调 0.2°', Math.abs(a2 - a1 - 0.2) < 0.01, `${a1} → ${a2}`);

  // ---- 拖动画面转镜 ----
  const before2 = await page.evaluate(() => window.__camera.angle());
  const box = await page.locator('#cam-canvas').boundingBox();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 });
  await page.mouse.up();
  const after2 = await page.evaluate(() => window.__camera.angle());
  check('拖动画面能转偏振镜', after2 > before2 + 5, `${before2.toFixed(1)}° → ${after2.toFixed(1)}°`);

  // ---- 移动端 ----
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await mobile.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
  const mErrors = [];
  mobile.on('pageerror', (e) => mErrors.push(e.message));
  await mobile.goto(`${BASE}#camera`, { waitUntil: 'networkidle' });
  await mobile.waitForSelector('#cam-canvas');
  await sleep(300);
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('手机上没有横向溢出', overflow <= 0, `${overflow}px`);
  check('手机上取景器可见', await mobile.locator('#cam-canvas').isVisible());
  await mobile.screenshot({ path: path.join(SHOTS, 'mobile-camera.png'), fullPage: false });
  check('手机上无脚本错误', mErrors.length === 0, mErrors.join(' / '));

  check('全程没有控制台错误', errors.length === 0, errors.slice(0, 3).join(' / '));
} finally {
  await browser.close();
}

console.log('');
if (failed) {
  console.log(`${failed} 项失败`);
  process.exit(1);
}
console.log('全部通过。');
