// 幕后影片页：进度条能拖、章节能跳、离开页面要停。
// 用法：node tests/film-check.mjs [BASE]
// 默认打本地 8123；线上传 BASE=https://...?sharecode=...
import { chromium } from 'playwright-core';

const BASE = process.env.BASE || process.argv[2] || 'http://127.0.0.1:8123/index.html';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log('  ✓', name, extra); }
  else { fail += 1; console.log('  ✗', name, extra); }
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));

const url = BASE.includes('#') ? BASE : `${BASE}#film`;
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#film-video');
// 开机遮罩是 fixed 全屏、z-index 9999，不散场会把所有指针事件吃掉
await page.waitForFunction(() => !document.querySelector('.boot'), { timeout: 15000 });

// 等元数据
await page.waitForFunction(() => {
  const v = document.querySelector('#film-video');
  return v && v.readyState >= 1 && Number.isFinite(v.duration);
}, { timeout: 20000 });

const meta = await page.evaluate(() => {
  const v = document.querySelector('#film-video');
  return { dur: v.duration, w: v.videoWidth, h: v.videoHeight, poster: v.poster };
});
ok('视频有元数据', meta.dur > 100, `${meta.dur.toFixed(2)}s`);

// 先播后缓存：整段落到本机（.can-seek）之后，进度条才允许拖
await page.waitForSelector('.film-stage.can-seek', { timeout: 90000 });
ok('竖屏 9:16', Math.abs(meta.w / meta.h - 9 / 16) < 0.02, `${meta.w}×${meta.h}`);
ok('时长显示已同步', (await page.textContent('#film-dur')) === '2:33', await page.textContent('#film-dur'));

// 拖动进度条：20% → 65%（先把控制条滚进视野，否则鼠标点在看板外面）
await page.locator('#film-bar').scrollIntoViewIfNeeded();
const box = await page.locator('#film-bar').boundingBox();
const y = box.y + box.height / 2;
await page.mouse.move(box.x + box.width * 0.2, y);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.4, y, { steps: 6 });
await page.mouse.move(box.x + box.width * 0.65, y, { steps: 6 });
const during = await page.evaluate(() => document.querySelector('#film-video').currentTime);
await page.mouse.up();
await page.waitForTimeout(200);
const after = await page.evaluate(() => document.querySelector('#film-video').currentTime);
const want = meta.dur * 0.65;
ok('拖动时实时跟随', Math.abs(during - want) < 6, `拖到 ${during.toFixed(1)}s`);
ok('松手停在目标位置', Math.abs(after - want) < 3, `${after.toFixed(1)}s / 目标 ${want.toFixed(1)}s`);
ok('进度条读数同步', (await page.textContent('#film-now')) === '1:39', await page.textContent('#film-now'));

// 拖回去：65% → 5%
await page.mouse.move(box.x + box.width * 0.05, y);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.05, y, { steps: 3 });
await page.mouse.up();
await page.waitForTimeout(200);
const back = await page.evaluate(() => document.querySelector('#film-video').currentTime);
ok('能往回拖', back < 12, `${back.toFixed(1)}s`);

// 键盘微调（焦点在进度条上）
await page.locator('#film-bar').focus();
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(150);
const k1 = await page.evaluate(() => document.querySelector('#film-video').currentTime);
ok('方向键前进 5 秒', k1 - back > 3.5 && k1 - back < 6.5, `${back.toFixed(1)} → ${k1.toFixed(1)}`);
await page.keyboard.press('Home');
await page.waitForTimeout(150);
ok('Home 回到开头', (await page.evaluate(() => document.querySelector('#film-video').currentTime)) < 1);

// 章节跳转
await page.locator('.film-act[data-i="3"]').click();
await page.waitForTimeout(250);
const chap = await page.evaluate(() => document.querySelector('#film-video').currentTime);
ok('点第四幕跳到 1:30', Math.abs(chap - 90) < 3, `${chap.toFixed(1)}s`);
ok('当前章节高亮', await page.locator('.film-act.on').nth(0).getAttribute('data-i') === '3',
  await page.locator('.film-act.on').nth(0).getAttribute('data-i'));

// 播一会儿，确认时间在走、进度条在长
// （点章节会顺手开始播，所以先明确暂停，再点播放键，测的才是按钮本身）
await page.evaluate(() => document.querySelector('#film-video').pause());
await page.waitForTimeout(150);
await page.locator('#film-play').click();
await page.waitForFunction(() => !document.querySelector('#film-video').paused, null, { timeout: 8000 });
await page.waitForTimeout(1200);
const t1 = await page.evaluate(() => document.querySelector('#film-video').currentTime);
const w1 = await page.evaluate(() => document.querySelector('#film-fill').style.width);
ok('能播放且时间前进', t1 > chap + 0.4, `${chap.toFixed(1)} → ${t1.toFixed(1)}`);
ok('进度条跟着长', parseFloat(w1) > (chap / meta.dur) * 100, w1);
ok('播放时播放键变成暂停', await page.locator('#film-play.playing').count() === 1);

// 离开页面：视频要停
await page.evaluate(() => { location.hash = '#home'; });
await page.waitForTimeout(600);
const stopped = await page.evaluate(() => !document.querySelector('#film-video'));
ok('切走后视频元素被移除', stopped);

ok('没有控制台报错', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
