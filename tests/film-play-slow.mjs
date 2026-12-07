// 临时：慢网下"边播边缓存"，验证缓存完成那一刻不会把画面掐停
import { chromium } from 'playwright-core';

const BASE = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false, latency: 120, downloadThroughput: 140 * 1024, uploadThroughput: 40 * 1024,
});

await page.goto(`${BASE}#film`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#film-video');
await page.waitForFunction(() => !document.querySelector('.boot'), { timeout: 20000 });

// 缓存还没完就点播放（手机用户基本都这样）
await page.waitForTimeout(1200);
await page.locator('#film-play').click({ force: true });

const stat = () => page.evaluate(() => {
  const v = document.querySelector('#film-video');
  return {
    paused: v.paused,
    t: Number(v.currentTime.toFixed(2)),
    rs: v.readyState,
    src: (v.currentSrc || '').slice(0, 5),
    seekable: v.seekable.length && Number(v.seekable.end(0).toFixed(1)),
    pill: document.querySelector('#film-cache')?.hidden === false
      ? document.querySelector('#film-cache-text')?.textContent : '(hidden)',
    queued: document.querySelector('#film-stage')?.className,
  };
});

console.log('t+0', JSON.stringify(await stat()));
for (let i = 0; i < 12; i += 1) {
  await page.waitForTimeout(5000);
  const s = await stat();
  console.log(`t+${(i + 1) * 5}s`, JSON.stringify(s));
  if (s.src === 'blob:') { console.log('已换到 blob 源'); break; }
}

// 换源后：暂停状态？能不能接着播？
const before = await stat();
await page.locator('#film-play').click({ force: true });
await page.waitForTimeout(3000);
const after = await stat();
console.log('点播放后', JSON.stringify(after));
console.log(before.paused ? '换源后处于暂停（符合预期，需再点一次）' : '换源后仍在播（更好）');
console.log('时间前进:', (after.t - before.t).toFixed(2), 's');
console.log('错误:', errs.length ? errs.join(' | ') : '(无)');

await browser.close();
