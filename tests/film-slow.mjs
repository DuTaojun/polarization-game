// 限速 ~1.4Mbps（线上出口实测约 180KB/s）下的行为：
// 1) 边下边播：缓存没完也能出画面；
// 2) 缓存没好时拖进度条不撒谎（currentTime 不动）；
// 3) 缓存完成后 src 换成 blob、seekable 满、拖动真的跳。
// 用法：node tests/film-slow.mjs [BASE]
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
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false, latency: 120, downloadThroughput: 180 * 1024, uploadThroughput: 180 * 1024,
});

const t0 = Date.now();
await page.goto(BASE.includes('#') ? BASE : `${BASE}#film`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('.boot'), null, { timeout: 30000 });
await page.waitForFunction(() => {
  const v = document.querySelector('#film-video');
  return v && v.readyState >= 1;
}, null, { timeout: 30000 });

await page.locator('#film-play').click();
await page.waitForTimeout(2500);

const early = await page.evaluate(() => {
  const v = document.querySelector('#film-video');
  return {
    ct: v.currentTime,
    paused: v.paused,
    badge: document.querySelector('#film-cache-text')?.textContent || '',
    canSeek: !!document.querySelector('.film-stage.can-seek'),
  };
});

ok('还没下完就能看', !early.paused && early.ct > 0.3, `${early.ct.toFixed(2)}s，${Date.now() - t0}ms 内`);
ok('角标在报进度', /缓存\s*\d+%/.test(early.badge) || early.badge.includes('MB'), early.badge);
ok('此时还不允许拖', early.canSeek === false);

// 缓存没好时点进度条：currentTime 不应该跳
const bar = await page.locator('#film-bar').boundingBox();
await page.mouse.click(bar.x + bar.width * 0.85, bar.y + bar.height / 2);
const afterFakeSeek = await page.evaluate(() => document.querySelector('#film-video').currentTime);
ok('缓存没完时拖动不撒谎', Math.abs(afterFakeSeek - early.ct) < 6, `${early.ct.toFixed(1)} → ${afterFakeSeek.toFixed(1)}`);

// 等缓存完成
await page.waitForSelector('.film-stage.can-seek', { timeout: 120000 });

const cached = await page.evaluate(() => {
  const v = document.querySelector('#film-video');
  return {
    src: v.currentSrc.slice(0, 5),
    end: v.seekable.length ? v.seekable.end(0) : 0,
    dur: v.duration,
    badge: document.querySelector('#film-cache')?.hidden,
  };
});
ok('缓存后换成 blob 源', cached.src === 'blob:', cached.src);
ok('整段可寻址', Math.abs(cached.end - cached.dur) < 1, `${cached.end.toFixed(1)}s`);
ok('角标收起来', cached.badge === true);

await page.locator('#film-bar').scrollIntoViewIfNeeded();
const bar2 = await page.locator('#film-bar').boundingBox();
await page.mouse.move(bar2.x + bar2.width * 0.3, bar2.y + bar2.height / 2);
await page.mouse.down();
await page.mouse.move(bar2.x + bar2.width * 0.7, bar2.y + bar2.height / 2, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(300);
const seeked = await page.evaluate(() => document.querySelector('#film-video').currentTime);
ok('缓存后拖得动', Math.abs(seeked - cached.dur * 0.7) < 4, `${seeked.toFixed(1)}s`);

await browser.close();
console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
