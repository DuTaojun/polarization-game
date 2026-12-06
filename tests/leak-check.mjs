import { chromium } from 'playwright-core';
const BASE = 'http://127.0.0.1:8000/index.html#home';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 100)));

await page.addInitScript(() => {
  window.__net = { add: 0, remove: 0, byType: {} };
  const A = EventTarget.prototype.addEventListener;
  const R = EventTarget.prototype.removeEventListener;
  const hot = (t) => t === window || t === document || t === document.body;
  EventTarget.prototype.addEventListener = function (type, fn, opt) {
    if (hot(this)) {
      window.__net.add += 1;
      window.__net.byType[type] = (window.__net.byType[type] || 0) + 1;
    }
    return A.call(this, type, fn, opt);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opt) {
    if (hot(this)) window.__net.remove += 1;
    return R.call(this, type, fn, opt);
  };
  let live = 0;
  const si = window.setInterval;
  const ci = window.clearInterval;
  window.setInterval = function (...a) { live += 1; return si.apply(this, a); };
  window.clearInterval = function (...a) { live -= 1; return ci.apply(this, a); };
  window.__intervals = () => live;
});

const games = ['stack', 'mole', 'pulse', 'snake', 'duel-snake', 'echo', 'orbit', 'piano'];
const rows = [];
for (const g of games) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(5200); // 开机动画
  const mark = async () => page.evaluate(() => ({ n: window.__net.add, r: window.__net.remove, iv: window.__intervals() }));
  const cycles = [];
  for (let i = 0; i < 3; i += 1) {
    const before = await mark();
    await page.evaluate((k) => { location.hash = '#' + k; }, g);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { location.hash = '#home'; });
    await page.waitForTimeout(900);
    const after = await mark();
    cycles.push({ add: after.n - before.n, remove: after.r - before.r, iv: after.iv });
  }
  rows.push({ g, cycles });
}
for (const { g, cycles } of rows) {
  const adds = cycles.map((c) => c.add);
  const rems = cycles.map((c) => c.remove);
  const ivs = cycles.map((c) => c.iv);
  const grows = adds[2] > adds[0] + 1;
  console.log(
    `${g.padEnd(11)} 新增监听 ${adds.join('/')}  移除 ${rems.join('/')}  存活定时器 ${ivs.join('/')}${grows ? '  << 疑似累积' : ''}`,
  );
}
console.log('errors', errs.length ? errs.slice(0, 3) : 0);
await browser.close();
